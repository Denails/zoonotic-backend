<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table ml_models).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * One row per trained model version. One XGBoost model per disease.
     */
    public function up(): void
    {
        Schema::create('ml_models', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('disease_id');
            $table->string('version', 20);                                          // 'v1.0', 'v1.1'
            $table->string('algorithm', 50)->default('XGBoost');
            $table->string('objective', 50)->default('multi:softprob');             // softmax over low / moderate / high
            $table->string('class_rule', 255)->default('low: c<=mean12; moderate: mean12<c<=mean12+sd12; high: c>mean12+sd12');
            $table->decimal('alert_threshold', 4, 3)->default('0.500');             // theta: alert when P(high) >= theta
            $table->string('artifact_path', 500);                                   // serialized model file
            $table->json('hyperparameters')->nullable();
            $table->date('train_start');                                            // temporal validation windows
            $table->date('train_end');
            $table->date('test_start');
            $table->date('test_end');
            $table->decimal('shap_base_value', 12, 6)->nullable();                  // expected value of the explainer, high class
            $table->json('shap_base_values')->nullable();                           // {"low":..,"moderate":..,"high":..} (log-odds)
            $table->enum('status', ['training', 'candidate', 'active', 'archived', 'failed'])->default('training');
            $table->unsignedBigInteger('active_disease_id')->storedAs('IF(status = \'active\', disease_id, NULL)');  // Only one active model per disease (NULLs do not collide in a UNIQUE index).
            $table->unsignedBigInteger('trained_by')->nullable();
            $table->timestamp('trained_at')->nullable();
            $table->unsignedBigInteger('activated_by')->nullable();
            $table->timestamp('activated_at')->nullable();
            $table->text('notes')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['disease_id', 'version'], 'uq_model_version');
            $table->unique('active_disease_id', 'uq_model_active');
        });

        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)
        DB::statement('ALTER TABLE ml_models ADD CONSTRAINT chk_model_temporal CHECK (train_end < test_start)');  // no future leakage
    }

    public function down(): void
    {
        Schema::dropIfExists('ml_models');
    }
};
