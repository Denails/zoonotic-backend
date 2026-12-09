<?php

namespace App\Http\Controllers\Api\Center;

use App\Http\Controllers\Controller;
use App\Models\VaccinationSchedule;
use App\Services\Reminders\ReminderService;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Vaccinations page: today, next 7 days, missed (M8), later. */
class VaccinationController extends Controller
{
    public function index(Request $request)
    {
        $view = $request->query('view', 'today');
        $today = CarbonImmutable::today();
        $q = VaccinationSchedule::with(['patient:id,patient_code,first_name,last_name,mobile_number', 'caseReport:id,case_code'])
            ->orderBy('scheduled_date');
        $this->scopeToCenter($q, $request->user());
        match ($view) {
            'today' => $q->where('status', 'scheduled')->whereDate('scheduled_date', $today),
            'week' => $q->where('status', 'scheduled')->whereBetween('scheduled_date', [$today->addDay()->toDateString(), $today->addDays(7)->toDateString()]),
            'missed' => $q->where(fn ($w) => $w->where('status', 'missed')
                ->orWhere(fn ($x) => $x->where('status', 'scheduled')->whereDate('scheduled_date', '<', $today))),
            'upcoming' => $q->where('status', 'scheduled')->whereDate('scheduled_date', '>', $today->addDays(7)),
            default => throw ValidationException::withMessages(['view' => 'Use today, week, missed or upcoming.']),
        };

        return $q->paginate(100);
    }

    public function given(Request $request, VaccinationSchedule $dose)
    {
        $this->authorizeCenter($request->user(), $dose->center_id);
        $data = $request->validate([
            'given_date' => ['sometimes', 'date', 'before_or_equal:today'],
            'route' => ['sometimes', Rule::in(['ID', 'IM', 'oral', 'other'])],
            'vaccine_brand' => ['nullable', 'string', 'max:100'],
            'lot_number' => ['nullable', 'string', 'max:50'],
            'with_rig' => ['boolean'],
            'remarks' => ['nullable', 'string', 'max:255'],
        ]);
        if (! in_array($dose->status, ['scheduled', 'missed'], true)) {
            throw ValidationException::withMessages(['dose' => "This dose is already {$dose->status}."]);
        }
        $given = $data['given_date'] ?? now()->toDateString();
        if (($data['with_rig'] ?? false) && CarbonImmutable::parse($given)->gt(CarbonImmutable::parse($dose->caseReport->consultation_date)->addDays(7))) {
            throw ValidationException::withMessages(['with_rig' => 'RIG can only be given up to Day 7.']);
        }
        DB::transaction(function () use ($dose, $data, $given, $request) {
            $dose->update($data + ['status' => 'given', 'given_date' => $given, 'given_by' => $request->user()->id]);
            DB::table('sms_reminders')->where('vaccination_schedule_id', $dose->id)->where('status', 'scheduled')->update(['status' => 'cancelled']);
        });

        return $dose->refresh();
    }

    public function missed(Request $request, VaccinationSchedule $dose)
    {
        $this->authorizeCenter($request->user(), $dose->center_id);
        abort_unless($dose->status === 'scheduled', 422, 'Only a scheduled dose can be marked missed.');
        $dose->update(['status' => 'missed', 'remarks' => $request->input('remarks')]);

        return $dose;
    }

    /** Move a missed dose to a new date (the later doses keep their dates). */
    public function reschedule(Request $request, VaccinationSchedule $dose)
    {
        $this->authorizeCenter($request->user(), $dose->center_id);
        $data = $request->validate(['scheduled_date' => ['required', 'date', 'after_or_equal:today'], 'remarks' => ['nullable', 'string', 'max:255']]);
        abort_unless(in_array($dose->status, ['scheduled', 'missed'], true), 422, 'This dose cannot be moved.');
        $dose->update($data + ['status' => 'scheduled']);

        return $dose;
    }

    /** Undo "given" on the same day (clicked by mistake). */
    public function undo(Request $request, VaccinationSchedule $dose)
    {
        $this->authorizeCenter($request->user(), $dose->center_id);
        if ($dose->status !== 'given' || ! $dose->given_date || ! $dose->given_date->isToday()) {
            throw ValidationException::withMessages(['dose' => 'Only a dose marked given today can be undone.']);
        }
        $dose->update(['status' => 'scheduled', 'given_date' => null, 'given_by' => null]);

        return $dose;
    }

    /** Send a reminder now (text message to the patient or guardian). */
    public function remind(Request $request, VaccinationSchedule $dose, ReminderService $reminders)
    {
        $this->authorizeCenter($request->user(), $dose->center_id);
        $to = $reminders->numberFor($dose->patient_id);
        abort_unless($to, 422, 'The patient and guardian have no mobile number.');
        $dose->loadMissing('patient', 'center');
        $when = CarbonImmutable::parse($dose->scheduled_date);
        $text = $dose->status === 'missed' || $when->lt(CarbonImmutable::today())
            ? "{$dose->patient->first_name}, you missed your Day {$dose->dose_day} dose on {$when->format('M j')}. Please go to {$dose->center->name} as soon as you can."
            : "Reminder: {$dose->patient->first_name}'s Day {$dose->dose_day} dose is on {$when->format('M j')} at {$dose->center->name}.";
        $sms = $dose->smsReminders()->create(['patient_id' => $dose->patient_id, 'case_report_id' => $dose->case_report_id,
            'reminder_type' => $dose->status === 'missed' ? 'dose_missed' : 'dose_due', 'send_to' => $to, 'message' => $text,
            'scheduled_at' => now(), 'status' => 'scheduled']);
        $reminders->sendDue();

        return $sms->refresh();
    }
}
