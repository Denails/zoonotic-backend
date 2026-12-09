<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table symptom_translations). Safe to edit by hand.
class SymptomTranslation extends Model
{
    protected $table = 'symptom_translations';

    public $timestamps = false;

    protected $fillable = [
        'symptom_id', 'locale', 'label', 'question',
    ];

    public function symptom(): BelongsTo
    {
        return $this->belongsTo(Symptom::class, 'symptom_id');
    }
}
