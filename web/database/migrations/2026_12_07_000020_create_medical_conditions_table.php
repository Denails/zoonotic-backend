<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table medical_conditions).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Medical history on the clerking sheet (immunocompromised -> IM regimen).
     */
    public function up(): void
    {
        Schema::create('medical_conditions', function (Blueprint $table) {
            $table->id();
            $table->string('name', 100)->unique('name');
            $table->boolean('is_immunocompromising')->default(true);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('medical_conditions');
    }
};
