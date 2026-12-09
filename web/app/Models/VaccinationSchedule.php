<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table vaccination_schedules). Safe to edit by hand.
/**
 * Every vaccine dose (planned and given). This is both the patient's
 * upcoming schedule and their vaccine history in the patient portal.
 */
class VaccinationSchedule extends Model
{
    use Auditable;

    protected $table = 'vaccination_schedules';

    protected $fillable = [
        'case_report_id', 'patient_id', 'center_id', 'disease_vaccine_id', 'vaccine_name',
        'dose_day', 'dose_number', 'scheduled_date', 'status', 'given_date', 'route',
        'vaccine_brand', 'lot_number', 'with_rig', 'given_by', 'remarks',
    ];

    protected function casts(): array
    {
        return [
            'scheduled_date' => 'date:Y-m-d',
            'given_date' => 'date:Y-m-d',
            'with_rig' => 'boolean',
        ];
    }

    public function caseReport(): BelongsTo
    {
        return $this->belongsTo(CaseReport::class, 'case_report_id');
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_id');
    }

    public function center(): BelongsTo
    {
        return $this->belongsTo(Center::class, 'center_id');
    }

    public function givenBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'given_by');
    }

    public function diseaseVaccine(): BelongsTo
    {
        return $this->belongsTo(DiseaseVaccine::class, 'disease_vaccine_id');
    }

    public function smsReminders(): HasMany
    {
        return $this->hasMany(SmsReminder::class, 'vaccination_schedule_id');
    }
}
