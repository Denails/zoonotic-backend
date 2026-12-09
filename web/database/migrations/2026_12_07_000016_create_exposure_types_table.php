<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table exposure_types).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Ways rabies can enter the body (bite, scratch, lick on broken skin,
     * mucosa, bat, carcass, raw meat, transplant, aerosol ...).
     * base_category is NULL when the category depends on an answer
     * (bite: skin broken? scratch: bled?).
     */
    public function up(): void
    {
        Schema::create('exposure_types', function (Blueprint $table) {
            $table->id();
            $table->string('code', 40)->unique('code');
            $table->string('label', 150);
            $table->enum('base_category', ['I', 'II', 'III'])->nullable();
            $table->string('rule_note', 255)->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('exposure_types');
    }
};
