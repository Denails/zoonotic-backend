"""Train one model for a disease and store it as a 'candidate' (the CHO /
CESU activates it after looking at the evaluation)."""
import datetime as dt
import json
import os

from . import db, settings
from .features import BARANGAYS, LABELS, SOURCE, Series
from .model import base_values, evaluate, explainer, fit, global_importance


def month_bounds(ym):
    y, m = int(ym[:4]), int(ym[5:7])
    start = dt.date(y, m, 1)
    end = (dt.date(y + (m == 12), m % 12 + 1, 1) - dt.timedelta(days=1))
    return start, end


def r5(x):
    return None if x is None else round(float(x), 5)


def run(disease_code, user_id=None, activate=False, notes=None, test_months=settings.TEST_MONTHS, params=None, theta=None):
    conn = db.connect()
    try:
        cur = conn.cursor()
        dz = db.disease(cur, disease_code)
        records, uploads = db.monthly_records(cur, dz['id'])
        S = Series(records, BARANGAYS)
        fitted = fit(S, dz['code'], params=params, test_months=test_months)
        metrics = evaluate(fitted)
        ex = explainer(fitted['model'])
        gimp = global_importance(fitted, ex)
        bases = base_values(ex)

        tgt, test = fitted['tgt'], fitted['test']
        train_start = month_bounds(S.month(int(tgt[~test].min())))[0]
        train_end = month_bounds(S.month(int(tgt[~test].max())))[1]
        test_start = month_bounds(S.month(int(tgt[test].min())))[0]
        test_end = month_bounds(S.month(int(tgt[test].max())))[1]

        n = db.one(cur, 'SELECT COUNT(*) AS n FROM ml_models WHERE disease_id = %s', (dz['id'],))['n']
        version = 'v%d' % (n + 1)
        os.makedirs(settings.ARTIFACTS, exist_ok=True)
        path = os.path.abspath(os.path.join(settings.ARTIFACTS, '%s_%s.json' % (dz['code'].lower(), version)))
        fitted['model'].save_model(path)

        now = settings.now()
        model_id = db.insert(cur, 'ml_models', dict(
            disease_id=dz['id'], version=version, algorithm='XGBoost', objective='multi:softprob',
            class_rule='low: c<=mean12; moderate: mean12<c<=mean12+sd12; high: c>mean12+sd12',
            alert_threshold=settings.THETA if theta is None else theta, artifact_path=path,
            hyperparameters=json.dumps(dict(fitted['params'], test_months=test_months, features=fitted['keys'])),
            train_start=train_start, train_end=train_end, test_start=test_start, test_end=test_end,
            shap_base_value=round(bases[-1], 6), shap_base_values=json.dumps(dict(zip(['low', 'moderate', 'high'], bases))),
            status='candidate', trained_by=user_id, trained_at=now, notes=notes, created_at=now, updated_at=now))

        feature_ids = {}
        for k in fitted['keys']:
            feature_ids[k] = db.insert(cur, 'ml_model_features', dict(
                ml_model_id=model_id, feature_key=k, display_label=LABELS.get(k, k), source=SOURCE.get(k, 'derived')))

        db.insert(cur, 'ml_model_evaluations', dict(
            ml_model_id=model_id, split='test', eval_start=test_start, eval_end=test_end,
            accuracy=r5(metrics['accuracy']), precision_score=r5(metrics['precision']), recall_score=r5(metrics['recall']),
            f1_score=r5(metrics['f1']), roc_auc=r5(metrics['roc_auc_high']),
            confusion_matrix=json.dumps(metrics['confusion_matrix']), per_class_metrics=json.dumps(metrics['per_class']),
            sample_size=metrics['sample_size'], evaluated_at=now))

        ranked = sorted(gimp.items(), key=lambda kv: -kv[1])
        db.insert_many(cur, 'shap_global_importances', [dict(
            ml_model_id=model_id, ml_model_feature_id=feature_ids[k], mean_abs_shap=round(v, 6), rank_order=i + 1)
            for i, (k, v) in enumerate(ranked)])
        db.insert_many(cur, 'ml_model_training_data', [dict(ml_model_id=model_id, data_upload_id=u) for u in uploads])

        if activate:
            activate_model(cur, model_id, dz['id'], user_id)
        conn.commit()
        return dict(ok=True, ml_model_id=model_id, disease=dz['code'], version=version, status='active' if activate else 'candidate',
                    train=[str(train_start), str(train_end)], test=[str(test_start), str(test_end)],
                    train_rows=int((~test).sum()), test_rows=int(test.sum()), metrics=metrics,
                    global_importance_high=dict(ranked), artifact_path=path)
    except BaseException:
        conn.rollback()
        raise
    finally:
        conn.close()


def activate_model(cur, model_id, disease_id, user_id):
    """One active model per disease (uq_model_active): archive the old one first."""
    now = settings.now()
    cur.execute("UPDATE ml_models SET status = 'archived', updated_at = %s WHERE disease_id = %s AND status = 'active'",
                (now, disease_id))
    cur.execute("UPDATE ml_models SET status = 'active', activated_by = %s, activated_at = %s, updated_at = %s WHERE id = %s",
                (user_id, now, now, model_id))
