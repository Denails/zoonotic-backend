<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table sms_reminders).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * Reminder texts shown in the patient portal and sent by SMS.
     */
    public function up(): void
    {
        Schema::create('sms_reminders', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('patient_id');
            $table->unsignedBigInteger('vaccination_schedule_id')->nullable();      // the dose it reminds about
            $table->unsignedBigInteger('case_report_id')->nullable();               // follow-up visits (lepto / salmonella)
            $table->enum('reminder_type', ['dose_due', 'dose_missed', 'follow_up', 'activation', 'general']);
            $table->string('send_to', 20);                                          // patient or guardian number
            $table->string('message', 480);
            $table->dateTime('scheduled_at');
            $table->enum('status', ['scheduled', 'sent', 'failed', 'cancelled'])->default('scheduled');
            $table->dateTime('sent_at')->nullable();
            $table->dateTime('read_in_portal_at')->nullable();
            $table->index(['status', 'scheduled_at'], 'idx_sms_queue');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('sms_reminders');
    }
};
