<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table knowledge_documents).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('knowledge_documents', function (Blueprint $table) {
            $table->id();
            $table->string('title', 255);
            $table->string('source', 255);                                 // 'DOH', 'WHO', 'CHO', 'PSMID'
            $table->unsignedBigInteger('disease_id')->nullable();          // NULL = general health topic
            $table->unsignedSmallInteger('publication_year')->nullable();
            $table->string('original_filename', 255)->nullable();
            $table->string('stored_path', 500)->nullable();
            $table->mediumText('full_text');                               // text taken from the PDF / TXT
            $table->boolean('is_summary')->default(false);                 // a summary, not the official file
            $table->boolean('is_active')->default(true);                   // inactive documents are not retrieved
            $table->unsignedInteger('passage_count')->default(0);
            $table->timestamp('indexed_at')->nullable();
            $table->unsignedBigInteger('uploaded_by')->nullable();
            $table->timestamp('created_at')->nullable();
            $table->timestamp('updated_at')->nullable();
            $table->index(['is_active', 'disease_id'], 'idx_kd_active');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('knowledge_documents');
    }
};
