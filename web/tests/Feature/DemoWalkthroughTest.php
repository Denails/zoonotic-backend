<?php

namespace Tests\Feature;

use App\Models\CaseReport;
use App\Models\Center;
use App\Models\DataUpload;
use App\Models\Disease;
use App\Models\Patient;
use App\Models\User;
use App\Models\VaccinationSchedule;
use Database\Seeders\DemoSeeder;
use Illuminate\Support\Facades\Storage;
use Laravel\Sanctum\Sanctum;
use Tests\DatabaseTestCase;

/** Every screen's main calls with the demo accounts (no Python needed). */
class DemoWalkthroughTest extends DatabaseTestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        $this->seed(DemoSeeder::class);
    }

    private function as(string $username): User
    {
        $u = User::where('username', $username)->firstOrFail();
        Sanctum::actingAs($u);

        return $u;
    }

    public function test_admin_screens(): void
    {
        $this->as('cho.admin');
        $c = Center::min('id');
        $u = DataUpload::min('id');
        $k = CaseReport::min('id');
        $b = $this->brgy('Bula');
        $rab = Disease::idFor(Disease::RABIES);
        foreach (['reference/barangays', 'reference/diseases', 'reference/exposure-types', 'reference/body-regions', 'reference/animals',
            'reference/medical-conditions', 'reference/symptoms?locale=fil', 'reference/rabies-regimens', 'reference/centers',
            "reference/puroks?barangay_id=$b", "reference/disease-vaccines?disease_id=$rab", "reference/disease-fields?disease_id=$rab",
            'admin/centers', "admin/centers/$c", 'admin/users?role=nurse', 'admin/diseases', "admin/diseases/$rab", 'admin/uploads', "admin/uploads/$u",
            'admin/models', 'admin/prediction-runs', 'admin/alerts', 'admin/alert-designations', 'admin/audit-logs?action=login',
            'admin/center-reports', 'admin/cases', "admin/cases/$k", 'risk-map/descriptive?disease=ANIMAL_BITE', 'risk-map/trend?disease=LEPTOSPIROSIS',
            'risk-map/predictive?disease=ANIMAL_BITE', 'my-alerts'] as $url) {
            $this->getJson("/api/$url")->assertOk();
        }
        $this->getJson("/api/admin/cases/$k")->assertJsonMissingPath('patient.first_name')->assertJsonMissingPath('patient.mobile_number')
            ->assertJsonMissingPath('patient.birthdate')->assertJsonStructure(['patient' => ['patient_code', 'age', 'sex', 'barangay_id']]);
        $this->getJson('/api/admin/cases')->assertJsonMissingPath('data.0.patient.first_name')->assertJsonStructure(['data' => [['patient' => ['patient_code']]]]);
        $this->assertSame(10195, collect($this->getJson('/api/risk-map/descriptive?disease=ANIMAL_BITE&year=2026')->json('barangays'))->sum('total_cases'));

        // Zoonotic Diseases module: custom disease with a form field and a 3-dose medicine
        $id = $this->postJson('/api/admin/diseases', ['name' => 'Scrub typhus', 'pathogen_type' => 'bacterial'])->assertCreated()->json('id');
        $field = $this->postJson("/api/admin/diseases/$id/fields", ['label' => 'Eschar seen?', 'field_type' => 'yes_no', 'is_required' => true])->json('id');
        $vac = $this->postJson("/api/admin/diseases/$id/vaccines", ['name' => 'Doxycycline', 'kind' => 'medicine', 'route_dose' => 'By mouth', 'schedule_days' => '0, 1, 2'])
            ->assertCreated()->assertJsonPath('parsed_days', [0, 1, 2])->json('id');
        $this->putJson("/api/admin/diseases/$id/symptoms", ['symptoms' => [['label' => 'Fever', 'code' => 'fever', 'is_key_sign' => true, 'severity' => 'mild'],
            ['label' => 'Eschar', 'is_key_sign' => true, 'severity' => 'moderate']]])->assertOk()->assertJsonCount(2, 'symptoms');
        $this->putJson('/api/admin/rabies-regimens/pep_id', ['day_offsets' => '3, 0, 7, 28'])->assertStatus(422);
        $this->putJson('/api/admin/rabies-regimens/pep_id', ['day_offsets' => '0, 3, 7, 28'])->assertOk()->assertJsonPath('day_offsets', '0,3,7,28');

        // a nurse records a case of the new disease
        $this->as('centera.nurse');
        $p = Patient::first();
        $this->postJson("/api/cases/custom/$id", ['patient_id' => $p->id, 'consultation_date' => now()->toDateString()])->assertStatus(422);
        $this->postJson("/api/cases/custom/$id", ['patient_id' => $p->id, 'consultation_date' => now()->toDateString(), 'answers' => [$field => 'yes'],
            'disease_vaccine_id' => $vac])->assertCreated()->assertJsonCount(3, 'case.vaccination_schedules')->assertJsonPath('case.case_field_values.0.value_text', 'yes');
        $this->assertSame('Scrub typhus', Disease::find($id)->name);
    }

    public function test_center_and_patient_screens(): void
    {
        $nurse = $this->as('centera.nurse');
        $pid = Patient::where('registered_center_id', $nurse->center_id)->min('id');
        $k = CaseReport::where('center_id', $nurse->center_id)->min('id');
        $lab = $this->brgy('Labangal');
        $bite = Disease::idFor(Disease::ANIMAL_BITE);
        $lepto = Disease::idFor(Disease::LEPTOSPIROSIS);
        foreach (['patients', "patients/$pid", 'cases', "cases/$k", 'vaccinations?view=today', 'vaccinations?view=week', 'vaccinations?view=missed',
            'vaccinations?view=upcoming', 'transfers', 'center/reports', 'risk-map/descriptive?disease=LEPTOSPIROSIS'] as $url) {
            $this->getJson("/api/$url")->assertOk();
        }
        $this->getJson("/api/cases/$k")->assertJsonStructure(['patient' => ['first_name', 'last_name', 'age']]);   // own center: full record
        $this->getJson('/api/center/nurses')->assertForbidden();

        // a dose is given; a reminder is sent for the next one
        $dose = VaccinationSchedule::where('status', 'scheduled')->where('center_id', $nurse->center_id)->orderBy('scheduled_date')->first();
        $this->postJson("/api/vaccinations/{$dose->id}/remind")->assertCreated()->assertJsonPath('status', 'sent');
        $this->postJson("/api/vaccinations/{$dose->id}/given", ['lot_number' => 'L1'])->assertOk()->assertJsonPath('status', 'given');
        $this->postJson("/api/vaccinations/{$dose->id}/given")->assertStatus(422);

        // monthly center report: draft, submit, CHO approves
        $rid = $this->postJson('/api/center/reports', ['report_month' => now()->subMonth()->format('Y-m'), 'counts' => [
            ['disease_id' => $bite, 'barangay_id' => $lab, 'case_count' => 12, 'cat3_count' => 4],
            ['disease_id' => $lepto, 'barangay_id' => $lab, 'case_count' => 0]]])->assertCreated()->json('id');
        $this->postJson('/api/center/reports', ['report_month' => now()->format('Y-m'), 'counts' => [
            ['disease_id' => $bite, 'barangay_id' => $lab, 'case_count' => 2, 'cat3_count' => 5]]])->assertStatus(422)->assertJsonValidationErrors('counts.0.cat3_count');
        $this->postJson('/api/center/reports', ['report_month' => now()->addMonth()->format('Y-m'), 'counts' => [['disease_id' => $bite, 'barangay_id' => $lab, 'case_count' => 1]]])->assertStatus(422);
        $this->postJson("/api/center/reports/$rid/submit")->assertOk();

        // transfer to the CHO ABTC; its Co-Admin is missing, so the CHO center cannot accept; Center A owner cannot accept its own outgoing transfer
        $cho = Center::where('name', 'City Health Office ABTC')->first();
        $tid = $this->postJson('/api/transfers', ['patient_id' => $pid, 'to_center_id' => $cho->id, 'reason' => 'Lives near City Hall'])->assertCreated()->json('id');
        $this->postJson('/api/transfers', ['patient_id' => $pid, 'to_center_id' => $cho->id])->assertStatus(422);
        $this->as('centera.owner');
        $this->getJson('/api/center/nurses')->assertOk();
        $this->postJson("/api/transfers/$tid/accept")->assertForbidden();
        $this->getJson("/api/center/reports/$rid")->assertOk();

        $this->as('cho.admin');
        $this->postJson("/api/admin/center-reports/$rid/review", ['decision' => 'approved'])->assertOk()->assertJsonPath('status', 'approved');

        // the receiving center's Co-Admin accepts: the patient and the remaining doses move
        $owner = $this->makeUser('co_admin', $cho->id);
        Sanctum::actingAs($owner);
        $this->postJson("/api/transfers/$tid/accept")->assertOk()->assertJsonPath('status', 'accepted');
        $this->assertSame($cho->id, Patient::find($pid)->registered_center_id);
        $this->assertSame(0, VaccinationSchedule::where('patient_id', $pid)->where('status', 'scheduled')->where('center_id', '!=', $cho->id)->count());

        // patient portal
        $this->as('patient.demo');
        $s = $this->getJson('/api/portal/schedule')->assertOk();
        $this->assertNotEmpty($s->json('upcoming'));
        $this->getJson('/api/me')->assertOk()->assertJsonPath('role', 'patient');
    }
}
