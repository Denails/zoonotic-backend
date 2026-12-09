<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table case_counts).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Aggregated, de-identified case counts per disease, barangay and period.
     * Two sources: the CESU year-end file (Appendix B, source 'cesu_annual')
     * and monthly center reports (source 'center_monthly'). CESU totals
     * already include what centers reported, so v_yearly_cases uses CESU
     * rows for a year once they exist and approved center rows before that.
     * Periods are date ranges so partial years (2026 Jan-Jun) and months fit.
     */
    public function up(): void
    {
        Schema::create('case_counts', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('disease_id');
            $table->unsignedBigInteger('barangay_id');
            $table->enum('period_type', ['annual', 'partial_year', 'quarterly', 'monthly', 'weekly']);
            $table->date('period_start');
            $table->date('period_end');
            $table->unsignedSmallInteger('period_year')->storedAs('YEAR(period_start)');
            $table->unsignedInteger('case_count');
            $table->unsignedInteger('cat3_count')->nullable();                      // rabies: Category III exposures in the period
            $table->unsignedInteger('death_count')->nullable();
            $table->enum('source', ['cesu_annual', 'center_monthly', 'case_level']);
            $table->unsignedBigInteger('data_upload_id')->nullable();               // set for 'cesu_annual' rows
            $table->unsignedBigInteger('center_report_id')->nullable();             // set for 'center_monthly' rows
            $table->unsignedBigInteger('report_key')->storedAs('IFNULL(center_report_id, 0)');
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['disease_id', 'barangay_id', 'period_start', 'period_end', 'source', 'report_key'], 'uq_cc');  // one row per disease, barangay, period and source; each center report has its own
            $table->index(['disease_id', 'period_year', 'barangay_id'], 'idx_cc_map');
        });

        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)
        DB::statement('ALTER TABLE case_counts ADD CONSTRAINT chk_cc_period CHECK (period_end >= period_start)');
    }

    public function down(): void
    {
        Schema::dropIfExists('case_counts');
    }
};
