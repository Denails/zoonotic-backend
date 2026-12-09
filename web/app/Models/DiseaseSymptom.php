<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table disease_symptoms). Safe to edit by hand.
/**
 * Which symptoms belong to which disease. Key signs weigh double when the
 * app ranks diseases (fit = matched weight / total weight).
 */
class DiseaseSymptom extends Model
{
    use Auditable;

    protected $table = 'disease_symptoms';

    // Composite primary key (disease_id, symptom_id): Eloquent has no composite keys,
    // so insert with create() and update or delete with where(...) queries.
    protected $primaryKey = null;

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = [
        'disease_id', 'symptom_id', 'weight', 'is_key_sign', 'is_red_flag', 'severity',
        'severity_basis',
    ];

    protected function casts(): array
    {
        return [
            'weight' => 'float',
            'is_key_sign' => 'boolean',
            'is_red_flag' => 'boolean',
        ];
    }

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function symptom(): BelongsTo
    {
        return $this->belongsTo(Symptom::class, 'symptom_id');
    }
}
