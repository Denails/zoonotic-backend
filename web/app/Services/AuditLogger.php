<?php

namespace App\Services;

use App\Models\AuditLog;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;

/** Writes one row to audit_logs. Used by the Auditable trait and by actions (login, publish, verify ...). */
class AuditLogger
{
    public static function log(string $action, ?Model $subject = null, ?array $old = null, ?array $new = null, ?int $userId = null): void
    {
        $request = app()->runningInConsole() && ! app()->runningUnitTests() ? null : request();

        AuditLog::create([
            'user_id' => $userId ?? Auth::id(),
            'action' => $action,
            'auditable_type' => $subject ? $subject->getTable() : null,
            'auditable_id' => $subject && is_numeric($subject->getKey()) ? $subject->getKey() : null,
            'old_values' => $old ? self::clean($old) : null,
            'new_values' => $new ? self::clean($new) : null,
            'ip_address' => $request?->ip(),
            'user_agent' => $request ? mb_substr((string) $request->userAgent(), 0, 255) : null,
        ]);
    }

    private static function clean(array $values): array
    {
        return array_map(fn ($v) => $v instanceof \DateTimeInterface ? $v->format('Y-m-d H:i:s') : $v, $values);
    }
}
