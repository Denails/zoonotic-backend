<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table patient_transfers). Safe to edit by hand.
/**
 * Center-to-center transfer of a patient. Handled by the Co-Admins (center
 * owners): the receiving Co-Admin accepts or declines. Not the CHO / CESU.
 */
class PatientTransfer extends Model
{
    use Auditable;

    protected $table = 'patient_transfers';

    public $timestamps = false;

    protected $fillable = [
        'patient_id', 'from_center_id', 'to_center_id', 'reason', 'status', 'requested_by',
        'requested_at', 'decided_by', 'decided_at', 'decline_reason',
    ];

    protected function casts(): array
    {
        return [
            'requested_at' => 'datetime',
            'decided_at' => 'datetime',
        ];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_id');
    }

    public function fromCenter(): BelongsTo
    {
        return $this->belongsTo(Center::class, 'from_center_id');
    }

    public function toCenter(): BelongsTo
    {
        return $this->belongsTo(Center::class, 'to_center_id');
    }

    public function requestedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'requested_by');
    }

    public function decidedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'decided_by');
    }
}
