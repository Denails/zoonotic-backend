<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table body_regions). Safe to edit by hand.
/**
 * Parts of the 3D body model. zone drives the rules: 'head' (Category II
 * on head / neck is managed as III) and 'hand','face','genital' (antibiotics).
 */
class BodyRegion extends Model
{
    protected $table = 'body_regions';

    public $timestamps = false;

    protected $fillable = [
        'code', 'label', 'side', 'zone', 'sort_order',
    ];

    public function animalBiteWoundSites(): HasMany
    {
        return $this->hasMany(AnimalBiteWoundSite::class, 'body_region_id');
    }
}
