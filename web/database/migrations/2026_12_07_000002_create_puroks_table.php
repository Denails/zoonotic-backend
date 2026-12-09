<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table puroks).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Puroks / blocks inside a barangay. No official list was found.
     * is_sample marks the placeholder names. is_user_added = typed by a nurse
     * or Co-Admin with "Other" in an address; it joins that barangay's list.
     */
    public function up(): void
    {
        Schema::create('puroks', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('barangay_id');
            $table->string('name', 100);                          // e.g. 'Purok 3', 'Block 12'
            $table->boolean('is_sample')->default(false);
            $table->boolean('is_user_added')->default(false);
            $table->unsignedBigInteger('added_by')->nullable();
            $table->boolean('is_active')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['barangay_id', 'name'], 'uq_purok');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('puroks');
    }
};
