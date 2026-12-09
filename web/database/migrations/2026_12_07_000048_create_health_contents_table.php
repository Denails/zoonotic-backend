<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table health_contents).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * First aid, early care, transmission and prevention content.
     */
    public function up(): void
    {
        Schema::create('health_contents', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('disease_id')->nullable();                   // NULL = general content
            $table->enum('content_type', ['transmission', 'prevention', 'first_aid', 'early_care', 'disclaimer', 'general']);
            $table->string('source_reference', 255);                                // official guideline (DOH / WHO)
            $table->boolean('is_published')->default(false);
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('health_contents');
    }
};
