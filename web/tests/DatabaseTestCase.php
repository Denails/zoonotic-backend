<?php

namespace Tests;

use Database\Seeders\ReferenceDataSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;

/** Fresh v4 schema with the reference rows; each test runs in a transaction. */
abstract class DatabaseTestCase extends TestCase
{
    use RefreshDatabase;

    protected bool $seed = true;

    protected string $seeder = ReferenceDataSeeder::class;
}
