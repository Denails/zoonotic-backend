<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table salmonellosis_details).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('salmonellosis_details', function (Blueprint $table) {
            $table->unsignedBigInteger('case_report_id')->primary();
            $table->string('suspected_food_source', 150)->nullable();
            $table->enum('water_source', ['piped', 'deep_well', 'shallow_well', 'refilling_station', 'other'])->nullable();
            $table->boolean('part_of_cluster')->nullable();
            $table->date('next_visit_date')->nullable();
            $table->enum('lab_test', ['stool_culture', 'blood_culture', 'none'])->nullable();
            $table->enum('lab_result', ['positive', 'negative', 'pending'])->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('salmonellosis_details');
    }
};
