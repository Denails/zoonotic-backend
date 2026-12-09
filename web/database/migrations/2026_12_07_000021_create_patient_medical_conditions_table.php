<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table patient_medical_conditions).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('patient_medical_conditions', function (Blueprint $table) {
            $table->unsignedBigInteger('patient_id');
            $table->unsignedBigInteger('medical_condition_id');
            $table->date('noted_at')->nullable();
            $table->primary(['patient_id', 'medical_condition_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('patient_medical_conditions');
    }
};
