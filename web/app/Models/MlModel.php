<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table ml_models). Safe to edit by hand.
/**
 * One row per trained model version. One XGBoost model per disease.
 */
class MlModel extends Model
{
    use Auditable;

    protected $table = 'ml_models';

    /** Server file path: not sent to the browser. */
    protected $hidden = ['artifact_path'];

    protected $fillable = [
        'disease_id', 'version', 'algorithm', 'objective', 'class_rule', 'alert_threshold',
        'artifact_path', 'hyperparameters', 'train_start', 'train_end', 'test_start', 'test_end',
        'shap_base_value', 'shap_base_values', 'status', 'trained_by', 'trained_at',
        'activated_by', 'activated_at', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'alert_threshold' => 'float',
            'hyperparameters' => 'array',
            'train_start' => 'date:Y-m-d',
            'train_end' => 'date:Y-m-d',
            'test_start' => 'date:Y-m-d',
            'test_end' => 'date:Y-m-d',
            'shap_base_value' => 'float',
            'shap_base_values' => 'array',
            'trained_at' => 'datetime',
            'activated_at' => 'datetime',
        ];
    }

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function trainedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'trained_by');
    }

    public function activatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'activated_by');
    }

    public function mlModelTrainingData(): HasMany
    {
        return $this->hasMany(MlModelTrainingData::class, 'ml_model_id');
    }

    public function mlModelFeatures(): HasMany
    {
        return $this->hasMany(MlModelFeature::class, 'ml_model_id');
    }

    public function mlModelEvaluations(): HasMany
    {
        return $this->hasMany(MlModelEvaluation::class, 'ml_model_id');
    }

    public function shapGlobalImportances(): HasMany
    {
        return $this->hasMany(ShapGlobalImportance::class, 'ml_model_id');
    }

    public function predictionRuns(): HasMany
    {
        return $this->hasMany(PredictionRun::class, 'ml_model_id');
    }
}
