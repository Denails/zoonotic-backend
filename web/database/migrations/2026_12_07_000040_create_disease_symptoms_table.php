<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table disease_symptoms).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Which symptoms belong to which disease. Key signs weigh double when the
     * app ranks diseases (fit = matched weight / total weight).
     */
    public function up(): void
    {
        Schema::create('disease_symptoms', function (Blueprint $table) {
            $table->unsignedBigInteger('disease_id');
            $table->unsignedBigInteger('symptom_id');
            $table->decimal('weight', 4, 2)->default('1.00');
            $table->boolean('is_key_sign')->default(false);
            $table->boolean('is_red_flag')->default(false);
            $table->enum('severity', ['mild', 'moderate', 'severe'])->default('mild');
            $table->text('severity_basis')->nullable();                             // why this level (guideline and reason)
            $table->primary(['disease_id', 'symptom_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('disease_symptoms');
    }
};
