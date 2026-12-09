<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table barangays).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * The 26 barangays of General Santos City. Map polygons are stored as
     * GeoJSON for Leaflet.js; the centroid is used for radius-based zones.
     */
    public function up(): void
    {
        Schema::create('barangays', function (Blueprint $table) {
            $table->id();
            $table->string('psgc_code', 10)->nullable()->unique('psgc_code');  // PSA geographic code
            $table->string('name', 100)->unique('name');                       // e.g. 'Dadiangas West'
            $table->string('short_name', 50)->nullable();                      // label in CESU sheets, e.g. 'WEST'
            $table->enum('classification', ['urban', 'rural'])->nullable();
            $table->decimal('centroid_lat', 9, 6)->nullable();
            $table->decimal('centroid_lng', 9, 6)->nullable();
            $table->json('boundary_geojson')->nullable();
            $table->decimal('land_area_sq_km', 10, 3)->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('barangays');
    }
};
