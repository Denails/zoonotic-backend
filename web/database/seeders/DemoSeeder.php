<?php

namespace Database\Seeders;

use App\Models\Animal;
use App\Models\Barangay;
use App\Models\Center;
use App\Models\MedicalCondition;
use App\Models\Role;
use App\Models\User;
use App\Services\Cases\CaseService;
use App\Services\Cases\PatientService;
use App\Services\Data\UploadService;
use Illuminate\Database\Seeder;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * Demo accounts and sample records for development and the defense demo.
 * Every person here is made up. All demo passwords are "Password123!"
 * (change or delete these accounts before real use).
 *
 * The monthly counts are the v4 sample data: yearly city totals from
 * Appendix B, split across barangays and months by a made-up process.
 */
class DemoSeeder extends Seeder
{
    public const PASSWORD = 'Password123!';

    public function run(): void
    {
        if (User::where('username', 'cho.admin')->exists()) {
            $this->command?->warn('Demo data is already there; skipped.');

            return;
        }
        $role = Role::pluck('id', 'name');
        $brgy = Barangay::pluck('id', 'name');

        $admin = $this->user($role[Role::ADMIN], 'cho.admin', 'Maria', 'Santos', ['office' => 'CHO', 'position' => 'City Health Officer (demo)', 'sex' => 'female']);
        $this->user($role[Role::ADMIN], 'cesu.staff', 'Jose', 'Reyes', ['office' => 'CESU', 'position' => 'Surveillance Officer (demo)', 'sex' => 'male']);

        $cho = Center::create([
            'name' => 'City Health Office ABTC', 'center_type' => 'abtc', 'ownership' => 'public', 'is_bite_center' => true,
            'has_rig' => true, 'barangay_id' => $brgy['City Heights'], 'street_address' => 'City Hall Compound',
            'latitude' => 6.116400, 'longitude' => 125.171600, 'owner_name' => 'City Government of General Santos',
            'owner_mobile' => '09170000001', 'accreditation_status' => 'accredited', 'doh_accreditation_no' => 'DEMO-ABTC-001',
            'accreditation_valid_until' => now()->addYear()->toDateString(), 'accredited_by' => $admin->id, 'accredited_at' => now(),
            'created_by' => $admin->id,
        ]);
        $centerA = Center::create([
            'name' => 'Center A Animal Bite Clinic', 'center_type' => 'abtc', 'ownership' => 'private', 'is_bite_center' => true,
            'has_rig' => true, 'barangay_id' => $brgy['Labangal'], 'street_address' => 'National Highway',
            'latitude' => 6.104000, 'longitude' => 125.150000, 'owner_name' => 'Grace Lim (demo)', 'owner_sex' => 'female',
            'owner_mobile' => '09170000003', 'accreditation_status' => 'accredited', 'doh_accreditation_no' => 'DEMO-ABTC-002',
            'accreditation_valid_until' => now()->addYear()->toDateString(), 'accredited_by' => $admin->id, 'accredited_at' => now(),
            'created_by' => $admin->id,
        ]);
        Center::create([
            'name' => 'Center B Bite Care', 'center_type' => 'abtc', 'ownership' => 'private', 'is_bite_center' => true,
            'barangay_id' => $brgy['Lagao'], 'street_address' => 'Lagao Road', 'latitude' => 6.128000, 'longitude' => 125.190000,
            'owner_name' => 'Victor Tan (demo)', 'owner_mobile' => '09170000004', 'accreditation_status' => 'pending',
            'created_by' => $admin->id,
        ]);
        foreach ([$cho, $centerA] as $c) {
            foreach (range(1, 6) as $day) {
                $c->centerOperatingHours()->create(['day_of_week' => $day, 'open_time' => '08:00', 'close_time' => '17:00']);
            }
        }

        $owner = $this->user($role[Role::CO_ADMIN], 'centera.owner', 'Grace', 'Lim', ['office' => 'center', 'center_id' => $centerA->id,
            'sex' => 'female', 'birthdate' => '1980-03-12', 'position' => 'Owner (demo)', 'prc_license_no' => '0000001']);
        $centerA->update(['owner_user_id' => $owner->id]);
        $nurse = $this->user($role[Role::NURSE], 'centera.nurse', 'Bea', 'Cruz', ['office' => 'center', 'center_id' => $centerA->id,
            'sex' => 'female', 'birthdate' => '1996-07-01', 'position' => 'Nurse (demo)', 'prc_license_no' => '0000002',
            'prc_valid_until' => now()->addYears(2)->toDateString()]);
        $choNurse = $this->user($role[Role::NURSE], 'cho.nurse', 'Ken', 'Uy', ['office' => 'CHO', 'center_id' => $cho->id, 'sex' => 'male',
            'birthdate' => '1993-02-02', 'position' => 'Nurse (demo)', 'prc_license_no' => '0000003']);

        // Who gets the early warnings when the CHO / CESU clicks "Send" (all diseases, all barangays, in the app)
        foreach ([$owner, $nurse, $choNurse] as $u) {
            DB::table('alert_designations')->insert(['user_id' => $u->id, 'disease_id' => null, 'barangay_id' => null, 'channel' => 'in_app', 'created_at' => now()]);
        }

        Auth::setUser($nurse);
        $patients = app(PatientService::class);
        $adult = $patients->register($nurse, $centerA->id, ['first_name' => 'Juan', 'last_name' => 'Dela Cruz', 'sex' => 'male',
            'birthdate' => '1990-05-20', 'barangay_id' => $brgy['Labangal'], 'mobile_number' => '09170001111',
            'weight_kg' => 68, 'temperature_c' => 36.8]);
        $child = $patients->register($nurse, $centerA->id, ['first_name' => 'Carlo', 'last_name' => 'Mendoza', 'sex' => 'male',
            'birthdate' => now()->subYears(8)->toDateString(), 'barangay_id' => $brgy['Lagao'], 'weight_kg' => 22, 'temperature_c' => 37.0,
            'guardian' => ['full_name' => 'Ana Mendoza', 'relationship' => 'mother', 'sex' => 'female', 'mobile_number' => '09170002222']]);
        $immuno = $patients->register($nurse, $centerA->id, ['first_name' => 'Liza', 'last_name' => 'Ramos', 'sex' => 'female',
            'birthdate' => '1985-11-02', 'barangay_id' => $brgy['Apopong'], 'mobile_number' => '09170003333',
            'weight_kg' => 54, 'temperature_c' => 38.4,
            'medical_condition_ids' => [MedicalCondition::where('name', 'Long-term steroid')->value('id')]]);
        $lepto = $patients->register($nurse, $centerA->id, ['first_name' => 'Arturo', 'last_name' => 'Gomez', 'sex' => 'male',
            'birthdate' => '1979-02-02', 'barangay_id' => $brgy['Bula'], 'weight_kg' => 70, 'temperature_c' => 38.5]);

        $this->user($role[Role::PATIENT], 'patient.demo', 'Juan', 'Dela Cruz', ['patient_id' => $adult->id, 'email' => null]);
        $adult->update(['portal_status' => 'active']);

        $cases = app(CaseService::class);
        $today = now()->toDateString();
        $cases->createRabies($nurse, $centerA->id, $adult, [
            'incident_date' => now()->subDay()->toDateString(), 'consultation_date' => $today,
            'exposure_types' => ['bite'], 'skin_broken' => 'yes', 'wound_sites' => ['hand_r'],
            'animal_id' => Animal::where('name', 'Cat')->value('id'), 'animal_ownership' => 'owned',
            'rig_type' => 'ERIG', 'erig_skin_test' => 'negative', 'antibiotics_given' => true, 'wound_washed' => true,
            'day0_given' => true, 'vaccine_name' => 'PVRV', 'vaccine_brand' => 'Demo PVRV', 'submit' => true,
        ]);
        $cases->createRabies($nurse, $centerA->id, $child, [
            'incident_date' => $today, 'consultation_date' => $today, 'exposure_types' => ['scratch'],
            'bled_spontaneously' => 'no', 'wound_sites' => ['face'], 'animal_id' => Animal::where('name', 'Dog')->value('id'),
            'animal_ownership' => 'neighbor', 'rig_type' => 'HRIG', 'day0_given' => true,
        ]);
        $cases->createRabies($nurse, $centerA->id, $immuno, [
            'incident_date' => $today, 'consultation_date' => $today, 'exposure_types' => ['bite'], 'skin_broken' => 'no',
            'wound_sites' => ['leg_l'], 'animal_id' => Animal::where('name', 'Dog')->value('id'), 'animal_ownership' => 'stray',
        ]);
        $cases->createLeptospirosis($nurse, $centerA->id, $lepto, [
            'consultation_date' => $today, 'onset_date' => now()->subDays(3)->toDateString(), 'fever' => true,
            'common_findings' => ['headache', 'muscle pain'], 'serious_findings' => [], 'flood_exposure' => true,
            'exposure_barangay_id' => $brgy['Bula'], 'lab_test' => 'mat', 'lab_result' => 'pending',
            'next_visit_date' => now()->addDays(3)->toDateString(), 'submit' => true,
        ]);

        // v4 sample monthly counts, uploaded and published by the CHO the normal way
        Auth::setUser($admin);
        $file = database_path('seeders/data/sample_monthly_counts.csv');
        $uploads = app(UploadService::class);
        $upload = $uploads->store($admin, new UploadedFile($file, 'sample_monthly_counts.csv', 'text/csv', null, true), 'CESU',
            'Sample data (v4): Appendix B yearly totals split by a made-up process. Replace with the real CESU file.');
        $uploads->publish($admin, $upload);
        Auth::forgetUser();

        $this->command?->info('Demo accounts (password '.self::PASSWORD.'): cho.admin, cesu.staff, centera.owner, centera.nurse, cho.nurse, patient.demo');
    }

    private function user(int $roleId, string $username, string $first, string $last, array $extra = []): User
    {
        return User::create($extra + [
            'role_id' => $roleId, 'username' => $username, 'first_name' => $first, 'last_name' => $last,
            'email' => $username.'@example.test', 'password' => self::PASSWORD, 'is_active' => true,
            'email_verified_at' => now(),
        ]);
    }
}
