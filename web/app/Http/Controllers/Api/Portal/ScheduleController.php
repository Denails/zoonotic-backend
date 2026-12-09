<?php

namespace App\Http\Controllers\Api\Portal;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/** Patient portal: the dates of upcoming doses and check-ups, and the vaccine history. */
class ScheduleController extends Controller
{
    public function __invoke(Request $request)
    {
        $patientId = $request->user()->patient_id;
        abort_unless($patientId, 403, 'This account is not linked to a patient record.');

        $doses = DB::table('vaccination_schedules as v')->join('centers as c', 'c.id', '=', 'v.center_id')
            ->where('v.patient_id', $patientId)->orderBy('v.scheduled_date')
            ->get(['v.id', 'v.dose_day', 'v.dose_number', 'v.scheduled_date', 'v.status', 'v.given_date', 'v.vaccine_name', 'v.route', 'c.name as center', 'c.contact_number']);
        $visits = collect();
        foreach (['leptospirosis_details', 'salmonellosis_details'] as $t) {
            $visits = $visits->merge(DB::table("$t as x")->join('case_reports as cr', 'cr.id', '=', 'x.case_report_id')
                ->join('centers as c', 'c.id', '=', 'cr.center_id')->where('cr.patient_id', $patientId)
                ->whereNotNull('x.next_visit_date')->get(['x.next_visit_date', 'c.name as center']));
        }
        DB::table('sms_reminders')->where('patient_id', $patientId)->whereNull('read_in_portal_at')->update(['read_in_portal_at' => now()]);

        return [
            'upcoming' => $doses->where('status', 'scheduled')->values(),
            'history' => $doses->whereIn('status', ['given', 'missed'])->values(),
            'check_ups' => $visits->sortBy('next_visit_date')->values(),
        ];
    }
}
