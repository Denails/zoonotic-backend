<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table risk_thresholds).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Cut-offs for High / Mid / Low on the risk map. The official method is
     * 'fixed': fixed cut-offs on the XGBoost probability (default Mid >= 0.33,
     * High >= 0.66), set by the CHO from validation results. 'jenks' and
     * 'quantile' are only for comparison and are computed, not stored.
     * 'descriptive' compares case counts, 'predictive' compares probability.
     */
    public function up(): void
    {
        Schema::create('risk_thresholds', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('disease_id');
            $table->enum('view_type', ['descriptive', 'predictive']);
            $table->enum('method', ['model', 'fixed', 'jenks', 'quantile'])->default('model');
            $table->enum('risk_level', ['low', 'moderate', 'high']);
            $table->decimal('min_value', 12, 4);                                    // inclusive
            $table->decimal('max_value', 12, 4)->nullable();                        // exclusive, NULL = no upper bound
            $table->char('color_hex', 7);
            $table->string('basis', 255)->nullable();                               // e.g. 'CESU hot zone criterion'
            $table->unsignedBigInteger('updated_by')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['disease_id', 'view_type', 'method', 'risk_level'], 'uq_rt');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('risk_thresholds');
    }
};
