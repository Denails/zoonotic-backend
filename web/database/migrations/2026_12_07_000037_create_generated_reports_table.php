<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table generated_reports).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('generated_reports', function (Blueprint $table) {
            $table->id();
            $table->enum('report_type', ['barangay_summary', 'disease_summary', 'period_summary', 'early_warning_bulletin', 'barangay_risk_summary', 'surveillance_digest', 'model_performance']);
            $table->string('title', 200);
            $table->json('filters')->nullable();                                    // {"disease_id":..,"barangay_id":..,"from":..,"to":..}
            $table->enum('file_format', ['pdf', 'xlsx', 'csv']);
            $table->string('file_path', 500);
            $table->unsignedBigInteger('generated_by');
            $table->timestamp('generated_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('generated_reports');
    }
};
