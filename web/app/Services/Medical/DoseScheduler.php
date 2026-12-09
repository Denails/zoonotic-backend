<?php

namespace App\Services\Medical;

use App\Models\RabiesRegimen;
use Carbon\CarbonImmutable;
use Carbon\CarbonInterface;

/**
 * M3. Dose dates: date of dose i = Day 0 + the regimen's day offset d_i.
 * Rabies day offsets come from rabies_regimens (the CHO / CESU can edit
 * them). Other diseases use disease_vaccines.schedule_days ("0, 3, 7").
 */
class DoseScheduler
{
    /** @return list<array{dose_number:int, dose_day:int, scheduled_date:string}> */
    public function forRegimen(string $regimen, CarbonInterface|string $day0): array
    {
        if (in_array($regimen, ['none', 'observe_only'], true)) {
            return [];
        }
        $offsets = RabiesRegimen::where('code', $regimen)->value('day_offsets');
        if ($offsets === null) {
            throw new \InvalidArgumentException("Unknown rabies regimen: $regimen");
        }

        return $this->fromDays(self::parseDays($offsets), $day0);
    }

    /** @param list<int> $days */
    public function fromDays(array $days, CarbonInterface|string $day0): array
    {
        $start = CarbonImmutable::parse($day0)->startOfDay();
        $out = [];
        foreach (array_values($days) as $i => $d) {
            $out[] = ['dose_number' => $i + 1, 'dose_day' => $d, 'scheduled_date' => $start->addDays($d)->toDateString()];
        }

        return $out;
    }

    /** "0, 3, 7, 28" -> [0, 3, 7, 28] (unique, sorted, at most day 365). */
    public static function parseDays(?string $text): array
    {
        preg_match_all('/\d+/', (string) $text, $m);
        $days = array_values(array_unique(array_filter(array_map('intval', $m[0]), fn ($d) => $d <= 365)));
        sort($days);

        return $days;
    }
}
