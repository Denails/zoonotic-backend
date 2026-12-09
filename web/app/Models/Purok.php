<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table puroks). Safe to edit by hand.
/**
 * Puroks / blocks inside a barangay. No official list was found.
 * is_sample marks the placeholder names. is_user_added = typed by a nurse
 * or Co-Admin with "Other" in an address; it joins that barangay's list.
 */
class Purok extends Model
{
    protected $table = 'puroks';

    protected $fillable = [
        'barangay_id', 'name', 'is_sample', 'is_user_added', 'added_by', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_sample' => 'boolean',
            'is_user_added' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function addedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'added_by');
    }

    public function barangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'barangay_id');
    }

    public function centers(): HasMany
    {
        return $this->hasMany(Center::class, 'purok_id');
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'purok_id');
    }

    public function patients(): HasMany
    {
        return $this->hasMany(Patient::class, 'purok_id');
    }

    public function patientGuardians(): HasMany
    {
        return $this->hasMany(PatientGuardian::class, 'purok_id');
    }
}
