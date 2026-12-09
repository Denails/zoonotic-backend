<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table centers).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * 3. CENTER DIRECTORY (created before users because users belong to one)
     * Animal Bite Treatment Centers, hospitals, clinics, RHUs.
     */
    public function up(): void
    {
        Schema::create('centers', function (Blueprint $table) {
            $table->id();
            $table->string('name', 150);
            $table->enum('center_type', ['abtc', 'hospital', 'clinic', 'rhu', 'lying_in', 'other']);
            $table->enum('ownership', ['public', 'private']);
            $table->boolean('is_bite_center')->default(false);
            $table->boolean('is_reporting_unit')->default(true);                    // submits reports to CESU
            $table->boolean('has_rig')->default(false);                             // keeps rabies immune globulin
            $table->unsignedBigInteger('barangay_id');
            $table->unsignedBigInteger('purok_id')->nullable();
            $table->string('house_no', 50)->nullable();                             // building / lot / block no.
            $table->string('street_address', 255)->nullable();                      // street, subdivision
            $table->decimal('latitude', 9, 6);                                      // picked on the map by the CHO
            $table->decimal('longitude', 9, 6);
            $table->string('contact_number', 30)->nullable();
            $table->string('email', 150)->nullable();
            $table->string('owner_name', 150);                                      // owner of the center
            $table->enum('owner_sex', ['male', 'female'])->nullable();
            $table->string('owner_mobile', 20);                                     // owner's personal number
            $table->string('owner_email', 150)->nullable();
            $table->unsignedBigInteger('owner_user_id')->nullable()->unique('owner_user_id');  // Co-Admin account, made by the CHO after accreditation
            $table->enum('accreditation_status', ['pending', 'accredited', 'expired', 'deactivated'])->default('pending');
            $table->string('doh_accreditation_no', 60)->nullable()->unique('doh_accreditation_no');  // DOH ABTC accreditation / License to Operate
            $table->date('accreditation_valid_until')->nullable();
            $table->unsignedBigInteger('accredited_by')->nullable();                // CHO / CESU user
            $table->timestamp('accredited_at')->nullable();
            $table->string('business_permit_no', 60)->nullable();                   // Mayor's / business permit
            $table->boolean('is_active')->default(true);
            $table->unsignedBigInteger('created_by')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['is_bite_center', 'is_active'], 'idx_center_bite');
            $table->index(['accreditation_status', 'accreditation_valid_until'], 'idx_center_accr');
        });

        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)
        DB::statement('ALTER TABLE centers ADD CONSTRAINT chk_center_accr CHECK (accreditation_status = \'pending\' OR accreditation_status = \'deactivated\' OR (doh_accreditation_no IS NOT NULL AND accreditation_valid_until IS NOT NULL))');
        DB::statement('ALTER TABLE centers ADD CONSTRAINT chk_center_lat CHECK (latitude BETWEEN 5.9 AND 6.4)');
        DB::statement('ALTER TABLE centers ADD CONSTRAINT chk_center_lng CHECK (longitude BETWEEN 124.9 AND 125.4)');
    }

    public function down(): void
    {
        Schema::dropIfExists('centers');
    }
};
