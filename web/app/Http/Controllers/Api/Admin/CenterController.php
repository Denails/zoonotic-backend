<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\Center;
use App\Models\Role;
use App\Services\Accounts\AccountService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Center directory and accreditation (CHO / CESU only). */
class CenterController extends Controller
{
    public function index(Request $request)
    {
        return Center::with(['barangay:id,name', 'ownerUser:id,first_name,last_name,email'])
            ->when($request->query('status'), fn ($q, $s) => $q->where('accreditation_status', $s))
            ->when($request->query('q'), fn ($q, $s) => $q->where('name', 'like', "%$s%"))
            ->orderBy('name')->paginate(50);
    }

    public function show(Center $center)
    {
        return $center->load(['barangay:id,name', 'purok:id,name', 'ownerUser:id,first_name,last_name,email,mobile_number',
            'centerOperatingHours', 'users' => fn ($q) => $q->select('id', 'center_id', 'role_id', 'first_name', 'last_name', 'is_active')->with('role:id,name')]);
    }

    public function store(Request $request)
    {
        $data = $request->validate($this->rules());
        $center = DB::transaction(function () use ($data, $request) {
            $center = Center::create(collect($data)->except('hours')->all() + ['created_by' => $request->user()->id, 'accreditation_status' => 'pending']);
            $this->saveHours($center, $data['hours'] ?? []);

            return $center;
        });

        return response()->json($center->load('centerOperatingHours'), 201);
    }

    public function update(Request $request, Center $center)
    {
        $data = $request->validate($this->rules(true));
        DB::transaction(function () use ($center, $data) {
            $center->update(collect($data)->except('hours')->all());
            if (array_key_exists('hours', $data)) {
                $this->saveHours($center, $data['hours'] ?? []);
            }
        });

        return $center->refresh()->load('centerOperatingHours');
    }

    /** Accredit, renew, expire or deactivate. LTO / accreditation number and validity are required once accredited. */
    public function accreditation(Request $request, Center $center)
    {
        $data = $request->validate([
            'accreditation_status' => ['required', Rule::in(['pending', 'accredited', 'expired', 'deactivated'])],
            'doh_accreditation_no' => ['required_if:accreditation_status,accredited,expired', 'nullable', 'string', 'max:60', Rule::unique('centers')->ignore($center->id)],
            'accreditation_valid_until' => ['required_if:accreditation_status,accredited,expired', 'nullable', 'date'],
        ]);
        if ($data['accreditation_status'] === 'accredited') {
            $data += ['accredited_by' => $request->user()->id, 'accredited_at' => now()];
        }
        $center->update($data + ['is_active' => $data['accreditation_status'] !== 'deactivated']);
        if ($data['accreditation_status'] === 'deactivated') {
            $center->users()->update(['is_active' => false]);
        }

        return $center->refresh();
    }

    /** The CHO creates the owner's Co-Admin account after accreditation. */
    public function createCoAdmin(Request $request, Center $center, AccountService $accounts)
    {
        if ($center->accreditation_status !== 'accredited') {
            throw ValidationException::withMessages(['center' => 'Accredit the center first.']);
        }
        if ($center->owner_user_id) {
            throw ValidationException::withMessages(['center' => 'This center already has a Co-Admin account.']);
        }
        $data = $request->validate(AccountService::staffRules());
        [$user, $temp] = DB::transaction(function () use ($accounts, $center, $data) {
            [$user, $temp] = $accounts->create(Role::CO_ADMIN, $center->id, $data);
            $center->update(['owner_user_id' => $user->id]);

            return [$user, $temp];
        });

        return response()->json(['user' => $user, 'temporary_password' => $temp], 201);
    }

    private function rules(bool $update = false): array
    {
        $req = $update ? 'sometimes' : 'required';

        return [
            'name' => [$req, 'string', 'max:150'],
            'center_type' => [$req, Rule::in(['abtc', 'hospital', 'clinic', 'rhu', 'lying_in', 'other'])],
            'ownership' => [$req, Rule::in(['public', 'private'])],
            'is_bite_center' => ['boolean'],
            'is_reporting_unit' => ['boolean'],
            'has_rig' => ['boolean'],
            'barangay_id' => [$req, 'integer', 'exists:barangays,id'],
            'purok_id' => ['nullable', 'integer', 'exists:puroks,id'],
            'house_no' => ['nullable', 'string', 'max:50'],
            'street_address' => ['nullable', 'string', 'max:255'],
            'latitude' => [$req, 'numeric', 'between:5.9,6.4'],
            'longitude' => [$req, 'numeric', 'between:124.9,125.4'],
            'contact_number' => ['nullable', 'string', 'max:30'],
            'email' => ['nullable', 'email', 'max:150'],
            'owner_name' => [$req, 'string', 'max:150'],
            'owner_sex' => ['nullable', Rule::in(['male', 'female'])],
            'owner_mobile' => [$req, 'string', 'max:20'],
            'owner_email' => ['nullable', 'email', 'max:150'],
            'business_permit_no' => ['nullable', 'string', 'max:60'],
            'hours' => ['sometimes', 'array'],
            'hours.*.day_of_week' => ['required_with:hours', 'integer', 'between:1,7'],
            'hours.*.open_time' => ['nullable', 'date_format:H:i'],
            'hours.*.close_time' => ['nullable', 'date_format:H:i'],
            'hours.*.is_closed' => ['boolean'],
        ];
    }

    private function saveHours(Center $center, array $hours): void
    {
        $center->centerOperatingHours()->delete();
        foreach ($hours as $h) {
            $center->centerOperatingHours()->create($h);
        }
    }
}
