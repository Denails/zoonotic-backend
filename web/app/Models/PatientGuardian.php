<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table patient_guardians). Safe to edit by hand.
/**
 * Guardian of a minor (required under 18) or of an adult who needs one.
 */
class PatientGuardian extends Model
{
    use Auditable;

    /** Personal data: audit_logs keeps "***" instead of the value. */
    protected array $auditMask = ['full_name', 'mobile_number', 'house_no', 'street_address', 'birthdate'];

    protected $table = 'patient_guardians';

    protected $fillable = [
        'patient_id', 'full_name', 'relationship', 'sex', 'birthdate', 'mobile_number',
        'barangay_id', 'purok_id', 'house_no', 'street_address', 'is_primary',
    ];

    protected function casts(): array
    {
        return [
            'birthdate' => 'date:Y-m-d',
            'is_primary' => 'boolean',
        ];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_id');
    }

    public function barangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'barangay_id');
    }

    public function purok(): BelongsTo
    {
        return $this->belongsTo(Purok::class, 'purok_id');
    }
}
