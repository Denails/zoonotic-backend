"""cd ml && pytest  (no database needed)"""
import os

import pytest

from zoonotic_ml.__main__ import check_csv
from zoonotic_ml.features import Series, class_of, features_at, trend_label

SAMPLE = os.path.join(os.path.dirname(__file__), 'sample_monthly_counts.csv')


def test_a2_target_classes():
    assert class_of(5, 5, 2) == 0      # c <= mean: Low
    assert class_of(7, 5, 2) == 1      # mean < c <= mean + sd: Moderate
    assert class_of(7.01, 5, 2) == 2   # c > mean + sd: High


def test_a3_a4_a5_features():
    recs = [('Bula', 2024, m, float(m), float(m) / 2) for m in range(1, 13)] + [('Lagao', 2024, m, 1.0, None) for m in range(1, 13)]
    S = Series(recs)
    keys = ['last_month', 'same_month_last_year', 'trend_3m', 'avg_12m', 'share_cat3', 'neighbors']
    x, mean, sd = features_at(S, S.barangays.index('Bula'), 11, keys)
    assert x == [12, 1, 1.0, 6.5, 0.5, 1.0]   # Lagao borders Bula
    assert trend_label(1.0, 6.5) == 'rising'


@pytest.mark.skipif(not os.path.exists(SAMPLE), reason='copy web/database/seeders/data/sample_monthly_counts.csv here')
def test_same_results_as_the_v4_prototype():
    out = check_csv(SAMPLE, 'ANIMAL_BITE', 6)
    assert round(out['accuracy'], 3) == 0.622
    assert round(out['f1'], 3) == 0.497
    assert round(out['roc_auc_high'], 3) == 0.778
