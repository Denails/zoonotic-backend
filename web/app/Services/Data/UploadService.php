<?php

namespace App\Services\Data;

use App\Models\DataUpload;
use App\Models\User;
use App\Services\AuditLogger;
use Carbon\CarbonImmutable;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Upload -> check -> (apply suggested fixes) -> publish to case_counts.
 *
 * Rows from a CHO / CESU file are stored as source 'cesu_annual' with
 * period_type 'monthly' (the schema's name for "from the CESU file"), one
 * row per disease, barangay and month. Publishing again replaces a month's
 * value, so a corrected file can be sent later.
 */
class UploadService
{
    /** Columns that would hold personal data. They are never read. */
    public const PII_HEADERS = ['name', 'patient', 'patient_name', 'first_name', 'last_name', 'full_name', 'address',
        'street', 'contact', 'contact_no', 'mobile', 'mobile_number', 'phone', 'birthdate', 'philhealth'];

    public function __construct(private MonthlyCountsValidator $validator) {}

    public function store(User $by, UploadedFile $file, string $sourceOffice = 'CESU', ?string $notes = null): DataUpload
    {
        $sha = hash_file('sha256', $file->getRealPath());
        if ($dup = DataUpload::where('file_sha256', $sha)->first()) {
            throw ValidationException::withMessages(['file' => "This file was already uploaded on {$dup->created_at?->format('M j, Y')} (upload #{$dup->id})."]);
        }

        $result = $this->validator->validate($file->getRealPath(), $this->existing());
        if ($result['fatal']) {
            throw ValidationException::withMessages(['file' => $result['fatal']]);
        }
        $path = $file->storeAs('uploads/'.now()->format('Y/m'), $sha.'.csv', 'local');

        return DB::transaction(function () use ($by, $file, $sha, $path, $result, $sourceOffice, $notes) {
            [$start, $end] = $this->coverage($result);
            $diseases = collect($result['valid'])->pluck('disease_id')->unique();
            $upload = DataUpload::create([
                'uploaded_by' => $by->id,
                'source_office' => $sourceOffice,
                'disease_id' => $diseases->count() === 1 ? $diseases->first() : null,
                'coverage_start' => $start,
                'coverage_end' => $end,
                'original_filename' => mb_substr($file->getClientOriginalName(), 0, 255),
                'stored_path' => $path,
                'file_sha256' => $sha,
                'pii_removed' => $this->hasPiiColumns($file->getRealPath()),
                'status' => 'validating',
                'notes' => $notes,
            ]);
            $this->saveResult($upload, $result);

            return $upload->refresh();
        });
    }

    /** Use every suggested barangay name, then check the file again. */
    public function applySuggestions(User $by, DataUpload $upload): DataUpload
    {
        $this->assertOpen($upload);
        $result = $this->validator->validate(Storage::disk('local')->path($upload->stored_path), $this->existing(), applyFixes: true);

        return DB::transaction(function () use ($by, $upload, $result) {
            $upload->uploadValidationIssues()->delete();
            $this->saveResult($upload, $result);
            $upload->uploadValidationIssues()->whereNotNull('suggested_value')->where('severity', 'warning')
                ->update(['resolution' => 'corrected', 'resolved_by' => $by->id, 'resolved_at' => now()]);
            AuditLogger::log('upload_fixes_applied', $upload);

            return $upload->refresh();
        });
    }

    /** Store the valid rows in case_counts. Rows with errors are skipped. */
    public function publish(User $by, DataUpload $upload): DataUpload
    {
        $this->assertOpen($upload);
        $fixes = $upload->uploadValidationIssues()->where('resolution', 'corrected')->exists();
        $result = $this->validator->validate(Storage::disk('local')->path($upload->stored_path), $this->existing(), applyFixes: $fixes);
        if (! $result['valid']) {
            throw ValidationException::withMessages(['upload' => 'There are no valid rows to publish.']);
        }

        return DB::transaction(function () use ($upload, $result) {
            $added = 0;
            $replaced = 0;
            $now = now();
            foreach ($result['valid'] as $v) {
                $start = CarbonImmutable::parse($v['ym'].'-01');
                $key = ['disease_id' => $v['disease_id'], 'barangay_id' => $v['barangay_id'], 'period_start' => $start->toDateString(),
                    'period_end' => $start->endOfMonth()->toDateString(), 'source' => 'cesu_annual'];
                $row = DB::table('case_counts')->where($key)->whereNull('center_report_id')->first();
                $values = ['period_type' => 'monthly', 'case_count' => $v['cases'], 'cat3_count' => $v['cat3'],
                    'data_upload_id' => $upload->id, 'updated_at' => $now];
                if (! $row) {
                    DB::table('case_counts')->insert($key + $values + ['created_at' => $now]);
                    $added++;
                } elseif ((int) $row->case_count !== $v['cases'] || $row->cat3_count != $v['cat3']) {
                    DB::table('case_counts')->where('id', $row->id)->update($values);
                    $replaced++;
                }
            }
            $upload->update([
                'status' => 'published',
                'published_at' => $now,
                'rows_added' => $added,
                'rows_replaced' => $replaced,
                'rows_skipped' => $result['total'] - count($result['valid']),
            ]);
            AuditLogger::log('upload_published', $upload, null, ['rows_added' => $added, 'rows_replaced' => $replaced]);

            return $upload->refresh();
        });
    }

    public function reject(User $by, DataUpload $upload, ?string $reason): DataUpload
    {
        $this->assertOpen($upload);
        $upload->update(['status' => 'rejected', 'notes' => trim(($upload->notes ? $upload->notes."\n" : '').'Rejected: '.$reason)]);

        return $upload;
    }

    // ---------------------------------------------------------------

    /** ['diseaseId|barangayId|YYYY-MM' => count] of the CESU monthly rows already stored. */
    public function existing(): array
    {
        return DB::table('case_counts')->where('source', 'cesu_annual')->where('period_type', 'monthly')
            ->get(['disease_id', 'barangay_id', 'period_start', 'case_count'])
            ->mapWithKeys(fn ($r) => [$r->disease_id.'|'.$r->barangay_id.'|'.substr($r->period_start, 0, 7) => (int) $r->case_count])
            ->all();
    }

    private function saveResult(DataUpload $upload, array $result): void
    {
        foreach (array_chunk($result['issues'], 500) as $chunk) {
            DB::table('upload_validation_issues')->insert(array_map(fn ($i) => $i + ['data_upload_id' => $upload->id], $chunk));
        }
        $errors = collect($result['issues'])->where('severity', 'error')->whereNotNull('source_row')->pluck('source_row')->unique()->count();
        $upload->update([
            'total_rows' => $result['total'],
            'valid_rows' => count($result['valid']),
            'issue_count' => count($result['issues']),
            'rows_skipped' => $errors,
            'status' => $errors ? 'needs_review' : 'validated',
            'validated_at' => now(),
        ]);
    }

    private function coverage(array $result): array
    {
        $yms = collect($result['valid'])->pluck('ym');
        if ($yms->isEmpty()) {
            $today = CarbonImmutable::now()->startOfMonth();

            return [$today->toDateString(), $today->toDateString()];
        }

        return [$yms->min().'-01', CarbonImmutable::parse($yms->max().'-01')->endOfMonth()->toDateString()];
    }

    private function hasPiiColumns(string $path): bool
    {
        $rows = $this->validator->readCsv($path);
        $head = array_map(fn ($h) => preg_replace('/[^a-z_]/', '', str_replace(' ', '_', strtolower(trim((string) $h)))), $rows[0] ?? []);

        return (bool) array_intersect($head, self::PII_HEADERS);
    }

    private function assertOpen(DataUpload $upload): void
    {
        if (in_array($upload->status, ['published', 'rejected'], true)) {
            throw ValidationException::withMessages(['upload' => "This upload is already {$upload->status}."]);
        }
    }
}
