<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table body_regions).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Parts of the 3D body model. zone drives the rules: 'head' (Category II
     * on head / neck is managed as III) and 'hand','face','genital' (antibiotics).
     */
    public function up(): void
    {
        Schema::create('body_regions', function (Blueprint $table) {
            $table->id();
            $table->string('code', 30)->unique('code');                            // same ids as the 3D model, e.g. 'hand_l'
            $table->string('label', 100);
            $table->enum('side', ['left', 'right', 'center'])->default('center');
            $table->set('zone', ['head', 'face', 'hand', 'genital'])->nullable();
            $table->unsignedSmallInteger('sort_order')->default(0);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('body_regions');
    }
};
