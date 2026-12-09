<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table disease_icd_codes).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * ICD-10 codes used in FHSIS / PIDSR files, used to map imported rows
     * (e.g. A27 -> Leptospirosis; T14.1, W53, W54, W55 -> Animal bite).
     */
    public function up(): void
    {
        Schema::create('disease_icd_codes', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('disease_id');
            $table->string('icd10_code', 10)->unique('icd10_code');
            $table->string('description', 255)->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('disease_icd_codes');
    }
};
