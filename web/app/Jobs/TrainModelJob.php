<?php

namespace App\Jobs;

use App\Services\AuditLogger;
use App\Services\Ml\MlRunner;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Queue\Queueable;
use RuntimeException;

/** Trains a new XGBoost model for one disease (Python, ml/). The result is a 'candidate' model unless $activate. */
class TrainModelJob implements ShouldQueue
{
    use Queueable;

    public int $timeout = 1200;

    public int $tries = 1;

    /** Flags of `python -m zoonotic_ml train` for the optional settings ($params keys). */
    public const FLAGS = ['n_estimators' => '--trees', 'max_depth' => '--depth', 'learning_rate' => '--eta', 'reg_lambda' => '--reg-lambda',
        'gamma' => '--gamma', 'min_child_weight' => '--min-child-weight', 'test_months' => '--test-months', 'alert_threshold' => '--theta'];

    public function __construct(public string $diseaseCode, public ?int $userId = null, public bool $activate = false, public ?string $notes = null, public array $params = []) {}

    public function handle(MlRunner $ml): array
    {
        $args = ['train', '--disease', $this->diseaseCode];
        if ($this->userId) {
            array_push($args, '--user', (string) $this->userId);
        }
        if ($this->activate) {
            $args[] = '--activate';
        }
        if ($this->notes) {
            array_push($args, '--notes', $this->notes);
        }
        foreach (self::FLAGS as $key => $flag) {
            if (isset($this->params[$key])) {
                array_push($args, $flag, (string) $this->params[$key]);
            }
        }
        $out = $ml->run($args);
        if (! ($out['ok'] ?? false)) {
            AuditLogger::log('ml_train_failed', null, null, ['disease' => $this->diseaseCode, 'error' => $out['error'] ?? 'unknown'], $this->userId);
            throw new RuntimeException('Training failed: '.($out['error'] ?? 'unknown error'));
        }
        AuditLogger::log('ml_trained', null, null, ['disease' => $this->diseaseCode, 'ml_model_id' => $out['ml_model_id'],
            'version' => $out['version'], 'accuracy' => $out['metrics']['accuracy'] ?? null, 'f1' => $out['metrics']['f1'] ?? null], $this->userId);

        return $out;
    }
}
