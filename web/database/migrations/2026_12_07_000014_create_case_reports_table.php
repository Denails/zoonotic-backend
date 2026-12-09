<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table case_reports).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('case_reports', function (Blueprint $table) {
            $table->id();
            $table->string('case_code', 30)->unique('case_code');                   // system reference, not a patient id
            $table->unsignedBigInteger('patient_id')->nullable();                   // NULL for imported line-list rows
            $table->unsignedBigInteger('disease_id');
            $table->unsignedBigInteger('center_id');                                // reporting center
            $table->unsignedBigInteger('barangay_id');                              // patient's barangay of residence
            $table->string('icd10_code', 10)->nullable();
            $table->enum('sex', ['male', 'female'])->nullable();
            $table->unsignedTinyInteger('age_years')->nullable();
            $table->date('onset_date')->nullable();
            $table->date('consultation_date');
            $table->enum('case_classification', ['suspect', 'probable', 'confirmed']);
            $table->boolean('lab_confirmed')->default(false);
            $table->enum('outcome', ['alive', 'died', 'unknown'])->default('unknown');
            $table->enum('status', ['draft', 'submitted', 'returned', 'verified', 'rejected'])->default('draft');
            $table->unsignedBigInteger('reported_by');
            $table->timestamp('submitted_at')->nullable();
            $table->unsignedBigInteger('verified_by')->nullable();                  // CESU personnel
            $table->timestamp('verified_at')->nullable();
            $table->string('return_reason', 500)->nullable();                       // sent back for missing / wrong fields
            $table->unsignedBigInteger('data_upload_id')->nullable();               // set when imported from a line list
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['disease_id', 'barangay_id', 'consultation_date'], 'idx_cr_lookup');
            $table->index(['center_id', 'status'], 'idx_cr_status');
        });

        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)
        DB::statement('ALTER TABLE case_reports ADD CONSTRAINT chk_cr_age CHECK (age_years IS NULL OR age_years <= 120)');
    }

    public function down(): void
    {
        Schema::dropIfExists('case_reports');
    }
};
