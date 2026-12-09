<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table disease_icd_codes). Safe to edit by hand.
/**
 * ICD-10 codes used in FHSIS / PIDSR files, used to map imported rows
 * (e.g. A27 -> Leptospirosis; T14.1, W53, W54, W55 -> Animal bite).
 */
class DiseaseIcdCode extends Model
{
    protected $table = 'disease_icd_codes';

    public $timestamps = false;

    protected $fillable = [
        'disease_id', 'icd10_code', 'description',
    ];

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }
}
