<?php

namespace App\Http\Controllers\Api\Center;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\User;
use App\Services\Accounts\AccountService;
use Illuminate\Http\Request;

/** A Co-Admin manages the nurse accounts of their own center. */
class StaffController extends Controller
{
    public function index(Request $request)
    {
        return User::with('role:id,name')->where('center_id', $this->centerScope($request->user()))
            ->whereHas('role', fn ($q) => $q->whereIn('name', [Role::NURSE, Role::CO_ADMIN]))
            ->orderBy('last_name')->get();
    }

    public function store(Request $request, AccountService $accounts)
    {
        $data = $request->validate(AccountService::staffRules(nurse: true));
        [$user, $temp] = $accounts->create(Role::NURSE, $this->centerScope($request->user()), $data);

        return response()->json(['user' => $user, 'temporary_password' => $temp], 201);
    }

    public function update(Request $request, User $nurse)
    {
        $this->assertOwnNurse($request->user(), $nurse);
        $data = $request->validate(array_map(fn ($r) => array_map(fn ($x) => $x === 'required' ? 'sometimes' : $x, $r),
            AccountService::staffRules($nurse, nurse: true)));
        if (empty($data['password'])) {
            unset($data['password']);
        }
        $nurse->update($data);

        return $nurse;
    }

    public function setActive(Request $request, User $nurse)
    {
        $this->assertOwnNurse($request->user(), $nurse);
        $data = $request->validate(['is_active' => ['required', 'boolean']]);
        $nurse->update($data);
        if (! $data['is_active']) {
            $nurse->tokens()->delete();
        }

        return $nurse;
    }

    private function assertOwnNurse(User $me, User $nurse): void
    {
        abort_unless($nurse->hasRole(Role::NURSE) && (int) $nurse->center_id === $this->centerScope($me), 403, 'This nurse is not in your center.');
    }
}
