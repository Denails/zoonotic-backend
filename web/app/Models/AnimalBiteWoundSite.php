<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table animal_bite_wound_sites). Safe to edit by hand.
/**
 * Site of wound: every body part the nurse clicked (shown red).
 */
class AnimalBiteWoundSite extends Model
{
    protected $table = 'animal_bite_wound_sites';

    // Composite primary key (case_report_id, body_region_id): Eloquent has no composite keys,
    // so insert with create() and update or delete with where(...) queries.
    protected $primaryKey = null;

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = [
        'case_report_id', 'body_region_id',
    ];

    public function caseReport(): BelongsTo
    {
        return $this->belongsTo(AnimalBiteDetail::class, 'case_report_id', 'case_report_id');
    }

    public function bodyRegion(): BelongsTo
    {
        return $this->belongsTo(BodyRegion::class, 'body_region_id');
    }
}
