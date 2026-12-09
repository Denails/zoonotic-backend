<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table barangays). Safe to edit by hand.
/**
 * The 26 barangays of General Santos City. Map polygons are stored as
 * GeoJSON for Leaflet.js; the centroid is used for radius-based zones.
 */
class Barangay extends Model
{
    protected $table = 'barangays';

    protected $fillable = [
        'psgc_code', 'name', 'short_name', 'classification', 'centroid_lat', 'centroid_lng',
        'boundary_geojson', 'land_area_sq_km', 'is_active',
    ];

    protected function casts(): array
    {
        return [
            'centroid_lat' => 'float',
            'centroid_lng' => 'float',
            'boundary_geojson' => 'array',
            'land_area_sq_km' => 'float',
            'is_active' => 'boolean',
        ];
    }

    public function puroks(): HasMany
    {
        return $this->hasMany(Purok::class, 'barangay_id');
    }

    public function centers(): HasMany
    {
        return $this->hasMany(Center::class, 'barangay_id');
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class, 'barangay_id');
    }

    public function caseCounts(): HasMany
    {
        return $this->hasMany(CaseCount::class, 'barangay_id');
    }

    public function caseReports(): HasMany
    {
        return $this->hasMany(CaseReport::class, 'barangay_id');
    }

    public function predictions(): HasMany
    {
        return $this->hasMany(Prediction::class, 'barangay_id');
    }

    public function alertDesignations(): HasMany
    {
        return $this->hasMany(AlertDesignation::class, 'barangay_id');
    }

    public function patients(): HasMany
    {
        return $this->hasMany(Patient::class, 'barangay_id');
    }

    public function patientGuardians(): HasMany
    {
        return $this->hasMany(PatientGuardian::class, 'barangay_id');
    }

    public function healthAdvisories(): HasMany
    {
        return $this->hasMany(HealthAdvisory::class, 'barangay_id');
    }
}
