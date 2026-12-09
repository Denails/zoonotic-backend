<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table disease_animals).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * The drag-and-drop board: one row per animal placed in a disease box.
     * An animal can be in several boxes (a dog spreads rabies and leptospirosis).
     */
    public function up(): void
    {
        Schema::create('disease_animals', function (Blueprint $table) {
            $table->unsignedBigInteger('disease_id');
            $table->unsignedBigInteger('animal_id');
            $table->unsignedBigInteger('placed_by')->nullable();
            $table->timestamp('placed_at')->nullable();
            $table->primary(['disease_id', 'animal_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('disease_animals');
    }
};
