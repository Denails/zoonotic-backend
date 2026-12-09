<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Services\Medical\CaseClassifier;
use App\Services\Medical\DoseScheduler;
use App\Services\Medical\PatientRules;
use App\Services\Reminders\ReminderService;
use Tests\DatabaseTestCase;

/** M6 to M11 and A1. */
class MedicalRulesTest extends DatabaseTestCase
{
    public function test_m6_m7_age_guardian_and_fever(): void
    {
        $this->assertSame(16, PatientRules::age('2009-12-08', '2026-12-07'));   // turns 17 the next day
        $this->assertSame(18, PatientRules::age('2008-12-07', '2026-12-07'));
        $this->assertTrue(PatientRules::hasFever(37.8));
        $this->assertFalse(PatientRules::hasFever(37.7));

        $center = $this->makeCenter();
        $this->actingAsRole(Role::NURSE, $center->id);
        $child = ['first_name' => 'Kid', 'last_name' => 'A', 'sex' => 'female', 'birthdate' => now()->subYears(10)->toDateString(),
            'barangay_id' => $this->brgy('Bula'), 'weight_kg' => 30, 'temperature_c' => 38.1];
        $this->postJson('/api/patients', $child)->assertStatus(422)->assertJsonValidationErrors('guardian');
        $this->postJson('/api/patients', $child + ['guardian' => ['full_name' => 'Mother A', 'relationship' => 'mother', 'sex' => 'female', 'mobile_number' => '0917']])
            ->assertCreated()->assertJsonPath('needs_guardian', true)->assertJsonPath('has_fever', true)->assertJsonPath('age', 10);
    }

    public function test_m8_missed_doses_and_reminders(): void
    {
        $center = $this->makeCenter();
        $nurse = $this->actingAsRole(Role::NURSE, $center->id);
        $p = $this->makePatient($nurse, $center->id);
        $this->postJson('/api/cases/rabies', ['patient_id' => $p->id, 'consultation_date' => now()->subDays(4)->toDateString(),
            'incident_date' => now()->subDays(4)->toDateString(), 'exposure_types' => ['nibble'], 'day0_given' => true])->assertCreated();

        $r = app(ReminderService::class);
        $this->assertSame(1, $r->markMissed());    // Day 3 passed and was not given
        $this->assertSame(1, \DB::table('vaccination_schedules')->where('status', 'missed')->count());
        $this->assertSame(1, $r->queueDueTomorrow(now()->addDays(2)->toDateString()));    // Day 7 is due on day 3 from now -> queued on day 2
        $this->assertSame(2, $r->sendDue() + \DB::table('sms_reminders')->where('status', 'scheduled')->count());
        $this->getJson('/api/vaccinations?view=missed')->assertOk()->assertJsonCount(1, 'data');
    }

    public function test_m10_m11_case_classification(): void
    {
        $c = new CaseClassifier;
        $this->assertNull($c->leptospirosis(['fever' => true, 'common_findings' => ['a']])['classification']);
        $this->assertSame('suspect', $c->leptospirosis(['fever' => true, 'serious_findings' => ['jaundice']])['classification']);
        $this->assertSame('probable', $c->leptospirosis(['fever' => true, 'common_findings' => ['a', 'b'], 'lab_test' => 'rdt', 'lab_result' => 'positive'])['classification']);
        $this->assertSame('confirmed', $c->leptospirosis(['fever' => true, 'common_findings' => ['a', 'b'], 'lab_test' => 'mat', 'lab_result' => 'positive'])['classification']);

        $this->assertNull($c->salmonellosis(['fever' => true, 'fever_days' => 2, 'symptoms' => ['x']])['classification']);
        $this->assertSame('suspect', $c->salmonellosis(['fever' => true, 'fever_days' => 3, 'symptoms' => ['x']])['classification']);
        $this->assertSame('probable', $c->salmonellosis(['fever' => true, 'fever_days' => 5, 'symptoms' => ['x'], 'others_sick_at_home' => true])['classification']);
        $this->assertSame('confirmed', $c->salmonellosis(['fever' => true, 'fever_days' => 5, 'symptoms' => ['x'], 'lab_test' => 'blood_culture', 'lab_result' => 'positive'])['classification']);
    }

    public function test_lepto_case_through_the_api(): void
    {
        $center = $this->makeCenter();
        $nurse = $this->actingAsRole(Role::NURSE, $center->id);
        $p = $this->makePatient($nurse, $center->id);
        $this->postJson('/api/cases/leptospirosis', ['patient_id' => $p->id, 'consultation_date' => now()->toDateString(), 'fever' => true,
            'common_findings' => ['headache', 'muscle pain'], 'serious_findings' => [], 'lab_test' => 'pcr', 'lab_result' => 'positive'])
            ->assertCreated()->assertJsonPath('classification.classification', 'confirmed')
            ->assertJsonPath('case.case_classification', 'confirmed')->assertJsonPath('case.lab_confirmed', true);
    }

    public function test_m3_day_text_is_parsed(): void
    {
        $this->assertSame([0, 3, 7, 28], DoseScheduler::parseDays('0, 3, 7, 28'));
        $this->assertSame([0, 6], DoseScheduler::parseDays('0 to 6'));
    }

    public function test_a1_symptom_checker_matches_the_formulas_document_example(): void
    {
        $this->actingAsRole(Role::NURSE, $this->makeCenter()->id);
        $codes = \DB::table('symptom_translations')->where('locale', 'en')
            ->whereIn('label', ['Fever', 'Jaundice (yellow eyes or skin)', 'Calf muscle pain'])->join('symptoms', 'symptoms.id', '=', 'symptom_id')->pluck('code')->all();
        $this->assertCount(3, $codes);
        $r = $this->postJson('/api/symptom-checker', ['symptoms' => $codes])->assertOk();
        $this->assertSame('LEPTOSPIROSIS', $r->json('results.0.disease_code'));
        $this->assertEqualsWithDelta(0.45, $r->json('results.0.match'), 0.005);    // 2 x 0.29 x 1 / 1.29
        $this->assertSame('severe', $r->json('results.0.severity.level'));         // M9: jaundice
    }
}
