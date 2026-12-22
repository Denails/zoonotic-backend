"""Training, evaluation and SHAP (formulas A6 to A19). No database code here,
so the same functions run on a CSV for checking (python -m zoonotic_ml check-csv)."""
import numpy as np
import shap
import xgboost as xgb
from sklearn.metrics import accuracy_score, confusion_matrix, precision_recall_fscore_support, roc_auc_score, roc_curve

from . import settings
from .features import dataset, features_at, feature_keys


def fit(S, disease_code, params=None, test_months=settings.TEST_MONTHS):
    keys = feature_keys(disease_code)
    X, Y, tgt = dataset(S, keys)
    if len(X) == 0:
        raise SystemExit('Not enough months: the model needs at least 14 months of counts.')
    test = tgt >= S.T - test_months
    if test.all() or not test.any():
        raise SystemExit('Not enough months to keep %d months for testing.' % test_months)
    p = dict(settings.PARAMS, **(params or {}))
    model = train_booster(X[~test], Y[~test], p)
    return dict(model=model, keys=keys, X=X, Y=Y, tgt=tgt, test=test, params=p)


def train_booster(X, Y, p):
    """Native XGBoost API: keeps all 3 classes even when a class is missing
    from the training months (e.g. no Moderate months for leptospirosis)."""
    native = dict(objective=p['objective'], num_class=p['num_class'], max_depth=p['max_depth'], eta=p['learning_rate'],
                  reg_lambda=p['reg_lambda'], gamma=p['gamma'], min_child_weight=p['min_child_weight'],
                  base_score=p['base_score'], tree_method=p['tree_method'])
    return xgb.train(native, xgb.DMatrix(X, label=Y), num_boost_round=p['n_estimators'])


def predict_proba(model, X):
    return model.predict(xgb.DMatrix(np.asarray(X, dtype=np.float32)))


def load(path):
    booster = xgb.Booster()
    booster.load_model(path)
    return booster


def _auc(y_bin, score):
    """One-vs-rest AUC, or None when the test months have only one side."""
    return float(roc_auc_score(y_bin, score)) if 0 < y_bin.sum() < len(y_bin) else None


def _at_theta(score, is_high, theta):
    """Early warning at P(High) >= theta on the test months (same as js/ml.js)."""
    alert = score >= theta
    tp, fp, fn = int((alert & is_high).sum()), int((alert & ~is_high).sum()), int((~alert & is_high).sum())
    pr = tp / (tp + fp) if tp + fp else 0.0
    rc = tp / (tp + fn) if tp + fn else 0.0
    return dict(theta=theta, alerts=tp + fp, tp=tp, precision=pr, recall=rc, f1=2 * pr * rc / (pr + rc) if pr + rc else 0.0)


def evaluate(fitted):
    m, X, Y, test = fitted['model'], fitted['X'], fitted['Y'], fitted['test']
    proba = predict_proba(m, X[test])
    pred = proba.argmax(1)
    y = Y[test]
    pr, rc, f1, sup = precision_recall_fscore_support(y, pred, labels=[0, 1, 2], average=None, zero_division=0)
    present = sup > 0
    auc = _auc(y == 2, proba[:, 2])
    per_class = {c: dict(precision=float(pr[i]), recall=float(rc[i]), f1=float(f1[i]), support=int(sup[i]),
                         auc=_auc(y == i, proba[:, i]), train_support=int((Y[~test] == i).sum()))
                 for i, c in enumerate(['low', 'moderate', 'high'])}
    # For the Model Training page: ROC curve of the High class and the alert threshold table
    if auc is not None:
        fpr, tpr, _ = roc_curve(y == 2, proba[:, 2])
        per_class['high']['roc'] = [[round(float(a), 4), round(float(b), 4)] for a, b in zip(fpr, tpr)]
    per_class['high']['theta_sweep'] = [_at_theta(proba[:, 2], y == 2, t) for t in (0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8)]
    return dict(
        accuracy=float(accuracy_score(y, pred)),
        precision=float(pr[present].mean()), recall=float(rc[present].mean()), f1=float(f1[present].mean()),
        roc_auc_high=auc,
        confusion_matrix=confusion_matrix(y, pred, labels=[0, 1, 2]).tolist(),
        per_class=per_class,
        sample_size=int(test.sum()),
    )


def explainer(model):
    return shap.TreeExplainer(model)


def shap_high(ex, X):
    """SHAP values for the High class, shape (rows, features)."""
    sv = np.array(ex.shap_values(X))
    return sv[:, :, 2] if sv.ndim == 3 and sv.shape[-1] == 3 else sv[2]


def global_importance(fitted, ex):
    hi = shap_high(ex, fitted['X'][fitted['test']])
    return dict(zip(fitted['keys'], np.abs(hi).mean(0).tolist()))


def base_values(ex):
    ev = np.atleast_1d(ex.expected_value)
    return [float(v) for v in ev]


def next_month_inputs(S, keys):
    """Inputs of every barangay at the last month, to predict the month after it."""
    t = S.T - 1
    rows = [features_at(S, b, t, keys) for b in range(len(S.barangays))]
    return np.array([r[0] for r in rows], dtype=np.float32), rows
