<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table center_operating_hours). Safe to edit by hand.
class CenterOperatingHour extends Model
{
    protected $table = 'center_operating_hours';

    public $timestamps = false;

    protected $fillable = [
        'center_id', 'day_of_week', 'open_time', 'close_time', 'is_closed',
    ];

    protected function casts(): array
    {
        return [
            'is_closed' => 'boolean',
        ];
    }

    public function center(): BelongsTo
    {
        return $this->belongsTo(Center::class, 'center_id');
    }
}
