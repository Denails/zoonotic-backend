<?php

namespace App\Http\Controllers\Api\Center;

use App\Http\Controllers\Controller;
use App\Models\CaseReport;
use App\Models\Patient;
use App\Models\User;
use App\Models\VaccinationSchedule;
use App\Services\Cases\PatientService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

/**
 * Everything the web app's center screens (dashboard, patients, new case,
 * cases, vaccinations) need, in one answer: the center, its patients, cases
 * and doses, the staff names and the lookups used to save the forms.
 * Read only. Staff see their own center only.
 */
class WorkspaceController extends Controller
{
    public function __invoke(Request $request)
    {
        $center = $this->center($request->user());

        $cases = CaseReport::where('center_id', $center->id)
            ->with(['disease:id,code,name', 'animalBiteDetail', 'leptospirosisDetail', 'salmonellosisDetail'])
            ->orderByDesc('id')->get();
        $caseIds = $cases->pluck('id');
        $exposures = DB::table('animal_bite_exposures as e')->join('exposure_types as t', 't.id', '=', 'e.exposure_type_id')
            ->whereIn('e.case_report_id', $caseIds)->get(['e.case_report_id', 't.code'])->groupBy('case_report_id');
        $sites = DB::table('animal_bite_wound_sites as w')->join('body_regions as r', 'r.id', '=', 'w.body_region_id')
            ->whereIn('w.case_report_id', $caseIds)->get(['w.case_report_id', 'r.code'])->groupBy('case_report_id');

        // patients registered here, and patients of this center's cases (transferred in)
        $patients = Patient::with(['barangay:id,name', 'purok:id,name', 'patientGuardians'])
            ->where(fn ($q) => $q->where('registered_center_id', $center->id)->orWhereIn('id', $cases->pluck('patient_id')->unique()))
            ->orderByDesc('id')->get();
        $conditions = DB::table('patient_medical_conditions')->whereIn('patient_id', $patients->pluck('id'))
            ->get(['patient_id', 'medical_condition_id'])->groupBy('patient_id');

        $doses = VaccinationSchedule::where('center_id', $center->id)->whereNotIn('status', ['cancelled'])
            ->orderBy('scheduled_date')->orderBy('dose_day')->get();
        // a reminder sent on or after the due date is a "missed dose" reminder
        $reminded = DB::table('sms_reminders as s')->join('vaccination_schedules as v', 'v.id', '=', 's.vaccination_schedule_id')
            ->whereIn('v.id', $doses->pluck('id'))->whereColumn(DB::raw('DATE(s.scheduled_at)'), '>=', 'v.scheduled_date')
            ->whereIn('s.status', ['scheduled', 'sent'])->distinct()->pluck('v.id')->flip();

        $userIds = $cases->pluck('reported_by')->merge($cases->pluck('verified_by'))->merge($doses->pluck('given_by'))->filter()->unique();
        $staff = User::whereIn('id', $userIds)->get(['id', 'username', 'first_name', 'last_name'])
            ->mapWithKeys(fn ($u) => [$u->id => ['username' => $u->username, 'name' => $u->fullName()]]);

        return [
            'center' => $center->only(['id', 'name']),
            'patients' => $patients->map(fn ($p) => PatientService::present($p) + [
                'medical_condition_ids' => ($conditions[$p->id] ?? collect())->pluck('medical_condition_id')->values(),
            ])->values(),
            'cases' => $cases->map(fn ($c) => $c->toArray() + [
                'exposure_types' => ($exposures[$c->id] ?? collect())->pluck('code')->values(),
                'wound_sites' => ($sites[$c->id] ?? collect())->pluck('code')->values(),
            ])->values(),
            'doses' => $doses->map(fn ($d) => $d->toArray() + ['reminded' => isset($reminded[$d->id])])->values(),
            'staff' => $staff,
            'lookups' => [
                'barangays' => DB::table('barangays')->orderBy('name')->get(['id', 'name']),
                'puroks' => DB::table('puroks')->where('is_active', true)->orderBy('name')->get(['id', 'barangay_id', 'name']),
                'animals' => DB::table('animals')->orderBy('name')->get(['id', 'name']),
                'medical_conditions' => DB::table('medical_conditions')->orderBy('name')->get(['id', 'name']),
            ],
            'today' => now()->toDateString(),
        ];
    }
}
