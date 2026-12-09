<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

// Generated from schema v4 (table health_contents). Safe to edit by hand.
/**
 * First aid, early care, transmission and prevention content.
 */
class HealthContent extends Model
{
    use Auditable;

    protected $table = 'health_contents';

    protected $fillable = [
        'disease_id', 'content_type', 'source_reference', 'is_published', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'is_published' => 'boolean',
        ];
    }

    public function disease(): BelongsTo
    {
        return $this->belongsTo(Disease::class, 'disease_id');
    }

    public function createdBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function healthContentTranslations(): HasMany
    {
        return $this->hasMany(HealthContentTranslation::class, 'health_content_id');
    }
}
