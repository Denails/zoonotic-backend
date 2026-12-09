<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table case_counts). Safe to edit by hand.
/**
 * Aggregated, de-identified case counts per disease, barangay and period.
 * Two sources: the CESU year-end file (Appendix B, source 'cesu_annual')
 * and monthly center reports (source 'center_monthly'). CESU totals
 * already include what centers reported, so v_yearly_cases uses CESU
 * rows for a year once they exist and approved center rows before that.
 * Periods are date ranges so partial years (2026 Jan-Jun) and months fit.
 */
class CaseCount extends Model
{
    use Auditable;

    protected $table = 'case_counts';

    protected $fillable = [
        'disease_id', 'barangay_id', 'period_type', 'period_start', 'period_end', 'case_count',
        'cat3_count', 'death_count', 'source', 'data_upload_id', 'center_report_id',
    ];

    protected function casts(): array
    {
        return [
            'period_start' => 'date:Y-m-d',
            'period_end' => 'date:Y-m-d',
        ];
    }

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function barangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'barangay_id');
    }

    public function dataUpload(): BelongsTo
    {
        return $this->belongsTo(DataUpload::class, 'data_upload_id');
    }

    public function centerReport(): BelongsTo
    {
        return $this->belongsTo(CenterReport::class, 'center_report_id');
    }
}
