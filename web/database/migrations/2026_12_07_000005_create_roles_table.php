<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table roles).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * administrator = Admin: CHO / CESU personnel. The only role that manages
     *                 data (centers, diseases, animals, symptoms, models) and the
     *                 only one that creates center owner accounts.
     * co_admin      = owner of one accredited center. Adds nurse accounts and
     *                 accepts or declines patient transfers. Not the CHO.
     * nurse         = nurse of one center (patients, cases, vaccinations)
     * patient       = patient web portal (dates of upcoming doses / treatment)
     */
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('name', 50)->unique('name');
            $table->string('description', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('roles');
    }
};
