<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table import_templates).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Known file layouts that can be imported without re-encoding
     * (FHSIS M2 consolidated sheet, PIDSR line list, Animal Bite registry).
     */
    public function up(): void
    {
        Schema::create('import_templates', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100)->unique('name');
            $table->enum('template_type', ['fhsis_m2_consolidated', 'pidsr_line_list', 'abtc_registry', 'system_csv']);
            $table->enum('file_format', ['xlsx', 'csv']);
            $table->enum('granularity', ['aggregate', 'case_level']);
            $table->json('column_mapping');                                         // source column -> schema column
            $table->boolean('is_active')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('import_templates');
    }
};
