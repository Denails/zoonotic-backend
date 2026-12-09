<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Jobs\RunPredictionJob;
use App\Models\MlModel;
use App\Models\PredictionRun;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Risk prediction runs (CHO / CESU). A run is checked first, then published to the risk map. */
class PredictionRunController extends Controller
{
    public function index(Request $request)
    {
        return PredictionRun::with(['mlModel:id,disease_id,version', 'mlModel.disease:id,code,name'])
            ->withCount(['predictions', 'predictions as alerts_count' => fn ($q) => $q->where('is_alert', true)])
            ->latest('id')->paginate(25);
    }

    public function show(PredictionRun $run)
    {
        $predictions = DB::table('predictions as p')->join('barangays as b', 'b.id', '=', 'p.barangay_id')
            ->where('p.prediction_run_id', $run->id)->orderByDesc('p.prob_high')
            ->get(['p.id', 'b.name as barangay', 'p.target_month', 'p.prob_low', 'p.prob_moderate', 'p.prob_high', 'p.risk_level', 'p.is_alert', 'p.trend']);
        $shap = DB::table('shap_local_values as s')->join('ml_model_features as f', 'f.id', '=', 's.ml_model_feature_id')
            ->whereIn('s.prediction_id', $predictions->pluck('id'))->orderBy('s.rank_order')
            ->get(['s.prediction_id', 'f.feature_key', 'f.display_label', 's.feature_value', 's.shap_value', 's.rank_order'])->groupBy('prediction_id');

        return [
            'run' => $run->load(['mlModel:id,disease_id,version,alert_threshold,shap_base_value', 'mlModel.disease:id,code,name']),
            'predictions' => $predictions->map(fn ($p) => (array) $p + ['shap' => $shap->get($p->id, collect())->values()]),
            'disclaimer' => self::DISCLAIMER,
        ];
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'disease' => ['required', Rule::exists('diseases', 'code')],
            'ml_model_id' => ['nullable', 'integer', 'exists:ml_models,id'],
            'publish' => ['boolean'],
        ]);
        $hasModel = ! empty($data['ml_model_id'])
            || MlModel::whereHas('disease', fn ($q) => $q->where('code', $data['disease']))->where('status', 'active')->exists();
        if (! $hasModel) {
            throw ValidationException::withMessages(['disease' => 'There is no active model for this disease. Train one and activate it first.']);
        }
        @set_time_limit(0); // QUEUE_CONNECTION=sync predicts inside this request
        try {
            RunPredictionJob::dispatch($data['disease'], $request->user()->id, $data['ml_model_id'] ?? null, (bool) ($data['publish'] ?? false));
        } catch (\RuntimeException $e) { // only with QUEUE_CONNECTION=sync
            throw ValidationException::withMessages(['disease' => $e->getMessage()]);
        }

        return response()->json(['message' => 'Prediction started. The run shows in the list when it is done.'], 202);
    }

    public function publish(Request $request, PredictionRun $run)
    {
        if ($run->status !== 'completed') {
            throw ValidationException::withMessages(['run' => 'Only a completed run can be published.']);
        }
        $run->update(['is_published' => true, 'reviewed_by' => $request->user()->id]);
        AuditLogger::log('prediction_run_published', $run);

        return $run;
    }

    public function unpublish(Request $request, PredictionRun $run)
    {
        $run->update(['is_published' => false, 'reviewed_by' => $request->user()->id]);

        return $run;
    }
}
