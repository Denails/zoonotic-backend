<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table disease_form_fields). Safe to edit by hand.
/**
 * Extra questions the CHO adds to a disease's New case form.
 * options holds the choices for 'choice' and 'multi_choice'.
 */
class DiseaseFormField extends Model
{
    use Auditable;

    protected $table = 'disease_form_fields';

    protected $fillable = [
        'disease_id', 'label', 'field_type', 'options', 'is_required', 'help_text', 'sort_order',
        'is_active', 'created_by',
    ];

    protected function casts(): array
    {
        return [
            'options' => 'array',
            'is_required' => 'boolean',
            'is_active' => 'boolean',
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
}
