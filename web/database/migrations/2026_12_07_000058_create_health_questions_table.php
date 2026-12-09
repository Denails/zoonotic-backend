<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table health_questions).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Questions from the patient portal (and test questions of the Admin).
     */
    public function up(): void
    {
        Schema::create('health_questions', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id')->nullable();                      // NULL = not signed in
            $table->string('question', 1000);
            $table->text('answer')->nullable();
            $table->enum('result', ['answered', 'passage', 'not_found']);
            $table->decimal('top_similarity', 6, 5)->nullable();
            $table->enum('referral_rule', ['bite', 'danger', 'floodfever', 'fever3'])->nullable();  // safety rule shown, if any
            $table->json('source_passages')->nullable();                            // ids of knowledge_passages used, in order
            $table->boolean('is_test')->default(false);
            $table->timestamp('asked_at')->useCurrent();
            $table->index(['asked_at', 'referral_rule'], 'idx_hq_month');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('health_questions');
    }
};
