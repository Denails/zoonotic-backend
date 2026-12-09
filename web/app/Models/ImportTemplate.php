<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table import_templates). Safe to edit by hand.
/**
 * Known file layouts that can be imported without re-encoding
 * (FHSIS M2 consolidated sheet, PIDSR line list, Animal Bite registry).
 */
class ImportTemplate extends Model
{
    protected $table = 'import_templates';

    protected $fillable = [
        'name', 'template_type', 'file_format', 'granularity', 'column_mapping', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'column_mapping' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function dataUploads(): HasMany
    {
        return $this->hasMany(DataUpload::class, 'import_template_id');
    }
}
