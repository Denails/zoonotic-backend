<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table patients).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('patients', function (Blueprint $table) {
            $table->id();
            $table->string('patient_code', 30)->unique('patient_code');             // e.g. 'P-0001'
            $table->unsignedBigInteger('registered_center_id');                     // center that holds the record now
            $table->string('first_name', 100);
            $table->string('middle_name', 100)->nullable();
            $table->string('last_name', 100);
            $table->enum('sex', ['male', 'female']);
            $table->date('birthdate');
            $table->enum('civil_status', ['single', 'married', 'widowed', 'separated'])->nullable();
            $table->string('mobile_number', 20)->nullable();                        // reminder texts go here (or to the guardian)
            $table->unsignedBigInteger('barangay_id');
            $table->unsignedBigInteger('purok_id')->nullable();
            $table->string('house_no', 50)->nullable();                             // house / lot / block no.
            $table->string('street_address', 255)->nullable();                      // street, subdivision
            $table->string('occupation', 100)->nullable();
            $table->string('philhealth_no', 20)->nullable();
            $table->decimal('weight_kg', 5, 2);                                     // taken at registration (was in treatment)
            $table->decimal('temperature_c', 4, 1);                                 // taken at registration (was in treatment)
            $table->timestamp('vitals_taken_at')->nullable();
            $table->enum('portal_status', ['none', 'link_sent', 'active'])->default('none');
            $table->unsignedBigInteger('registered_by')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['last_name', 'first_name'], 'idx_pat_name');
            $table->index('registered_center_id', 'idx_pat_center');
        });

        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)
        DB::statement('ALTER TABLE patients ADD CONSTRAINT chk_pat_weight CHECK (weight_kg > 0 AND weight_kg < 400)');
        DB::statement('ALTER TABLE patients ADD CONSTRAINT chk_pat_temp CHECK (temperature_c BETWEEN 30 AND 45)');
    }

    public function down(): void
    {
        Schema::dropIfExists('patients');
    }
};
