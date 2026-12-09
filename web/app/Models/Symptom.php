<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table symptoms). Safe to edit by hand.
/**
 * Symptoms and exposure items. is_custom = added by the CHO.
 */
class Symptom extends Model
{
    use Auditable;

    protected $table = 'symptoms';

    public $timestamps = false;

    protected $fillable = [
        'code', 'item_type', 'sort_order', 'is_custom', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_custom' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function symptomTranslations(): HasMany
    {
        return $this->hasMany(SymptomTranslation::class, 'symptom_id');
    }

    public function diseaseSymptoms(): HasMany
    {
        return $this->hasMany(DiseaseSymptom::class, 'symptom_id');
    }
}
