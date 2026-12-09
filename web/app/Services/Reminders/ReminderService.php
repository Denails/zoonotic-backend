<?php

namespace App\Services\Reminders;

use App\Models\SmsReminder;
use App\Services\Medical\PatientRules;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Dose and follow-up reminders (sms_reminders) and the missed-dose rule (M8).
 * Messages use the first name only and no diagnosis (RA 10173).
 * SMS_DRIVER=log writes the text to storage/logs until a gateway is chosen.
 */
class ReminderService
{
    /** M8: scheduled doses whose date has passed become 'missed'. Returns how many. */
    public function markMissed(?string $today = null): int
    {
        $today = CarbonImmutable::parse($today ?? 'today')->toDateString();
        $rows = DB::table('vaccination_schedules as vs')
            ->join('patients as p', 'p.id', '=', 'vs.patient_id')
            ->join('centers as c', 'c.id', '=', 'vs.center_id')
            ->where('vs.status', 'scheduled')->where('vs.scheduled_date', '<', $today)
            ->get(['vs.id', 'vs.case_report_id', 'vs.patient_id', 'vs.dose_day', 'vs.scheduled_date', 'p.first_name', 'c.name as center']);
        foreach ($rows as $r) {
            DB::table('vaccination_schedules')->where('id', $r->id)->update(['status' => 'missed', 'updated_at' => now()]);
            $this->queue($r->patient_id, 'dose_missed', $r->id, $r->case_report_id,
                "{$r->first_name}, you missed your Day {$r->dose_day} dose on ".CarbonImmutable::parse($r->scheduled_date)->format('M j').". Please go to {$r->center} as soon as you can.",
                now());
        }

        return $rows->count();
    }

    /** Reminders for doses and follow-up visits due tomorrow (run once a day). */
    public function queueDueTomorrow(?string $today = null): int
    {
        $tomorrow = CarbonImmutable::parse($today ?? 'today')->addDay();
        $sendAt = CarbonImmutable::parse($today ?? 'today')->setTime(8, 0);
        $n = 0;
        $doses = DB::table('vaccination_schedules as vs')
            ->join('patients as p', 'p.id', '=', 'vs.patient_id')
            ->join('centers as c', 'c.id', '=', 'vs.center_id')
            ->where('vs.status', 'scheduled')->whereDate('vs.scheduled_date', $tomorrow->toDateString())
            ->whereNotExists(fn ($q) => $q->from('sms_reminders as s')->whereColumn('s.vaccination_schedule_id', 'vs.id')->where('s.reminder_type', 'dose_due'))
            ->get(['vs.id', 'vs.case_report_id', 'vs.patient_id', 'vs.dose_day', 'p.first_name', 'c.name as center']);
        foreach ($doses as $d) {
            $n += (int) $this->queue($d->patient_id, 'dose_due', $d->id, $d->case_report_id,
                "Reminder: {$d->first_name}'s Day {$d->dose_day} dose is tomorrow, {$tomorrow->format('M j')}, at {$d->center}.", $sendAt);
        }
        foreach (['leptospirosis_details', 'salmonellosis_details'] as $table) {
            $visits = DB::table("$table as x")->join('case_reports as cr', 'cr.id', '=', 'x.case_report_id')
                ->join('patients as p', 'p.id', '=', 'cr.patient_id')->join('centers as c', 'c.id', '=', 'cr.center_id')
                ->whereDate('x.next_visit_date', $tomorrow->toDateString())
                ->whereNotExists(fn ($q) => $q->from('sms_reminders as s')->whereColumn('s.case_report_id', 'cr.id')
                    ->where('s.reminder_type', 'follow_up')->whereDate('s.scheduled_at', $sendAt->toDateString()))
                ->get(['cr.id', 'cr.patient_id', 'p.first_name', 'c.name as center']);
            foreach ($visits as $v) {
                $n += (int) $this->queue($v->patient_id, 'follow_up', null, $v->id,
                    "Reminder: {$v->first_name}, your check-up is tomorrow, {$tomorrow->format('M j')}, at {$v->center}.", $sendAt);
            }
        }

        return $n;
    }

    /** Sends reminders whose time has come. Returns how many were sent. */
    public function sendDue(): int
    {
        $sent = 0;
        foreach (SmsReminder::where('status', 'scheduled')->where('scheduled_at', '<=', now())->limit(500)->get() as $r) {
            if (config('services.sms.driver', 'log') === 'log') {
                Log::channel('stack')->info('SMS (log driver)', ['to' => $r->send_to, 'message' => $r->message]);
            }
            $r->update(['status' => 'sent', 'sent_at' => now()]);
            $sent++;
        }

        return $sent;
    }

    /** The patient's mobile number, or the primary guardian's for a minor or a patient without one. */
    public function numberFor(int $patientId): ?string
    {
        $p = DB::table('patients')->where('id', $patientId)->first(['mobile_number', 'birthdate']);
        if ($p && $p->mobile_number && ! PatientRules::needsGuardian($p->birthdate)) {
            return $p->mobile_number;
        }
        $g = DB::table('patient_guardians')->where('patient_id', $patientId)->orderByDesc('is_primary')->value('mobile_number');

        return $g ?: $p?->mobile_number;
    }

    private function queue(int $patientId, string $type, ?int $scheduleId, ?int $caseId, string $message, $at): bool
    {
        $to = $this->numberFor($patientId);
        if (! $to) {
            return false;
        }
        SmsReminder::create(['patient_id' => $patientId, 'vaccination_schedule_id' => $scheduleId, 'case_report_id' => $caseId,
            'reminder_type' => $type, 'send_to' => $to, 'message' => mb_substr($message, 0, 480), 'scheduled_at' => $at, 'status' => 'scheduled']);

        return true;
    }
}
