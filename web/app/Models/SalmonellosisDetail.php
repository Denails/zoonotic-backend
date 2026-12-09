<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table salmonellosis_details). Safe to edit by hand.
class SalmonellosisDetail extends Model
{
    protected $table = 'salmonellosis_details';

    protected $primaryKey = 'case_report_id';

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = [
        'case_report_id', 'suspected_food_source', 'water_source', 'part_of_cluster',
        'next_visit_date', 'lab_test', 'lab_result',
    ];

    protected function casts(): array
    {
        return [
            'part_of_cluster' => 'boolean',
            'next_visit_date' => 'date:Y-m-d',
        ];
    }

    public function caseReport(): BelongsTo
    {
        return $this->belongsTo(CaseReport::class, 'case_report_id');
    }
}
