<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table animal_bite_exposures). Safe to edit by hand.
/**
 * One case can have several exposure types.
 */
class AnimalBiteExposure extends Model
{
    protected $table = 'animal_bite_exposures';

    // Composite primary key (case_report_id, exposure_type_id): Eloquent has no composite keys,
    // so insert with create() and update or delete with where(...) queries.
    protected $primaryKey = null;

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = [
        'case_report_id', 'exposure_type_id', 'derived_category',
    ];

    public function caseReport(): BelongsTo
    {
        return $this->belongsTo(AnimalBiteDetail::class, 'case_report_id', 'case_report_id');
    }

    public function exposureType(): BelongsTo
    {
        return $this->belongsTo(ExposureType::class, 'exposure_type_id');
    }
}
