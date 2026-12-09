<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

/**
 * Token login for the web app and the patient portal (Laravel Sanctum).
 * Staff sign in with email or username; patients usually with a username.
 */
class AuthController extends Controller
{
    public function login(Request $request)
    {
        $data = $request->validate([
            'login' => ['required', 'string', 'max:150'],
            'password' => ['required', 'string'],
            'device_name' => ['nullable', 'string', 'max:100'],
        ]);

        $user = User::with('role')
            ->where(fn ($q) => $q->where('email', $data['login'])->orWhere('username', $data['login']))
            ->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            AuditLogger::log('login_failed');
            throw ValidationException::withMessages(['login' => 'Wrong username / email or password.']);
        }
        if (! $user->is_active) {
            throw ValidationException::withMessages(['login' => 'This account is inactive. Contact the CHO / CESU.']);
        }

        $user->forceFill(['last_login_at' => now()])->saveQuietly();
        Auth::setUser($user);
        AuditLogger::log('login', $user);

        return response()->json([
            'token' => $user->createToken($data['device_name'] ?? 'web')->plainTextToken,
            'user' => $this->profile($user),
        ]);
    }

    public function logout(Request $request)
    {
        AuditLogger::log('logout', $request->user());
        $request->user()->currentAccessToken()->delete();

        return response()->json(['message' => 'Signed out.']);
    }

    public function me(Request $request)
    {
        return response()->json($this->profile($request->user()->load('role')));
    }

    private function profile(User $user): array
    {
        $user->loadMissing('center:id,name,accreditation_status');

        return [
            'id' => $user->id,
            'role' => $user->roleName(),
            'name' => $user->fullName(),
            'username' => $user->username,
            'email' => $user->email,
            'office' => $user->office,
            'center' => $user->center,
            'patient_id' => $user->patient_id,
            'preferred_locale' => $user->preferred_locale,
            'last_login_at' => $user->last_login_at,
        ];
    }
}
