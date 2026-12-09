<?php

namespace App\Http\Controllers\Api\Center;

use App\Http\Controllers\Controller;
use App\Models\Animal;
use App\Models\CaseReport;
use App\Models\Disease;
use App\Models\Patient;
use App\Services\Cases\CaseService;
use App\Services\Cases\PatientService;
use App\Services\Medical\RabiesAssessment;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Case reports: rabies exposure, leptospirosis, salmonellosis and diseases
 * the CHO added. The computed values (category, RIG dose, classification,
 * schedule) come from the medical services and are returned with the case.
 */
class CaseController extends Controller
{
    public function __construct(private CaseService $cases) {}

    public function index(Request $request)
    {
        // CHO / CESU sees the patient code only, never the name (RA 10173)
        $patient = $request->user()->isAdmin() ? 'patient:id,patient_code,sex,barangay_id' : 'patient:id,patient_code,first_name,last_name';
        $q = CaseReport::with(['disease:id,code,name', $patient, 'center:id,name']);
        $this->scopeToCenter($q, $request->user());

        return $q->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))
            ->when($request->query('disease'), fn ($q, $c) => $q->whereHas('disease', fn ($w) => $w->where('code', $c)))
            ->latest('id')->paginate(50);
    }

    public function show(Request $request, CaseReport $case)
    {
        $this->authorizeCenter($request->user(), $case->center_id);
        $case = $this->cases->load($case);
        $extra = [];
        if ($case->animalBiteDetail) {
            $extra['exposures'] = \DB::table('animal_bite_exposures as e')->join('exposure_types as t', 't.id', '=', 'e.exposure_type_id')
                ->where('e.case_report_id', $case->id)->get(['t.code', 't.label', 'e.derived_category']);
            $extra['wound_sites'] = \DB::table('animal_bite_wound_sites as w')->join('body_regions as r', 'r.id', '=', 'w.body_region_id')
                ->where('w.case_report_id', $case->id)->get(['r.code', 'r.label', 'r.zone']);
        }

        $patient = match (true) {
            ! $case->patient => null,
            $request->user()->isAdmin() => PatientService::deidentified($case->patient),
            default => PatientService::present($case->patient),
        };

        return array_merge($case->toArray(), $extra, ['patient' => $patient]);
    }

    /** Live preview while the nurse fills the form (M1, M2, M4, M5): nothing is saved. */
    public function assessRabies(Request $request, RabiesAssessment $rabies)
    {
        $data = $request->validate($this->rabiesRules(preview: true));
        $patient = isset($data['patient_id']) ? Patient::find($data['patient_id']) : null;
        if ($patient) {
            $this->authorizeCenter($request->user(), $patient->registered_center_id);
        }

        return $rabies->assess($data + [
            'animal' => isset($data['animal_id']) ? Animal::whereKey($data['animal_id'])->value('name') : null,
            'weight_kg' => $patient?->weight_kg,
            'immunocompromised' => $patient ? PatientService::isImmunocompromised($patient->id) : false,
        ]) + ['disclaimer' => self::DISCLAIMER];
    }

    public function storeRabies(Request $request)
    {
        $data = $request->validate($this->rabiesRules());

        return $this->created($request, $data, fn ($u, $c, $p, $d) => $this->cases->createRabies($u, $c, $p, $d));
    }

    public function storeLeptospirosis(Request $request)
    {
        $data = $request->validate($this->commonRules() + [
            'fever' => ['required', 'boolean'],
            'common_findings' => ['present', 'array'], 'common_findings.*' => ['string', 'max:100'],
            'serious_findings' => ['present', 'array'], 'serious_findings.*' => ['string', 'max:100'],
            'linked_to_case' => ['boolean'],
            'exposure_barangay_id' => ['nullable', 'integer', 'exists:barangays,id'],
            'exposure_purok_id' => ['nullable', 'integer', 'exists:puroks,id'],
            'flood_exposure' => ['nullable', 'boolean'],
            'animal_contact' => ['nullable', Rule::in(['rat', 'livestock', 'dog', 'none', 'unknown'])],
            'occupation_risk' => ['nullable', Rule::in(['farmer', 'fisher', 'sanitation', 'other', 'none'])],
            'lab_test' => ['nullable', Rule::in(['mat', 'pcr', 'rdt', 'none'])],
            'lab_result' => ['nullable', Rule::in(['positive', 'negative', 'pending'])],
        ]);

        return $this->created($request, $data, fn ($u, $c, $p, $d) => $this->cases->createLeptospirosis($u, $c, $p, $d));
    }

    public function storeSalmonellosis(Request $request)
    {
        $data = $request->validate($this->commonRules() + [
            'fever' => ['required', 'boolean'],
            'fever_days' => ['nullable', 'integer', 'min:0', 'max:60'],
            'symptoms' => ['present', 'array'], 'symptoms.*' => ['string', 'max:100'],
            'others_sick_at_home' => ['nullable', 'boolean'],
            'rapid_test_positive' => ['nullable', 'boolean'],
            'suspected_food_source' => ['nullable', 'string', 'max:150'],
            'water_source' => ['nullable', Rule::in(['piped', 'deep_well', 'shallow_well', 'refilling_station', 'other'])],
            'lab_test' => ['nullable', Rule::in(['stool_culture', 'blood_culture', 'none'])],
            'lab_result' => ['nullable', Rule::in(['positive', 'negative', 'pending'])],
        ]);

        return $this->created($request, $data, fn ($u, $c, $p, $d) => $this->cases->createSalmonellosis($u, $c, $p, $d));
    }

    public function storeCustom(Request $request, Disease $disease)
    {
        abort_unless($disease->is_custom && $disease->is_active, 404);
        $data = $request->validate($this->commonRules() + [
            'answers' => ['sometimes', 'array'],
            'case_classification' => ['sometimes', Rule::in(['suspect', 'probable', 'confirmed'])],
        ]);

        return $this->created($request, $data, fn ($u, $c, $p, $d) => $this->cases->createCustom($u, $c, $p, $disease, $d));
    }

    public function submit(Request $request, CaseReport $case)
    {
        $this->authorizeCenter($request->user(), $case->center_id);
        if (! in_array($case->status, ['draft', 'returned'], true)) {
            throw ValidationException::withMessages(['case' => "A {$case->status} case cannot be submitted."]);
        }
        $case->update(['status' => 'submitted', 'submitted_at' => now(), 'return_reason' => null]);

        return $case;
    }

    /** Co-Admin of the center or the CHO / CESU verifies a submitted case. */
    public function verify(Request $request, CaseReport $case)
    {
        $this->authorizeCenter($request->user(), $case->center_id);
        $data = $request->validate([
            'case_classification' => ['sometimes', Rule::in(['suspect', 'probable', 'confirmed'])],
            'outcome' => ['sometimes', Rule::in(['alive', 'died', 'unknown'])],
        ]);
        $this->assertSubmitted($case);
        $case->update($data + ['status' => 'verified', 'verified_by' => $request->user()->id, 'verified_at' => now()]);

        return $case;
    }

    public function returnCase(Request $request, CaseReport $case)
    {
        $this->authorizeCenter($request->user(), $case->center_id);
        $data = $request->validate(['return_reason' => ['required', 'string', 'max:500']]);
        $this->assertSubmitted($case);
        $case->update($data + ['status' => 'returned']);

        return $case;
    }

    // ---------------------------------------------------------------

    private function created(Request $request, array $data, callable $make)
    {
        $patient = Patient::findOrFail($data['patient_id']);
        $this->authorizeCenter($request->user(), $patient->registered_center_id);
        $result = $make($request->user(), $patient->registered_center_id, $patient, $data);

        return response()->json($result + ['disclaimer' => self::DISCLAIMER], 201);
    }

    private function assertSubmitted(CaseReport $case): void
    {
        if ($case->status !== 'submitted') {
            throw ValidationException::withMessages(['case' => 'Only a submitted case can be verified or returned.']);
        }
    }

    private function commonRules(): array
    {
        return [
            'patient_id' => ['required', 'integer', 'exists:patients,id'],
            'consultation_date' => ['required', 'date', 'before_or_equal:today'],
            'onset_date' => ['nullable', 'date', 'before_or_equal:consultation_date'],
            'outcome' => ['sometimes', Rule::in(['alive', 'died', 'unknown'])],
            'next_visit_date' => ['nullable', 'date', 'after_or_equal:consultation_date'],
            'disease_vaccine_id' => ['nullable', 'integer', 'exists:disease_vaccines,id'],
            'day0_date' => ['nullable', 'date'],
            'day0_given' => ['boolean'],
            'submit' => ['boolean'],
        ];
    }

    private function rabiesRules(bool $preview = false): array
    {
        $rules = [
            'exposure_types' => ['required', 'array', 'min:1'],
            'exposure_types.*' => ['string', Rule::exists('exposure_types', 'code')],
            'skin_broken' => ['nullable', Rule::in(['yes', 'no'])],
            'bled_spontaneously' => ['nullable', Rule::in(['yes', 'no'])],
            'wound_sites' => ['sometimes', 'array'],
            'wound_sites.*' => ['string', Rule::exists('body_regions', 'code')],
            'multiple_wounds' => ['boolean'],
            'override_category' => ['nullable', Rule::in(['I', 'II', 'III'])],
            'override_reason' => ['nullable', 'string', 'max:500'],
            'animal_id' => ['nullable', 'integer', 'exists:animals,id'],
            'prior_vaccination' => ['sometimes', Rule::in(['none', 'prep_complete', 'pep_complete', 'incomplete'])],
            'animal_vaccinated_12m' => ['sometimes', Rule::in(['yes', 'no', 'unknown'])],
            'animal_observable_14d' => ['sometimes', Rule::in(['yes', 'no', 'unknown'])],
            'animal_behaving_normally' => ['sometimes', Rule::in(['yes', 'no', 'unknown'])],
            'animal_status' => ['sometimes', Rule::in(['alive', 'died', 'killed', 'lost', 'unknown'])],
        ];
        if ($preview) {
            return $rules + ['patient_id' => ['nullable', 'integer', 'exists:patients,id']];
        }

        return $this->commonRules() + $rules + [
            'incident_date' => ['required', 'date', 'before_or_equal:consultation_date'],
            'incident_time' => ['nullable', 'date_format:H:i'],
            'incident_barangay_id' => ['nullable', 'integer', 'exists:barangays,id'],
            'incident_purok_id' => ['nullable', 'integer', 'exists:puroks,id'],
            'incident_place' => ['nullable', 'string', 'max:255'],
            'incident_description' => ['nullable', 'string', 'max:2000'],
            'provoked' => ['sometimes', Rule::in(['provoked', 'unprovoked', 'unknown'])],
            'wound_washed' => ['nullable', 'boolean'],
            'animal_other' => ['nullable', 'string', 'max:100'],
            'animal_ownership' => ['sometimes', Rule::in(['owned', 'neighbor', 'stray', 'wild', 'unknown'])],
            'prior_vaccination_date' => ['nullable', 'date'],
            'drug_allergy' => ['nullable', 'string', 'max:255'],
            'regimen' => ['nullable', Rule::in(['pep_id', 'pep_im', 'booster', 'observe_only', 'none'])],
            'vaccine_name' => ['nullable', Rule::in(['PVRV', 'PCECV'])],
            'vaccine_brand' => ['nullable', 'string', 'max:100'],
            'vaccine_route' => ['nullable', Rule::in(['ID', 'IM'])],
            'lot_number' => ['nullable', 'string', 'max:50'],
            'rig_type' => ['nullable', Rule::in(['none', 'HRIG', 'ERIG', 'not_indicated', 'not_available'])],
            'erig_skin_test' => ['nullable', Rule::in(['negative', 'positive', 'not_done'])],
            'tetanus_given' => ['nullable', Rule::in(['tt', 'td', 'tig', 'none', 'up_to_date'])],
            'antibiotics_given' => ['boolean'],
            'antibiotics_reason' => ['nullable', 'string', 'max:255'],
            'icd10_code' => ['nullable', 'string', 'max:10'],
        ];
    }
}
