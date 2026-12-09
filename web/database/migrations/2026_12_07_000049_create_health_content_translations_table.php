<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table health_content_translations).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('health_content_translations', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('health_content_id');
            $table->enum('locale', ['en', 'fil', 'ceb']);
            $table->string('title', 200);
            $table->text('body');
            $table->unique(['health_content_id', 'locale'], 'uq_hct');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('health_content_translations');
    }
};
