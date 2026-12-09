<?php

namespace App\Services\Cases;

use App\Models\Animal;
use App\Models\AnimalBiteDetail;
use App\Models\BodyRegion;
use App\Models\CaseReport;
use App\Models\Disease;
use App\Models\DiseaseFormField;
use App\Models\DiseaseVaccine;
use App\Models\ExposureType;
use App\Models\Patient;
use App\Models\User;
use App\Models\VaccinationSchedule;
use App\Services\CodeGenerator;
use App\Services\Medical\CaseClassifier;
use App\Services\Medical\DoseScheduler;
use App\Services\Medical\PatientRules;
use App\Services\Medical\RabiesAssessment;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Creates case reports with their disease details, the computed values
 * (category, classification, age) and the dose schedule.
 */
class CaseService
{
    public function __construct(
        private RabiesAssessment $rabies,
        private DoseScheduler $scheduler,
        private CaseClassifier $classifier,
    ) {}

    /** Animal bite / rabies exposure case (M1 to M5, M3 schedule). */
    public function createRabies(User $by, int $centerId, Patient $patient, array $d): array
    {
        $animal = isset($d['animal_id']) ? Animal::find($d['animal_id']) : null;
        $assess = $this->rabies->assess($d + [
            'animal' => $animal?->name,
            'weight_kg' => $patient->weight_kg,
            'immunocompromised' => PatientService::isImmunocompromised($patient->id),
        ]);
        if ($assess['exposure_category'] === null) {
            throw ValidationException::withMessages(['exposure_types' => 'Tick at least one way the patient was exposed.']);
        }
        if ($assess['category_overridden'] && empty($d['override_reason'])) {
            throw ValidationException::withMessages(['override_reason' => 'Give the reason for changing the category.']);
        }
        $regimen = $d['regimen'] ?? $assess['regimen'];
        $rigType = $d['rig_type'] ?? ($assess['rig']['indicated'] ? 'not_available' : 'not_indicated');
        if (in_array($rigType, ['HRIG', 'ERIG'], true) && ! $assess['rig']['indicated']) {
            throw ValidationException::withMessages(['rig_type' => 'RIG is only for Category III exposures that are not a booster.']);
        }
        if ($rigType === 'ERIG' && ($d['erig_skin_test'] ?? null) === 'positive') {
            throw ValidationException::withMessages(['rig_type' => 'The ERIG skin test is positive. Use HRIG instead.']);
        }
        $day0 = $d['day0_date'] ?? $d['consultation_date'] ?? now()->toDateString();

        $case = DB::transaction(function () use ($by, $centerId, $patient, $d, $assess, $regimen, $rigType, $day0, $animal) {
            $case = $this->baseCase($by, $centerId, $patient, Disease::ANIMAL_BITE, $d + [
                'icd10_code' => $d['icd10_code'] ?? $this->biteIcd($animal?->name),
                'case_classification' => 'suspect',
            ]);
            $dose = $assess['rig']['dose'] ?? null;
            AnimalBiteDetail::create([
                'case_report_id' => $case->id,
                'incident_date' => $d['incident_date'],
                'incident_time' => $d['incident_time'] ?? null,
                'incident_barangay_id' => $d['incident_barangay_id'] ?? $patient->barangay_id,
                'incident_purok_id' => $d['incident_purok_id'] ?? null,
                'incident_place' => $d['incident_place'] ?? null,
                'incident_description' => $d['incident_description'] ?? null,
                'provoked' => $d['provoked'] ?? 'unknown',
                'skin_broken' => $d['skin_broken'] ?? null,
                'bled_spontaneously' => $d['bled_spontaneously'] ?? null,
                'multiple_wounds' => (bool) ($d['multiple_wounds'] ?? false),
                'wound_washed' => $d['wound_washed'] ?? null,
                'auto_category' => $assess['auto_category'],
                'exposure_category' => $assess['exposure_category'],
                'category_overridden' => $assess['category_overridden'],
                'override_reason' => $assess['category_overridden'] ? $d['override_reason'] : null,
                'needs_treatment' => $assess['needs_treatment'],
                'category_confirmed_by' => $by->id,
                'category_confirmed_at' => now(),
                'animal_id' => $animal?->id,
                'animal_other' => $d['animal_other'] ?? null,
                'animal_ownership' => $d['animal_ownership'] ?? 'unknown',
                'animal_vaccinated_12m' => $d['animal_vaccinated_12m'] ?? 'unknown',
                'animal_observable_14d' => $d['animal_observable_14d'] ?? 'unknown',
                'animal_behaving_normally' => $d['animal_behaving_normally'] ?? 'unknown',
                'animal_status' => $d['animal_status'] ?? 'unknown',
                'prior_vaccination' => $d['prior_vaccination'] ?? 'none',
                'prior_vaccination_date' => $d['prior_vaccination_date'] ?? null,
                'drug_allergy' => $d['drug_allergy'] ?? null,
                'regimen' => $regimen,
                'vaccine_brand' => $d['vaccine_brand'] ?? null,
                'vaccine_route' => $regimen === 'pep_im' ? 'IM' : ($regimen === 'pep_id' || $regimen === 'booster' ? ($d['vaccine_route'] ?? 'ID') : null),
                'rig_type' => $rigType,
                'rig_dose_iu' => $rigType === 'HRIG' ? ($dose['hrig_iu'] ?? null) : ($rigType === 'ERIG' ? ($dose['erig_iu'] ?? null) : null),
                'erig_skin_test' => $d['erig_skin_test'] ?? null,
                'tetanus_given' => $d['tetanus_given'] ?? null,
                'antibiotics_given' => (bool) ($d['antibiotics_given'] ?? false),
                'antibiotics_reason' => $d['antibiotics_reason'] ?? ($assess['antibiotics']['message'] ?? null),
            ]);
            $types = ExposureType::whereIn('code', array_keys($assess['derived_categories']))->pluck('id', 'code');
            foreach ($assess['derived_categories'] as $code => $cat) {
                DB::table('animal_bite_exposures')->insert(['case_report_id' => $case->id, 'exposure_type_id' => $types[$code], 'derived_category' => $cat]);
            }
            foreach (BodyRegion::whereIn('code', $d['wound_sites'] ?? [])->pluck('id') as $regionId) {
                DB::table('animal_bite_wound_sites')->insert(['case_report_id' => $case->id, 'body_region_id' => $regionId]);
            }

            $vaccine = DiseaseVaccine::where('disease_id', Disease::idFor(Disease::RABIES))
                ->where('name', $d['vaccine_name'] ?? 'PVRV')->first();
            $rigGiven = in_array($rigType, ['HRIG', 'ERIG'], true);
            foreach ($this->scheduler->forRegimen($regimen, $day0) as $dose) {
                $this->addDose($case, $patient, $centerId, $dose, $vaccine, $regimen === 'pep_im' ? 'IM' : 'ID', $d, $by,
                    withRig: $rigGiven && $dose['dose_day'] === 0);
            }

            return $case;
        });

        return ['case' => $this->load($case), 'assessment' => $assess];
    }

    /** Leptospirosis case (M10). */
    public function createLeptospirosis(User $by, int $centerId, Patient $patient, array $d): array
    {
        $class = $this->classifier->leptospirosis($d);

        $case = DB::transaction(function () use ($by, $centerId, $patient, $d, $class) {
            $case = $this->baseCase($by, $centerId, $patient, Disease::LEPTOSPIROSIS, $d + [
                'icd10_code' => 'A27',
                'case_classification' => $class['classification'] ?? 'suspect',
                'lab_confirmed' => $class['classification'] === 'confirmed',
            ]);
            $case->leptospirosisDetail()->create([
                'exposure_barangay_id' => $d['exposure_barangay_id'] ?? null,
                'exposure_purok_id' => $d['exposure_purok_id'] ?? null,
                'next_visit_date' => $d['next_visit_date'] ?? null,
                'flood_exposure' => $d['flood_exposure'] ?? null,
                'animal_contact' => $d['animal_contact'] ?? null,
                'occupation_risk' => $d['occupation_risk'] ?? null,
                'lab_test' => $d['lab_test'] ?? null,
                'lab_result' => $d['lab_result'] ?? null,
            ]);
            $this->treatmentSchedule($case, $patient, $centerId, $d, $by);

            return $case;
        });

        return ['case' => $this->load($case), 'classification' => $class];
    }

    /** Salmonellosis case (M11). */
    public function createSalmonellosis(User $by, int $centerId, Patient $patient, array $d): array
    {
        $class = $this->classifier->salmonellosis($d);

        $case = DB::transaction(function () use ($by, $centerId, $patient, $d, $class) {
            $case = $this->baseCase($by, $centerId, $patient, Disease::SALMONELLOSIS, $d + [
                'icd10_code' => $d['icd10_code'] ?? 'A02',
                'case_classification' => $class['classification'] ?? 'suspect',
                'lab_confirmed' => $class['classification'] === 'confirmed',
            ]);
            $case->salmonellosisDetail()->create([
                'suspected_food_source' => $d['suspected_food_source'] ?? null,
                'water_source' => $d['water_source'] ?? null,
                'part_of_cluster' => $d['others_sick_at_home'] ?? null,
                'next_visit_date' => $d['next_visit_date'] ?? null,
                'lab_test' => in_array($d['lab_test'] ?? null, ['stool_culture', 'blood_culture', 'none'], true) ? $d['lab_test'] : null,
                'lab_result' => $d['lab_result'] ?? null,
            ]);
            $this->treatmentSchedule($case, $patient, $centerId, $d, $by);

            return $case;
        });

        return ['case' => $this->load($case), 'classification' => $class];
    }

    /** A disease the CHO added: answers go to case_field_values. */
    public function createCustom(User $by, int $centerId, Patient $patient, Disease $disease, array $d): array
    {
        $fields = DiseaseFormField::where('disease_id', $disease->id)->where('is_active', true)->get();
        $answers = $d['answers'] ?? [];
        $missing = $fields->where('is_required', true)->filter(fn ($f) => blank($answers[$f->id] ?? null));
        if ($missing->isNotEmpty()) {
            throw ValidationException::withMessages(['answers' => 'Answer the required questions: '.$missing->pluck('label')->join(', ').'.']);
        }

        $case = DB::transaction(function () use ($by, $centerId, $patient, $disease, $d, $fields, $answers) {
            $case = $this->baseCase($by, $centerId, $patient, $disease->code, $d + [
                'case_classification' => $d['case_classification'] ?? 'suspect',
            ]);
            foreach ($fields as $f) {
                if (array_key_exists($f->id, $answers)) {
                    $v = $answers[$f->id];
                    DB::table('case_field_values')->insert(['case_report_id' => $case->id, 'field_id' => $f->id,
                        'value_text' => is_array($v) ? json_encode($v) : (string) $v]);
                }
            }
            $this->treatmentSchedule($case, $patient, $centerId, $d, $by);

            return $case;
        });

        return ['case' => $this->load($case)];
    }

    // ---------------------------------------------------------------

    private function baseCase(User $by, int $centerId, Patient $patient, string $diseaseCode, array $d): CaseReport
    {
        $consult = $d['consultation_date'] ?? now()->toDateString();

        return CaseReport::create([
            'case_code' => CodeGenerator::caseCode((int) substr($consult, 0, 4)),
            'patient_id' => $patient->id,
            'disease_id' => Disease::idFor($diseaseCode),
            'center_id' => $centerId,
            'barangay_id' => $patient->barangay_id,
            'icd10_code' => $d['icd10_code'] ?? null,
            'sex' => $patient->sex,
            'age_years' => min(120, PatientRules::age($patient->birthdate, $consult)),
            'onset_date' => $d['onset_date'] ?? null,
            'consultation_date' => $consult,
            'case_classification' => $d['case_classification'],
            'lab_confirmed' => (bool) ($d['lab_confirmed'] ?? false),
            'outcome' => $d['outcome'] ?? 'unknown',
            'status' => ($d['submit'] ?? false) ? 'submitted' : 'draft',
            'submitted_at' => ($d['submit'] ?? false) ? now() : null,
            'reported_by' => $by->id,
        ]);
    }

    /** Optional dated schedule from one of the disease's vaccines or medicines. */
    private function treatmentSchedule(CaseReport $case, Patient $patient, int $centerId, array $d, User $by): void
    {
        if (empty($d['disease_vaccine_id'])) {
            return;
        }
        $vaccine = DiseaseVaccine::where('disease_id', $case->disease_id)->findOrFail($d['disease_vaccine_id']);
        $days = DoseScheduler::parseDays($vaccine->schedule_days) ?: [0];
        foreach ($this->scheduler->fromDays($days, $d['day0_date'] ?? $case->consultation_date) as $dose) {
            $route = str_contains(strtolower((string) $vaccine->route_dose), 'mouth') ? 'oral' : 'other';
            $this->addDose($case, $patient, $centerId, $dose, $vaccine, $route, $d, $by);
        }
    }

    private function addDose(CaseReport $case, Patient $patient, int $centerId, array $dose, ?DiseaseVaccine $vaccine,
        string $route, array $d, User $by, bool $withRig = false): void
    {
        $givenToday = $dose['dose_day'] === 0 && ! empty($d['day0_given']);
        VaccinationSchedule::create([
            'case_report_id' => $case->id,
            'patient_id' => $patient->id,
            'center_id' => $centerId,
            'disease_vaccine_id' => $vaccine?->id,
            'vaccine_name' => $vaccine?->name,
            'dose_day' => $dose['dose_day'],
            'dose_number' => $dose['dose_number'],
            'scheduled_date' => $dose['scheduled_date'],
            'status' => $givenToday ? 'given' : 'scheduled',
            'given_date' => $givenToday ? $dose['scheduled_date'] : null,
            'route' => $route,
            'vaccine_brand' => $d['vaccine_brand'] ?? null,
            'lot_number' => $givenToday ? ($d['lot_number'] ?? null) : null,
            'with_rig' => $withRig,
            'given_by' => $givenToday ? $by->id : null,
        ]);
    }

    /** ICD-10 for the bite by animal (disease_icd_codes of ANIMAL_BITE). */
    private function biteIcd(?string $animal): string
    {
        return match (strtolower((string) $animal)) {
            'dog' => 'W54',
            'rat', 'mouse' => 'W53',
            '' => 'T14.1',
            default => 'W55',
        };
    }

    public function load(CaseReport $case): CaseReport
    {
        return $case->refresh()->load(['disease:id,code,name', 'animalBiteDetail', 'leptospirosisDetail', 'salmonellosisDetail',
            'vaccinationSchedules' => fn ($q) => $q->orderBy('dose_day'), 'caseFieldValues']);
    }
}
