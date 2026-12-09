<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table health_content_translations). Safe to edit by hand.
class HealthContentTranslation extends Model
{
    protected $table = 'health_content_translations';

    public $timestamps = false;

    protected $fillable = [
        'health_content_id', 'locale', 'title', 'body',
    ];

    public function healthContent(): BelongsTo
    {
        return $this->belongsTo(HealthContent::class, 'health_content_id');
    }
}
