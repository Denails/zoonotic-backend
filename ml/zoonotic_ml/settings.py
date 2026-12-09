"""Settings from environment variables. Laravel passes its own DB_* values
when it starts the process, so the same .env is used."""
import os


def env(name, default=None):
    v = os.environ.get(name)
    return default if v is None or v == '' else v


DB = dict(
    host=env('DB_HOST', '127.0.0.1'),
    port=int(env('DB_PORT', '3306')),
    database=env('DB_DATABASE', 'zoonotic_gensan'),
    user=env('DB_USERNAME', 'root'),
    password=env('DB_PASSWORD', ''),
)

# Where trained models are saved (Laravel: storage/app/ml)
ARTIFACTS = env('ML_ARTIFACTS', os.path.join(os.path.dirname(__file__), '..', 'artifacts'))

# Same settings as the v4 prototype and train_xgboost_v4.py
PARAMS = dict(n_estimators=100, max_depth=3, learning_rate=0.1, reg_lambda=1.0, gamma=0.0, min_child_weight=1,
              base_score=0.5, tree_method='exact', objective='multi:softprob', num_class=3)
TEST_MONTHS = 6          # the last 6 target months are the test set (no future leakage)
THETA = 0.5              # alert when P(High) >= theta

# Same time zone as Laravel (APP_TIMEZONE), for created_at / trained_at values
TIMEZONE = env('APP_TIMEZONE', 'Asia/Manila')


def now():
    """Local time without microseconds, as Laravel writes timestamps."""
    import datetime as dt
    try:
        from zoneinfo import ZoneInfo
        return dt.datetime.now(ZoneInfo(TIMEZONE)).replace(tzinfo=None, microsecond=0)
    except Exception:  # no tz database (pip install tzdata on Windows)
        return dt.datetime.now().replace(microsecond=0)
