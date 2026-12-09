<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table shap_global_importances).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Global SHAP explanation: mean |SHAP| per feature across the city.
     */
    public function up(): void
    {
        Schema::create('shap_global_importances', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('ml_model_id');
            $table->unsignedBigInteger('ml_model_feature_id');
            $table->decimal('mean_abs_shap', 12, 6);
            $table->unsignedSmallInteger('rank_order');
            $table->unique(['ml_model_id', 'ml_model_feature_id'], 'uq_sg');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shap_global_importances');
    }
};
