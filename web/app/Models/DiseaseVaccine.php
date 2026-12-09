<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table disease_vaccines). Safe to edit by hand.
/**
 * Vaccines, immune globulins and medicines per disease, with the schedule
 * days used to make the patient's dated schedule.
 */
class DiseaseVaccine extends Model
{
    use Auditable;

    protected $table = 'disease_vaccines';

    protected $fillable = [
        'disease_id', 'name', 'kind', 'route_dose', 'schedule_days', 'notes', 'sort_order',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function vaccinationSchedules(): HasMany
    {
        return $this->hasMany(VaccinationSchedule::class, 'disease_vaccine_id');
    }
}
