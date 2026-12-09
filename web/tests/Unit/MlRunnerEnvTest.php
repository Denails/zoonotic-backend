<?php

namespace Tests\Unit;

use App\Services\Ml\MlRunner;
use PHPUnit\Framework\TestCase;

/** Python on Windows needs SYSTEMROOT, which `php artisan serve` does not always pass on (WinError 10106). */
class MlRunnerEnvTest extends TestCase
{
    public function test_windows_gets_systemroot_when_the_web_server_dropped_it(): void
    {
        $env = MlRunner::systemEnv('Windows', ['APP_KEY' => 'x', 'Path' => 'C:\\Python']);
        $this->assertSame('C:\\Windows', $env['SYSTEMROOT']);
        $this->assertSame('C:\\Windows', $env['WINDIR']);
        $this->assertSame('C:\\Python', $env['Path']);
        $this->assertArrayNotHasKey('PATH', $env); // never the same name twice in another case
        $this->assertArrayNotHasKey('APP_KEY', $env);
        $this->assertArrayHasKey('TEMP', $env);
    }

    public function test_windows_keeps_the_real_system_folder(): void
    {
        $env = MlRunner::systemEnv('Windows', ['SystemRoot' => 'D:\\Win']);
        $this->assertSame('D:\\Win', $env['SystemRoot']);
        $this->assertArrayNotHasKey('SYSTEMROOT', $env);
        $this->assertSame('D:\\Win', $env['WINDIR']);
    }

    public function test_other_systems_pass_only_the_system_variables(): void
    {
        $this->assertSame(['PATH' => '/usr/bin'], MlRunner::systemEnv('Linux', ['PATH' => '/usr/bin', 'DB_PASSWORD' => 'secret']));
    }
}
