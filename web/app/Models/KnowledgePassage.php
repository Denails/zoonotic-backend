<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table knowledge_passages). Safe to edit by hand.
/**
 * One passage (chunk) of a document with its embedding. With MySQL 9 or
 * MariaDB 11.7 the embedding can be a VECTOR column; JSON works everywhere.
 */
class KnowledgePassage extends Model
{
    protected $table = 'knowledge_passages';

    const UPDATED_AT = null;

    protected $fillable = [
        'knowledge_document_id', 'passage_no', 'content', 'word_count', 'embedding',
        'embedding_model',
    ];

    protected function casts(): array
    {
        return [
            'embedding' => 'array',
        ];
    }

    public function knowledgeDocument(): BelongsTo
    {
        return $this->belongsTo(KnowledgeDocument::class, 'knowledge_document_id');
    }
}
