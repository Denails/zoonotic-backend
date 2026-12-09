<?php

namespace Tests\Feature;

use App\Models\Animal;
use App\Models\MedicalCondition;
use App\Models\Role;
use Tests\DatabaseTestCase;

/** M1 to M5 and M3 through the API. */
class RabiesCaseTest extends DatabaseTestCase
{
    private function setUpNurse(): array
    {
        $center = $this->makeCenter();
        $nurse = $this->actingAsRole(Role::NURSE, $center->id);

        return [$center, $nurse];
    }

    public function test_m1_m4_m5_bite_that_broke_the_skin_on_the_hand(): void
    {
        [$center, $nurse] = $this->setUpNurse();
        $p = $this->makePatient($nurse, $center->id, ['weight_kg' => 68]);

        $r = $this->postJson('/api/rabies/assess', ['patient_id' => $p->id, 'exposure_types' => ['bite'], 'skin_broken' => 'yes',
            'wound_sites' => ['hand_l'], 'animal_id' => Animal::where('name', 'Cat')->value('id')])->assertOk();
        $r->assertJsonPath('exposure_category', 'III')->assertJsonPath('regimen', 'pep_id')
            ->assertJsonPath('rig.indicated', true)
            ->assertJsonPath('rig.dose.hrig_iu', 1360)->assertJsonPath('rig.dose.hrig_ml', 9.1)      // 20 x 68 / 150
            ->assertJsonPath('rig.dose.erig_iu', 2720)->assertJsonPath('rig.dose.erig_ml', 13.6)     // 40 x 68 / 200
            ->assertJsonPath('antibiotics.indicated', true)->assertJsonPath('antibiotics.reasons', ['cat bite', 'hand']);
        $this->assertNotEmpty($r->json('disclaimer'));
    }

    public function test_m2_category_ii_on_the_head_or_neck_is_managed_as_iii(): void
    {
        $this->setUpNurse();
        $this->postJson('/api/rabies/assess', ['exposure_types' => ['scratch'], 'bled_spontaneously' => 'no', 'wound_sites' => ['leg_l']])
            ->assertJsonPath('exposure_category', 'II')->assertJsonPath('rig.indicated', false);
        $this->postJson('/api/rabies/assess', ['exposure_types' => ['scratch'], 'bled_spontaneously' => 'no', 'wound_sites' => ['neck']])
            ->assertJsonPath('auto_category', 'III')->assertJsonPath('exposure_category', 'III');
        $this->postJson('/api/rabies/assess', ['exposure_types' => ['lick_intact', 'bat']])->assertJsonPath('exposure_category', 'III');
        $this->postJson('/api/rabies/assess', ['exposure_types' => ['lick_intact']])
            ->assertJsonPath('exposure_category', 'I')->assertJsonPath('needs_treatment', false);
    }

    public function test_m3_case_gets_dated_doses_and_rig_on_day_0(): void
    {
        [$center, $nurse] = $this->setUpNurse();
        $p = $this->makePatient($nurse, $center->id);
        $r = $this->postJson('/api/cases/rabies', ['patient_id' => $p->id, 'consultation_date' => '2026-12-01', 'incident_date' => '2026-11-30',
            'exposure_types' => ['bite'], 'skin_broken' => 'yes', 'wound_sites' => ['leg_r'], 'rig_type' => 'HRIG', 'day0_given' => true])
            ->assertCreated();
        $doses = collect($r->json('case.vaccination_schedules'));
        $this->assertSame([0, 3, 7, 28], $doses->pluck('dose_day')->all());
        $this->assertSame(['2026-12-01', '2026-12-04', '2026-12-08', '2026-12-29'], $doses->pluck('scheduled_date')->all());
        $this->assertSame(['given', 'scheduled', 'scheduled', 'scheduled'], $doses->pluck('status')->all());
        $this->assertTrue($doses->first()['with_rig']);
        $this->assertEquals(1360, $r->json('case.animal_bite_detail.rig_dose_iu'));   // HRIG 20 IU/kg x 68 kg
        $this->assertMatchesRegularExpression('/^C-2026-\d{5}$/', $r->json('case.case_code'));
        $this->assertSame(36, $r->json('case.age_years'));   // M6 at the consultation date
    }

    public function test_immunocompromised_gets_im_and_previously_vaccinated_gets_booster_without_rig(): void
    {
        [$center, $nurse] = $this->setUpNurse();
        $p = $this->makePatient($nurse, $center->id, ['medical_condition_ids' => [MedicalCondition::where('name', 'HIV/AIDS')->value('id')]]);
        $r = $this->postJson('/api/cases/rabies', ['patient_id' => $p->id, 'consultation_date' => '2026-12-01', 'incident_date' => '2026-12-01',
            'exposure_types' => ['nibble']])->assertCreated();
        $this->assertSame('pep_im', $r->json('case.animal_bite_detail.regimen'));
        $this->assertSame([0, 3, 7, 14, 28], collect($r->json('case.vaccination_schedules'))->pluck('dose_day')->all());

        $q = $this->makePatient($nurse, $center->id);
        $r = $this->postJson('/api/cases/rabies', ['patient_id' => $q->id, 'consultation_date' => '2026-12-01', 'incident_date' => '2026-12-01',
            'exposure_types' => ['bite'], 'skin_broken' => 'yes', 'prior_vaccination' => 'pep_complete'])->assertCreated();
        $this->assertSame('booster', $r->json('case.animal_bite_detail.regimen'));
        $this->assertSame([0, 3], collect($r->json('case.vaccination_schedules'))->pluck('dose_day')->all());
        $this->assertSame('not_indicated', $r->json('case.animal_bite_detail.rig_type'));
    }

    public function test_rig_is_refused_when_not_indicated_and_override_needs_a_reason(): void
    {
        [$center, $nurse] = $this->setUpNurse();
        $p = $this->makePatient($nurse, $center->id);
        $base = ['patient_id' => $p->id, 'consultation_date' => '2026-12-01', 'incident_date' => '2026-12-01'];
        $this->postJson('/api/cases/rabies', $base + ['exposure_types' => ['nibble'], 'rig_type' => 'ERIG'])
            ->assertStatus(422)->assertJsonValidationErrors('rig_type');
        $this->postJson('/api/cases/rabies', $base + ['exposure_types' => ['nibble'], 'override_category' => 'III'])
            ->assertStatus(422)->assertJsonValidationErrors('override_reason');
        $this->postJson('/api/cases/rabies', $base + ['exposure_types' => ['nibble'], 'override_category' => 'III', 'override_reason' => 'Animal died'])
            ->assertCreated()->assertJsonPath('case.animal_bite_detail.auto_category', 'II')
            ->assertJsonPath('case.animal_bite_detail.exposure_category', 'III');
    }

    public function test_submit_then_co_admin_verifies(): void
    {
        [$center, $nurse] = $this->setUpNurse();
        $p = $this->makePatient($nurse, $center->id);
        $id = $this->postJson('/api/cases/rabies', ['patient_id' => $p->id, 'consultation_date' => '2026-12-01', 'incident_date' => '2026-12-01',
            'exposure_types' => ['nibble']])->json('case.id');
        $this->postJson("/api/cases/$id/verify")->assertForbidden();   // nurse cannot verify
        $this->postJson("/api/cases/$id/submit")->assertOk()->assertJsonPath('status', 'submitted');

        $this->actingAsRole(Role::CO_ADMIN, $center->id);
        $this->postJson("/api/cases/$id/return", ['return_reason' => 'Add the animal'])->assertOk()->assertJsonPath('status', 'returned');
        $this->postJson("/api/cases/$id/verify")->assertStatus(422);
    }
}
