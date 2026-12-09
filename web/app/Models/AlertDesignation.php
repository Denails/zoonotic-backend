<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table alert_designations). Safe to edit by hand.
/**
 * Who is a "designated health personnel" for which disease / barangay.
 */
class AlertDesignation extends Model
{
    protected $table = 'alert_designations';

    const UPDATED_AT = null;

    protected $fillable = [
        'user_id', 'disease_id', 'barangay_id', 'channel',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function barangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'barangay_id');
    }
}
