<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table data_uploads). Safe to edit by hand.
class DataUpload extends Model
{
    use Auditable;

    protected $table = 'data_uploads';

    protected $fillable = [
        'uploaded_by', 'import_template_id', 'source_office', 'disease_id', 'coverage_start',
        'coverage_end', 'original_filename', 'stored_path', 'file_sha256', 'total_rows',
        'valid_rows', 'issue_count', 'rows_added', 'rows_replaced', 'rows_skipped', 'pii_removed',
        'status', 'validated_at', 'published_at', 'notes',
    ];

    protected function casts(): array
    {
        return [
            'coverage_start' => 'date:Y-m-d',
            'coverage_end' => 'date:Y-m-d',
            'pii_removed' => 'boolean',
            'validated_at' => 'datetime',
            'published_at' => 'datetime',
        ];
    }

    public function uploadedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    public function importTemplate(): BelongsTo
    {
        return $this->belongsTo(ImportTemplate::class, 'import_template_id');
    }

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function uploadValidationIssues(): HasMany
    {
        return $this->hasMany(UploadValidationIssue::class, 'data_upload_id');
    }

    public function caseCounts(): HasMany
    {
        return $this->hasMany(CaseCount::class, 'data_upload_id');
    }

    public function caseReports(): HasMany
    {
        return $this->hasMany(CaseReport::class, 'data_upload_id');
    }

    public function mlModelTrainingData(): HasMany
    {
        return $this->hasMany(MlModelTrainingData::class, 'data_upload_id');
    }
}
