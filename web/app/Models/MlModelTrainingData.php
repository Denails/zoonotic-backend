<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table ml_model_training_data). Safe to edit by hand.
/**
 * Which published uploads a model was trained on (traceability / retraining).
 */
class MlModelTrainingData extends Model
{
    protected $table = 'ml_model_training_data';

    // Composite primary key (ml_model_id, data_upload_id): Eloquent has no composite keys,
    // so insert with create() and update or delete with where(...) queries.
    protected $primaryKey = null;

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = [
        'ml_model_id', 'data_upload_id',
    ];

    public function mlModel(): BelongsTo
    {
        return $this->belongsTo(MlModel::class, 'ml_model_id');
    }

    public function dataUpload(): BelongsTo
    {
        return $this->belongsTo(DataUpload::class, 'data_upload_id');
    }
}
