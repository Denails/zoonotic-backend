<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table case_field_values). Safe to edit by hand.
/**
 * The nurse's answers to those questions, one row per case and field.
 */
class CaseFieldValue extends Model
{
    protected $table = 'case_field_values';

    // Composite primary key (case_report_id, field_id): Eloquent has no composite keys,
    // so insert with create() and update or delete with where(...) queries.
    protected $primaryKey = null;

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = [
        'case_report_id', 'field_id', 'value_text',
    ];

    public function caseReport(): BelongsTo
    {
        return $this->belongsTo(CaseReport::class, 'case_report_id');
    }

    public function field(): BelongsTo
    {
        return $this->belongsTo(DiseaseFormField::class, 'field_id');
    }
}
