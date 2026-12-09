<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

// Generated from schema v4 (table diseases). Safe to edit by hand.
/**
 * Diseases / conditions in scope. Animal bite exposure is kept separate
 * from confirmed rabies because the CHO data counts bites (ICD-10 T14.1).
 */
class Disease extends Model
{
    use Auditable;

    public const ANIMAL_BITE = 'ANIMAL_BITE';

    public const RABIES = 'RABIES';

    public const LEPTOSPIROSIS = 'LEPTOSPIROSIS';

    public const SALMONELLOSIS = 'SALMONELLOSIS';

    public static function idFor(string $code): int
    {
        return (int) static::where('code', $code)->value('id');
    }

    protected $table = 'diseases';

    protected $fillable = [
        'code', 'name', 'pathogen_type', 'is_predicted', 'map_color_hex', 'in_study',
        'causative_agent', 'transmission', 'description', 'is_custom', 'created_by', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_predicted' => 'boolean',
            'in_study' => 'boolean',
            'is_custom' => 'boolean',
            'is_active' => 'boolean',
        ];
    }

    public function diseaseIcdCodes(): HasMany
    {
        return $this->hasMany(DiseaseIcdCode::class, 'disease_id');
    }

    public function dataUploads(): HasMany
    {
        return $this->hasMany(DataUpload::class, 'disease_id');
    }

    public function caseCounts(): HasMany
    {
        return $this->hasMany(CaseCount::class, 'disease_id');
    }

    public function caseReports(): HasMany
    {
        return $this->hasMany(CaseReport::class, 'disease_id');
    }

    public function mlModels(): HasMany
    {
        return $this->hasMany(MlModel::class, 'disease_id');
    }

    public function riskThresholds(): HasMany
    {
        return $this->hasMany(RiskThreshold::class, 'disease_id');
    }

    public function alertDesignations(): HasMany
    {
        return $this->hasMany(AlertDesignation::class, 'disease_id');
    }

    public function diseaseSymptoms(): HasMany
    {
        return $this->hasMany(DiseaseSymptom::class, 'disease_id');
    }

    public function diseaseAnimals(): HasMany
    {
        return $this->hasMany(DiseaseAnimal::class, 'disease_id');
    }

    public function diseaseSeverityRule(): HasOne
    {
        return $this->hasOne(DiseaseSeverityRule::class, 'disease_id');
    }

    public function diseaseFormFields(): HasMany
    {
        return $this->hasMany(DiseaseFormField::class, 'disease_id');
    }

    public function diseaseVaccines(): HasMany
    {
        return $this->hasMany(DiseaseVaccine::class, 'disease_id');
    }

    public function healthContents(): HasMany
    {
        return $this->hasMany(HealthContent::class, 'disease_id');
    }

    public function knowledgeDocuments(): HasMany
    {
        return $this->hasMany(KnowledgeDocument::class, 'disease_id');
    }

    public function healthAdvisories(): HasMany
    {
        return $this->hasMany(HealthAdvisory::class, 'disease_id');
    }
}
