<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table health_questions). Safe to edit by hand.
/**
 * Questions from the patient portal (and test questions of the Admin).
 */
class HealthQuestion extends Model
{
    protected $table = 'health_questions';

    public $timestamps = false;

    protected $fillable = [
        'user_id', 'question', 'answer', 'result', 'top_similarity', 'referral_rule',
        'source_passages', 'is_test', 'asked_at',
    ];

    protected function casts(): array
    {
        return [
            'top_similarity' => 'float',
            'source_passages' => 'array',
            'is_test' => 'boolean',
            'asked_at' => 'datetime',
        ];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }
}
