<?php

namespace App\Services\Medical;

use App\Models\BodyRegion;
use App\Models\ExposureType;
use Illuminate\Support\Collection;

/**
 * Rabies exposure assessment (DOH Animal Bite and Rabies Management).
 *
 *  M1  category = the highest category among the exposure types ticked
 *  M2  Category II on the head or neck is managed as Category III
 *  --  regimen: Category I wash only; booster if previously immunized
 *      (complete PrEP or PEP); otherwise PEP, IM when immunocompromised
 *  M4  RIG (Category III, not for a booster): HRIG 20 IU/kg (150 IU/ml),
 *      ERIG 40 IU/kg (200 IU/ml, skin test first)
 *  M5  antibiotics for Category III with a cat bite, a hand, face or
 *      genital wound, or multiple wounds
 *
 * Input keys (all optional except exposure_types):
 *   exposure_types   list of exposure_types.code, e.g. ['bite']
 *   skin_broken      'yes' | 'no'  (asked for bites)
 *   bled_spontaneously 'yes' | 'no' (asked for scratches)
 *   wound_sites      list of body_regions.code, e.g. ['hand_l']
 *   override_category 'I' | 'II' | 'III' and override_reason (nurse's change)
 *   animal           animal name, e.g. 'Cat'
 *   multiple_wounds  bool
 *   prior_vaccination 'none' | 'prep_complete' | 'pep_complete' | 'incomplete'
 *   immunocompromised bool (from the patient's medical conditions)
 *   weight_kg        number (from the patient record)
 *   animal_vaccinated_12m, animal_observable_14d, animal_behaving_normally ('yes'|'no'|'unknown'),
 *   animal_status    'alive' | ...
 */
class RabiesAssessment
{
    public const RANK = ['I' => 1, 'II' => 2, 'III' => 3];

    public const HRIG_IU_PER_KG = 20;

    public const ERIG_IU_PER_KG = 40;

    public const HRIG_IU_PER_ML = 150;

    public const ERIG_IU_PER_ML = 200;

    public function assess(array $in): array
    {
        $types = ExposureType::whereIn('code', $in['exposure_types'] ?? [])->where('is_active', true)->get()->keyBy('code');
        $regions = BodyRegion::whereIn('code', $in['wound_sites'] ?? [])->get();

        $best = null;
        $reasons = [];
        $derived = [];
        foreach ($in['exposure_types'] ?? [] as $code) {
            $type = $types->get($code);
            if (! $type) {
                continue;
            }
            [$cat, $why] = $this->categoryOf($type, $in);
            $derived[$code] = $cat;
            $reasons[] = "Category $cat: $why";
            if ($best === null || self::RANK[$cat] > self::RANK[$best]) {
                $best = $cat;
            }
        }

        if ($best === 'II' && $this->inZone($regions, 'head')) {
            $best = 'III';
            $reasons[] = 'Category II on the head or neck is managed as Category III';
        }

        $auto = $best;
        $final = $best;
        $overridden = false;
        if (! empty($in['override_category']) && $in['override_category'] !== $auto) {
            $final = $in['override_category'];
            $overridden = true;
            $reasons[] = 'Changed by the nurse to Category '.$final.(empty($in['override_reason']) ? '' : ': '.$in['override_reason']);
        }

        return [
            'auto_category' => $auto,
            'exposure_category' => $final,
            'category_overridden' => $overridden,
            'derived_categories' => $derived,
            'reasons' => $reasons,
        ] + $this->plan($final, $in, $regions);
    }

    /** M1 for one exposure type. Bite and scratch depend on an answer. */
    public function categoryOf(ExposureType $type, array $in): array
    {
        return match ($type->code) {
            'bite' => ($in['skin_broken'] ?? null) === 'no'
                ? ['II', 'bite that did not break the skin (like a nibble)']
                : ['III', 'bite that broke the skin (transdermal)'],
            'scratch' => ($in['bled_spontaneously'] ?? null) === 'yes'
                ? ['III', 'scratch that bled on its own']
                : ['II', 'minor scratch without bleeding'],
            default => [$type->base_category ?? 'III', mb_strtolower($type->label)],
        };
    }

    /** What the treatment can be for this category. */
    public function plan(?string $cat, array $in, Collection $regions): array
    {
        $plan = [
            'needs_treatment' => $cat !== null && $cat !== 'I',
            'regimen' => 'none',
            'regimen_options' => [],
            'vaccine_routes' => ['ID', 'IM'],
            'rig' => ['indicated' => false, 'options' => ['not_indicated']],
            'antibiotics' => ['indicated' => false, 'reasons' => []],
            'notes' => [],
        ];
        if ($cat === null) {
            $plan['notes'][] = 'Answer the exposure questions to get the category.';

            return $plan;
        }
        $plan['notes'][] = 'Wash the wound with soap and water for 10 to 15 minutes, then apply povidone-iodine or alcohol. Do not suture right away.';

        if ($cat === 'I') {
            $plan['regimen'] = 'none';
            $plan['regimen_options'] = ['none'];
            $plan['notes'][] = 'Category I: no vaccine or RIG needed. PrEP may be given to high-risk persons.';

            return $plan;
        }

        $booster = in_array($in['prior_vaccination'] ?? 'none', ['prep_complete', 'pep_complete'], true);
        $immuno = (bool) ($in['immunocompromised'] ?? false);

        if ($booster) {
            $plan['regimen'] = 'booster';
            $plan['regimen_options'] = ['booster'];
            $plan['notes'][] = 'Previously immunized: booster on Day 0 and Day 3 only, no RIG.';
        } else {
            $plan['regimen'] = $immuno ? 'pep_im' : 'pep_id';
            $plan['regimen_options'] = $immuno ? ['pep_im', 'pep_id'] : ['pep_id', 'pep_im'];
            if ($cat === 'III') {
                $plan['rig'] = ['indicated' => true, 'options' => ['HRIG', 'ERIG', 'not_available']] + $this->rigDose($in['weight_kg'] ?? null);
                $plan['notes'][] = 'Category III: start the vaccine and give RIG on Day 0. If RIG is not available today it can still be given up to Day 7.';
            } else {
                $plan['notes'][] = 'Category II: start the vaccine now. RIG is not indicated.';
            }
            $plan['notes'][] = 'Day 28 may be omitted if the animal is alive and healthy after 14 days of observation.';
        }
        if ($immuno) {
            $plan['vaccine_routes'] = ['IM', 'ID'];
            $plan['notes'][] = 'Immunocompromised or on chloroquine or steroids: use the standard IM regimen.';
        }

        if ($cat === 'III') {
            $why = [];
            if (strcasecmp((string) ($in['animal'] ?? ''), 'Cat') === 0 && in_array('bite', $in['exposure_types'] ?? [], true)) {
                $why[] = 'cat bite';
            }
            foreach (['hand' => 'hand', 'face' => 'face', 'genital' => 'genital area'] as $zone => $label) {
                if ($this->inZone($regions, $zone)) {
                    $why[] = $label;
                }
            }
            if (! empty($in['multiple_wounds'])) {
                $why[] = 'multiple wounds';
            }
            if ($why) {
                $plan['antibiotics'] = ['indicated' => true, 'reasons' => $why,
                    'message' => 'Antibiotics are indicated: Category III '.implode(', ', $why).'.'];
            }
        }

        if ($cat === 'II' && in_array(ucfirst(strtolower((string) ($in['animal'] ?? ''))), ['Dog', 'Cat'], true)
            && ($in['animal_vaccinated_12m'] ?? null) === 'yes' && ($in['animal_observable_14d'] ?? null) === 'yes'
            && ($in['animal_status'] ?? null) === 'alive' && ($in['animal_behaving_normally'] ?? null) === 'yes') {
            $plan['notes'][] = 'Vaccinated, healthy dog or cat that can be watched for 14 days: PEP may be delayed. Start right away if the animal gets sick or dies.';
        }
        $plan['notes'][] = 'Animal bites are tetanus-prone. Check the tetanus history.';

        return $plan;
    }

    /** M4. Without a weight the dose cannot be computed. */
    public function rigDose(mixed $weightKg): array
    {
        $w = is_numeric($weightKg) ? (float) $weightKg : 0.0;
        if ($w <= 0) {
            return ['dose' => null, 'message' => "Add the patient's weight in the patient record to compute the RIG dose."];
        }
        $hrig = self::HRIG_IU_PER_KG * $w;
        $erig = self::ERIG_IU_PER_KG * $w;

        return ['dose' => [
            'weight_kg' => $w,
            'hrig_iu' => round($hrig), 'hrig_ml' => round($hrig / self::HRIG_IU_PER_ML, 1),
            'erig_iu' => round($erig), 'erig_ml' => round($erig / self::ERIG_IU_PER_ML, 1),
            'erig_skin_test_first' => true,
        ]];
    }

    private function inZone(Collection $regions, string $zone): bool
    {
        return $regions->contains(fn ($r) => in_array($zone, explode(',', (string) $r->zone), true));
    }
}
