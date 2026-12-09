<?php

use App\Jobs\RunPredictionJob;
use App\Jobs\TrainModelJob;
use App\Models\Disease;
use App\Services\Reminders\ReminderService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

// ---- ML (Python package in ../ml) ---------------------------------------
// php artisan ml:train ANIMAL_BITE --activate --sync
Artisan::command('ml:train {disease : diseases.code, e.g. ANIMAL_BITE} {--activate} {--sync : run now instead of queueing}', function () {
    $code = strtoupper($this->argument('disease'));
    abort_unless(Disease::where('code', $code)->exists(), 1, "Unknown disease code $code");
    $job = new TrainModelJob($code, null, (bool) $this->option('activate'));
    if ($this->option('sync')) {
        $out = app()->call([$job, 'handle']);
        $m = $out['metrics'];
        $this->info(sprintf('Model %s (#%d, %s): accuracy %.3f, F1 %.3f, AUC-High %s', $out['version'], $out['ml_model_id'], $out['status'],
            $m['accuracy'], $m['f1'], $m['roc_auc_high'] === null ? 'n/a' : sprintf('%.3f', $m['roc_auc_high'])));
    } else {
        dispatch($job);
        $this->info('Queued. Run php artisan queue:work to process it.');
    }
})->purpose('Train an XGBoost risk model for one disease');

// php artisan ml:predict ANIMAL_BITE --publish --sync
Artisan::command('ml:predict {disease} {--publish} {--sync}', function () {
    $code = strtoupper($this->argument('disease'));
    $job = new RunPredictionJob($code, null, null, (bool) $this->option('publish'));
    if ($this->option('sync')) {
        $out = app()->call([$job, 'handle']);
        $this->info("Prediction run #{$out['prediction_run_id']} for {$out['target_month']}: {$out['alerts']} alert(s).");
    } else {
        dispatch($job);
        $this->info('Queued. Run php artisan queue:work to process it.');
    }
})->purpose('Predict next month risk per barangay with the active model');

// ---- doses and reminders ---------------------------------------------------
Artisan::command('doses:mark-missed', function (ReminderService $r) {
    $this->info($r->markMissed().' dose(s) marked missed.');
})->purpose('M8: scheduled doses whose date has passed become missed');

Artisan::command('reminders:queue', function (ReminderService $r) {
    $this->info($r->queueDueTomorrow().' reminder(s) queued for tomorrow.');
})->purpose('Queue SMS reminders for doses and check-ups due tomorrow');

Artisan::command('reminders:send', function (ReminderService $r) {
    $this->info($r->sendDue().' reminder(s) sent.');
})->purpose('Send queued SMS reminders whose time has come');

// php artisan schedule:work (development) or a cron entry running schedule:run every minute (server)
Schedule::command('doses:mark-missed')->dailyAt('00:05');
Schedule::command('reminders:queue')->dailyAt('06:00');
Schedule::command('reminders:send')->everyFiveMinutes();

// One command for a demo: train, activate and publish a prediction for every disease that has monthly data.
// php artisan ml:demo
Artisan::command('ml:demo', function () {
    $codes = DB::table('case_counts as c')->join('diseases as d', 'd.id', '=', 'c.disease_id')
        ->where('c.period_type', 'monthly')->distinct()->orderBy('d.code')->pluck('d.code');
    if ($codes->isEmpty()) {
        $this->error('No monthly case counts yet. Upload a file in Data Upload, or run php artisan migrate:fresh --seed.');

        return 1;
    }
    foreach ($codes as $code) {
        $t = app()->call([new TrainModelJob($code, null, true), 'handle']);
        $this->info(sprintf('%s: model %s trained and active (accuracy %.3f, F1 %.3f)', $code, $t['version'], $t['metrics']['accuracy'], $t['metrics']['f1']));
        $p = app()->call([new RunPredictionJob($code, null, null, true), 'handle']);
        $this->info(sprintf('%s: risk map for %s published, %d early warning(s)', $code, $p['target_month'], $p['alerts']));
    }

    return 0;
})->purpose('Train, activate and publish the risk map for every disease with data (demo set-up)');
