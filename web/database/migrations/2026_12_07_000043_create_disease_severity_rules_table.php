<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table disease_severity_rules).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * What Mild, Moderate and Severe mean for a disease, and the guideline it
     * is based on. Shown in the Symptom Checker as "How severity is decided".
     */
    public function up(): void
    {
        Schema::create('disease_severity_rules', function (Blueprint $table) {
            $table->unsignedBigInteger('disease_id')->primary();
            $table->string('reference_source', 500);               // e.g. 'WHO Expert Consultation on Rabies (2018)'
            $table->string('mild_rule', 500);
            $table->string('moderate_rule', 500);
            $table->string('severe_rule', 500);
            $table->unsignedBigInteger('updated_by')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('disease_severity_rules');
    }
};
