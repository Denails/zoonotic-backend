<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table vaccination_schedules).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Every vaccine dose (planned and given). This is both the patient's
     * upcoming schedule and their vaccine history in the patient portal.
     */
    public function up(): void
    {
        Schema::create('vaccination_schedules', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('case_report_id');
            $table->unsignedBigInteger('patient_id');
            $table->unsignedBigInteger('center_id');                                // where the dose is due / was given
            $table->unsignedBigInteger('disease_vaccine_id')->nullable();           // what is given (vaccine or medicine)
            $table->string('vaccine_name', 150)->nullable();                        // copy of the name at the time
            $table->unsignedSmallInteger('dose_day');                               // 0, 3, 7, 14, 28 or the CHO's custom days
            $table->unsignedTinyInteger('dose_number');
            $table->date('scheduled_date');
            $table->enum('status', ['scheduled', 'given', 'missed', 'skipped', 'cancelled'])->default('scheduled');
            $table->date('given_date')->nullable();
            $table->enum('route', ['ID', 'IM', 'oral', 'other'])->nullable();
            $table->string('vaccine_brand', 100)->nullable();
            $table->string('lot_number', 50)->nullable();
            $table->boolean('with_rig')->default(false);                            // RIG given with this dose (up to Day 7)
            $table->unsignedBigInteger('given_by')->nullable();
            $table->string('remarks', 255)->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique(['case_report_id', 'dose_day'], 'uq_vs');
            $table->index(['status', 'scheduled_date'], 'idx_vs_due');
            $table->index(['patient_id', 'scheduled_date'], 'idx_vs_patient');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('vaccination_schedules');
    }
};
