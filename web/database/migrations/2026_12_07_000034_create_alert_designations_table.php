<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table alert_designations).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Who is a "designated health personnel" for which disease / barangay.
     */
    public function up(): void
    {
        Schema::create('alert_designations', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('user_id');
            $table->unsignedBigInteger('disease_id')->nullable();                   // NULL = all diseases
            $table->unsignedBigInteger('barangay_id')->nullable();                  // NULL = whole city
            $table->enum('channel', ['in_app', 'email', 'sms'])->default('in_app');
            $table->timestamp('created_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('alert_designations');
    }
};
