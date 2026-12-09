<?php

namespace App\Http\Controllers\Api\Center;

use App\Http\Controllers\Controller;
use App\Models\CenterReport;
use App\Services\AuditLogger;
use Carbon\CarbonImmutable;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Monthly center reports: a center sends its counts per disease and
 * barangay for one month; the CHO / CESU approves or returns them.
 * Approved rows (case_counts source 'center_monthly') are used for months
 * that have no CESU file yet.
 */
class MonthlyReportController extends Controller
{
    public function index(Request $request)
    {
        $q = CenterReport::with(['center:id,name', 'submittedBy:id,first_name,last_name'])->withCount('caseCounts');
        $this->scopeToCenter($q, $request->user());

        return $q->when($request->query('status'), fn ($q, $s) => $q->where('status', $s))->latest('report_month')->paginate(50);
    }

    public function show(Request $request, CenterReport $report)
    {
        $this->authorizeCenter($request->user(), $report->center_id);

        return $report->load(['center:id,name', 'caseCounts' => fn ($q) => $q->with(['disease:id,code,name', 'barangay:id,name'])]);
    }

    /** Create or replace a draft for one month. */
    public function store(Request $request)
    {
        $data = $request->validate([
            'report_month' => ['required', 'date_format:Y-m'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'counts' => ['required', 'array', 'min:1'],
            'counts.*.disease_id' => ['required', 'integer', 'exists:diseases,id'],
            'counts.*.barangay_id' => ['required', 'integer', 'exists:barangays,id'],
            'counts.*.case_count' => ['required', 'integer', 'min:0'],
            'counts.*.cat3_count' => ['nullable', 'integer', 'min:0', 'lte:counts.*.case_count'],
            'counts.*.death_count' => ['nullable', 'integer', 'min:0', 'lte:counts.*.case_count'],
        ]);
        $pairs = collect($data['counts'])->map(fn ($c) => $c['disease_id'].'|'.$c['barangay_id']);
        if ($pairs->duplicates()->isNotEmpty()) {
            throw ValidationException::withMessages(['counts' => 'Each disease and barangay can appear only once in a month.']);
        }
        $center = $this->centerScope($request->user());
        $month = CarbonImmutable::parse($data['report_month'].'-01');
        if ($month->gt(CarbonImmutable::today()->startOfMonth())) {
            throw ValidationException::withMessages(['report_month' => 'The month cannot be in the future.']);
        }
        $report = DB::transaction(function () use ($data, $center, $month, $request) {
            $report = CenterReport::firstOrNew(['center_id' => $center, 'report_month' => $month->toDateString()]);
            if ($report->exists && in_array($report->status, ['submitted', 'approved'], true)) {
                throw ValidationException::withMessages(['report_month' => "The report for this month is already {$report->status}."]);
            }
            $report->fill(['status' => 'draft', 'submitted_by' => $request->user()->id, 'notes' => $data['notes'] ?? null])->save();
            $report->caseCounts()->delete();
            foreach ($data['counts'] as $c) {
                $report->caseCounts()->create($c + ['period_type' => 'monthly', 'period_start' => $month->toDateString(),
                    'period_end' => $month->endOfMonth()->toDateString(), 'source' => 'center_monthly']);
            }

            return $report;
        });

        return response()->json($report->load('caseCounts'), 201);
    }

    public function submit(Request $request, CenterReport $report)
    {
        $this->authorizeCenter($request->user(), $report->center_id);
        abort_unless(in_array($report->status, ['draft', 'returned'], true), 422, "A {$report->status} report cannot be submitted.");
        $report->update(['status' => 'submitted', 'submitted_at' => now(), 'return_reason' => null]);

        return $report;
    }

    /** CHO / CESU */
    public function review(Request $request, CenterReport $report)
    {
        $data = $request->validate([
            'decision' => ['required', Rule::in(['approved', 'returned'])],
            'return_reason' => ['required_if:decision,returned', 'nullable', 'string', 'max:500'],
        ]);
        abort_unless($report->status === 'submitted', 422, 'Only a submitted report can be reviewed.');
        $report->update(['status' => $data['decision'], 'return_reason' => $data['return_reason'] ?? null,
            'reviewed_by' => $request->user()->id, 'reviewed_at' => now()]);
        AuditLogger::log('center_report_'.$data['decision'], $report);

        return $report;
    }
}
