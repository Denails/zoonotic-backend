<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

// Generated from schema v4 (table patients). Safe to edit by hand.
class Patient extends Model
{
    use Auditable;

    /** Personal data: audit_logs keeps "***" instead of the value. */
    protected array $auditMask = ['first_name', 'middle_name', 'last_name', 'mobile_number', 'house_no', 'street_address', 'philhealth_no', 'birthdate'];

    protected $table = 'patients';

    protected $fillable = [
        'patient_code', 'registered_center_id', 'first_name', 'middle_name', 'last_name', 'sex',
        'birthdate', 'civil_status', 'mobile_number', 'barangay_id', 'purok_id', 'house_no',
        'street_address', 'occupation', 'philhealth_no', 'weight_kg', 'temperature_c',
        'vitals_taken_at', 'portal_status', 'registered_by',
    ];

    protected function casts(): array
    {
        return [
            'birthdate' => 'date:Y-m-d',
            'weight_kg' => 'float',
            'temperature_c' => 'float',
            'vitals_taken_at' => 'datetime',
        ];
    }

    public function registeredCenter(): BelongsTo
    {
        return $this->belongsTo(Center::class, 'registered_center_id');
    }

    public function barangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'barangay_id');
    }

    public function purok(): BelongsTo
    {
        return $this->belongsTo(Purok::class, 'purok_id');
    }

    public function registeredBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'registered_by');
    }

    public function user(): HasOne
    {
        return $this->hasOne(User::class, 'patient_id');
    }

    public function caseReports(): HasMany
    {
        return $this->hasMany(CaseReport::class, 'patient_id');
    }

    public function patientMedicalConditions(): HasMany
    {
        return $this->hasMany(PatientMedicalCondition::class, 'patient_id');
    }

    public function vaccinationSchedules(): HasMany
    {
        return $this->hasMany(VaccinationSchedule::class, 'patient_id');
    }

    public function patientGuardians(): HasMany
    {
        return $this->hasMany(PatientGuardian::class, 'patient_id');
    }

    public function patientTransfers(): HasMany
    {
        return $this->hasMany(PatientTransfer::class, 'patient_id');
    }

    public function smsReminders(): HasMany
    {
        return $this->hasMany(SmsReminder::class, 'patient_id');
    }
}
