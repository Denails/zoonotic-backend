<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table disease_form_fields).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Extra questions the CHO adds to a disease's New case form.
     * options holds the choices for 'choice' and 'multi_choice'.
     */
    public function up(): void
    {
        Schema::create('disease_form_fields', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('disease_id');
            $table->string('label', 255);
            $table->enum('field_type', ['text', 'textarea', 'number', 'date', 'yes_no', 'choice', 'multi_choice']);
            $table->json('options')->nullable();
            $table->boolean('is_required')->default(false);
            $table->string('help_text', 255)->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
            $table->boolean('is_active')->default(true);                            // hide instead of delete once used
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['disease_id', 'sort_order'], 'idx_dff_disease');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('disease_form_fields');
    }
};
