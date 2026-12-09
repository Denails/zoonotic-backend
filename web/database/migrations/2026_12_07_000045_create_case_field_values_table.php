<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table case_field_values).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * The nurse's answers to those questions, one row per case and field.
     */
    public function up(): void
    {
        Schema::create('case_field_values', function (Blueprint $table) {
            $table->unsignedBigInteger('case_report_id');
            $table->unsignedBigInteger('field_id');
            $table->text('value_text')->nullable();           // multi_choice saved as a JSON array
            $table->primary(['case_report_id', 'field_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('case_field_values');
    }
};
