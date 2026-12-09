<?php

namespace App\Services\Medical;

use App\Models\Disease;
use Illuminate\Support\Facades\DB;

/**
 * A1 Symptom match score and M9 severity (Symptom Checker).
 *
 *  weight w_s = 2 for a key sign, 1 for any other sign of the disease
 *  Coverage  = sum of w_s over symptoms seen / sum of w_s over the disease's list
 *  Explained = symptoms seen that belong to the disease / all symptoms seen
 *  Match     = 2 x Coverage x Explained / (Coverage + Explained)   (harmonic mean)
 *  Ranked by Match, ties go to more key signs matched.
 *
 *  M9 severity = the most severe level among the symptoms seen
 *  (disease_symptoms.severity, with its basis).
 *
 * This supports a decision; it is not a diagnosis.
 */
class SymptomMatcher
{
    public const LEVELS = ['mild' => 1, 'moderate' => 2, 'severe' => 3];

    /** @param list<string> $picked symptoms.code values */
    public function rank(array $picked, string $locale = 'en'): array
    {
        $picked = array_values(array_unique($picked));
        $rows = DB::table('disease_symptoms as ds')
            ->join('diseases as d', 'd.id', '=', 'ds.disease_id')
            ->join('symptoms as s', 's.id', '=', 'ds.symptom_id')
            ->leftJoin('symptom_translations as t', function ($j) use ($locale) {
                $j->on('t.symptom_id', '=', 's.id')->where('t.locale', '=', $locale);
            })
            ->where('d.is_active', true)->where('s.is_active', true)
            ->get(['d.id as disease_id', 'd.code as disease_code', 'd.name as disease_name', 's.code', 't.label',
                'ds.is_key_sign', 'ds.severity', 'ds.severity_basis']);

        $results = [];
        foreach ($rows->groupBy('disease_id') as $diseaseId => $list) {
            $total = $list->sum(fn ($x) => $x->is_key_sign ? 2 : 1);
            $hit = $list->filter(fn ($x) => in_array($x->code, $picked, true));
            $w = $hit->sum(fn ($x) => $x->is_key_sign ? 2 : 1);
            $coverage = $total ? $w / $total : 0;
            $explained = count($picked) ? $hit->count() / count($picked) : 0;
            $match = ($coverage + $explained) > 0 ? 2 * $coverage * $explained / ($coverage + $explained) : 0;
            $results[] = [
                'disease_id' => (int) $diseaseId,
                'disease_code' => $list->first()->disease_code,
                'disease_name' => $list->first()->disease_name,
                'match' => round($match, 4),
                'coverage' => round($coverage, 4),
                'explained' => round($explained, 4),
                'key_signs_matched' => $hit->where('is_key_sign', true)->count(),
                'matched' => $hit->map(fn ($x) => ['code' => $x->code, 'label' => $x->label ?? $x->code, 'key_sign' => (bool) $x->is_key_sign])->values(),
                'severity' => $this->severity($hit),
            ];
        }
        usort($results, fn ($a, $b) => [$b['match'], $b['key_signs_matched']] <=> [$a['match'], $a['key_signs_matched']]);

        return $results;
    }

    /** M9 for one disease: the level of its most severe symptom seen. */
    public function severity($hit): ?array
    {
        $best = null;
        foreach ($hit as $x) {
            $lvl = $x->severity ?: 'mild';
            if (! $best || self::LEVELS[$lvl] > self::LEVELS[$best['level']]) {
                $best = ['level' => $lvl, 'symptom' => $x->label ?? $x->code, 'basis' => $x->severity_basis];
            }
        }

        return $best;
    }

    public function severityFor(int $diseaseId, array $picked): ?array
    {
        $hit = DB::table('disease_symptoms as ds')->join('symptoms as s', 's.id', '=', 'ds.symptom_id')
            ->leftJoin('symptom_translations as t', fn ($j) => $j->on('t.symptom_id', '=', 's.id')->where('t.locale', '=', 'en'))
            ->where('ds.disease_id', $diseaseId)->whereIn('s.code', $picked)
            ->get(['s.code', 't.label', 'ds.severity', 'ds.severity_basis']);

        return $this->severity($hit);
    }
}
