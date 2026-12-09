<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table center_reports).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Monthly report from a reporting center (ABTC, hospital, clinic): one per
     * center per month. Its counts per disease and barangay of residence are
     * rows in case_counts (source = 'center_monthly'). Staff submit it; the
     * CHO approves it or returns it with a reason. No patient details.
     */
    public function up(): void
    {
        Schema::create('center_reports', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('center_id');
            $table->date('report_month');                                           // first day of the month, e.g. 2027-03-01
            $table->enum('status', ['draft', 'submitted', 'approved', 'returned'])->default('draft');
            $table->unsignedBigInteger('submitted_by');                             // center staff
            $table->timestamp('submitted_at')->nullable();
            $table->unsignedBigInteger('reviewed_by')->nullable();                  // CHO administrator
            $table->timestamp('reviewed_at')->nullable();
            $table->string('return_reason', 500)->nullable();                       // required by the app when returned
            $table->text('notes')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['center_id', 'report_month'], 'uq_fr');
            $table->index(['status', 'report_month'], 'idx_fr_status');
        });

        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)
        DB::statement('ALTER TABLE center_reports ADD CONSTRAINT chk_fr_month CHECK (DAY(report_month) = 1)');
    }

    public function down(): void
    {
        Schema::dropIfExists('center_reports');
    }
};
