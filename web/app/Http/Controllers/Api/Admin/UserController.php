<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;

/** Staff and patient accounts, for the CHO / CESU. */
class UserController extends Controller
{
    public function index(Request $request)
    {
        return User::with(['role:id,name', 'center:id,name'])
            ->when($request->query('role'), fn ($q, $r) => $q->whereHas('role', fn ($w) => $w->where('name', $r)))
            ->when($request->query('center_id'), fn ($q, $c) => $q->where('center_id', $c))
            ->orderBy('last_name')->paginate(50);
    }

    public function setActive(Request $request, User $user)
    {
        $data = $request->validate(['is_active' => ['required', 'boolean']]);
        abort_if($user->id === $request->user()->id, 422, 'You cannot deactivate your own account.');
        $user->update($data);
        if (! $data['is_active']) {
            $user->tokens()->delete();
        }

        return $user;
    }
}
