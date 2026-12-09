<?php

namespace App\Models;

use App\Models\Concerns\Auditable;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

// Generated from schema v4 (table rabies_regimens). Safe to edit by hand.
/**
 * Rabies dose days (DOH Animal Bite and Rabies Management). The CHO can
 * edit them; the New case form uses them to date each dose.
 */
class RabiesRegimen extends Model
{
    use Auditable;

    protected $table = 'rabies_regimens';

    protected $primaryKey = 'code';

    public $incrementing = false;

    protected $keyType = 'string';

    const CREATED_AT = null;

    protected $fillable = [
        'code', 'label', 'day_offsets', 'basis', 'updated_by',
    ];

    public function updatedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}
