<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table upload_validation_issues).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Row-level problems found by the validation pipeline.
     */
    public function up(): void
    {
        Schema::create('upload_validation_issues', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('data_upload_id');
            $table->unsignedInteger('source_row')->nullable();                      // row in the uploaded file
            $table->string('column_name', 100)->nullable();
            $table->enum('issue_type', ['missing', 'duplicate', 'inconsistent', 'invalid']);
            $table->enum('severity', ['error', 'warning'])->default('error');
            $table->string('raw_value', 500)->nullable();
            $table->string('suggested_value', 500)->nullable();                     // e.g. closest barangay name
            $table->string('message', 500);
            $table->enum('resolution', ['open', 'corrected', 'excluded', 'accepted'])->default('open');
            $table->unsignedBigInteger('resolved_by')->nullable();
            $table->timestamp('resolved_at')->nullable();
            $table->index(['data_upload_id', 'resolution'], 'idx_issue_open');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('upload_validation_issues');
    }
};
