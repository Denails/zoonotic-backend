<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table data_uploads).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('data_uploads', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('uploaded_by');
            $table->unsignedBigInteger('import_template_id')->nullable();
            $table->enum('source_office', ['CHO', 'CESU', 'center', 'other']);
            $table->unsignedBigInteger('disease_id')->nullable();                   // NULL when a file mixes diseases
            $table->date('coverage_start');                                         // period the file covers
            $table->date('coverage_end');
            $table->string('original_filename', 255);
            $table->string('stored_path', 500);
            $table->char('file_sha256', 64);                                        // blocks re-uploading the same file
            $table->unsignedInteger('total_rows')->default(0);
            $table->unsignedInteger('valid_rows')->default(0);
            $table->unsignedInteger('issue_count')->default(0);
            $table->unsignedInteger('rows_added')->default(0);                      // new barangay-month rows stored
            $table->unsignedInteger('rows_replaced')->default(0);                   // stored rows whose value changed
            $table->unsignedInteger('rows_skipped')->default(0);                    // rows with errors, not stored
            $table->boolean('pii_removed')->default(false);                         // de-identification step completed
            $table->enum('status', ['uploaded', 'validating', 'needs_review', 'validated', 'published', 'rejected'])->default('uploaded');
            $table->timestamp('validated_at')->nullable();
            $table->timestamp('published_at')->nullable();                          // rows now feed dashboard and models
            $table->text('notes')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->unique('file_sha256', 'uq_upload_file');
        });

        // CHECK constraints (MySQL 8.0.16+ / MariaDB 10.2+)
        DB::statement('ALTER TABLE data_uploads ADD CONSTRAINT chk_upload_period CHECK (coverage_end >= coverage_start)');
    }

    public function down(): void
    {
        Schema::dropIfExists('data_uploads');
    }
};
