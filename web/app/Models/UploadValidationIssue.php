<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table upload_validation_issues). Safe to edit by hand.
/**
 * Row-level problems found by the validation pipeline.
 */
class UploadValidationIssue extends Model
{
    protected $table = 'upload_validation_issues';

    public $timestamps = false;

    protected $fillable = [
        'data_upload_id', 'source_row', 'column_name', 'issue_type', 'severity', 'raw_value',
        'suggested_value', 'message', 'resolution', 'resolved_by', 'resolved_at',
    ];

    protected function casts(): array
    {
        return [
            'resolved_at' => 'datetime',
        ];
    }

    public function dataUpload(): BelongsTo
    {
        return $this->belongsTo(DataUpload::class, 'data_upload_id');
    }

    public function resolvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'resolved_by');
    }
}
