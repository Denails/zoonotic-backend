<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table roles). Safe to edit by hand.
/**
 * administrator = Admin: CHO / CESU personnel. The only role that manages
 *                 data (centers, diseases, animals, symptoms, models) and the
 *                 only one that creates center owner accounts.
 * co_admin      = owner of one accredited center. Adds nurse accounts and
 *                 accepts or declines patient transfers. Not the CHO.
 * nurse         = nurse of one center (patients, cases, vaccinations)
 * patient       = patient web portal (dates of upcoming doses / treatment)
 */
class Role extends Model
{
    public const ADMIN = 'administrator';   // CHO / CESU

    public const CO_ADMIN = 'co_admin';     // owner of one accredited center

    public const NURSE = 'nurse';

    public const PATIENT = 'patient';

    public const STAFF = [self::ADMIN, self::CO_ADMIN, self::NURSE];

    protected $table = 'roles';

    protected $fillable = [
        'name', 'description',
    ];

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'role_id');
    }
}
