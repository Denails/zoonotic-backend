<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table shap_local_values). Safe to edit by hand.
/**
 * Local SHAP explanation: contribution of each feature to one prediction.
 */
class ShapLocalValue extends Model
{
    protected $table = 'shap_local_values';

    public $timestamps = false;

    protected $fillable = [
        'prediction_id', 'ml_model_feature_id', 'class_label', 'feature_value', 'shap_value',
        'rank_order',
    ];

    protected function casts(): array
    {
        return [
            'feature_value' => 'float',
            'shap_value' => 'float',
        ];
    }

    public function prediction(): BelongsTo
    {
        return $this->belongsTo(Prediction::class, 'prediction_id');
    }

    public function mlModelFeature(): BelongsTo
    {
        return $this->belongsTo(MlModelFeature::class, 'ml_model_feature_id');
    }
}
