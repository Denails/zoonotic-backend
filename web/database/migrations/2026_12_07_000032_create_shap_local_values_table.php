<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table shap_local_values).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Local SHAP explanation: contribution of each feature to one prediction.
     */
    public function up(): void
    {
        Schema::create('shap_local_values', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('prediction_id');
            $table->unsignedBigInteger('ml_model_feature_id');
            $table->enum('class_label', ['low', 'moderate', 'high'])->default('high');  // class whose log-odds are explained
            $table->decimal('feature_value', 14, 4)->nullable();                    // input value used
            $table->decimal('shap_value', 12, 6);                                   // + raises risk, - lowers risk
            $table->unsignedSmallInteger('rank_order');                             // by |shap_value|
            $table->unique(['prediction_id', 'ml_model_feature_id', 'class_label'], 'uq_sl');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('shap_local_values');
    }
};
