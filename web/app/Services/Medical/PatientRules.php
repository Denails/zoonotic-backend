<?php

namespace App\Services\Medical;

use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * M6 Age, M7 Fever flag, M8 Missed dose.
 */
class PatientRules
{
    public const FEVER_C = 37.8;     // M7: T >= 37.8 C at registration

    public const ADULT_AGE = 18;     // M6: guardian when age < 18; staff must be 18+

    /** M6: completed years between birthdate and a date (today by default). */
    public static function age(CarbonInterface|string $birthdate, CarbonInterface|string|null $on = null): int
    {
        $born = CarbonImmutable::parse($birthdate)->startOfDay();
        $day = CarbonImmutable::parse($on ?? 'today')->startOfDay();

        return $day->lt($born) ? 0 : (int) floor($born->diffInYears($day));
    }

    public static function needsGuardian(CarbonInterface|string $birthdate): bool
    {
        return self::age($birthdate) < self::ADULT_AGE;
    }

    /** M7 */
    public static function hasFever(float|string|null $temperatureC): bool
    {
        return $temperatureC !== null && $temperatureC !== '' && (float) $temperatureC >= self::FEVER_C;
    }

    /** M8: a dose is missed when its date has passed and it was not given. */
    public static function isMissed(string $status, CarbonInterface|string $scheduledDate, CarbonInterface|string|null $today = null): bool
    {
        return $status === 'scheduled' && CarbonImmutable::parse($scheduledDate)->lt(CarbonImmutable::parse($today ?? 'today'));
    }
}
