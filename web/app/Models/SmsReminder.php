<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table sms_reminders). Safe to edit by hand.
/**
 * Reminder texts shown in the patient portal and sent by SMS.
 */
class SmsReminder extends Model
{
    protected $table = 'sms_reminders';

    public $timestamps = false;

    protected $fillable = [
        'patient_id', 'vaccination_schedule_id', 'case_report_id', 'reminder_type', 'send_to',
        'message', 'scheduled_at', 'status', 'sent_at', 'read_in_portal_at',
    ];

    protected function casts(): array
    {
        return [
            'scheduled_at' => 'datetime',
            'sent_at' => 'datetime',
            'read_in_portal_at' => 'datetime',
        ];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_id');
    }

    public function vaccinationSchedule(): BelongsTo
    {
        return $this->belongsTo(VaccinationSchedule::class, 'vaccination_schedule_id');
    }

    public function caseReport(): BelongsTo
    {
        return $this->belongsTo(CaseReport::class, 'case_report_id');
    }
}
