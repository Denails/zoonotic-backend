"""MySQL access (PyMySQL). All writes of one run happen in one transaction."""
import pymysql
import pymysql.cursors

from . import settings


def connect():
    return pymysql.connect(host=settings.DB['host'], port=settings.DB['port'], user=settings.DB['user'],
                           password=settings.DB['password'], database=settings.DB['database'], charset='utf8mb4',
                           autocommit=False, cursorclass=pymysql.cursors.DictCursor)


def one(cur, sql, args=None):
    cur.execute(sql, args or ())
    return cur.fetchone()


def all_rows(cur, sql, args=None):
    cur.execute(sql, args or ())
    return cur.fetchall()


def insert(cur, table, row):
    cols = list(row)
    cur.execute('INSERT INTO %s (%s) VALUES (%s)' % (table, ', '.join(cols), ', '.join(['%s'] * len(cols))),
                [row[c] for c in cols])
    return cur.lastrowid


def insert_many(cur, table, rows):
    if not rows:
        return
    cols = list(rows[0])
    cur.executemany('INSERT INTO %s (%s) VALUES (%s)' % (table, ', '.join(cols), ', '.join(['%s'] * len(cols))),
                    [[r[c] for c in cols] for r in rows])


def disease(cur, code):
    d = one(cur, 'SELECT id, code, name FROM diseases WHERE code = %s', (code,))
    if not d:
        raise SystemExit('Unknown disease code: %s' % code)
    return d


def monthly_records(cur, disease_id):
    """Monthly counts per barangay for one disease.

    For each month the CESU / CHO file rows are used when they exist (source
    'cesu_annual', period_type 'monthly'); otherwise approved center monthly
    reports and verified case-level counts are summed. The same case is
    never counted twice. Returns (records, upload_ids).
    """
    rows = all_rows(cur, """
        SELECT b.name AS barangay, YEAR(cc.period_start) AS y, MONTH(cc.period_start) AS m, cc.source,
               cc.case_count, cc.cat3_count, cc.data_upload_id
        FROM case_counts cc
        JOIN barangays b ON b.id = cc.barangay_id
        LEFT JOIN center_reports cr ON cr.id = cc.center_report_id
        WHERE cc.disease_id = %s AND cc.period_type = 'monthly'
          AND (cc.source IN ('cesu_annual', 'case_level') OR (cc.source = 'center_monthly' AND cr.status = 'approved'))
        ORDER BY cc.period_start""", (disease_id,))
    cesu_months = {(r['y'], r['m']) for r in rows if r['source'] == 'cesu_annual'}
    records, uploads = [], set()
    for r in rows:
        if (r['y'], r['m']) in cesu_months and r['source'] != 'cesu_annual':
            continue
        records.append((r['barangay'], int(r['y']), int(r['m']), float(r['case_count']),
                        None if r['cat3_count'] is None else float(r['cat3_count'])))
        if r['data_upload_id']:
            uploads.add(r['data_upload_id'])
    return records, sorted(uploads)


def barangay_ids(cur):
    return {r['name']: r['id'] for r in all_rows(cur, 'SELECT id, name FROM barangays')}
