<?php

namespace App\Jobs;

use App\Services\AuditLogger;
use App\Services\Ml\MlRunner;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use RuntimeException;

/** Predicts next month's risk for every barangay with the active model and opens alerts (Python, ml/). */
class RunPredictionJob implements ShouldQueue
{
    use Queueable;

    public int $timeout = 600;

    public int $tries = 1;

    public function __construct(public string $diseaseCode, public ?int $userId = null, public ?int $modelId = null, public bool $publish = false) {}

    public function handle(MlRunner $ml): array
    {
        $args = ['predict', '--disease', $this->diseaseCode];
        if ($this->userId) {
            array_push($args, '--user', (string) $this->userId);
        }
        if ($this->modelId) {
            array_push($args, '--model', (string) $this->modelId);
        }
        if ($this->publish) {
            $args[] = '--publish';
        }
        $out = $ml->run($args);
        if (! ($out['ok'] ?? false)) {
            AuditLogger::log('ml_predict_failed', null, null, ['disease' => $this->diseaseCode, 'error' => $out['error'] ?? 'unknown'], $this->userId);
            throw new RuntimeException('Prediction failed: '.($out['error'] ?? 'unknown error'));
        }
        AuditLogger::log('ml_predicted', null, null, ['disease' => $this->diseaseCode, 'prediction_run_id' => $out['prediction_run_id'],
            'target_month' => $out['target_month'], 'alerts' => $out['alerts']], $this->userId);

        return $out;
    }
}
