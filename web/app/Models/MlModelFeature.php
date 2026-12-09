<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table ml_model_features). Safe to edit by hand.
/**
 * Input features of each model version, with readable labels for SHAP.
 */
class MlModelFeature extends Model
{
    protected $table = 'ml_model_features';

    public $timestamps = false;

    protected $fillable = [
        'ml_model_id', 'feature_key', 'display_label', 'source',
    ];

    public function mlModel(): BelongsTo
    {
        return $this->belongsTo(MlModel::class, 'ml_model_id');
    }

    public function shapGlobalImportances(): HasMany
    {
        return $this->hasMany(ShapGlobalImportance::class, 'ml_model_feature_id');
    }

    public function shapLocalValues(): HasMany
    {
        return $this->hasMany(ShapLocalValue::class, 'ml_model_feature_id');
    }
}
