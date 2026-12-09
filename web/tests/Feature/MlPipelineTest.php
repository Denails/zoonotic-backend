<?php

namespace Tests\Feature;

use App\Jobs\RunPredictionJob;
use App\Jobs\TrainModelJob;
use App\Models\Role;
use App\Models\User;
use App\Services\Data\UploadService;
use App\Services\Ml\MlRunner;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Process;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

/**
 * End to end with the real Python package: publish the v4 sample counts,
 * train, predict, publish, read the risk map. Python writes with its own
 * connection, so this test uses its own database (zoonotic_test_ml) and no
 * transaction. Skipped when ML_PYTHON cannot import xgboost and shap.
 */
class MlPipelineTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        $check = Process::run([config('ml.python'), '-c', 'import xgboost, shap, pymysql']);
        if (! $check->successful()) {
            $this->markTestSkipped('Python ML packages are not installed (see ml/README.md).');
        }
        config(['database.connections.mysql.database' => 'zoonotic_test_ml', 'ml.artifacts' => storage_path('framework/testing/ml')]);
        DB::purge('mysql');
        Artisan::call('migrate:fresh', ['--seed' => true, '--seeder' => 'Database\\Seeders\\ReferenceDataSeeder', '--force' => true]);
    }

    public function test_train_predict_and_risk_map_match_the_v4_prototype(): void
    {
        $admin = $this->makeUser(Role::ADMIN);
        Sanctum::actingAs($admin);
        $uploads = app(UploadService::class);
        $file = new UploadedFile(database_path('seeders/data/sample_monthly_counts.csv'), 'sample.csv', 'text/csv', null, true);
        $uploads->publish($admin, $uploads->store($admin, $file));

        $out = (new TrainModelJob('ANIMAL_BITE', $admin->id))->handle(app(MlRunner::class));
        $this->assertEqualsWithDelta(0.622, $out['metrics']['accuracy'], 0.001);
        $this->assertEqualsWithDelta(0.497, $out['metrics']['f1'], 0.001);
        $this->assertEqualsWithDelta(0.778, $out['metrics']['roc_auc_high'], 0.001);
        $this->assertSame('candidate', $out['status']);
        $this->assertDatabaseCount('shap_global_importances', 6);
        $this->assertDatabaseHas('ml_model_training_data', ['ml_model_id' => $out['ml_model_id']]);

        $this->postJson('/api/admin/prediction-runs', ['disease' => 'ANIMAL_BITE'])->assertStatus(422);   // no active model yet
        $this->postJson("/api/admin/models/{$out['ml_model_id']}/activate")->assertOk()->assertJsonPath('status', 'active');

        $run = (new RunPredictionJob('ANIMAL_BITE', $admin->id))->handle(app(MlRunner::class));
        $this->assertSame('2026-07', $run['target_month']);
        $this->assertCount(26, $run['predictions']);
        $this->assertSame(26 * 6, DB::table('shap_local_values')->count());
        $this->assertSame($run['alerts'], DB::table('alerts')->count());

        $this->getJson('/api/risk-map/predictive?disease=ANIMAL_BITE')->assertOk()->assertJsonCount(0, 'barangays');  // not published yet
        $this->postJson("/api/admin/prediction-runs/{$run['prediction_run_id']}/publish")->assertOk();
        $map = $this->getJson('/api/risk-map/predictive?disease=ANIMAL_BITE')->assertOk()->assertJsonCount(26, 'barangays');
        $this->assertNotEmpty($map->json('disclaimer'));
        $this->assertCount(3, $map->json('barangays.0.top_reasons'));
        // what the web app's XAI panel needs: every SHAP value and the model with its test results
        $this->assertCount(6, $map->json('barangays.0.shap'));
        $this->assertCount(6, $map->json('model.model.ml_model_features'));
        $this->assertNotNull($map->json('model.model.shap_base_value'));
        $this->assertNull($map->json('model.model.artifact_path'));
        $this->assertArrayHasKey('theta_sweep', $map->json('model.model.ml_model_evaluations.0.per_class_metrics.high'));
        $p = $map->json('barangays.0');
        $this->assertEqualsWithDelta(1.0, $p['prob_low'] + $p['prob_moderate'] + $p['prob_high'], 0.0001);

        $alert = DB::table('alerts')->value('id');
        if ($alert) {
            $nurse = User::create(['role_id' => Role::where('name', Role::NURSE)->value('id'), 'first_name' => 'N', 'last_name' => 'U',
                'username' => 'n1', 'password' => 'Password123!', 'is_active' => true]);
            $this->postJson("/api/admin/alerts/$alert/send", ['user_ids' => [$nurse->id]])->assertOk()->assertJsonPath('recipients', 1);
            Sanctum::actingAs($nurse);
            $this->getJson('/api/my-alerts')->assertOk()->assertJsonCount(1, 'data');
        }
    }
}
