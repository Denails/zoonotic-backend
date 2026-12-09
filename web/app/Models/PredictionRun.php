<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table prediction_runs). Safe to edit by hand.
/**
 * One batch of predictions for a target year (or period) with one model.
 */
class PredictionRun extends Model
{
    use Auditable;

    protected $table = 'prediction_runs';

    public $timestamps = false;

    protected $fillable = [
        'ml_model_id', 'target_start', 'target_end', 'status', 'is_published', 'run_by',
        'reviewed_by', 'started_at', 'completed_at',
    ];

    protected function casts(): array
    {
        return [
            'target_start' => 'date:Y-m-d',
            'target_end' => 'date:Y-m-d',
            'is_published' => 'boolean',
            'started_at' => 'datetime',
            'completed_at' => 'datetime',
        ];
    }

    public function mlModel(): BelongsTo
    {
        return $this->belongsTo(MlModel::class, 'ml_model_id');
    }

    public function runBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'run_by');
    }

    public function reviewedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function predictions(): HasMany
    {
        return $this->hasMany(Prediction::class, 'prediction_run_id');
    }
}
