<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table rabies_regimens).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Rabies dose days (DOH Animal Bite and Rabies Management). The CHO can
     * edit them; the New case form uses them to date each dose.
     */
    public function up(): void
    {
        Schema::create('rabies_regimens', function (Blueprint $table) {
            $table->enum('code', ['pep_id', 'pep_im', 'booster', 'prep'])->primary();
            $table->string('label', 150);
            $table->string('day_offsets', 60);                                      // e.g. '0,3,7,28'
            $table->string('basis', 255)->nullable();
            $table->unsignedBigInteger('updated_by')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('rabies_regimens');
    }
};
