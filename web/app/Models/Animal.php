<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table animals). Safe to edit by hand.
/**
 * Animals that can carry the zoonotic diseases. is_custom = added by the CHO.
 */
class Animal extends Model
{
    use Auditable;

    protected $table = 'animals';

    const UPDATED_AT = null;

    protected $fillable = [
        'name', 'is_custom', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'is_custom' => 'boolean',
        ];
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function animalBiteDetails(): HasMany
    {
        return $this->hasMany(AnimalBiteDetail::class, 'animal_id');
    }

    public function diseaseAnimals(): HasMany
    {
        return $this->hasMany(DiseaseAnimal::class, 'animal_id');
    }
}
