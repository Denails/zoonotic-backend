<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Route guard by role name, e.g. ->middleware('role:administrator,co_admin').
 * Inactive accounts are refused everywhere.
 */
class EnsureRole
{
    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();
        if (! $user || ! $user->is_active) {
            abort(403, 'This account is inactive.');
        }
        if ($roles && ! $user->hasRole(...$roles)) {
            abort(403, 'Your role cannot use this page.');
        }

        return $next($request);
    }
}
