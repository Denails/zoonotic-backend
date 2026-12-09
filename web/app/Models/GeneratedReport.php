<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table generated_reports). Safe to edit by hand.
class GeneratedReport extends Model
{
    protected $table = 'generated_reports';

    public $timestamps = false;

    protected $fillable = [
        'report_type', 'title', 'filters', 'file_format', 'file_path', 'generated_by',
        'generated_at',
    ];

    protected function casts(): array
    {
        return [
            'filters' => 'array',
            'generated_at' => 'datetime',
        ];
    }

    public function generatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'generated_by');
    }
}
