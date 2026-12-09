<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

// Generated from database-schema/v4/zoonotic_schema_v4.sql (table knowledge_passages).
// Foreign keys are added in 2026_12_07_000900_add_foreign_keys.php.
return new class extends Migration
{
    /**
     * One passage (chunk) of a document with its embedding. With MySQL 9 or
     * MariaDB 11.7 the embedding can be a VECTOR column; JSON works everywhere.
     */
    public function up(): void
    {
        Schema::create('knowledge_passages', function (Blueprint $table) {
            $table->id();
            $table->unsignedBigInteger('knowledge_document_id');
            $table->unsignedInteger('passage_no');                               // order in the document
            $table->text('content');
            $table->unsignedSmallInteger('word_count');
            $table->json('embedding');                                           // vector, e.g. {"index": value} or [..]
            $table->string('embedding_model', 100)->default('tfidf-hash-1024');
            $table->timestamp('created_at')->nullable();
            $table->unique(['knowledge_document_id', 'passage_no'], 'uq_kp');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('knowledge_passages');
    }
};
