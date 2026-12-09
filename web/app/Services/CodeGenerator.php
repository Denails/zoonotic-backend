<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

/**
 * System reference codes (not patient ids from another system):
 *   case_reports.case_code  C-2026-00001
 *   patients.patient_code   P-2026-00001
 * Call inside a DB transaction: the row lock keeps two nurses from getting
 * the same number.
 */
class CodeGenerator
{
    public static function caseCode(?int $year = null): string
    {
        return self::next('case_reports', 'case_code', 'C', $year ?? (int) date('Y'));
    }

    public static function patientCode(?int $year = null): string
    {
        return self::next('patients', 'patient_code', 'P', $year ?? (int) date('Y'));
    }

    private static function next(string $table, string $column, string $letter, int $year): string
    {
        $prefix = "$letter-$year-";
        $last = DB::table($table)->where($column, 'like', $prefix.'%')->lockForUpdate()->max($column);
        $n = $last ? (int) substr($last, strlen($prefix)) + 1 : 1;

        return $prefix.str_pad((string) $n, 5, '0', STR_PAD_LEFT);
    }
}
