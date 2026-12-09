<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table symptom_translations).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('symptom_translations', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('symptom_id');
            $table->enum('locale', ['en', 'fil', 'ceb']);
            $table->string('label', 150);
            $table->string('question', 255)->nullable();        // optional prompt text
            $table->unique(['symptom_id', 'locale'], 'uq_st');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('symptom_translations');
    }
};
