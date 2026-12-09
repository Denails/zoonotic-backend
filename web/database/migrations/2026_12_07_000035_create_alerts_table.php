<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table alerts).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Raised automatically when a prediction reaches 'high'.
     */
    public function up(): void
    {
        Schema::create('alerts', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('prediction_id')->unique('prediction_id');   // one alert per high prediction
            $table->string('title', 200);
            $table->text('message');
            $table->decimal('probability_high', 6, 5)->nullable();                  // P(high) when raised
            $table->json('top_factors')->nullable();                                // top SHAP reasons, e.g. ["3-month trend","Cases last month"]
            $table->enum('status', ['open', 'sent', 'acknowledged', 'actioned', 'dismissed'])->default('open');
            $table->unsignedBigInteger('sent_by')->nullable();
            $table->timestamp('sent_at')->nullable();
            $table->unsignedBigInteger('reviewed_by')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('action_notes')->nullable();                               // response taken
            $table->timestamp('created_at')->useCurrent();
            $table->index('status', 'idx_alert_status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('alerts');
    }
};
