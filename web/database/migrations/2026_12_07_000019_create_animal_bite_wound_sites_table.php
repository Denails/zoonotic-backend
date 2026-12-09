<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table animal_bite_wound_sites).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Site of wound: every body part the nurse clicked (shown red).
     */
    public function up(): void
    {
        Schema::create('animal_bite_wound_sites', function (Blueprint $table) {
            $table->unsignedBigInteger('case_report_id');
            $table->unsignedBigInteger('body_region_id');
            $table->primary(['case_report_id', 'body_region_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('animal_bite_wound_sites');
    }
};
