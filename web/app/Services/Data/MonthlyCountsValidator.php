<?php

namespace App\Services\Data;

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;

/**
 * Checks an uploaded CSV of monthly case counts per barangay (same checks as
 * the v4 prototype). Columns: barangay, year, month, disease, cases,
 * cat3_cases (optional, rabies / animal bites only).
 *
 * Errors keep a row out; warnings do not. Issues use the
 * upload_validation_issues types: missing, duplicate, inconsistent, invalid.
 */
class MonthlyCountsValidator
{
    public const REQUIRED = ['barangay', 'year', 'month', 'disease', 'cases'];

    public const HEADER_ALIASES = [
        'barangay' => ['barangay', 'brgy', 'barangay_name', 'brgy_name', 'location'],
        'year' => ['year', 'yr'],
        'month' => ['month', 'mo', 'month_no'],
        'disease' => ['disease', 'disease_name', 'icd10', 'icd_10', 'icd'],
        'cases' => ['cases', 'case_count', 'count', 'no_of_cases', 'total_cases', 'total'],
        'cat3_cases' => ['cat3_cases', 'cat3', 'category_iii', 'cat_iii', 'cat_iii_cases', 'category_3'],
    ];

    /** Extra words people use for the study diseases (codes and ICD-10 codes are read from the database). */
    public const DISEASE_ALIASES = [
        'ANIMAL_BITE' => ['rabies', 'animal bite', 'animal bites', 'animal_bite', 'animal bite / rabies exposure', 'rabies exposure', 'bite', 'abtc'],
        'LEPTOSPIROSIS' => ['lepto'],
        'SALMONELLOSIS' => ['salmonella', 'salmo', 'typhoid', 'a01'],
    ];

    public const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

    private array $barangays = [];   // normalized name => [id, name]

    private array $diseases = [];    // alias => [id, code, name]

    public function __construct()
    {
        foreach (DB::table('barangays')->where('is_active', true)->get(['id', 'name', 'short_name']) as $b) {
            $this->barangays[self::norm($b->name)] = [$b->id, $b->name];
            if ($b->short_name && ! isset($this->barangays[self::norm($b->short_name)])) {
                $this->barangays[self::norm($b->short_name)] = [$b->id, $b->name];
            }
        }
        foreach (['Dadiangas East' => 'dadiangas e', 'Dadiangas North' => 'dadiangas n', 'Dadiangas South' => 'dadiangas s',
            'Dadiangas West' => 'dadiangas w', 'City Heights' => 'city hts'] as $name => $short) {
            if ($hit = collect($this->barangays)->first(fn ($v) => $v[1] === $name)) {
                $this->barangays[$short] = $hit;
            }
        }

        $rows = DB::table('diseases')->where('is_active', true)->where('in_study', true)->get(['id', 'code', 'name']);
        foreach ($rows as $d) {
            $this->diseases[strtolower($d->code)] = [$d->id, $d->code, $d->name];
            $this->diseases[strtolower($d->name)] = [$d->id, $d->code, $d->name];
        }
        foreach (DB::table('disease_icd_codes as i')->join('diseases as d', 'd.id', '=', 'i.disease_id')
            ->where('d.is_active', true)->where('d.in_study', true)->get(['d.id', 'd.code', 'd.name', 'i.icd10_code']) as $i) {
            $this->diseases[strtolower($i->icd10_code)] = [$i->id, $i->code, $i->name];
        }
        // Aliases win: in the CESU sheets "rabies" means animal bite counts (T14.1).
        // Human rabies cases use the code A82 or RABIES.
        foreach ($rows as $d) {
            foreach (self::DISEASE_ALIASES[$d->code] ?? [] as $alias) {
                $this->diseases[$alias] = [$d->id, $d->code, $d->name];
            }
        }
    }

    /**
     * @param  array  $existing  ['diseaseId|barangayId|YYYY-MM' => stored count]
     * @param  bool  $applyFixes  use the suggested barangay names (warning instead of error)
     * @param  string|null  $latestYm  last month that can have data (default: this month)
     */
    public function validate(string $path, array $existing = [], bool $applyFixes = false, ?string $latestYm = null): array
    {
        $out = ['fatal' => null, 'total' => 0, 'valid' => [], 'issues' => [], 'summary' => []];
        $rows = $this->readCsv($path);
        if (! $rows) {
            $out['fatal'] = 'The file is empty.';

            return $out;
        }

        $head = array_map(fn ($h) => preg_replace('/[^a-z0-9_.]/', '', preg_replace('/[\s\-\/]+/', '_', strtolower(trim((string) $h)))), $rows[0]);
        $col = [];
        foreach (self::HEADER_ALIASES as $key => $aliases) {
            foreach ($head as $i => $h) {
                if (! isset($col[$key]) && in_array($h, $aliases, true)) {
                    $col[$key] = $i;
                }
            }
        }
        $missing = array_values(array_diff(self::REQUIRED, array_keys($col)));
        if ($missing) {
            $out['fatal'] = 'Missing column'.(count($missing) > 1 ? 's' : '').': '.implode(', ', $missing).'. The first row must be the column names: barangay, year, month, disease, cases (and cat3_cases for animal bites, optional).';
            foreach ($missing as $m) {
                $out['issues'][] = $this->issue(1, $m, 'missing', 'error', '', 'Column "'.$m.'" was not found.');
            }

            return $out;
        }

        $latest = self::ymIndex($latestYm ?? CarbonImmutable::now()->format('Y-m'));
        $seen = [];
        for ($r = 1; $r < count($rows); $r++) {
            $R = $rows[$r];
            $line = $r + 1;
            $bad = false;
            $get = fn ($k) => isset($col[$k]) ? trim((string) ($R[$col[$k]] ?? '')) : '';
            $out['total']++;

            // barangay
            $braw = $get('barangay');
            [$bId, $bName, $suggest] = $this->matchBarangay($braw);
            if ($braw === '') {
                $out['issues'][] = $this->issue($line, 'barangay', 'missing', 'error', '', 'Barangay is blank.');
                $bad = true;
            } elseif (! $bId) {
                if ($suggest && $applyFixes) {
                    [$bId, $bName] = $suggest;
                    $out['issues'][] = $this->issue($line, 'barangay', 'inconsistent', 'warning', $braw, "Changed \"$braw\" to $bName.", $bName);
                } else {
                    $out['issues'][] = $this->issue($line, 'barangay', 'inconsistent', 'error', $braw,
                        "\"$braw\" is not one of the 26 barangays of General Santos City.".($suggest ? " Did you mean {$suggest[1]}?" : ''), $suggest[1] ?? null);
                    $bad = true;
                }
            }

            // year and month
            $yraw = $get('year');
            $mraw = $get('month');
            $y = (int) $yraw;
            $m = self::parseMonth($mraw);
            if ($yraw === '') {
                $out['issues'][] = $this->issue($line, 'year', 'missing', 'error', '', 'Year is blank.');
                $bad = true;
            } elseif (! preg_match('/^\d{4}$/', $yraw) || $y < 2000 || $y > 2100) {
                $out['issues'][] = $this->issue($line, 'year', 'invalid', 'error', $yraw, 'Year must be a 4-digit year, like 2025.');
                $bad = true;
                $y = 0;
            }
            if ($mraw === '') {
                $out['issues'][] = $this->issue($line, 'month', 'missing', 'error', '', 'Month is blank.');
                $bad = true;
            } elseif (! $m) {
                $out['issues'][] = $this->issue($line, 'month', 'invalid', 'error', $mraw, 'Month must be 1 to 12 or a month name.');
                $bad = true;
            }
            $ym = $y && $m ? sprintf('%04d-%02d', $y, $m) : null;
            if ($ym && self::ymIndex($ym) > $latest) {
                $out['issues'][] = $this->issue($line, 'month', 'invalid', 'error', $ym, self::monthName($ym).' is in the future. Data can only go up to '.self::monthName(self::ymFrom($latest)).'.');
                $bad = true;
            }

            // disease
            $draw = $get('disease');
            $dz = $this->matchDisease($draw);
            if ($draw === '') {
                $out['issues'][] = $this->issue($line, 'disease', 'missing', 'error', '', 'Disease is blank.');
                $bad = true;
            } elseif (! $dz) {
                $out['issues'][] = $this->issue($line, 'disease', 'invalid', 'error', $draw, "\"$draw\" is not a disease in the study. Use animal bite (rabies, T14.1), leptospirosis (A27) or salmonellosis (A02).");
                $bad = true;
            }

            // counts
            $craw = $get('cases');
            $c = ctype_digit($craw) ? (int) $craw : null;
            if ($craw === '') {
                $out['issues'][] = $this->issue($line, 'cases', 'missing', 'error', '', 'Cases is blank. Write 0 if there were no cases.');
                $bad = true;
            } elseif ($c === null) {
                $out['issues'][] = $this->issue($line, 'cases', 'invalid', 'error', $craw, 'Cases must be a whole number, 0 or more.');
                $bad = true;
            }
            $c3raw = $get('cat3_cases');
            $c3 = null;
            if ($c3raw !== '') {
                if (! ctype_digit($c3raw)) {
                    $out['issues'][] = $this->issue($line, 'cat3_cases', 'invalid', 'error', $c3raw, 'Category III cases must be a whole number.');
                    $bad = true;
                } elseif ($dz && $dz[1] !== 'ANIMAL_BITE') {
                    $out['issues'][] = $this->issue($line, 'cat3_cases', 'invalid', 'warning', $c3raw, 'Category III is only for animal bites. The value is ignored.');
                } elseif ($c !== null && (int) $c3raw > $c) {
                    $out['issues'][] = $this->issue($line, 'cat3_cases', 'inconsistent', 'error', $c3raw, "Category III cases ($c3raw) cannot be more than all cases ($craw).");
                    $bad = true;
                } else {
                    $c3 = (int) $c3raw;
                }
            }

            // duplicates and changes to stored data
            if ($bId && $ym && $dz) {
                $key = $dz[0].'|'.$bId.'|'.$ym;
                if (isset($seen[$key])) {
                    $out['issues'][] = $this->issue($line, 'barangay, year, month', 'duplicate', 'error', "$bName $ym", 'Same barangay, month and disease as row '.$seen[$key].'.');
                    $bad = true;
                } else {
                    $seen[$key] = $line;
                    if (! $bad && isset($existing[$key]) && (int) $existing[$key] !== $c) {
                        $out['issues'][] = $this->issue($line, 'cases', 'duplicate', 'warning', $craw, "Already stored with {$existing[$key]} cases. Publishing replaces it with $c.");
                    }
                }
            }

            if (! $bad) {
                $out['valid'][] = ['disease_id' => $dz[0], 'disease_code' => $dz[1], 'barangay_id' => $bId, 'ym' => $ym,
                    'cases' => $c, 'cat3' => $dz[1] === 'ANIMAL_BITE' ? $c3 : null, 'row' => $line];
            }
        }

        // file level: barangay-months missing inside the period each disease covers
        $allBarangays = collect($this->barangays)->unique(fn ($v) => $v[0]);
        foreach (collect($out['valid'])->groupBy('disease_code') as $code => $list) {
            $min = $list->min('ym');
            $max = $list->max('ym');
            $have = $list->mapWithKeys(fn ($v) => [$v['barangay_id'].'|'.$v['ym'] => true]);
            $n = 0;
            $examples = [];
            for ($i = self::ymIndex($min); $i <= self::ymIndex($max); $i++) {
                foreach ($allBarangays as [$id, $name]) {
                    if (! isset($have[$id.'|'.self::ymFrom($i)])) {
                        $n++;
                        if (count($examples) < 3) {
                            $examples[] = $name.' '.self::ymFrom($i);
                        }
                    }
                }
            }
            if ($n) {
                $out['issues'][] = $this->issue(null, 'barangay, month', 'missing', 'warning', '',
                    "{$list->first()['disease_code']}: $n barangay-month".($n > 1 ? 's are' : ' is').' not in the file (for example '.implode(', ', $examples).'). They are counted as 0 cases.');
            }
            $out['summary'][$code] = ['from' => $min, 'to' => $max, 'rows' => $list->count(), 'cases' => $list->sum('cases')];
        }

        return $out;
    }

    // ---- helpers ------------------------------------------------------

    public function readCsv(string $path): array
    {
        $rows = [];
        $fh = fopen($path, 'r');
        $first = true;
        while (($r = fgetcsv($fh, 0, ',', '"', '')) !== false) {
            if ($first) {
                $r[0] = preg_replace('/^\xEF\xBB\xBF/', '', (string) $r[0]);   // Excel BOM
                $first = false;
            }
            if (count(array_filter($r, fn ($c) => trim((string) $c) !== '')) === 0) {
                continue;
            }
            $rows[] = $r;
        }
        fclose($fh);

        return $rows;
    }

    public static function norm(string $s): string
    {
        $s = mb_strtolower($s);
        $s = preg_replace('/\b(brgy|bgy|barangay)\b\.?/u', ' ', $s);
        $s = preg_replace('/[^a-z0-9ñ ]/u', ' ', $s);

        return trim(preg_replace('/\s+/', ' ', $s));
    }

    /** @return array{0:?int,1:?string,2:?array} id, name, suggestion */
    public function matchBarangay(string $raw): array
    {
        $n = self::norm($raw);
        if ($n === '') {
            return [null, null, null];
        }
        if (isset($this->barangays[$n])) {
            return [$this->barangays[$n][0], $this->barangays[$n][1], null];
        }
        $best = null;
        $bestD = 99;
        foreach ($this->barangays as $key => $v) {
            $d = levenshtein($n, $key);
            if ($d < $bestD) {
                $bestD = $d;
                $best = $v;
            }
        }

        return [null, null, $bestD <= max(2, intdiv(mb_strlen($n), 5)) ? $best : null];
    }

    public function matchDisease(string $raw): ?array
    {
        $n = strtolower(trim($raw));
        if ($n === '') {
            return null;
        }
        if (isset($this->diseases[$n])) {
            return $this->diseases[$n];
        }
        foreach ($this->diseases as $alias => $d) {
            if (strlen($alias) > 4 && str_contains($n, $alias)) {
                return $d;
            }
        }

        return null;
    }

    public static function parseMonth(string $raw): ?int
    {
        $s = strtolower(trim($raw));
        if (preg_match('/^\d{1,2}$/', $s)) {
            return ((int) $s >= 1 && (int) $s <= 12) ? (int) $s : null;
        }
        foreach (self::MONTHS as $i => $name) {
            if ($s === $name || $s === substr($name, 0, 3) || $s === substr($name, 0, 3).'.') {
                return $i + 1;
            }
        }

        return null;
    }

    public static function ymIndex(string $ym): int
    {
        [$y, $m] = array_map('intval', explode('-', $ym));

        return $y * 12 + $m - 1;
    }

    public static function ymFrom(int $i): string
    {
        return sprintf('%04d-%02d', intdiv($i, 12), $i % 12 + 1);
    }

    public static function monthName(string $ym): string
    {
        return CarbonImmutable::parse($ym.'-01')->format('F Y');
    }

    private function issue(?int $row, string $col, string $type, string $sev, string $value, string $msg, ?string $fix = null): array
    {
        return ['source_row' => $row, 'column_name' => $col, 'issue_type' => $type, 'severity' => $sev,
            'raw_value' => mb_substr($value, 0, 255), 'suggested_value' => $fix, 'message' => mb_substr($msg, 0, 500)];
    }
}
