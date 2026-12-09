"""Model inputs and target (formulas A2 to A5), the same as js/ml.js and
train_xgboost_v4.py. Everything comes from CHO / CESU case counts.

  c(b,t)            cases in barangay b in month t
  A2 target         class of month t+1 against the 12 months up to t:
                    Low c<=mean, Moderate mean<c<=mean+sd, High c>mean+sd
                    (population SD)
  A3 trend_3m       (c(b,t) - c(b,t-3)) / 3
  A4 share_cat3     Category III cases / all cases in month t (animal bites)
  A5 neighbors      cases in the barangays that share a border, month t
"""
import numpy as np

BARANGAYS = ['Apopong', 'Baluan', 'Batomelong', 'Buayan', 'Bula', 'Calumpang', 'City Heights', 'Conel', 'Dadiangas East',
             'Dadiangas North', 'Dadiangas South', 'Dadiangas West', 'Fatima', 'Katangawan', 'Labangal', 'Lagao', 'Ligaya',
             'Mabuhay', 'Olympog', 'San Isidro', 'San Jose', 'Siguel', 'Sinawal', 'Tambler', 'Tinagacan', 'Upper Labay']

# Barangays that share a border (PSA / NAMRIA boundaries), formula A5
ADJ = {"Apopong": ["Calumpang", "City Heights", "Fatima", "Labangal", "Mabuhay", "San Isidro", "San Jose", "Sinawal"], "Baluan": ["Buayan", "Bula", "Lagao", "Ligaya"], "Batomelong": ["Tinagacan", "Upper Labay"], "Buayan": ["Baluan"], "Bula": ["Baluan", "Dadiangas South", "Lagao"], "Calumpang": ["Apopong", "Fatima", "Labangal", "San Jose", "Tambler"], "City Heights": ["Apopong", "Dadiangas East", "Dadiangas North", "Lagao", "San Isidro"], "Conel": ["Katangawan", "Mabuhay", "Olympog", "San Isidro", "Tinagacan", "Upper Labay"], "Dadiangas East": ["City Heights", "Dadiangas North", "Dadiangas South", "Dadiangas West", "Lagao"], "Dadiangas North": ["City Heights", "Dadiangas East", "Dadiangas West", "Labangal"], "Dadiangas South": ["Bula", "Dadiangas East", "Dadiangas West", "Lagao"], "Dadiangas West": ["Dadiangas East", "Dadiangas North", "Dadiangas South", "Labangal"], "Fatima": ["Apopong", "Calumpang", "San Jose", "Tambler"], "Katangawan": ["Conel", "Lagao", "Ligaya", "Olympog", "San Isidro", "Tinagacan"], "Labangal": ["Apopong", "Calumpang", "Dadiangas North", "Dadiangas West"], "Lagao": ["Baluan", "Bula", "City Heights", "Dadiangas East", "Dadiangas South", "Katangawan", "Ligaya", "San Isidro"], "Ligaya": ["Baluan", "Katangawan", "Lagao"], "Mabuhay": ["Apopong", "Conel", "San Isidro"], "Olympog": ["Conel", "Katangawan", "Tinagacan", "Upper Labay"], "San Isidro": ["Apopong", "City Heights", "Conel", "Katangawan", "Lagao", "Mabuhay"], "San Jose": ["Apopong", "Calumpang", "Fatima", "Sinawal", "Tambler"], "Siguel": ["Tambler"], "Sinawal": ["Apopong", "San Jose"], "Tambler": ["Calumpang", "Fatima", "San Jose", "Siguel"], "Tinagacan": ["Batomelong", "Conel", "Katangawan", "Olympog", "Upper Labay"], "Upper Labay": ["Batomelong", "Conel", "Olympog", "Tinagacan"]}

RAINY = {6, 7, 8, 9, 10, 11}
CLASSES = ['low', 'moderate', 'high']

LABELS = {
    'last_month': 'Cases last month',
    'same_month_last_year': 'Cases same month last year',
    'trend_3m': '3-month trend',
    'avg_12m': '12-month average (normal level)',
    'share_cat3': 'Share of Category III',
    'rainy_next': 'Next month is rainy season',
    'neighbors': 'Cases in neighboring barangays',
}
SOURCE = {'last_month': 'case_history', 'same_month_last_year': 'case_history', 'avg_12m': 'case_history',
          'trend_3m': 'derived', 'share_cat3': 'derived', 'rainy_next': 'derived', 'neighbors': 'derived'}

# Inputs per disease code (diseases.code). Other diseases use the default list.
FEATURES = {
    'ANIMAL_BITE': ['last_month', 'same_month_last_year', 'trend_3m', 'avg_12m', 'share_cat3', 'neighbors'],
    'LEPTOSPIROSIS': ['last_month', 'same_month_last_year', 'trend_3m', 'avg_12m', 'rainy_next', 'neighbors'],
    'SALMONELLOSIS': ['last_month', 'same_month_last_year', 'trend_3m', 'avg_12m', 'neighbors'],
}
DEFAULT_FEATURES = FEATURES['SALMONELLOSIS']


def feature_keys(disease_code):
    return FEATURES.get(disease_code, DEFAULT_FEATURES)


def ym_index(y, m):
    return y * 12 + m - 1


def ym_str(i):
    return '%04d-%02d' % (i // 12, i % 12 + 1)


class Series:
    """Dense month-by-barangay matrix for one disease (missing months = 0)."""

    def __init__(self, records, barangays=BARANGAYS):
        # records: iterable of (barangay_name, year, month, cases, cat3 or None)
        self.barangays = list(barangays)
        idx = [ym_index(int(y), int(m)) for _, y, m, _, _ in records]
        if not idx:
            raise SystemExit('No monthly case counts for this disease yet. Upload and publish a file first.')
        self.lo, hi = min(idx), max(idx)
        self.T = hi - self.lo + 1
        self.c = np.zeros((len(self.barangays), self.T))
        self.c3 = np.full((len(self.barangays), self.T), np.nan)
        pos = {b: i for i, b in enumerate(self.barangays)}
        for (b, y, m, n, n3), i in zip(records, idx):
            if b not in pos:
                continue
            self.c[pos[b], i - self.lo] += n
            if n3 is not None and not (isinstance(n3, float) and np.isnan(n3)):
                cur = self.c3[pos[b], i - self.lo]
                self.c3[pos[b], i - self.lo] = n3 if np.isnan(cur) else cur + n3

    def month(self, t):
        return ym_str(self.lo + t)


def features_at(S, b, t, keys):
    """Inputs of barangay b at month t (to predict t+1). Needs t >= 11."""
    c = S.c[b]
    last = c[t]
    base = c[t - 11:t + 1]
    nb = sum(S.c[S.barangays.index(n), t] for n in ADJ.get(S.barangays[b], []) if n in S.barangays)
    next_month = (S.lo + t + 1) % 12 + 1
    share = 0.0 if np.isnan(S.c3[b, t]) or last == 0 else S.c3[b, t] / last
    v = dict(last_month=last, same_month_last_year=c[t - 11], trend_3m=(last - c[t - 3]) / 3, avg_12m=base.mean(),
             share_cat3=share, rainy_next=1.0 if next_month in RAINY else 0.0, neighbors=nb)
    return [v[k] for k in keys], float(base.mean()), float(base.std())


def class_of(nxt, mean, sd):
    """A2: 0 Low, 1 Moderate, 2 High."""
    return 0 if nxt <= mean else 1 if nxt <= mean + sd else 2


def dataset(S, keys):
    X, Y, tgt = [], [], []
    for t in range(11, S.T - 1):
        for b in range(len(S.barangays)):
            x, mu, sd = features_at(S, b, t, keys)
            X.append(x)
            Y.append(class_of(S.c[b, t + 1], mu, sd))
            tgt.append(t + 1)
    return np.array(X, dtype=np.float32), np.array(Y), np.array(tgt)


def trend_label(x_trend, avg):
    tol = max(0.34, 0.05 * avg)
    return 'rising' if x_trend > tol else 'falling' if x_trend < -tol else 'stable'
