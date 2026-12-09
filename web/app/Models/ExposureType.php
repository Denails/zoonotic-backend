<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table exposure_types). Safe to edit by hand.
/**
 * Ways rabies can enter the body (bite, scratch, lick on broken skin,
 * mucosa, bat, carcass, raw meat, transplant, aerosol ...).
 * base_category is NULL when the category depends on an answer
 * (bite: skin broken? scratch: bled?).
 */
class ExposureType extends Model
{
    protected $table = 'exposure_types';

    public $timestamps = false;

    protected $fillable = [
        'code', 'label', 'base_category', 'rule_note', 'sort_order', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function animalBiteExposures(): HasMany
    {
        return $this->hasMany(AnimalBiteExposure::class, 'exposure_type_id');
    }
}
