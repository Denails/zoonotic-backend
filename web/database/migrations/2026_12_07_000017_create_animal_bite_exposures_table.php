<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table animal_bite_exposures).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * One case can have several exposure types.
     */
    public function up(): void
    {
        Schema::create('animal_bite_exposures', function (Blueprint $table) {
            $table->unsignedBigInteger('case_report_id');
            $table->unsignedBigInteger('exposure_type_id');
            $table->enum('derived_category', ['I', 'II', 'III']);
            $table->primary(['case_report_id', 'exposure_type_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('animal_bite_exposures');
    }
};
