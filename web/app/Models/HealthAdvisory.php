<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table health_advisories). Safe to edit by hand.
/**
 * Advisories written from the knowledge base for an early warning.
 */
class HealthAdvisory extends Model
{
    use Auditable;

    protected $table = 'health_advisories';

    protected $fillable = [
        'alert_id', 'disease_id', 'barangay_id', 'title', 'body', 'source_passages', 'status',
        'approved_by', 'approved_at',
    ];

    protected function casts(): array
    {
        return [
            'source_passages' => 'array',
            'approved_at' => 'datetime',
        ];
    }

    public function alert(): BelongsTo
    {
        return $this->belongsTo(Alert::class, 'alert_id');
    }

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function barangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'barangay_id');
    }

    public function approvedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }
}
