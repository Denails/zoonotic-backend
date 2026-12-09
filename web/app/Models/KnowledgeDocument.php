<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table knowledge_documents). Safe to edit by hand.
class KnowledgeDocument extends Model
{
    protected $table = 'knowledge_documents';

    protected $fillable = [
        'title', 'source', 'disease_id', 'publication_year', 'original_filename', 'stored_path',
        'full_text', 'is_summary', 'is_active', 'passage_count', 'indexed_at', 'uploaded_by',
    ];

    protected function casts(): array
    {
        return [
            'is_summary' => 'boolean',
            'is_active' => 'boolean',
            'indexed_at' => 'datetime',
        ];
    }

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function uploadedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    public function knowledgePassages(): HasMany
    {
        return $this->hasMany(KnowledgePassage::class, 'knowledge_document_id');
    }
}
