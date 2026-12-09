<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table ml_model_training_data).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Which published uploads a model was trained on (traceability / retraining).
     */
    public function up(): void
    {
        Schema::create('ml_model_training_data', function (Blueprint $table) {
            $table->unsignedBigInteger('ml_model_id');
            $table->unsignedBigInteger('data_upload_id');
            $table->primary(['ml_model_id', 'data_upload_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ml_model_training_data');
    }
};
