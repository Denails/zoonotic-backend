<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table alerts). Safe to edit by hand.
/**
 * Raised automatically when a prediction reaches 'high'.
 */
class Alert extends Model
{
    use Auditable;

    protected $table = 'alerts';

    const UPDATED_AT = null;

    protected $fillable = [
        'prediction_id', 'title', 'message', 'probability_high', 'top_factors', 'status',
        'sent_by', 'sent_at', 'reviewed_by', 'reviewed_at', 'action_notes',
    ];

    protected function casts(): array
    {
        return [
            'probability_high' => 'float',
            'top_factors' => 'array',
            'sent_at' => 'datetime',
            'reviewed_at' => 'datetime',
        ];
    }

    public function prediction(): BelongsTo
    {
        return $this->belongsTo(Prediction::class, 'prediction_id');
    }

    public function reviewedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'reviewed_by');
    }

    public function sentBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sent_by');
    }

    public function alertRecipients(): HasMany
    {
        return $this->hasMany(AlertRecipient::class, 'alert_id');
    }

    public function healthAdvisories(): HasMany
    {
        return $this->hasMany(HealthAdvisory::class, 'alert_id');
    }
}
