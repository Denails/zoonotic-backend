<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table leptospirosis_details). Safe to edit by hand.
class LeptospirosisDetail extends Model
{
    protected $table = 'leptospirosis_details';

    protected $primaryKey = 'case_report_id';

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = [
        'case_report_id', 'exposure_barangay_id', 'exposure_purok_id', 'next_visit_date',
        'flood_exposure', 'animal_contact', 'occupation_risk', 'lab_test', 'lab_result',
    ];

    protected function casts(): array
    {
        return [
            'next_visit_date' => 'date:Y-m-d',
            'flood_exposure' => 'boolean',
        ];
    }

    public function caseReport(): BelongsTo
    {
        return $this->belongsTo(CaseReport::class, 'case_report_id');
    }

    public function exposureBarangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'exposure_barangay_id');
    }

    public function exposurePurok(): BelongsTo
    {
        return $this->belongsTo(Purok::class, 'exposure_purok_id');
    }
}
