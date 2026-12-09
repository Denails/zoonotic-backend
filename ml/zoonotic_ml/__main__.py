"""Command line. Prints one JSON object on stdout (Laravel reads it).

    python -m zoonotic_ml train     --disease ANIMAL_BITE [--user 1] [--activate]
    python -m zoonotic_ml predict   --disease ANIMAL_BITE [--user 1] [--model 3] [--publish]
    python -m zoonotic_ml check-csv sample.csv --disease ANIMAL_BITE
"""
import argparse
import json
import sys

from . import settings


def check_csv(path, disease_code, test_months):
    """Train on a CSV without the database (to check results against the v4 prototype)."""
    import pandas as pd
    from .features import BARANGAYS, Series
    from .model import evaluate, explainer, fit, global_importance

    alias = {'rabies': 'ANIMAL_BITE', 'animal bite': 'ANIMAL_BITE', 't14.1': 'ANIMAL_BITE', 'leptospirosis': 'LEPTOSPIROSIS',
             'a27': 'LEPTOSPIROSIS', 'salmonellosis': 'SALMONELLOSIS', 'a02': 'SALMONELLOSIS'}
    df = pd.read_csv(path)
    df['code'] = df.disease.str.strip().str.lower().map(alias)
    d = df[df.code == disease_code]
    c3 = d['cat3_cases'] if 'cat3_cases' in d else [None] * len(d)
    records = [(b, y, m, float(n), None if pd.isna(x) else float(x)) for b, y, m, n, x in zip(d.barangay, d.year, d.month, d.cases, c3)]
    S = Series(records, BARANGAYS)
    fitted = fit(S, disease_code, test_months=test_months)
    out = evaluate(fitted)
    out['global_importance_high'] = global_importance(fitted, explainer(fitted['model']))
    out['train_rows'] = int((~fitted['test']).sum())
    return out


def main(argv=None):
    ap = argparse.ArgumentParser(prog='zoonotic_ml')
    sub = ap.add_subparsers(dest='cmd', required=True)
    t = sub.add_parser('train')
    t.add_argument('--disease', required=True)
    t.add_argument('--user', type=int)
    t.add_argument('--activate', action='store_true')
    t.add_argument('--notes')
    t.add_argument('--test-months', type=int, default=settings.TEST_MONTHS)
    # optional settings from the Model Training page (default: settings.PARAMS and THETA)
    t.add_argument('--trees', type=int, help='boosting rounds (n_estimators)')
    t.add_argument('--depth', type=int, help='max_depth')
    t.add_argument('--eta', type=float, help='learning_rate')
    t.add_argument('--reg-lambda', type=float, help='L2 penalty')
    t.add_argument('--gamma', type=float, help='split penalty')
    t.add_argument('--min-child-weight', type=float)
    t.add_argument('--theta', type=float, help='alert threshold for P(High)')
    p = sub.add_parser('predict')
    p.add_argument('--disease', required=True)
    p.add_argument('--user', type=int)
    p.add_argument('--model', type=int)
    p.add_argument('--publish', action='store_true')
    c = sub.add_parser('check-csv')
    c.add_argument('csv')
    c.add_argument('--disease', default='ANIMAL_BITE')
    c.add_argument('--test-months', type=int, default=settings.TEST_MONTHS)
    a = ap.parse_args(argv)

    try:
        if a.cmd == 'train':
            from . import train
            params = {k: v for k, v in dict(n_estimators=a.trees, max_depth=a.depth, learning_rate=a.eta, reg_lambda=a.reg_lambda,
                                            gamma=a.gamma, min_child_weight=a.min_child_weight).items() if v is not None}
            out = train.run(a.disease, a.user, a.activate, a.notes, a.test_months, params=params, theta=a.theta)
        elif a.cmd == 'predict':
            from . import predict
            out = predict.run(a.disease, a.user, a.model, a.publish)
        else:
            out = check_csv(a.csv, a.disease, a.test_months)
    except SystemExit as e:
        if isinstance(e.code, str):
            print(json.dumps({'ok': False, 'error': e.code}))
            return 2
        raise
    except Exception as e:  # noqa: BLE001 - reported to Laravel as JSON, traceback on stderr
        import traceback
        traceback.print_exc()
        print(json.dumps({'ok': False, 'error': '%s: %s' % (type(e).__name__, e)}))
        return 1
    print(json.dumps(out, default=float))
    return 0


if __name__ == '__main__':
    sys.exit(main())
