<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table patient_medical_conditions). Safe to edit by hand.
class PatientMedicalCondition extends Model
{
    protected $table = 'patient_medical_conditions';

    // Composite primary key (patient_id, medical_condition_id): Eloquent has no composite keys,
    // so insert with create() and update or delete with where(...) queries.
    protected $primaryKey = null;

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = [
        'patient_id', 'medical_condition_id', 'noted_at',
    ];

    protected function casts(): array
    {
        return [
            'noted_at' => 'date:Y-m-d',
        ];
    }

    public function patient(): BelongsTo
    {
        return $this->belongsTo(Patient::class, 'patient_id');
    }

    public function medicalCondition(): BelongsTo
    {
        return $this->belongsTo(MedicalCondition::class, 'medical_condition_id');
    }
}
