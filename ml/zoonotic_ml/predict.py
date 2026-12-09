"""Predict next month's risk level for every barangay with the active model,
explain each prediction with SHAP (High class) and open an alert when
P(High) >= theta. A run is published by the CHO / CESU in the web app."""
import datetime as dt
import json

import numpy as np

from . import db, settings
from .features import BARANGAYS, CLASSES, LABELS, Series, trend_label
from .model import explainer, load, next_month_inputs, predict_proba, shap_high
from .train import month_bounds


def run(disease_code, user_id=None, model_id=None, publish=False):
    conn = db.connect()
    try:
        cur = conn.cursor()
        dz = db.disease(cur, disease_code)
        if model_id:
            m = db.one(cur, 'SELECT * FROM ml_models WHERE id = %s AND disease_id = %s', (model_id, dz['id']))
        else:
            m = db.one(cur, "SELECT * FROM ml_models WHERE disease_id = %s AND status = 'active'", (dz['id'],))
        if not m:
            raise SystemExit('No active model for %s. Train one and activate it first.' % dz['code'])
        feats = db.all_rows(cur, 'SELECT id, feature_key FROM ml_model_features WHERE ml_model_id = %s ORDER BY id', (m['id'],))
        keys = [f['feature_key'] for f in feats]
        fid = {f['feature_key']: f['id'] for f in feats}
        theta = float(m['alert_threshold'])

        model = load(m['artifact_path'])

        records, _ = db.monthly_records(cur, dz['id'])
        S = Series(records, BARANGAYS)
        if S.T < 12:
            raise SystemExit('At least 12 months of counts are needed to predict.')
        X, rows = next_month_inputs(S, keys)
        proba = predict_proba(model, X)
        hi = shap_high(explainer(model), X)
        last_ym = S.month(S.T - 1)
        y, mo = int(last_ym[:4]), int(last_ym[5:7])
        target = '%04d-%02d' % (y + (mo == 12), mo % 12 + 1)
        t_start, t_end = month_bounds(target)

        now = settings.now()
        run_id = db.insert(cur, 'prediction_runs', dict(
            ml_model_id=m['id'], target_start=t_start, target_end=t_end, status='running', is_published=False,
            run_by=user_id, started_at=now))
        brgy_ids = db.barangay_ids(cur)
        alerts = 0
        out = []
        for b, name in enumerate(S.barangays):
            p = [float(v) for v in proba[b]]
            level = CLASSES[int(np.argmax(p))]
            is_alert = p[2] >= theta
            x = dict(zip(keys, [float(v) for v in X[b]]))
            trend = trend_label(x.get('trend_3m', 0.0), rows[b][1])
            pred_id = db.insert(cur, 'predictions', dict(
                prediction_run_id=run_id, barangay_id=brgy_ids[name], target_month=t_start,
                prob_low=round(p[0], 5), prob_moderate=round(p[1], 5), prob_high=round(p[2], 5),
                predicted_probability=round(p[2], 5), risk_level=level, is_alert=is_alert, predicted_cases=None,
                trend=trend, created_at=now))
            order = sorted(range(len(keys)), key=lambda j: -abs(hi[b, j]))
            db.insert_many(cur, 'shap_local_values', [dict(
                prediction_id=pred_id, ml_model_feature_id=fid[keys[j]], class_label='high',
                feature_value=round(float(X[b, j]), 4), shap_value=round(float(hi[b, j]), 6), rank_order=r + 1)
                for r, j in enumerate(order)])
            if is_alert:
                alerts += 1
                up = [j for j in order if hi[b, j] > 0][:3]
                factors = [dict(feature=keys[j], label=LABELS.get(keys[j], keys[j]), value=round(float(X[b, j]), 2),
                                shap=round(float(hi[b, j]), 4)) for j in up]
                why = '; '.join('%s: %s' % (f['label'], f['value']) for f in factors)
                db.insert(cur, 'alerts', dict(
                    prediction_id=pred_id,
                    title=('High risk of %s in %s, %s' % (dz['name'], name, t_start.strftime('%B %Y')))[:200],
                    message=('The model gives a %.0f%% chance that %s will have more %s cases than usual in %s '
                             '(above its 12-month average plus one standard deviation). Main reasons: %s. '
                             'Decision support only: check the data before acting.')
                    % (p[2] * 100, name, dz['name'].lower(), t_start.strftime('%B %Y'), why or 'no single strong factor'),
                    probability_high=round(p[2], 5), top_factors=json.dumps(factors), status='open', created_at=now))
            out.append(dict(barangay=name, level=level, p_low=round(p[0], 4), p_moderate=round(p[1], 4), p_high=round(p[2], 4),
                            alert=is_alert, trend=trend))
        cur.execute("UPDATE prediction_runs SET status = 'completed', completed_at = %s, is_published = %s WHERE id = %s",
                    (settings.now(), bool(publish), run_id))
        conn.commit()
        return dict(ok=True, prediction_run_id=run_id, ml_model_id=m['id'], disease=dz['code'], target_month=target,
                    alerts=alerts, published=bool(publish), predictions=out)
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()
