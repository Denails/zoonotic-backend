<?php

namespace Tests;

use App\Models\Center;
use App\Models\Patient;
use App\Models\Role;
use App\Models\User;
use App\Services\Cases\PatientService;
use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Laravel\Sanctum\Sanctum;

abstract class TestCase extends BaseTestCase
{
    protected function brgy(string $name): int
    {
        return (int) \DB::table('barangays')->where('name', $name)->value('id');
    }

    protected function makeUser(string $role, ?int $centerId = null, array $extra = []): User
    {
        static $n = 0;
        $n++;

        return User::create($extra + [
            'role_id' => Role::where('name', $role)->value('id'), 'first_name' => 'Test', 'last_name' => ucfirst($role).$n,
            'username' => "$role$n", 'email' => "$role$n@example.test", 'password' => 'Password123!', 'center_id' => $centerId,
            'office' => $centerId ? 'center' : 'CHO', 'is_active' => true,
        ]);
    }

    protected function makeCenter(string $name = 'Test Center', string $status = 'accredited'): Center
    {
        return Center::create([
            'name' => $name, 'center_type' => 'abtc', 'ownership' => 'private', 'barangay_id' => $this->brgy('Labangal'),
            'latitude' => 6.1, 'longitude' => 125.15, 'owner_name' => 'Owner', 'owner_mobile' => '09170000000',
            'accreditation_status' => $status,
            'doh_accreditation_no' => $status === 'accredited' ? 'T-'.uniqid() : null,
            'accreditation_valid_until' => $status === 'accredited' ? now()->addYear()->toDateString() : null,
        ]);
    }

    protected function makePatient(User $by, int $centerId, array $extra = []): Patient
    {
        return app(PatientService::class)->register($by, $centerId, $extra + [
            'first_name' => 'Pat', 'last_name' => 'Ient', 'sex' => 'male', 'birthdate' => '1990-01-01',
            'barangay_id' => $this->brgy('Lagao'), 'mobile_number' => '09171112222', 'weight_kg' => 68, 'temperature_c' => 36.8,
        ]);
    }

    protected function actingAsRole(string $role, ?int $centerId = null): User
    {
        $u = $this->makeUser($role, $centerId);
        Sanctum::actingAs($u);

        return $u;
    }
}
