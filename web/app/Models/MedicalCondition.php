<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table medical_conditions). Safe to edit by hand.
/**
 * Medical history on the clerking sheet (immunocompromised -> IM regimen).
 */
class MedicalCondition extends Model
{
    protected $table = 'medical_conditions';

    public $timestamps = false;

    protected $fillable = [
        'name', 'is_immunocompromising',
    ];

    protected function casts(): array
    {
        return [
            'is_immunocompromising' => 'boolean',
        ];
    }

    public function patientMedicalConditions(): HasMany
    {
        return $this->hasMany(PatientMedicalCondition::class, 'medical_condition_id');
    }
}
