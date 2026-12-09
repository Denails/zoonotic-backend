<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table animal_bite_details). Safe to edit by hand.
/**
 * Animal bite / rabies exposure details (based on the ABTC registry and IBCM).
 */
class AnimalBiteDetail extends Model
{
    use Auditable;

    protected $table = 'animal_bite_details';

    protected $primaryKey = 'case_report_id';

    public $incrementing = false;

    public $timestamps = false;

    protected $fillable = [
        'case_report_id', 'incident_date', 'incident_time', 'incident_barangay_id',
        'incident_purok_id', 'incident_place', 'incident_description', 'provoked', 'skin_broken',
        'bled_spontaneously', 'multiple_wounds', 'wound_washed', 'auto_category',
        'exposure_category', 'category_overridden', 'override_reason', 'needs_treatment',
        'category_confirmed_by', 'category_confirmed_at', 'animal_id', 'animal_other',
        'animal_ownership', 'animal_vaccinated_12m', 'animal_observable_14d',
        'animal_behaving_normally', 'animal_status', 'prior_vaccination', 'prior_vaccination_date',
        'drug_allergy', 'regimen', 'vaccine_brand', 'vaccine_route', 'rig_type', 'rig_dose_iu',
        'erig_skin_test', 'tetanus_given', 'antibiotics_given', 'antibiotics_reason',
    ];

    protected function casts(): array
    {
        return [
            'incident_date' => 'date:Y-m-d',
            'multiple_wounds' => 'boolean',
            'wound_washed' => 'boolean',
            'category_overridden' => 'boolean',
            'needs_treatment' => 'boolean',
            'category_confirmed_at' => 'datetime',
            'prior_vaccination_date' => 'date:Y-m-d',
            'rig_dose_iu' => 'float',
            'antibiotics_given' => 'boolean',
        ];
    }

    public function caseReport(): BelongsTo
    {
        return $this->belongsTo(CaseReport::class, 'case_report_id');
    }

    public function incidentBarangay(): BelongsTo
    {
        return $this->belongsTo(Barangay::class, 'incident_barangay_id');
    }

    public function incidentPurok(): BelongsTo
    {
        return $this->belongsTo(Purok::class, 'incident_purok_id');
    }

    public function animal(): BelongsTo
    {
        return $this->belongsTo(Animal::class, 'animal_id');
    }

    public function categoryConfirmedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'category_confirmed_by');
    }

    public function animalBiteExposures(): HasMany
    {
        return $this->hasMany(AnimalBiteExposure::class, 'case_report_id', 'case_report_id');
    }

    public function animalBiteWoundSites(): HasMany
    {
        return $this->hasMany(AnimalBiteWoundSite::class, 'case_report_id', 'case_report_id');
    }
}
