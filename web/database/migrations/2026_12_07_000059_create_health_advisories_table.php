<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table health_advisories).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Advisories written from the knowledge base for an early warning.
     */
    public function up(): void
    {
        Schema::create('health_advisories', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('alert_id')->nullable();                     // the early warning it answers
            $table->unsignedBigInteger('disease_id');
            $table->unsignedBigInteger('barangay_id')->nullable();
            $table->string('title', 255);
            $table->text('body');                                                   // edited by the CHO / CESU before sending
            $table->json('source_passages')->nullable();
            $table->enum('status', ['draft', 'sent', 'discarded'])->default('draft');
            $table->unsignedBigInteger('approved_by')->nullable();
            $table->timestamp('approved_at')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index('status', 'idx_ha_status');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('health_advisories');
    }
};
