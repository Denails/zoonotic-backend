<?php

namespace App\Services\Ml;

use Illuminate\Support\Facades\Process;
use RuntimeException;

/** Starts `python -m zoonotic_ml ...` with the database settings of this app and reads its JSON output. */
class MlRunner
{
    /** System variables Python needs, passed on as they are when the web server has them. */
    private const SYSTEM_VARS = ['SYSTEMROOT', 'WINDIR', 'PATH', 'PATHEXT', 'COMSPEC', 'TEMP', 'TMP', 'USERPROFILE',
        'APPDATA', 'LOCALAPPDATA', 'PROGRAMDATA', 'HOMEDRIVE', 'HOMEPATH', 'NUMBER_OF_PROCESSORS',
        'PROCESSOR_ARCHITECTURE', 'OS', 'HOME', 'LANG', 'LC_ALL'];

    public function run(array $args): array
    {
        $db = config('database.connections.'.config('database.default'));
        $artifacts = config('ml.artifacts');
        if (! str_starts_with($artifacts, '/') && ! preg_match('/^[A-Za-z]:[\\\\\/]/', $artifacts)) {
            $artifacts = base_path($artifacts);
        }
        $path = config('ml.path');
        if (! str_starts_with($path, '/') && ! preg_match('/^[A-Za-z]:[\\\\\/]/', $path)) {
            $path = base_path($path);
        }

        $result = Process::path($path)
            ->timeout(config('ml.timeout'))
            ->env(self::systemEnv() + [
                'DB_HOST' => $db['host'] ?? '127.0.0.1',
                'DB_PORT' => (string) ($db['port'] ?? 3306),
                'DB_DATABASE' => $db['database'],
                'DB_USERNAME' => $db['username'],
                'DB_PASSWORD' => (string) ($db['password'] ?? ''),
                'ML_ARTIFACTS' => $artifacts,
                'APP_TIMEZONE' => config('app.timezone'),
                'PYTHONIOENCODING' => 'utf-8',
            ])
            ->run(array_merge([config('ml.python'), '-m', 'zoonotic_ml'], $args));

        $lines = array_values(array_filter(explode("\n", trim($result->output()))));
        $json = $lines ? json_decode(end($lines), true) : null;
        if (! is_array($json)) {
            throw new RuntimeException('The ML package did not answer. '.trim(mb_substr($result->errorOutput(), -2000)));
        }

        return $json;
    }

    /**
     * `php artisan serve` starts the web server with only a few of the system
     * variables, and PHP passes on only some of those to the programs it starts.
     * On Windows, Python without SYSTEMROOT stops with "WinError 10106: The
     * requested service provider could not be loaded" (network library). So the
     * system variables are passed on explicitly, with safe defaults on Windows.
     */
    public static function systemEnv(?string $os = null, ?array $current = null): array
    {
        $current ??= getenv() ?: [];
        $env = [];
        foreach ($current as $key => $value) {
            if (is_string($value) && $value !== '' && in_array(strtoupper($key), self::SYSTEM_VARS, true)) {
                $env[$key] = $value;
            }
        }
        if (($os ?? PHP_OS_FAMILY) !== 'Windows') {
            return $env;
        }
        $has = fn (string $name) => (bool) array_filter(array_keys($env), fn ($k) => strcasecmp($k, $name) === 0);
        $get = fn (string $name) => current(array_filter($env, fn ($k) => strcasecmp($k, $name) === 0, ARRAY_FILTER_USE_KEY)) ?: null;
        $root = $get('SYSTEMROOT') ?? $get('WINDIR') ?? 'C:\\Windows';
        $defaults = [
            'SYSTEMROOT' => $root,
            'WINDIR' => $root,
            'TEMP' => sys_get_temp_dir(),
            'TMP' => sys_get_temp_dir(),
            'PATH' => $root.'\\system32;'.$root.';'.$root.'\\System32\\Wbem',
        ];
        foreach ($defaults as $name => $value) {
            if (! $has($name)) {
                $env[$name] = $value;
            }
        }

        return $env;
    }
}
