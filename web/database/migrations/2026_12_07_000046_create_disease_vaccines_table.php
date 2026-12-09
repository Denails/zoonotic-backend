<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table disease_vaccines).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Vaccines, immune globulins and medicines per disease, with the schedule
     * days used to make the patient's dated schedule.
     */
    public function up(): void
    {
        Schema::create('disease_vaccines', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('disease_id');
            $table->string('name', 150);
            $table->enum('kind', ['vaccine', 'immune_globulin', 'medicine', 'other']);
            $table->string('route_dose', 255)->nullable();                          // e.g. 'ID 0.1 ml per site, 2 sites'
            $table->string('schedule_days', 100)->nullable();                       // e.g. '0, 3, 7, 28'
            $table->string('notes', 500)->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['disease_id', 'name'], 'uq_dv');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('disease_vaccines');
    }
};
