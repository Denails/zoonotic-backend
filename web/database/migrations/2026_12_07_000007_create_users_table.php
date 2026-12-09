<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table users).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('users', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('role_id');
            $table->enum('office', ['CHO', 'CESU', 'CVO', 'center', 'barangay', 'other'])->nullable();  // staff only; CVO = City Veterinary Office
            $table->unsignedBigInteger('center_id')->nullable();                    // health personnel of a center
            $table->unsignedBigInteger('barangay_id')->nullable();                  // current address (staff)
            $table->unsignedBigInteger('patient_id')->nullable()->unique('patient_id');  // set for patient portal accounts
            $table->string('first_name', 100);
            $table->string('middle_name', 100)->nullable();
            $table->string('last_name', 100);
            $table->string('suffix', 10)->nullable();                               // Jr., Sr., III
            $table->enum('sex', ['male', 'female'])->nullable();                    // required for nurses and Co-Admins
            $table->date('birthdate')->nullable();                                  // staff must be 18 or older (checked by the app)
            $table->enum('civil_status', ['single', 'married', 'widowed', 'separated'])->nullable();
            $table->string('house_no', 50)->nullable();                             // current address: house / lot / block no.
            $table->string('street_address', 255)->nullable();                      // street, subdivision
            $table->unsignedBigInteger('purok_id')->nullable();
            $table->string('position', 100)->nullable();
            $table->string('prc_license_no', 20)->nullable()->unique('prc_license_no');  // required for nurses
            $table->date('prc_valid_until')->nullable();
            $table->string('username', 60)->nullable()->unique('username');
            $table->string('email', 150)->nullable()->unique('email');              // required for staff; patients may use a username only
            $table->string('mobile_number', 20)->nullable();
            $table->string('password', 255);                                        // bcrypt / argon2 hash
            $table->enum('preferred_locale', ['en', 'fil', 'ceb'])->default('en');
            $table->text('two_factor_secret')->nullable();                          // encrypted (Laravel Fortify)
            $table->text('two_factor_recovery_codes')->nullable();
            $table->timestamp('two_factor_confirmed_at')->nullable();
            $table->timestamp('email_verified_at')->nullable();
            $table->timestamp('last_login_at')->nullable();
            $table->boolean('is_active')->default(true);
            $table->string('remember_token', 100)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('users');
    }
};
