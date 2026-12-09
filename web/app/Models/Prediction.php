<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

// Generated from schema v4 (table predictions). Safe to edit by hand.
/**
 * Predicted risk of one barangay in one run (feeds the predictive map view).
 */
class Prediction extends Model
{
    protected $table = 'predictions';

    const UPDATED_AT = null;

    protected $fillable = [
        'prediction_run_id', 'barangay_id', 'target_month', 'prob_low', 'prob_moderate',
        'prob_high', 'predicted_probability', 'risk_level', 'is_alert', 'predicted_cases', 'trend',
    ];

    protected function casts(): array
    {
        return [
            'target_month' => 'date:Y-m-d',
            'prob_low' => 'float',
            'prob_moderate' => 'float',
            'prob_high' => 'float',
            'predicted_probability' => 'float',
            'is_alert' => 'boolean',
        ];
    }

    public function predictionRun(): BelongsTo
    {
        return $this->belongsTo(PredictionRun::class, 'prediction_run_id');
    }

    public function barangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'barangay_id');
    }

    public function shapLocalValues(): HasMany
    {
        return $this->hasMany(ShapLocalValue::class, 'prediction_id');
    }

    public function alert(): HasOne
    {
        return $this->hasOne(Alert::class, 'prediction_id');
    }
}
