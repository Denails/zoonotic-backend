<?php

namespace App\Models\Concerns;

use App\Services\AuditLogger;
use Illuminate\Database\Eloquent\Model;

/**
 * Writes created / updated / deleted events of a model to audit_logs
 * (who, what, old and new values, IP address). Add `use Auditable;`
 * to any model whose changes the CHO / CESU must be able to trace.
 * A model can list columns to leave out in $auditExclude, and personal
 * data whose value must not be copied in $auditMask (stored as "***").
 */
trait Auditable
{
    public static function bootAuditable(): void
    {
        static::created(function (Model $model) {
            AuditLogger::log('created', $model, null, $model->auditValues($model->getAttributes()));
        });

        static::updated(function (Model $model) {
            $changes = $model->auditValues($model->getChanges());
            unset($changes['updated_at']);
            if (! $changes) {
                return;
            }
            $old = array_intersect_key($model->auditValues($model->getOriginal()), $changes);
            AuditLogger::log('updated', $model, $old, $changes);
        });

        static::deleted(function (Model $model) {
            AuditLogger::log('deleted', $model, $model->auditValues($model->getOriginal()), null);
        });
    }

    public function auditValues(array $values): array
    {
        $exclude = property_exists($this, 'auditExclude') ? $this->auditExclude : [];
        $mask = property_exists($this, 'auditMask') ? $this->auditMask : [];
        $values = array_diff_key($values, array_flip($exclude));
        foreach ($mask as $column) {
            if (array_key_exists($column, $values) && $values[$column] !== null) {
                $values[$column] = '***';
            }
        }

        return $values;
    }
}
