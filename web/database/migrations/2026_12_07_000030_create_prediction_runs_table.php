<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table prediction_runs).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * One batch of predictions for a target year (or period) with one model.
     */
    public function up(): void
    {
        Schema::create('prediction_runs', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('ml_model_id');
            $table->date('target_start');                                           // e.g. 2027-01-01
            $table->date('target_end');                                             // e.g. 2027-12-31
            $table->enum('status', ['running', 'completed', 'failed'])->default('running');
            $table->boolean('is_published')->default(false);                        // reviewed by a health officer
            $table->unsignedBigInteger('run_by')->nullable();
            $table->unsignedBigInteger('reviewed_by')->nullable();
            $table->timestamp('started_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->index(['target_start', 'is_published'], 'idx_pr_target');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('prediction_runs');
    }
};
