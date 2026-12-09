<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

// Generated from schema v4 (table backup_logs). Safe to edit by hand.
class BackupLog extends Model
{
    protected $table = 'backup_logs';

    public $timestamps = false;

    protected $fillable = [
        'backup_type', 'file_path', 'size_bytes', 'sha256', 'is_encrypted', 'status', 'started_at',
        'finished_at',
    ];

    protected function casts(): array
    {
        return [
            'is_encrypted' => 'boolean',
            'started_at' => 'datetime',
            'finished_at' => 'datetime',
        ];
    }
}
