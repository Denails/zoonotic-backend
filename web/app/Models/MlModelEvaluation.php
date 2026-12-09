<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table ml_model_evaluations). Safe to edit by hand.
/**
 * Accuracy, precision, recall, F1, ROC-AUC and confusion matrix per split.
 */
class MlModelEvaluation extends Model
{
    protected $table = 'ml_model_evaluations';

    public $timestamps = false;

    protected $fillable = [
        'ml_model_id', 'split', 'eval_start', 'eval_end', 'accuracy', 'precision_score',
        'recall_score', 'f1_score', 'roc_auc', 'confusion_matrix', 'per_class_metrics',
        'sample_size', 'evaluated_at',
    ];

    protected function casts(): array
    {
        return [
            'eval_start' => 'date:Y-m-d',
            'eval_end' => 'date:Y-m-d',
            'accuracy' => 'float',
            'precision_score' => 'float',
            'recall_score' => 'float',
            'f1_score' => 'float',
            'roc_auc' => 'float',
            'confusion_matrix' => 'array',
            'per_class_metrics' => 'array',
            'evaluated_at' => 'datetime',
        ];
    }

    public function mlModel(): BelongsTo
    {
        return $this->belongsTo(MlModel::class, 'ml_model_id');
    }
}
