<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

// Views used by the dashboard (copied from schema v4).
return new class extends Migration
{
    public function up(): void
    {
        // Latest published prediction per disease and barangay (predictive map).
        DB::statement(<<<'SQL'
CREATE OR REPLACE VIEW v_latest_predictions AS
SELECT m.disease_id, p.barangay_id, pr.target_start, pr.target_end,
       p.id AS prediction_id, p.target_month, p.prob_low, p.prob_moderate, p.prob_high,
       p.predicted_probability, p.risk_level, p.is_alert, p.trend,
       m.id AS ml_model_id, m.version AS model_version
FROM predictions p
JOIN prediction_runs pr ON pr.id = p.prediction_run_id
JOIN ml_models m        ON m.id  = pr.ml_model_id
WHERE pr.is_published = TRUE
  AND pr.id = (SELECT pr2.id
               FROM prediction_runs pr2
               JOIN ml_models m2 ON m2.id = pr2.ml_model_id
               WHERE m2.disease_id = m.disease_id AND pr2.is_published = TRUE
               ORDER BY pr2.target_start DESC, pr2.completed_at DESC
               LIMIT 1)
SQL);

        // Cases per disease, barangay and year (descriptive map and trends).
        // CESU annual rows win for any disease-year that has them; otherwise
        // approved monthly center reports (and verified case-level counts) are
        // summed. This keeps the same case from being counted twice.
        DB::statement(<<<'SQL'
CREATE OR REPLACE VIEW v_yearly_cases AS
SELECT cc.disease_id, cc.barangay_id, cc.period_year,
       SUM(cc.case_count) AS total_cases,
       IF(MAX(cc.source = 'cesu_annual') = 1, 'cesu_annual', 'center') AS data_source
FROM case_counts cc
LEFT JOIN center_reports fr ON fr.id = cc.center_report_id
WHERE cc.source = 'cesu_annual'
   OR (NOT EXISTS (SELECT 1 FROM case_counts c2
                   WHERE c2.source = 'cesu_annual'
                     AND c2.disease_id = cc.disease_id
                     AND c2.period_year = cc.period_year)
       AND (cc.source = 'case_level'
            OR (cc.source = 'center_monthly' AND fr.status = 'approved')))
GROUP BY cc.disease_id, cc.barangay_id, cc.period_year
SQL);
    }

    public function down(): void
    {
        DB::statement('DROP VIEW IF EXISTS v_latest_predictions');
        DB::statement('DROP VIEW IF EXISTS v_yearly_cases');
    }
};
