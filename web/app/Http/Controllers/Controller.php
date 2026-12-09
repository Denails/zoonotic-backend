<?php

namespace App\Http\Controllers;

use App\Models\Center;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;

abstract class Controller
{
    /** Shown wherever a prediction or a computed result appears (project rule). */
    public const DISCLAIMER = 'Decision support only. These results help CHO / CESU staff plan; they are not a diagnosis.';

    /**
     * The center a Co-Admin or nurse belongs to. Administrators (CHO / CESU)
     * get null, meaning every center.
     */
    protected function centerScope(User $user): ?int
    {
        if ($user->isAdmin()) {
            return null;
        }
        $id = $user->center_id ?? ($user->hasRole(Role::CO_ADMIN) ? $user->ownedCenter?->id : null);
        abort_if(! $id, 403, 'This account is not linked to a center.');

        return (int) $id;
    }

    /** Limit a query to the user's center (no limit for administrators). */
    protected function scopeToCenter(Builder $query, User $user, string $column = 'center_id'): Builder
    {
        $center = $this->centerScope($user);

        return $center ? $query->where($column, $center) : $query;
    }

    /** 403 unless the record belongs to the user's center. */
    protected function authorizeCenter(User $user, ?int $centerId): void
    {
        $center = $this->centerScope($user);
        abort_if($center !== null && $center !== (int) $centerId, 403, 'This record belongs to another center.');
    }

    protected function center(User $user): Center
    {
        return Center::findOrFail($this->centerScope($user));
    }
}
