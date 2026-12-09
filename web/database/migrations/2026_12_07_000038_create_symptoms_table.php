<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table symptoms).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Symptoms and exposure items. is_custom = added by the CHO.
     */
    public function up(): void
    {
        Schema::create('symptoms', function (Blueprint $table) {
            $table->id();
            $table->string('code', 50)->unique('code');
            $table->enum('item_type', ['symptom', 'exposure']);
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('is_custom')->default(false);
            $table->boolean('is_active')->default(true);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('symptoms');
    }
};
