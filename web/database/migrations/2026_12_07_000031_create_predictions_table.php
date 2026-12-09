<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table predictions).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Predicted risk of one barangay in one run (feeds the predictive map view).
     */
    public function up(): void
    {
        Schema::create('predictions', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('prediction_run_id');
            $table->unsignedBigInteger('barangay_id');
            $table->date('target_month')->nullable();                            // first day of the predicted month
            $table->decimal('prob_low', 6, 5)->nullable();
            $table->decimal('prob_moderate', 6, 5)->nullable();
            $table->decimal('prob_high', 6, 5)->nullable();
            $table->decimal('predicted_probability', 6, 5);                      // P(high), used for alerts and sorting
            $table->enum('risk_level', ['low', 'moderate', 'high']);             // class with the highest probability
            $table->boolean('is_alert')->default(false);                         // P(high) >= the model's alert_threshold
            $table->unsignedInteger('predicted_cases')->nullable();              // if a count target is also modelled
            $table->enum('trend', ['rising', 'stable', 'falling'])->nullable();
            $table->timestamp('created_at')->useCurrent();
            $table->unique(['prediction_run_id', 'barangay_id'], 'uq_pred');
            $table->index('risk_level', 'idx_pred_risk');
        });

        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)
        DB::statement('ALTER TABLE predictions ADD CONSTRAINT chk_pred_prob CHECK (predicted_probability BETWEEN 0 AND 1)');
    }

    public function down(): void
    {
        Schema::dropIfExists('predictions');
    }
};
