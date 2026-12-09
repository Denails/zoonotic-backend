<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table risk_thresholds). Safe to edit by hand.
/**
 * Cut-offs for High / Mid / Low on the risk map. The official method is
 * 'fixed': fixed cut-offs on the XGBoost probability (default Mid >= 0.33,
 * High >= 0.66), set by the CHO from validation results. 'jenks' and
 * 'quantile' are only for comparison and are computed, not stored.
 * 'descriptive' compares case counts, 'predictive' compares probability.
 */
class RiskThreshold extends Model
{
    use Auditable;

    protected $table = 'risk_thresholds';

    const CREATED_AT = null;

    protected $fillable = [
        'disease_id', 'view_type', 'method', 'risk_level', 'min_value', 'max_value', 'color_hex',
        'basis', 'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'min_value' => 'float',
            'max_value' => 'float',
        ];
    }

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
