<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\DataUpload;
use App\Services\Data\UploadService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Data Upload page: upload a CSV, see the issues, apply the suggested fixes, publish (CHO / CESU). */
class DataUploadController extends Controller
{
    public function __construct(private UploadService $uploads) {}

    public function index()
    {
        return DataUpload::with(['uploadedBy:id,first_name,last_name', 'disease:id,code,name'])->latest('id')->paginate(25);
    }

    public function show(Request $request, DataUpload $upload)
    {
        $issues = $upload->uploadValidationIssues()
            ->when($request->query('severity'), fn ($q, $s) => $q->where('severity', $s))
            ->orderByRaw('source_row IS NULL DESC')->orderBy('source_row')->paginate(100);

        $counts = $upload->uploadValidationIssues()->selectRaw('severity, COUNT(*) as n')->groupBy('severity')->pluck('n', 'severity');

        return ['upload' => $upload->load(['uploadedBy:id,first_name,last_name', 'disease:id,code,name']), 'issues' => $issues,
            'counts' => ['error' => (int) ($counts['error'] ?? 0), 'warning' => (int) ($counts['warning'] ?? 0),
                // errors with a suggested barangay name that "apply-suggestions" can correct
                'fixable' => $upload->uploadValidationIssues()->where('severity', 'error')->whereNotNull('suggested_value')->count()]];
    }

    /** Monthly counts stored for training, per disease: first and last month, rows, cases per year. */
    public function stored()
    {
        $rows = DB::table('case_counts as c')->join('diseases as d', 'd.id', '=', 'c.disease_id')
            ->where('c.period_type', 'monthly')->where('c.source', 'cesu_annual')
            ->groupBy('d.code', 'c.period_year')->orderBy('d.code')->orderBy('c.period_year')
            ->get(['d.code', 'c.period_year', DB::raw('MIN(c.period_start) as first'), DB::raw('MAX(c.period_start) as last'),
                DB::raw('COUNT(*) as n'), DB::raw('SUM(c.case_count) as cases')]);
        $out = [];
        foreach ($rows as $r) {
            $o = $out[$r->code] ?? ['from' => substr($r->first, 0, 7), 'to' => substr($r->last, 0, 7), 'rows' => 0, 'years' => []];
            $o['from'] = min($o['from'], substr($r->first, 0, 7));
            $o['to'] = max($o['to'], substr($r->last, 0, 7));
            $o['rows'] += (int) $r->n;
            $o['years'][(string) $r->period_year] = (int) $r->cases;
            $out[$r->code] = $o;
        }

        return (object) $out;
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'file' => ['required', 'file', 'mimes:csv,txt', 'max:10240'],
            'source_office' => ['sometimes', Rule::in(['CHO', 'CESU', 'center', 'other'])],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);
        $upload = $this->uploads->store($request->user(), $request->file('file'), $data['source_office'] ?? 'CESU', $data['notes'] ?? null);

        return response()->json($this->show($request, $upload), 201);
    }

    public function applySuggestions(Request $request, DataUpload $upload)
    {
        return $this->show($request, $this->uploads->applySuggestions($request->user(), $upload));
    }

    public function publish(Request $request, DataUpload $upload)
    {
        return $this->uploads->publish($request->user(), $upload);
    }

    public function reject(Request $request, DataUpload $upload)
    {
        $data = $request->validate(['reason' => ['required', 'string', 'max:500']]);

        return $this->uploads->reject($request->user(), $upload, $data['reason']);
    }

    /** CSV template with the expected columns. */
    public function template()
    {
        return response()->download(database_path('seeders/data/upload_template.csv'), 'monthly_counts_template.csv', ['Content-Type' => 'text/csv']);
    }
}
