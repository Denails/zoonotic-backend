<?php

namespace App\Services\Accounts;

use App\Models\Role;
use App\Models\User;
use App\Services\Medical\PatientRules;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

/** Staff accounts: Co-Admins (made by the CHO / CESU) and nurses (made by their Co-Admin). */
class AccountService
{
    /** Validation rules for a staff profile. M6: staff must be 18 or older. */
    public static function staffRules(?User $existing = null, bool $nurse = false): array
    {
        $id = $existing?->id;

        return [
            'first_name' => ['required', 'string', 'max:100'],
            'middle_name' => ['nullable', 'string', 'max:100'],
            'last_name' => ['required', 'string', 'max:100'],
            'suffix' => ['nullable', 'string', 'max:10'],
            'sex' => ['required', Rule::in(['male', 'female'])],
            'birthdate' => ['required', 'date', 'before_or_equal:'.now()->subYears(PatientRules::ADULT_AGE)->toDateString()],
            'civil_status' => ['nullable', Rule::in(['single', 'married', 'widowed', 'separated'])],
            'house_no' => ['nullable', 'string', 'max:50'],
            'street_address' => ['nullable', 'string', 'max:255'],
            'barangay_id' => ['nullable', 'integer', 'exists:barangays,id'],
            'purok_id' => ['nullable', 'integer', 'exists:puroks,id'],
            'position' => ['nullable', 'string', 'max:100'],
            'prc_license_no' => [$nurse ? 'required' : 'nullable', 'string', 'max:20', Rule::unique('users', 'prc_license_no')->ignore($id)],
            'prc_valid_until' => ['nullable', 'date'],
            'username' => ['nullable', 'string', 'max:60', 'alpha_dash', Rule::unique('users', 'username')->ignore($id)],
            'email' => ['required', 'email', 'max:150', Rule::unique('users', 'email')->ignore($id)],
            'mobile_number' => ['required', 'string', 'max:20'],
            'password' => [$existing ? 'nullable' : 'sometimes', 'string', 'min:8'],
        ];
    }

    /** Creates the account; returns [user, temporary password or null]. */
    public function create(string $roleName, int $centerId, array $data): array
    {
        $temp = empty($data['password']) ? Str::password(12, symbols: false) : null;
        $user = User::create($data + [
            'role_id' => Role::where('name', $roleName)->value('id'),
            'office' => 'center',
            'center_id' => $centerId,
            'password' => $data['password'] ?? $temp,
            'is_active' => true,
        ]);

        return [$user, $temp];
    }
}
