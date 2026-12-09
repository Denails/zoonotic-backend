<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table centers). Safe to edit by hand.
/**
 * 3. CENTER DIRECTORY (created before users because users belong to one)
 * Animal Bite Treatment Centers, hospitals, clinics, RHUs.
 */
class Center extends Model
{
    use Auditable;

    protected $table = 'centers';

    protected $fillable = [
        'name', 'center_type', 'ownership', 'is_bite_center', 'is_reporting_unit', 'has_rig',
        'barangay_id', 'purok_id', 'house_no', 'street_address', 'latitude', 'longitude',
        'contact_number', 'email', 'owner_name', 'owner_sex', 'owner_mobile', 'owner_email',
        'owner_user_id', 'accreditation_status', 'doh_accreditation_no',
        'accreditation_valid_until', 'accredited_by', 'accredited_at', 'business_permit_no',
        'is_active', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'is_bite_center' => 'boolean',
            'is_reporting_unit' => 'boolean',
            'has_rig' => 'boolean',
            'latitude' => 'float',
            'longitude' => 'float',
            'accreditation_valid_until' => 'date:Y-m-d',
            'accredited_at' => 'datetime',
            'is_active' => 'boolean',
        ];
    }

    public function barangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'barangay_id');
    }

    public function purok(): BelongsTo
    {
        return $this->belongsTo(Purok::class, 'purok_id');
    }

    public function ownerUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'owner_user_id');
    }

    public function accreditedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'accredited_by');
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'center_id');
    }

    public function centerOperatingHours(): HasMany
    {
        return $this->hasMany(CenterOperatingHour::class, 'center_id');
    }

    public function centerReports(): HasMany
    {
        return $this->hasMany(CenterReport::class, 'center_id');
    }

    public function caseReports(): HasMany
    {
        return $this->hasMany(CaseReport::class, 'center_id');
    }

    public function vaccinationSchedules(): HasMany
    {
        return $this->hasMany(VaccinationSchedule::class, 'center_id');
    }
}
