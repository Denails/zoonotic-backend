<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table center_reports). Safe to edit by hand.
/**
 * Monthly report from a reporting center (ABTC, hospital, clinic): one per
 * center per month. Its counts per disease and barangay of residence are
 * rows in case_counts (source = 'center_monthly'). Staff submit it; the
 * CHO approves it or returns it with a reason. No patient details.
 */
class CenterReport extends Model
{
    use Auditable;

    protected $table = 'center_reports';

    protected $fillable = [
        'center_id', 'report_month', 'status', 'submitted_by', 'submitted_at', 'reviewed_by',
        'reviewed_at', 'return_reason', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'report_month' => 'date:Y-m-d',
            'submitted_at' => 'datetime',
            'reviewed_at' => 'datetime',
        ];
    }

    public function center(): BelongsTo
    {
        return $this->belongsTo(Center::class, 'center_id');
    }

    public function submittedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function reviewedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function caseCounts(): HasMany
    {
        return $this->hasMany(CaseCount::class, 'center_report_id');
    }
}
