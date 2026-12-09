<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

/**
 * Reference rows from schema v4 (roles, diseases, ICD-10 codes, the 26
 * barangays, sample puroks, exposure types, body regions, medical
 * conditions, animals, symptoms and translations, risk thresholds, severity
 * rules, vaccines and rabies regimens). Runs the seed section of the v4 SQL
 * as it is, so the database matches the ERD.
 */
class ReferenceDataSeeder extends Seeder
{
    public function run(): void
    {
        if (DB::table('roles')->exists()) {
            $this->command?->warn('Reference data is already there; skipped.');

            return;
        }
        DB::unprepared(file_get_contents(database_path('seeders/sql/reference_data.sql')));
    }
}
