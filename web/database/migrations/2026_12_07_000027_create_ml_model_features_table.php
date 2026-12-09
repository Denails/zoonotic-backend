<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table ml_model_features).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Input features of each model version, with readable labels for SHAP.
     */
    public function up(): void
    {
        Schema::create('ml_model_features', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('ml_model_id');
            $table->string('feature_key', 100);                       // column name in the training matrix
            $table->string('display_label', 150);                     // 'Cases in previous year'
            $table->enum('source', ['case_history', 'derived']);      // from case_counts, or computed (trend, season)
            $table->unique(['ml_model_id', 'feature_key'], 'uq_mf');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ml_model_features');
    }
};
