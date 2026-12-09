<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table alert_recipients). Safe to edit by hand.
class AlertRecipient extends Model
{
    protected $table = 'alert_recipients';

    // Composite primary key (alert_id, user_id, channel): Eloquent has no composite keys,
    // so insert with create() and update or delete with where(...) queries.
    protected $primaryKey = null;

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = [
        'alert_id', 'user_id', 'channel', 'delivery_status', 'sent_at', 'read_at',
    ];

    protected function casts(): array
    {
        return [
            'sent_at' => 'datetime',
            'read_at' => 'datetime',
        ];
    }

    public function alert(): BelongsTo
    {
        return $this->belongsTo(Alert::class, 'alert_id');
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
