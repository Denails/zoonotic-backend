<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table leptospirosis_details).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('leptospirosis_details', function (Blueprint $table) {
            $table->unsignedBigInteger('case_report_id')->primary();
            $table->unsignedBigInteger('exposure_barangay_id')->nullable();
            $table->unsignedBigInteger('exposure_purok_id')->nullable();
            $table->date('next_visit_date')->nullable();                            // follow-up shown in the patient portal
            $table->boolean('flood_exposure')->nullable();
            $table->enum('animal_contact', ['rat', 'livestock', 'dog', 'none', 'unknown'])->nullable();
            $table->enum('occupation_risk', ['farmer', 'fisher', 'sanitation', 'other', 'none'])->nullable();
            $table->enum('lab_test', ['mat', 'pcr', 'rdt', 'none'])->nullable();
            $table->enum('lab_result', ['positive', 'negative', 'pending'])->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('leptospirosis_details');
    }
};
