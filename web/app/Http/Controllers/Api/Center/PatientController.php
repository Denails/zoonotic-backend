<?php

namespace App\Http\Controllers\Api\Center;

use App\Http\Controllers\Controller;
use App\Models\Patient;
use App\Models\Role;
use App\Models\User;
use App\Services\Cases\PatientService;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Patients of a center (nurse and Co-Admin). Staff see only their own center's patients. */
class PatientController extends Controller
{
    public function __construct(private PatientService $patients) {}

    public function index(Request $request)
    {
        $q = Patient::query()->with('barangay:id,name');
        $this->scopeToCenter($q, $request->user(), 'registered_center_id');
        if ($s = $request->query('q')) {
            $q->where(fn ($w) => $w->where('patient_code', 'like', "%$s%")->orWhere('last_name', 'like', "%$s%")->orWhere('first_name', 'like', "%$s%"));
        }

        return $q->orderBy('last_name')->paginate(50)->through(fn ($p) => PatientService::present($p));
    }

    public function show(Request $request, Patient $patient)
    {
        $this->authorizeCenter($request->user(), $patient->registered_center_id);
        $patient->load(['barangay:id,name', 'purok:id,name', 'patientGuardians',
            'caseReports' => fn ($q) => $q->with('disease:id,code,name')->latest('consultation_date'),
            'vaccinationSchedules' => fn ($q) => $q->orderBy('scheduled_date')]);

        return PatientService::present($patient) + [
            'medical_conditions' => $patient->patientMedicalConditions()->with('medicalCondition')->get()->pluck('medicalCondition'),
        ];
    }

    public function store(Request $request)
    {
        $data = $request->validate($this->rules());
        $patient = $this->patients->register($request->user(), $this->centerScope($request->user()) ?? abort(422, 'Choose a center account.'), $data);

        return response()->json(PatientService::present($patient->load('patientGuardians')), 201);
    }

    public function update(Request $request, Patient $patient)
    {
        $this->authorizeCenter($request->user(), $patient->registered_center_id);
        $patient = $this->patients->update($patient, $request->validate($this->rules(true)));

        return PatientService::present($patient->load('patientGuardians'));
    }

    /** Patient portal account: username + temporary password, sent to the patient by SMS. */
    public function createPortalAccount(Request $request, Patient $patient)
    {
        $this->authorizeCenter($request->user(), $patient->registered_center_id);
        abort_if(User::where('patient_id', $patient->id)->exists(), 422, 'This patient already has a portal account.');
        $data = $request->validate(['username' => ['required', 'alpha_dash', 'max:60', 'unique:users,username']]);
        $temp = Str::password(10, symbols: false);
        $user = User::create(['role_id' => Role::where('name', Role::PATIENT)->value('id'), 'patient_id' => $patient->id,
            'first_name' => $patient->first_name, 'last_name' => $patient->last_name, 'username' => $data['username'],
            'mobile_number' => $patient->mobile_number, 'password' => $temp, 'is_active' => true]);
        $patient->update(['portal_status' => 'link_sent']);

        return response()->json(['user_id' => $user->id, 'username' => $user->username, 'temporary_password' => $temp], 201);
    }

    private function rules(bool $update = false): array
    {
        $req = $update ? 'sometimes' : 'required';

        return [
            'first_name' => [$req, 'string', 'max:100'],
            'middle_name' => ['nullable', 'string', 'max:100'],
            'last_name' => [$req, 'string', 'max:100'],
            'sex' => [$req, Rule::in(['male', 'female'])],
            'birthdate' => [$req, 'date', 'before_or_equal:today'],
            'civil_status' => ['nullable', Rule::in(['single', 'married', 'widowed', 'separated'])],
            'mobile_number' => ['nullable', 'string', 'max:20'],
            'barangay_id' => [$req, 'integer', 'exists:barangays,id'],
            'purok_id' => ['nullable', 'integer', 'exists:puroks,id'],
            'house_no' => ['nullable', 'string', 'max:50'],
            'street_address' => ['nullable', 'string', 'max:255'],
            'occupation' => ['nullable', 'string', 'max:100'],
            'philhealth_no' => ['nullable', 'string', 'max:20'],
            'weight_kg' => [$req, 'numeric', 'gt:0', 'lt:400'],
            'temperature_c' => [$req, 'numeric', 'between:30,45'],
            'medical_condition_ids' => ['sometimes', 'array'],
            'medical_condition_ids.*' => ['integer', 'exists:medical_conditions,id'],
            'guardian' => ['nullable', 'array'],
            'guardian.full_name' => ['required_with:guardian', 'string', 'max:200'],
            'guardian.relationship' => ['required_with:guardian', Rule::in(['mother', 'father', 'grandparent', 'sibling', 'aunt_uncle', 'spouse', 'legal_guardian', 'other_relative', 'other'])],
            'guardian.sex' => ['required_with:guardian', Rule::in(['male', 'female'])],
            'guardian.birthdate' => ['nullable', 'date'],
            'guardian.mobile_number' => ['required_with:guardian', 'string', 'max:20'],
            'guardian.barangay_id' => ['nullable', 'integer', 'exists:barangays,id'],
            'guardian.purok_id' => ['nullable', 'integer', 'exists:puroks,id'],
            'guardian.house_no' => ['nullable', 'string', 'max:50'],
            'guardian.street_address' => ['nullable', 'string', 'max:255'],
        ];
    }
}
