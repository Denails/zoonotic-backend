<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table ml_model_evaluations).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Accuracy, precision, recall, F1, ROC-AUC and confusion matrix per split.
     */
    public function up(): void
    {
        Schema::create('ml_model_evaluations', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('ml_model_id');
            $table->enum('split', ['validation', 'test', 'monitoring']);
            $table->date('eval_start');
            $table->date('eval_end');
            $table->decimal('accuracy', 6, 5)->nullable();
            $table->decimal('precision_score', 6, 5)->nullable();         // macro average
            $table->decimal('recall_score', 6, 5)->nullable();
            $table->decimal('f1_score', 6, 5)->nullable();
            $table->decimal('roc_auc', 6, 5)->nullable();
            $table->json('confusion_matrix')->nullable();                 // {"labels":[...],"matrix":[[...]]}
            $table->json('per_class_metrics')->nullable();
            $table->unsignedInteger('sample_size')->nullable();
            $table->timestamp('evaluated_at')->useCurrent();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('ml_model_evaluations');
    }
};
