<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Api\Admin\ModelController;
use App\Http\Controllers\Controller;
use App\Models\Disease;
use App\Models\MlModel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/**
 * Risk maps for staff. Reads MySQL only (never starts Python).
 * Barangay level only: no patient is ever placed on the map (RA 10173).
 */
class RiskMapController extends Controller
{
    /** Predictive map: the latest published run per disease, with the top SHAP reasons. */
    public function predictive(Request $request)
    {
        $data = $request->validate(['disease' => ['required', Rule::exists('diseases', 'code')]]);
        $diseaseId = Disease::idFor($data['disease']);
        $rows = DB::table('v_latest_predictions as v')->join('barangays as b', 'b.id', '=', 'v.barangay_id')
            ->where('v.disease_id', $diseaseId)->orderBy('b.name')
            ->get(['v.prediction_id', 'b.id as barangay_id', 'b.name as barangay', 'b.centroid_lat', 'b.centroid_lng', 'v.target_month',
                'v.prob_low', 'v.prob_moderate', 'v.prob_high', 'v.risk_level', 'v.is_alert', 'v.trend', 'v.ml_model_id', 'v.model_version']);
        $shap = DB::table('shap_local_values as s')->join('ml_model_features as f', 'f.id', '=', 's.ml_model_feature_id')
            ->whereIn('s.prediction_id', $rows->pluck('prediction_id'))->orderBy('s.rank_order')
            ->get(['s.prediction_id', 'f.feature_key', 'f.display_label', 's.feature_value', 's.shap_value', 's.rank_order'])->groupBy('prediction_id');
        $model = $rows->isNotEmpty() ? MlModel::find($rows->first()->ml_model_id) : null;

        return [
            'disease' => $data['disease'],
            'target_month' => $rows->first()?->target_month,
            'colors' => $this->colors($diseaseId, 'predictive'),
            'barangays' => $rows->map(function ($r) use ($shap) {
                $all = $shap->get($r->prediction_id, collect())->values();

                return (array) $r + ['top_reasons' => $all->take(3)->values(), 'shap' => $all];
            }),
            // the model behind this run, for the "How XGBoost and XAI are applied" panel
            'model' => $model ? ModelController::details($model) : null,
            'disclaimer' => self::DISCLAIMER,
        ];
    }

    /** Descriptive map: cases per barangay and year (v_yearly_cases), or per month for a year. */
    public function descriptive(Request $request)
    {
        $data = $request->validate(['disease' => ['required', Rule::exists('diseases', 'code')], 'year' => ['nullable', 'integer', 'between:2000,2100']]);
        $diseaseId = Disease::idFor($data['disease']);
        $years = DB::table('v_yearly_cases')->where('disease_id', $diseaseId)->distinct()->orderBy('period_year')->pluck('period_year');
        $year = $data['year'] ?? $years->last();

        return [
            'disease' => $data['disease'],
            'year' => $year,
            'years' => $years,
            'colors' => $this->colors($diseaseId, 'descriptive'),
            'barangays' => DB::table('barangays as b')
                ->leftJoin('v_yearly_cases as v', fn ($j) => $j->on('v.barangay_id', '=', 'b.id')->where('v.disease_id', $diseaseId)->where('v.period_year', $year))
                ->orderBy('b.name')->get(['b.id as barangay_id', 'b.name as barangay', DB::raw('COALESCE(v.total_cases, 0) as total_cases'), 'v.data_source']),
        ];
    }

    /** City-wide monthly trend for charts. */
    public function trend(Request $request)
    {
        $data = $request->validate(['disease' => ['required', Rule::exists('diseases', 'code')]]);

        return DB::table('case_counts')->where('disease_id', Disease::idFor($data['disease']))->where('period_type', 'monthly')
            ->where('source', 'cesu_annual')->groupBy('period_start')->orderBy('period_start')
            ->get([DB::raw("DATE_FORMAT(period_start, '%Y-%m') as month"), DB::raw('SUM(case_count) as cases')]);
    }

    private function colors(int $diseaseId, string $view)
    {
        return DB::table('risk_thresholds')->where('disease_id', $diseaseId)->where('view_type', $view)
            ->orderBy('min_value')->get(['method', 'risk_level', 'min_value', 'max_value', 'color_hex', 'basis']);
    }
}
