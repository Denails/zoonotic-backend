<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

// Generated from schema v4 (table case_reports). Safe to edit by hand.
class CaseReport extends Model
{
    use Auditable;

    protected $table = 'case_reports';

    protected $fillable = [
        'case_code', 'patient_id', 'disease_id', 'center_id', 'barangay_id', 'icd10_code', 'sex',
        'age_years', 'onset_date', 'consultation_date', 'case_classification', 'lab_confirmed',
        'outcome', 'status', 'reported_by', 'submitted_at', 'verified_by', 'verified_at',
        'return_reason', 'data_upload_id',
    ];

    protected function casts(): array
    {
        return [
            'onset_date' => 'date:Y-m-d',
            'consultation_date' => 'date:Y-m-d',
            'lab_confirmed' => 'boolean',
            'submitted_at' => 'datetime',
            'verified_at' => 'datetime',
        ];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_id');
    }

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function center(): BelongsTo
    {
        return $this->belongsTo(Center::class, 'center_id');
    }

    public function barangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'barangay_id');
    }

    public function reportedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reported_by');
    }

    public function verifiedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'verified_by');
    }

    public function dataUpload(): BelongsTo
    {
        return $this->belongsTo(DataUpload::class, 'data_upload_id');
    }

    public function animalBiteDetail(): HasOne
    {
        return $this->hasOne(AnimalBiteDetail::class, 'case_report_id');
    }

    public function vaccinationSchedules(): HasMany
    {
        return $this->hasMany(VaccinationSchedule::class, 'case_report_id');
    }

    public function leptospirosisDetail(): HasOne
    {
        return $this->hasOne(LeptospirosisDetail::class, 'case_report_id');
    }

    public function salmonellosisDetail(): HasOne
    {
        return $this->hasOne(SalmonellosisDetail::class, 'case_report_id');
    }

    public function caseFieldValues(): HasMany
    {
        return $this->hasMany(CaseFieldValue::class, 'case_report_id');
    }

    public function smsReminders(): HasMany
    {
        return $this->hasMany(SmsReminder::class, 'case_report_id');
    }
}
