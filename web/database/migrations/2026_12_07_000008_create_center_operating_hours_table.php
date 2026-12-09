<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table center_operating_hours).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('center_operating_hours', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('center_id');
            $table->unsignedTinyInteger('day_of_week');                // 1 = Monday ... 7 = Sunday
            $table->time('open_time')->nullable();
            $table->time('close_time')->nullable();
            $table->boolean('is_closed')->default(false);
            $table->unique(['center_id', 'day_of_week'], 'uq_hours');
        });

        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)
        DB::statement('ALTER TABLE center_operating_hours ADD CONSTRAINT chk_hours_day CHECK (day_of_week BETWEEN 1 AND 7)');
    }

    public function down(): void
    {
        Schema::dropIfExists('center_operating_hours');
    }
};
