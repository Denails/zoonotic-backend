<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Jobs\TrainModelJob;
use App\Models\Disease;
use App\Models\MlModel;
use App\Models\User;
use App\Services\AuditLogger;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/** Model Training page (CHO / CESU). Training runs in Python as a queued job. */
class ModelController extends Controller
{
    public function index(Request $request)
    {
        return MlModel::with(['disease:id,code,name', 'mlModelEvaluations'])
            ->when($request->query('disease'), fn ($q, $c) => $q->whereHas('disease', fn ($w) => $w->where('code', $c)))
            ->latest('id')->paginate(25)->through(fn ($m) => $m->toArray() + ['trained_by_name' => self::userName($m->trained_by)]);
    }

    private static function userName(?int $id): ?string
    {
        return $id ? User::find($id)?->fullName() : null;
    }

    public function show(MlModel $model)
    {
        return self::details($model) + [
            'training_uploads' => DB::table('ml_model_training_data as t')->join('data_uploads as u', 'u.id', '=', 't.data_upload_id')
                ->where('t.ml_model_id', $model->id)->get(['u.id', 'u.original_filename', 'u.coverage_start', 'u.coverage_end']),
            'disclaimer' => self::DISCLAIMER,
        ];
    }

    /** Model, inputs, test results and global SHAP (also used by the risk map). No personal data. */
    public static function details(MlModel $model): array
    {
        $model->load(['disease:id,code,name', 'mlModelFeatures', 'mlModelEvaluations']);
        $months = DB::table('case_counts')->where('disease_id', $model->disease_id)->where('period_type', 'monthly')
            ->selectRaw('MIN(period_start) as data_from, MAX(period_start) as data_to')->first();

        return [
            'model' => $model->toArray() + ['trained_by_name' => self::userName($model->trained_by)],
            'global_shap' => DB::table('shap_global_importances as g')->join('ml_model_features as f', 'f.id', '=', 'g.ml_model_feature_id')
                ->where('g.ml_model_id', $model->id)->orderBy('g.rank_order')
                ->get(['f.feature_key', 'f.display_label', 'g.mean_abs_shap', 'g.rank_order']),
            'data_from' => $months?->data_from ? substr($months->data_from, 0, 7) : null,
            'data_to' => $months?->data_to ? substr($months->data_to, 0, 7) : null,
        ];
    }

    public function train(Request $request)
    {
        $data = $request->validate([
            'disease' => ['required', Rule::exists('diseases', 'code')->where('is_active', true)],
            'activate' => ['boolean'],
            'notes' => ['nullable', 'string', 'max:1000'],
            // optional settings; left out = the defaults in ml/zoonotic_ml/settings.py
            'params' => ['sometimes', 'array'],
            'params.n_estimators' => ['nullable', 'integer', 'between:10,400'],
            'params.max_depth' => ['nullable', 'integer', 'between:1,6'],
            'params.learning_rate' => ['nullable', 'numeric', 'gt:0', 'max:1'],
            'params.reg_lambda' => ['nullable', 'numeric', 'between:0,20'],
            'params.gamma' => ['nullable', 'numeric', 'between:0,20'],
            'params.min_child_weight' => ['nullable', 'numeric', 'between:0,20'],
            'params.test_months' => ['nullable', 'integer', 'between:3,12'],
            'params.alert_threshold' => ['nullable', 'numeric', 'gt:0', 'lt:1'],
        ]);
        @set_time_limit(0); // QUEUE_CONNECTION=sync trains inside this request
        try {
            TrainModelJob::dispatch($data['disease'], $request->user()->id, (bool) ($data['activate'] ?? false), $data['notes'] ?? null,
                array_filter($data['params'] ?? [], fn ($v) => $v !== null));
        } catch (\RuntimeException $e) { // only with QUEUE_CONNECTION=sync
            throw ValidationException::withMessages(['disease' => $e->getMessage()]);
        }

        return response()->json(['message' => 'Training started. The new model shows in the list when it is done (usually under a minute).'], 202);
    }

    /** One active model per disease: the old one is archived. */
    public function activate(Request $request, MlModel $model)
    {
        if (! in_array($model->status, ['candidate', 'archived'], true)) {
            throw ValidationException::withMessages(['model' => "A {$model->status} model cannot be activated."]);
        }
        DB::transaction(function () use ($model, $request) {
            MlModel::where('disease_id', $model->disease_id)->where('status', 'active')->update(['status' => 'archived']);
            $model->update(['status' => 'active', 'activated_by' => $request->user()->id, 'activated_at' => now()]);
        });
        AuditLogger::log('ml_model_activated', $model);

        return $model->refresh();
    }

    public function archive(MlModel $model)
    {
        $model->update(['status' => 'archived']);

        return $model;
    }
}
