<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table patient_guardians).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Guardian of a minor (required under 18) or of an adult who needs one.
     */
    public function up(): void
    {
        Schema::create('patient_guardians', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('patient_id');
            $table->string('full_name', 200);
            $table->enum('relationship', ['mother', 'father', 'grandparent', 'sibling', 'aunt_uncle', 'spouse', 'legal_guardian', 'other_relative', 'other']);
            $table->enum('sex', ['male', 'female']);
            $table->date('birthdate')->nullable();
            $table->string('mobile_number', 20);
            $table->unsignedBigInteger('barangay_id')->nullable();                  // NULL = same address as the patient
            $table->unsignedBigInteger('purok_id')->nullable();
            $table->string('house_no', 50)->nullable();
            $table->string('street_address', 255)->nullable();
            $table->boolean('is_primary')->default(true);
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('patient_guardians');
    }
};
