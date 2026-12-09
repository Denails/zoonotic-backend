<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table patient_transfers).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Center-to-center transfer of a patient. Handled by the Co-Admins (center
     * owners): the receiving Co-Admin accepts or declines. Not the CHO / CESU.
     */
    public function up(): void
    {
        Schema::create('patient_transfers', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('patient_id');
            $table->unsignedBigInteger('from_center_id');
            $table->unsignedBigInteger('to_center_id');
            $table->string('reason', 500)->nullable();
            $table->enum('status', ['pending', 'accepted', 'declined', 'cancelled'])->default('pending');
            $table->unsignedBigInteger('requested_by');
            $table->timestamp('requested_at')->useCurrent();
            $table->unsignedBigInteger('decided_by')->nullable();                   // Co-Admin of the receiving center
            $table->timestamp('decided_at')->nullable();
            $table->string('decline_reason', 500)->nullable();
            $table->index(['to_center_id', 'status'], 'idx_pt_to');
        });

        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)
        DB::statement('ALTER TABLE patient_transfers ADD CONSTRAINT chk_pt_centers CHECK (from_center_id <> to_center_id)');
    }

    public function down(): void
    {
        Schema::dropIfExists('patient_transfers');
    }
};
