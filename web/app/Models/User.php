<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

/**
 * Staff and patient portal accounts (table users, schema v4).
 * Role decides what the account can do: administrator (CHO / CESU),
 * co_admin (owner of one accredited center), nurse, patient.
 */
class User extends Authenticatable
{
    use Auditable, HasApiTokens, Notifiable;

    protected $table = 'users';

    protected $fillable = [
        'role_id', 'office', 'center_id', 'barangay_id', 'patient_id', 'first_name', 'middle_name',
        'last_name', 'suffix', 'sex', 'birthdate', 'civil_status', 'house_no', 'street_address',
        'purok_id', 'position', 'prc_license_no', 'prc_valid_until', 'username', 'email',
        'mobile_number', 'password', 'preferred_locale', 'email_verified_at', 'last_login_at',
        'is_active',
    ];

    protected $hidden = [
        'password', 'remember_token', 'two_factor_secret', 'two_factor_recovery_codes',
    ];

    /** Never written to audit_logs. */
    protected array $auditExclude = ['password', 'remember_token', 'two_factor_secret', 'two_factor_recovery_codes', 'last_login_at'];

    protected function casts(): array
    {
        return [
            'birthdate' => 'date:Y-m-d',
            'prc_valid_until' => 'date:Y-m-d',
            'two_factor_confirmed_at' => 'datetime',
            'email_verified_at' => 'datetime',
            'last_login_at' => 'datetime',
            'is_active' => 'boolean',
            'password' => 'hashed',
        ];
    }

    // ---- role helpers -------------------------------------------------

    public function roleName(): string
    {
        return $this->role?->name ?? '';
    }

    public function hasRole(string ...$names): bool
    {
        return in_array($this->roleName(), $names, true);
    }

    public function isAdmin(): bool
    {
        return $this->hasRole(Role::ADMIN);
    }

    public function isCenterStaff(): bool
    {
        return $this->hasRole(Role::CO_ADMIN, Role::NURSE);
    }

    public function fullName(): string
    {
        return trim($this->first_name.' '.($this->middle_name ? mb_substr($this->middle_name, 0, 1).'. ' : '').$this->last_name.' '.($this->suffix ?? ''));
    }

    // ---- relations ----------------------------------------------------

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class, 'role_id');
    }

    public function center(): BelongsTo
    {
        return $this->belongsTo(Center::class, 'center_id');
    }

    public function barangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'barangay_id');
    }

    public function purok(): BelongsTo
    {
        return $this->belongsTo(Purok::class, 'purok_id');
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_id');
    }

    /** The center this Co-Admin owns (centers.owner_user_id). */
    public function ownedCenter(): HasOne
    {
        return $this->hasOne(Center::class, 'owner_user_id');
    }

    public function alertDesignations(): HasMany
    {
        return $this->hasMany(AlertDesignation::class, 'user_id');
    }

    public function alertRecipients(): HasMany
    {
        return $this->hasMany(AlertRecipient::class, 'user_id');
    }
}
