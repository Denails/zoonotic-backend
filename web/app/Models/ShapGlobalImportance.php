<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table shap_global_importances). Safe to edit by hand.
/**
 * Global SHAP explanation: mean |SHAP| per feature across the city.
 */
class ShapGlobalImportance extends Model
{
    protected $table = 'shap_global_importances';

    public $timestamps = false;

    protected $fillable = [
        'ml_model_id', 'ml_model_feature_id', 'mean_abs_shap', 'rank_order',
    ];

    protected function casts(): array
    {
        return [
            'mean_abs_shap' => 'float',
        ];
    }

    public function mlModel(): BelongsTo
    {
        return $this->belongsTo(MlModel::class, 'ml_model_id');
    }

    public function mlModelFeature(): BelongsTo
    {
        return $this->belongsTo(MlModelFeature::class, 'ml_model_feature_id');
    }
}
