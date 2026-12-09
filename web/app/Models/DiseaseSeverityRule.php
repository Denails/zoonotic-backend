<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table disease_severity_rules). Safe to edit by hand.
/**
 * What Mild, Moderate and Severe mean for a disease, and the guideline it
 * is based on. Shown in the Symptom Checker as "How severity is decided".
 */
class DiseaseSeverityRule extends Model
{
    protected $table = 'disease_severity_rules';

    protected $primaryKey = 'disease_id';

    public $incrementing = false;

    const CREATED_AT = null;

    protected $fillable = [
        'disease_id', 'reference_source', 'mild_rule', 'moderate_rule', 'severe_rule',
        'updated_by',
    ];

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
