/* =========================================================
   ml.js — the risk prediction engine (v4). Runs fully in the browser.

   1. CSV reading and validation of the CHO / CESU data upload
      (columns, numbers, duplicates, barangay names).
   2. Features per barangay and month (formulas A3 to A5 and the others).
   3. Target: Low / Moderate / High next month against the barangay's
      own normal level (moving 12-month mean and standard deviation).
   4. XGBoost, multi-class softmax (multi:softprob), exact greedy splits,
      regularized with lambda, gamma and min_child_weight (A6 to A9).
   5. TreeSHAP (Lundberg et al. 2018): exact SHAP values of each tree,
      same method as the Python shap.TreeExplainer (A13 to A15).
   6. Evaluation on held-out months: accuracy, precision, recall, F1,
      ROC-AUC and the confusion matrix (A16 to A19).
   Also a sample dataset built from the city totals in Appendix B.
   ========================================================= */
(function (root) {
  'use strict';
  var ML = {};
  var f32 = Math.fround;

  ML.BARANGAYS = ['Apopong', 'Baluan', 'Batomelong', 'Buayan', 'Bula', 'Calumpang', 'City Heights', 'Conel', 'Dadiangas East', 'Dadiangas North', 'Dadiangas South', 'Dadiangas West', 'Fatima', 'Katangawan', 'Labangal', 'Lagao', 'Ligaya', 'Mabuhay', 'Olympog', 'San Isidro', 'San Jose', 'Siguel', 'Sinawal', 'Tambler', 'Tinagacan', 'Upper Labay'];

  // Barangays that share a border, worked out from the PSA / NAMRIA boundaries in geo.js (formula A5).
  ML.ADJ = {"Apopong":["Calumpang","City Heights","Fatima","Labangal","Mabuhay","San Isidro","San Jose","Sinawal"],"Baluan":["Buayan","Bula","Lagao","Ligaya"],"Batomelong":["Tinagacan","Upper Labay"],"Buayan":["Baluan"],"Bula":["Baluan","Dadiangas South","Lagao"],"Calumpang":["Apopong","Fatima","Labangal","San Jose","Tambler"],"City Heights":["Apopong","Dadiangas East","Dadiangas North","Lagao","San Isidro"],"Conel":["Katangawan","Mabuhay","Olympog","San Isidro","Tinagacan","Upper Labay"],"Dadiangas East":["City Heights","Dadiangas North","Dadiangas South","Dadiangas West","Lagao"],"Dadiangas North":["City Heights","Dadiangas East","Dadiangas West","Labangal"],"Dadiangas South":["Bula","Dadiangas East","Dadiangas West","Lagao"],"Dadiangas West":["Dadiangas East","Dadiangas North","Dadiangas South","Labangal"],"Fatima":["Apopong","Calumpang","San Jose","Tambler"],"Katangawan":["Conel","Lagao","Ligaya","Olympog","San Isidro","Tinagacan"],"Labangal":["Apopong","Calumpang","Dadiangas North","Dadiangas West"],"Lagao":["Baluan","Bula","City Heights","Dadiangas East","Dadiangas South","Katangawan","Ligaya","San Isidro"],"Ligaya":["Baluan","Katangawan","Lagao"],"Mabuhay":["Apopong","Conel","San Isidro"],"Olympog":["Conel","Katangawan","Tinagacan","Upper Labay"],"San Isidro":["Apopong","City Heights","Conel","Katangawan","Lagao","Mabuhay"],"San Jose":["Apopong","Calumpang","Fatima","Sinawal","Tambler"],"Siguel":["Tambler"],"Sinawal":["Apopong","San Jose"],"Tambler":["Calumpang","Fatima","San Jose","Siguel"],"Tinagacan":["Batomelong","Conel","Katangawan","Olympog","Upper Labay"],"Upper Labay":["Batomelong","Conel","Olympog","Tinagacan"]};

  ML.CLASSES = ['Low', 'Moderate', 'High'];
  ML.DZ = { rabies: 'Rabies (animal bites)', lepto: 'Leptospirosis', salmo: 'Salmonellosis' };
  // Rainy season in Mindanao (PAGASA): June to November.
  ML.RAINY = [6, 7, 8, 9, 10, 11];

  // Model inputs per disease. All come from CHO / CESU case counts (no outside data).
  ML.FEATURES = {
    rabies: [
      { key: 'last_month', label: 'Cases last month', code: 'c(b,t)' },
      { key: 'same_month_last_year', label: 'Cases same month last year', code: 'c(b,t-11)' },
      { key: 'trend_3m', label: '3-month trend', code: 'A3' },
      { key: 'avg_12m', label: '12-month average (normal level)', code: 'μ(b,t)' },
      { key: 'share_cat3', label: 'Share of Category III', code: 'A4' },
      { key: 'neighbors', label: 'Cases in neighboring barangays', code: 'A5' }
    ],
    lepto: [
      { key: 'last_month', label: 'Cases last month', code: 'c(b,t)' },
      { key: 'same_month_last_year', label: 'Cases same month last year', code: 'c(b,t-11)' },
      { key: 'trend_3m', label: '3-month trend', code: 'A3' },
      { key: 'avg_12m', label: '12-month average (normal level)', code: 'μ(b,t)' },
      { key: 'rainy_next', label: 'Next month is rainy season', code: 'rain' },
      { key: 'neighbors', label: 'Cases in neighboring barangays', code: 'A5' }
    ],
    salmo: [
      { key: 'last_month', label: 'Cases last month', code: 'c(b,t)' },
      { key: 'same_month_last_year', label: 'Cases same month last year', code: 'c(b,t-11)' },
      { key: 'trend_3m', label: '3-month trend', code: 'A3' },
      { key: 'avg_12m', label: '12-month average (normal level)', code: 'μ(b,t)' },
      { key: 'neighbors', label: 'Cases in neighboring barangays', code: 'A5' }
    ]
  };

  ML.DEFAULT_PARAMS = { nRounds: 100, maxDepth: 3, eta: 0.1, lambda: 1, gamma: 0, minChildWeight: 1, baseScore: 0.5, testMonths: 6 };

  /* ---------- months ---------- */
  function ymIndex(ym) { var p = ym.split('-'); return (+p[0]) * 12 + (+p[1]) - 1; }
  function ymFrom(i) { var y = Math.floor(i / 12), m = i % 12 + 1; return y + '-' + (m < 10 ? '0' : '') + m; }
  ML.ymIndex = ymIndex; ML.ymFrom = ymFrom;
  ML.ymAdd = function (ym, n) { return ymFrom(ymIndex(ym) + n); };
  var MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
  ML.monthName = function (ym) { var p = ym.split('-'); var n = MONTHS[+p[1] - 1]; return n.charAt(0).toUpperCase() + n.slice(1) + ' ' + p[0]; };

  /* ---------- random numbers (seeded, so the sample data is the same every time) ---------- */
  function rng(seed) {
    var s = seed >>> 0;
    return function () { s = (s + 0x6D2B79F5) >>> 0; var t = s; t = Math.imul(t ^ (t >>> 15), 1 | t); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function gauss(r) { var u = 1 - r(), v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }

  /* =========================================================
     1. CSV + VALIDATION
     ========================================================= */
  ML.parseCSV = function (text) {
    text = String(text || '').replace(/^﻿/, '');
    var rows = [], row = [], cell = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
        else cell += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(cell); cell = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cell); rows.push(row); row = []; cell = ''; }
      else cell += ch;
    }
    if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
    return rows;
  };
  ML.toCSV = function (rows) {
    return rows.map(function (r) { return r.map(function (v) { v = v == null ? '' : String(v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n') + '\r\n';
  };

  var HEAD_ALIASES = {
    barangay: ['barangay', 'brgy', 'barangay_name', 'brgy_name', 'location'],
    year: ['year', 'yr'],
    month: ['month', 'mo', 'month_no'],
    disease: ['disease', 'disease_name', 'icd10', 'icd_10', 'icd'],
    cases: ['cases', 'case_count', 'count', 'no_of_cases', 'total_cases', 'total'],
    cat3_cases: ['cat3_cases', 'cat3', 'category_iii', 'cat_iii', 'cat_iii_cases', 'category_3']
  };
  ML.REQUIRED = ['barangay', 'year', 'month', 'disease', 'cases'];
  var DISEASE_ALIASES = {
    rabies: ['rabies', 'animal bite', 'animal bites', 'animal_bite', 'animal bite / rabies exposure', 't14.1', 'a82', 'abtc', 'bite'],
    lepto: ['leptospirosis', 'lepto', 'a27'],
    salmo: ['salmonellosis', 'salmonella', 'salmo', 'a02', 'typhoid', 'a01']
  };
  function normName(s) { return String(s || '').toLowerCase().replace(/\b(brgy|bgy|barangay)\b\.?/g, ' ').replace(/[^a-z0-9ñ ]/g, ' ').replace(/\s+/g, ' ').trim(); }
  var BRGY_NORM = {}; ML.BARANGAYS.forEach(function (b) { BRGY_NORM[normName(b)] = b; });
  // Common short forms in the CESU sheets
  BRGY_NORM['dadiangas e'] = 'Dadiangas East'; BRGY_NORM['dadiangas n'] = 'Dadiangas North'; BRGY_NORM['dadiangas s'] = 'Dadiangas South'; BRGY_NORM['dadiangas w'] = 'Dadiangas West';
  BRGY_NORM['city hts'] = 'City Heights'; BRGY_NORM['upper labay'] = 'Upper Labay'; BRGY_NORM['sto nino'] = null;
  function lev(a, b) {
    var m = a.length, n = b.length, d = [], i, j;
    for (i = 0; i <= m; i++) { d[i] = [i]; } for (j = 0; j <= n; j++) d[0][j] = j;
    for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[m][n];
  }
  ML.matchBarangay = function (raw) {
    var n = normName(raw);
    if (!n) return { ok: false };
    if (BRGY_NORM[n]) return { ok: true, name: BRGY_NORM[n] };
    var best = null, bd = 99;
    ML.BARANGAYS.forEach(function (b) { var d = lev(n, normName(b)); if (d < bd) { bd = d; best = b; } });
    return bd <= Math.max(2, Math.floor(n.length / 5)) ? { ok: false, suggest: best } : { ok: false };
  };
  function matchDisease(raw) {
    var n = String(raw || '').toLowerCase().trim();
    for (var k in DISEASE_ALIASES) if (DISEASE_ALIASES[k].indexOf(n) >= 0) return k;
    for (k in DISEASE_ALIASES) if (DISEASE_ALIASES[k].some(function (a) { return a.length > 4 && n.indexOf(a) >= 0; })) return k;
    return null;
  }
  function parseMonth(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (/^\d{1,2}$/.test(s)) return +s;
    for (var i = 0; i < 12; i++) if (s === MONTHS[i] || s === MONTHS[i].slice(0, 3) || s === MONTHS[i].slice(0, 3) + '.') return i + 1;
    return NaN;
  }

  /* Checks one uploaded file. existing: { 'rabies|Apopong|2024-03': cases } of the data already stored.
     opts.applyFixes: accept the suggested barangay names. opts.latestYm: the last month that can have data.
     Returns { fatal, header, total, valid: [{dz,brgy,ym,c,c3,row}], issues: [{row,col,type,sev,value,msg,fix}], summary } */
  ML.validate = function (text, existing, opts) {
    opts = opts || {}; existing = existing || {};
    var rows = ML.parseCSV(text).filter(function (r) { return r.some(function (c) { return String(c).trim() !== ''; }); });
    var out = { fatal: '', header: [], total: 0, valid: [], issues: [], summary: {} };
    if (!rows.length) { out.fatal = 'The file is empty.'; return out; }
    var head = rows[0].map(function (h) { return String(h).toLowerCase().trim().replace(/[\s\-\/]+/g, '_').replace(/[^a-z0-9_.]/g, ''); });
    var col = {};
    Object.keys(HEAD_ALIASES).forEach(function (k) { head.forEach(function (h, i) { if (col[k] == null && HEAD_ALIASES[k].indexOf(h) >= 0) col[k] = i; }); });
    out.header = rows[0];
    var missing = ML.REQUIRED.filter(function (k) { return col[k] == null; });
    if (missing.length) {
      out.fatal = 'Missing column' + (missing.length > 1 ? 's' : '') + ': ' + missing.join(', ') + '. The first row must be the column names: barangay, year, month, disease, cases (and cat3_cases for rabies, optional).';
      missing.forEach(function (m) { out.issues.push({ row: 1, col: m, type: 'missing', sev: 'error', value: '', msg: 'Column "' + m + '" was not found.' }); });
      return out;
    }
    var seen = {}, latest = opts.latestYm ? ymIndex(opts.latestYm) : Infinity;
    var issue = function (row, c, type, sev, value, msg, fix) { out.issues.push({ row: row, col: c, type: type, sev: sev, value: value == null ? '' : String(value), msg: msg, fix: fix || '' }); };
    for (var r = 1; r < rows.length; r++) {
      var R = rows[r], line = r + 1, bad = false, get = function (k) { return col[k] == null ? '' : String(R[col[k]] == null ? '' : R[col[k]]).trim(); };
      out.total++;
      // barangay
      var braw = get('barangay'), bm = ML.matchBarangay(braw), brgy = bm.name;
      if (!braw) { issue(line, 'barangay', 'missing', 'error', '', 'Barangay is blank.'); bad = true; }
      else if (!bm.ok) {
        if (bm.suggest && opts.applyFixes) { brgy = bm.suggest; issue(line, 'barangay', 'inconsistent', 'warning', braw, 'Changed "' + braw + '" to ' + bm.suggest + '.', bm.suggest); }
        else { issue(line, 'barangay', 'inconsistent', 'error', braw, '"' + braw + '" is not one of the 26 barangays of General Santos City.' + (bm.suggest ? ' Did you mean ' + bm.suggest + '?' : ''), bm.suggest || ''); bad = true; }
      }
      // year and month
      var yraw = get('year'), mraw = get('month'), y = +yraw, m = parseMonth(mraw);
      if (!yraw) { issue(line, 'year', 'missing', 'error', '', 'Year is blank.'); bad = true; }
      else if (!/^\d{4}$/.test(yraw) || y < 2000 || y > 2100) { issue(line, 'year', 'invalid', 'error', yraw, 'Year must be a 4-digit year, like 2025.'); bad = true; }
      if (!mraw) { issue(line, 'month', 'missing', 'error', '', 'Month is blank.'); bad = true; }
      else if (!(m >= 1 && m <= 12)) { issue(line, 'month', 'invalid', 'error', mraw, 'Month must be 1 to 12 or a month name.'); bad = true; }
      var ym = (!bad || (y && m >= 1 && m <= 12)) && y && m >= 1 && m <= 12 ? y + '-' + (m < 10 ? '0' : '') + m : '';
      if (ym && ymIndex(ym) > latest) { issue(line, 'month', 'invalid', 'error', ym, ML.monthName(ym) + ' is in the future. Data can only go up to ' + ML.monthName(opts.latestYm) + '.'); bad = true; }
      // disease
      var draw = get('disease'), dz = matchDisease(draw);
      if (!draw) { issue(line, 'disease', 'missing', 'error', '', 'Disease is blank.'); bad = true; }
      else if (!dz) { issue(line, 'disease', 'invalid', 'error', draw, '"' + draw + '" is not a disease in the study. Use rabies (or animal bite, T14.1), leptospirosis (A27) or salmonellosis (A02).'); bad = true; }
      // counts
      var craw = get('cases'), c = Number(craw);
      if (craw === '') { issue(line, 'cases', 'missing', 'error', '', 'Cases is blank. Write 0 if there were no cases.'); bad = true; }
      else if (!/^\d+$/.test(craw)) { issue(line, 'cases', 'invalid', 'error', craw, 'Cases must be a whole number, 0 or more.'); bad = true; }
      var c3raw = get('cat3_cases'), c3 = null;
      if (c3raw !== '') {
        if (!/^\d+$/.test(c3raw)) { issue(line, 'cat3_cases', 'invalid', 'error', c3raw, 'Category III cases must be a whole number.'); bad = true; }
        else if (dz && dz !== 'rabies') { issue(line, 'cat3_cases', 'invalid', 'warning', c3raw, 'Category III is only for rabies. The value is ignored.'); }
        else if (/^\d+$/.test(craw) && +c3raw > c) { issue(line, 'cat3_cases', 'inconsistent', 'error', c3raw, 'Category III cases (' + c3raw + ') cannot be more than all cases (' + craw + ').'); bad = true; }
        else c3 = +c3raw;
      }
      // duplicates
      if (brgy && ym && dz) {
        var key = dz + '|' + brgy + '|' + ym;
        if (seen[key]) { issue(line, 'barangay, year, month', 'duplicate', 'error', brgy + ' ' + ym, 'Same barangay, month and disease as row ' + seen[key] + '.'); bad = true; }
        else {
          seen[key] = line;
          if (!bad && existing[key] != null && existing[key] !== c) issue(line, 'cases', 'duplicate', 'warning', craw, 'Already stored with ' + existing[key] + ' cases. Publishing replaces it with ' + c + '.');
        }
      }
      if (!bad) out.valid.push({ dz: dz, brgy: brgy, ym: ym, c: c, c3: dz === 'rabies' ? c3 : null, row: line });
    }
    // file-level check: barangay-months missing inside the period each disease covers
    var by = {};
    out.valid.forEach(function (v) { var o = by[v.dz] || (by[v.dz] = { min: v.ym, max: v.ym, keys: {}, sum: 0 }); if (v.ym < o.min) o.min = v.ym; if (v.ym > o.max) o.max = v.ym; o.keys[v.brgy + '|' + v.ym] = 1; o.sum += v.c; });
    Object.keys(by).forEach(function (dz) {
      var o = by[dz], n = 0, ex = [];
      for (var i = ymIndex(o.min); i <= ymIndex(o.max); i++) ML.BARANGAYS.forEach(function (b) { if (!o.keys[b + '|' + ymFrom(i)]) { n++; if (ex.length < 3) ex.push(b + ' ' + ymFrom(i)); } });
      if (n) issue(0, 'barangay, month', 'missing', 'warning', '', ML.DZ[dz] + ': ' + n + ' barangay-month' + (n > 1 ? 's are' : ' is') + ' not in the file (for example ' + ex.join(', ') + '). They are counted as 0 cases.');
      out.summary[dz] = { from: o.min, to: o.max, rows: Object.keys(o.keys).length, cases: o.sum };
    });
    return out;
  };

  /* =========================================================
     2. SERIES, FEATURES AND TARGET
     ========================================================= */
  // records: [{dz, brgy, ym, c, c3}] -> dense month-by-barangay matrix for one disease (missing months = 0)
  ML.series = function (records, dz) {
    var rs = records.filter(function (r) { return r.dz === dz; });
    if (!rs.length) return null;
    var lo = Infinity, hi = -Infinity;
    rs.forEach(function (r) { var i = ymIndex(r.ym); if (i < lo) lo = i; if (i > hi) hi = i; });
    var T = hi - lo + 1, B = ML.BARANGAYS.length, c = [], c3 = [], bi = {};
    ML.BARANGAYS.forEach(function (b, i) { bi[b] = i; c.push(new Array(T).fill(0)); c3.push(new Array(T).fill(null)); });
    rs.forEach(function (r) { var t = ymIndex(r.ym) - lo; c[bi[r.brgy]][t] = r.c; c3[bi[r.brgy]][t] = r.c3 == null ? null : r.c3; });
    return { dz: dz, start: ymFrom(lo), end: ymFrom(hi), T: T, B: B, c: c, c3: c3, months: Array.apply(null, Array(T)).map(function (_, i) { return ymFrom(lo + i); }) };
  };
  function stats(arr) { var n = arr.length, m = 0, v = 0; arr.forEach(function (x) { m += x; }); m /= n; arr.forEach(function (x) { v += (x - m) * (x - m); }); return { mean: m, sd: Math.sqrt(v / n) }; }
  // Features of barangay b at month t (to predict month t+1). Needs t >= 11.
  ML.featuresAt = function (S, b, t) {
    var name = ML.BARANGAYS[b], c = S.c[b], last = c[t];
    var nb = (ML.ADJ[name] || []).reduce(function (a, n) { return a + S.c[ML.BARANGAYS.indexOf(n)][t]; }, 0);
    var base = stats(c.slice(t - 11, t + 1));
    var nextMonth = (ymIndex(S.months[t]) + 1) % 12 + 1;
    var share = S.c3[b][t] == null || !last ? 0 : S.c3[b][t] / last;
    var v = { last_month: last, same_month_last_year: c[t - 11], trend_3m: (last - c[t - 3]) / 3, avg_12m: base.mean, share_cat3: share, rainy_next: ML.RAINY.indexOf(nextMonth) >= 0 ? 1 : 0, neighbors: nb };
    return { x: ML.FEATURES[S.dz].map(function (f) { return f32(v[f.key]); }), mean: base.mean, sd: base.sd };
  };
  // Formula A2 (v4): the class of month t+1 against the barangay's normal level over the 12 months up to t.
  ML.classOf = function (next, mean, sd) { return next <= mean ? 0 : next <= mean + sd ? 1 : 2; };
  ML.dataset = function (S) {
    var X = [], Y = [], meta = [];
    for (var t = 11; t <= S.T - 2; t++) for (var b = 0; b < S.B; b++) {
      var f = ML.featuresAt(S, b, t);
      X.push(f.x); Y.push(ML.classOf(S.c[b][t + 1], f.mean, f.sd));
      meta.push({ b: b, brgy: ML.BARANGAYS[b], t: t, target: S.months[t + 1], actual: S.c[b][t + 1], mean: f.mean, sd: f.sd });
    }
    return { X: X, Y: Y, meta: meta };
  };

  /* =========================================================
     3. XGBOOST (multi:softprob, exact greedy)
     Node layout: [feature, threshold, left, right, leafValue, cover, gain]; feature -1 = leaf.
     ========================================================= */
  function softmax(z) { var mx = Math.max.apply(null, z), e = z.map(function (v) { return Math.exp(v - mx); }), s = e.reduce(function (a, b) { return a + b; }, 0); return e.map(function (v) { return v / s; }); }
  ML.softmax = softmax;

  function buildTree(X, g, h, order, P) {
    var n = X.length, F = X[0].length, nodes = [], inNode = new Int32Array(n);
    // order[f] = row indexes sorted by feature f (computed once, like XGBoost's column blocks)
    function grow(rowsIdx, nodeId, depth) {
      var G = 0, H = 0, i;
      for (i = 0; i < rowsIdx.length; i++) { G += g[rowsIdx[i]]; H += h[rowsIdx[i]]; }
      var node = [-1, 0, -1, -1, f32(-G / (H + P.lambda) * P.eta), H, 0];
      nodes[nodeId] = node;
      if (depth >= P.maxDepth || H < 2 * P.minChildWeight) return;
      var mark = ++grow.stamp;
      for (i = 0; i < rowsIdx.length; i++) inNode[rowsIdx[i]] = mark;
      var parent = G * G / (H + P.lambda), best = { gain: 1e-6, f: -1, thr: 0 };
      for (var f = 0; f < F; f++) {
        var ord = order[f], GL = 0, HL = 0, prev = null, prevVal = 0;
        for (var k = 0; k < n; k++) {
          var r = ord[k]; if (inNode[r] !== mark) continue;
          var v = X[r][f];
          if (prev !== null && v !== prevVal) {
            var GR = G - GL, HR = H - HL;
            if (HL >= P.minChildWeight && HR >= P.minChildWeight) {
              var gain = GL * GL / (HL + P.lambda) + GR * GR / (HR + P.lambda) - parent;
              if (gain > best.gain) best = { gain: gain, f: f, thr: f32((v + prevVal) * 0.5) };
            }
          }
          GL += g[r]; HL += h[r]; prev = r; prevVal = v;
        }
      }
      if (best.f < 0) return;
      var L = [], R = [];
      for (i = 0; i < rowsIdx.length; i++) (X[rowsIdx[i]][best.f] < best.thr ? L : R).push(rowsIdx[i]);
      var li = nodes.length, ri = li + 1; nodes.push(null, null);
      node[0] = best.f; node[1] = best.thr; node[2] = li; node[3] = ri; node[6] = best.gain;
      grow(L, li, depth + 1); grow(R, ri, depth + 1);
    }
    grow.stamp = 0;
    var all = []; for (var i = 0; i < n; i++) all.push(i);
    nodes.push(null); grow(all, 0, 0);
    // gamma: prune splits whose gain is below gamma, from the bottom up (XGBoost's prune updater)
    if (P.gamma > 0) {
      var prune = function (id) {
        var nd = nodes[id]; if (nd[0] < 0) return true;
        var a = prune(nd[2]), b = prune(nd[3]);
        if (a && b && nd[6] < P.gamma) { nd[0] = -1; return true; }
        return false;
      };
      prune(0);
    }
    // compact form kept in storage: [feature, threshold, left, right, leaf value, cover]
    return nodes.map(function (nd) { return nd[0] < 0 ? [-1, 0, -1, -1, nd[4], f32(nd[5])] : [nd[0], nd[1], nd[2], nd[3], 0, f32(nd[5])]; });
  }
  function treeLeaf(tree, x) { var i = 0; while (tree[i][0] >= 0) i = x[tree[i][0]] < tree[i][1] ? tree[i][2] : tree[i][3]; return tree[i][4]; }

  // X: rows of numbers, Y: class 0..K-1. onRound(r) is called after each boosting round.
  ML.train = function (X, Y, params, onRound) {
    var P = Object.assign({}, ML.DEFAULT_PARAMS, params || {}), K = 3, n = X.length, F = X[0].length;
    X = X.map(function (r) { return r.map(f32); });
    var order = [];
    for (var f = 0; f < F; f++) { var idx = []; for (var i = 0; i < n; i++) idx.push(i); idx.sort(function (a, b) { return X[a][f] - X[b][f] || a - b; }); order.push(idx); }
    var margin = X.map(function () { return [P.baseScore, P.baseScore, P.baseScore]; }), trees = [];
    for (var r = 0; r < P.nRounds; r++) {
      var g = [new Float64Array(n), new Float64Array(n), new Float64Array(n)], h = [new Float64Array(n), new Float64Array(n), new Float64Array(n)];
      for (i = 0; i < n; i++) {
        var p = softmax(margin[i]);
        for (var k = 0; k < K; k++) { g[k][i] = f32(p[k] - (Y[i] === k ? 1 : 0)); h[k][i] = f32(Math.max(2 * p[k] * (1 - p[k]), 1e-16)); }
      }
      var round = [];
      for (k = 0; k < K; k++) round.push(buildTree(X, g[k], h[k], order, P));
      for (i = 0; i < n; i++) for (k = 0; k < K; k++) margin[i][k] = f32(margin[i][k] + treeLeaf(round[k], X[i]));
      trees.push(round);
      if (onRound) onRound(r);
    }
    var model = { params: P, K: K, F: F, trees: trees };
    model.expected = [0, 1, 2].map(function (k) { return P.baseScore + trees.reduce(function (a, rd) { return a + expectedValue(rd[k]); }, 0); });
    return model;
  };
  ML.margin = function (model, x) {
    x = x.map(f32);
    var z = [model.params.baseScore, model.params.baseScore, model.params.baseScore];
    model.trees.forEach(function (rd) { for (var k = 0; k < 3; k++) z[k] = f32(z[k] + treeLeaf(rd[k], x)); });
    return z;
  };
  ML.predict = function (model, x) { return softmax(ML.margin(model, x)); };

  /* =========================================================
     4. TREESHAP (exact, path-dependent; Lundberg, Erion and Lee 2018, Algorithm 2)
     ========================================================= */
  function expectedValue(tree) {
    function ev(i) { var nd = tree[i]; if (nd[0] < 0) return nd[4]; var l = tree[nd[2]], r = tree[nd[3]]; return (ev(nd[2]) * l[5] + ev(nd[3]) * r[5]) / nd[5]; }
    return ev(0);
  }
  function extendPath(m, pz, po, pi) {
    var l = m.length; m.push({ d: pi, z: pz, o: po, w: l === 0 ? 1 : 0 });
    for (var i = l - 1; i >= 0; i--) { m[i + 1].w += po * m[i].w * (i + 1) / (l + 1); m[i].w = pz * m[i].w * (l - i) / (l + 1); }
  }
  function unwindPath(m, i) {
    var l = m.length - 1, n = m[l].w, o = m[i].o, z = m[i].z;
    for (var j = l - 1; j >= 0; j--) {
      if (o !== 0) { var t = m[j].w; m[j].w = n * (l + 1) / ((j + 1) * o); n = t - m[j].w * z * (l - j) / (l + 1); }
      else m[j].w = m[j].w * (l + 1) / (z * (l - j));
    }
    for (j = i; j < l; j++) { m[j].d = m[j + 1].d; m[j].z = m[j + 1].z; m[j].o = m[j + 1].o; }
    m.pop();
  }
  function unwoundSum(m, i) {
    var l = m.length - 1, o = m[i].o, z = m[i].z, n = m[l].w, total = 0;
    for (var j = l - 1; j >= 0; j--) {
      if (o !== 0) { var t = n * (l + 1) / ((j + 1) * o); total += t; n = m[j].w - t * z * (l - j) / (l + 1); }
      else total += m[j].w / z / ((l - j) / (l + 1));
    }
    return total;
  }
  function treeShap(tree, x, phi) {
    function rec(j, m, pz, po, pi) {
      m = m.map(function (e) { return { d: e.d, z: e.z, o: e.o, w: e.w }; });
      extendPath(m, pz, po, pi);
      var nd = tree[j];
      if (nd[0] < 0) { for (var i = 1; i < m.length; i++) phi[m[i].d] += unwoundSum(m, i) * (m[i].o - m[i].z) * nd[4]; return; }
      var hot = x[nd[0]] < nd[1] ? nd[2] : nd[3], cold = hot === nd[2] ? nd[3] : nd[2], iz = 1, io = 1, k;
      for (k = 1; k < m.length; k++) if (m[k].d === nd[0]) break;
      if (k < m.length) { iz = m[k].z; io = m[k].o; unwindPath(m, k); }
      rec(hot, m, iz * tree[hot][5] / nd[5], io, nd[0]);
      rec(cold, m, iz * tree[cold][5] / nd[5], 0, nd[0]);
    }
    rec(0, [], 1, 1, -1);
  }
  // SHAP values of one row for class k (log-odds units). base + sum(phi) = margin of class k.
  ML.shap = function (model, x, k) {
    x = x.map(f32);
    var phi = new Array(model.F).fill(0);
    model.trees.forEach(function (rd) { treeShap(rd[k], x, phi); });
    return { base: model.expected[k], phi: phi, margin: ML.margin(model, x)[k] };
  };
  // Brute-force Shapley values with the same tree expectation (for testing only; 2^F subsets).
  ML.shapBrute = function (model, x, k) {
    x = x.map(f32);
    var F = model.F;
    function fS(S) { return model.params.baseScore + model.trees.reduce(function (a, rd) { var t = rd[k]; function ev(i) { var nd = t[i]; if (nd[0] < 0) return nd[4]; if (S[nd[0]]) return ev(x[nd[0]] < nd[1] ? nd[2] : nd[3]); return (ev(nd[2]) * t[nd[2]][5] + ev(nd[3]) * t[nd[3]][5]) / nd[5]; } return a + ev(0); }, 0); }
    var fact = [1]; for (var i = 1; i <= F; i++) fact[i] = fact[i - 1] * i;
    var phi = new Array(F).fill(0);
    for (var mask = 0; mask < (1 << F); mask++) {
      var S = [], s = 0; for (i = 0; i < F; i++) { S[i] = !!(mask & (1 << i)); if (S[i]) s++; }
      var base = fS(S);
      for (i = 0; i < F; i++) if (!S[i]) { var S2 = S.slice(); S2[i] = true; phi[i] += fact[s] * fact[F - s - 1] / fact[F] * (fS(S2) - base); }
    }
    return phi;
  };

  /* =========================================================
     5. EVALUATION
     ========================================================= */
  ML.auc = function (scores, labels) {
    var pairs = scores.map(function (s, i) { return [s, labels[i]]; }).sort(function (a, b) { return a[0] - b[0]; });
    var pos = labels.filter(Boolean).length, neg = labels.length - pos;
    if (!pos || !neg) return null;
    var rank = 0, sumPos = 0, i = 0;
    while (i < pairs.length) { var j = i; while (j < pairs.length && pairs[j][0] === pairs[i][0]) j++; var avg = (i + 1 + j) / 2; for (var q = i; q < j; q++) if (pairs[q][1]) sumPos += avg; i = j; }
    return (sumPos - pos * (pos + 1) / 2) / (pos * neg);
  };
  ML.rocCurve = function (scores, labels) {
    var th = scores.slice().sort(function (a, b) { return b - a; }).filter(function (v, i, a) { return i === 0 || v !== a[i - 1]; });
    var pos = labels.filter(Boolean).length, neg = labels.length - pos, pts = [[0, 0]];
    th.forEach(function (t) { var tp = 0, fp = 0; scores.forEach(function (s, i) { if (s >= t) { if (labels[i]) tp++; else fp++; } }); pts.push([neg ? fp / neg : 0, pos ? tp / pos : 0]); });
    return pts;
  };
  ML.evaluate = function (probs, Y, theta) {
    var K = 3, cm = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], pred = probs.map(function (p) { return p.indexOf(Math.max.apply(null, p)); });
    pred.forEach(function (p, i) { cm[Y[i]][p]++; });
    var per = [0, 1, 2].map(function (k) {
      var tp = cm[k][k], fp = cm[0][k] + cm[1][k] + cm[2][k] - tp, fn = cm[k][0] + cm[k][1] + cm[k][2] - tp;
      var pr = tp + fp ? tp / (tp + fp) : 0, rc = tp + fn ? tp / (tp + fn) : 0;
      return { cls: ML.CLASSES[k], precision: pr, recall: rc, f1: pr + rc ? 2 * pr * rc / (pr + rc) : 0, support: tp + fn, auc: ML.auc(probs.map(function (p) { return p[k]; }), Y.map(function (y) { return y === k; })) };
    });
    var present = per.filter(function (p) { return p.support > 0; }), aucs = per.filter(function (p) { return p.auc != null; });
    var avg = function (key, list) { return list.length ? list.reduce(function (a, p) { return a + p[key]; }, 0) / list.length : 0; };
    var acc = pred.filter(function (p, i) { return p === Y[i]; }).length / (Y.length || 1);
    var hiS = probs.map(function (p) { return p[2]; }), hiY = Y.map(function (y) { return y === 2; });
    function at(t) { var tp = 0, fp = 0, fn = 0; hiS.forEach(function (s, i) { var a = s >= t; if (a && hiY[i]) tp++; else if (a) fp++; else if (hiY[i]) fn++; }); var pr = tp + fp ? tp / (tp + fp) : 0, rc = tp + fn ? tp / (tp + fn) : 0; return { theta: t, alerts: tp + fp, tp: tp, precision: pr, recall: rc, f1: pr + rc ? 2 * pr * rc / (pr + rc) : 0 }; }
    var sweep = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8].map(at);
    return {
      n: Y.length, accuracy: acc, precision: avg('precision', present), recall: avg('recall', present), f1: avg('f1', present), auc: aucs.length ? avg('auc', aucs) : null,
      aucHigh: per[2].auc, perClass: per, confusion: cm, roc: ML.rocCurve(hiS, hiY), alertAtTheta: at(theta == null ? 0.5 : theta), sweep: sweep,
      support: [0, 1, 2].map(function (k) { return Y.filter(function (y) { return y === k; }).length; })
    };
  };

  /* =========================================================
     6. FULL PIPELINE: train on early months, test on the last months,
        then predict the month after the latest data.
     ========================================================= */
  ML.run = function (records, dz, params, theta) {
    var P = Object.assign({}, ML.DEFAULT_PARAMS, params || {});
    var S = ML.series(records, dz);
    if (!S) return { error: 'No ' + ML.DZ[dz].toLowerCase() + ' data has been uploaded yet.' };
    if (S.T < 12 + P.testMonths + 6) return { error: 'Not enough months of ' + ML.DZ[dz].toLowerCase() + ' data: ' + S.T + ' months from ' + ML.monthName(S.start) + '. The model needs at least ' + (12 + P.testMonths + 6) + ' (12 for the normal level, ' + P.testMonths + ' to test, 6 or more to train).' };
    var D = ML.dataset(S), lastTarget = S.T - 1, testFrom = lastTarget - P.testMonths + 1;
    var tr = [], te = [];
    D.meta.forEach(function (m, i) { (m.t + 1 >= testFrom ? te : tr).push(i); });
    var pick = function (idx, arr) { return idx.map(function (i) { return arr[i]; }); };
    var Xtr = pick(tr, D.X), Ytr = pick(tr, D.Y), Xte = pick(te, D.X), Yte = pick(te, D.Y);
    var t0 = Date.now();
    var model = ML.train(Xtr, Ytr, P);
    var ms = Date.now() - t0;
    var probs = Xte.map(function (x) { return ML.predict(model, x); });
    var th = theta == null ? 0.5 : theta;
    var ev = ML.evaluate(probs, Yte, th);
    // global importance (A15): mean |SHAP| for the High class over the test months
    var feats = ML.FEATURES[dz], imp = feats.map(function () { return 0; });
    Xte.forEach(function (x) { ML.shap(model, x, 2).phi.forEach(function (v, j) { imp[j] += Math.abs(v); }); });
    imp = imp.map(function (v) { return v / (Xte.length || 1); });
    // next month for every barangay
    var target = ML.ymAdd(S.end, 1), preds = ML.BARANGAYS.map(function (b, bi) {
      var f = ML.featuresAt(S, bi, S.T - 1), p = ML.predict(model, f.x), sh = ML.shap(model, f.x, 2), lvl = p.indexOf(Math.max.apply(null, p));
      return { brgy: b, x: f.x, p: p, level: ML.CLASSES[lvl], alert: p[2] >= th, phi: sh.phi, base: sh.base, margin: sh.margin, mean: f.mean, sd: f.sd, last: S.c[bi][S.T - 1], trend: f.x[2] > 0.5 ? 'rising' : f.x[2] < -0.5 ? 'falling' : 'stable' };
    });
    var classCount = [0, 1, 2].map(function (k) { return Ytr.filter(function (y) { return y === k; }).length; });
    return {
      dz: dz, params: P, features: feats, trees: model.trees, expected: model.expected, K: 3, F: model.F,
      dataFrom: S.start, dataTo: S.end, trainFrom: S.months[12], trainTo: S.months[testFrom - 1], testFrom: S.months[testFrom], testTo: S.months[lastTarget],
      nTrain: Xtr.length, nTest: Xte.length, trainClassCount: classCount, trainMs: ms,
      metrics: ev, importance: imp, target: target, predictions: preds, theta: th,
      testRows: te.map(function (i, j) { var m = D.meta[i]; return { brgy: m.brgy, ym: m.target, actual: m.actual, y: Yte[j], p: probs[j] }; })
    };
  };
  // A trained model object back into something ML.predict / ML.shap can use
  ML.asModel = function (run) { return { params: run.params, K: 3, F: run.F, trees: run.trees, expected: run.expected }; };

  /* =========================================================
     7. SAMPLE DATASET
     Monthly counts per barangay that add up exactly to the city totals in
     Appendix B: animal bites 5,405 (2023), 11,010 (2024), 24,608 (2025),
     10,195 (2026, January to June); leptospirosis 0, 11, 11 and 7 (2026,
     January to September). How the totals are split across barangays and
     months is made up (rough population weights, an outbreak process that
     carries over from month to month and spreads to neighbors). Replace it
     with the real CESU file.
     ========================================================= */
  ML.SAMPLE_TOTALS = { rabies: { 2023: 5405, 2024: 11010, 2025: 24608, 2026: 10195 }, lepto: { 2023: 0, 2024: 11, 2025: 11, 2026: 7 } };
  ML.SAMPLE_END = { rabies: '2026-06', lepto: '2026-09' };
  var POP = { Apopong: 50, Baluan: 10, Batomelong: 4, Buayan: 20, Bula: 50, Calumpang: 85, 'City Heights': 30, Conel: 13, 'Dadiangas East': 7, 'Dadiangas North': 6, 'Dadiangas South': 11, 'Dadiangas West': 14, Fatima: 70, Katangawan: 20, Labangal: 95, Lagao: 70, Ligaya: 7, Mabuhay: 33, Olympog: 4, 'San Isidro': 75, 'San Jose': 25, Siguel: 15, Sinawal: 10, Tambler: 30, Tinagacan: 8, 'Upper Labay': 3 };
  var FLOOD = { Bula: 3, Labangal: 3, 'San Isidro': 2.5, Tambler: 2.5, Calumpang: 2.5, Siguel: 2, Buayan: 2, Fatima: 1.5, Apopong: 1.5, 'Dadiangas South': 1.5 };
  ML.sampleData = function () {
    var r = rng(20261119), out = [], B = ML.BARANGAYS;
    // rabies: latent outbreak level u(b,t), AR(1) with spill-over from neighbors
    var start = ymIndex('2023-01'), endR = ymIndex(ML.SAMPLE_END.rabies), T = endR - start + 1;
    var u = B.map(function () { return [gauss(r) * 0.3]; });
    for (var t = 1; t < T; t++) {
      B.forEach(function (b, i) {
        var nb = ML.ADJ[b], nm = nb.reduce(function (a, n) { return a + u[B.indexOf(n)][t - 1]; }, 0) / nb.length;
        var shock = r() < 0.06 ? 0.9 + r() * 0.6 : 0;
        u[i].push(0.62 * u[i][t - 1] + 0.25 * nm + 0.28 * gauss(r) + shock);
      });
    }
    var season = [0.95, 0.95, 1.1, 1.2, 1.25, 1.1, 0.95, 0.9, 0.9, 0.9, 0.95, 0.85];
    var yr = {};
    for (t = 0; t < T; t++) { var y = Math.floor((start + t) / 12); (yr[y] = yr[y] || []).push(t); }
    Object.keys(yr).forEach(function (y) {
      var ts = yr[y], total = ML.SAMPLE_TOTALS.rabies[y], cells = [], sum = 0;
      ts.forEach(function (t) { B.forEach(function (b, i) { var lam = POP[b] * Math.exp(u[i][t]) * season[(start + t) % 12] * (1 + (t - ts[0]) * 0.02); cells.push({ i: i, t: t, lam: lam }); sum += lam; }); });
      var got = 0;
      cells.forEach(function (c) { var mu = c.lam / sum * total; c.n = Math.max(0, Math.round(mu + Math.sqrt(mu) * gauss(r) * 0.6)); got += c.n; });
      // fix the rounding so the year adds up exactly to the CESU total
      var diff = total - got, order = cells.slice().sort(function (a, b) { return b.lam - a.lam; }), k = 0;
      while (diff !== 0) { var c = order[k % order.length]; if (diff > 0) { c.n++; diff--; } else if (c.n > 0) { c.n--; diff++; } k++; }
      cells.forEach(function (c) {
        var share = Math.min(0.8, Math.max(0.15, 0.36 + 0.12 * u[c.i][c.t] + 0.05 * gauss(r)));
        out.push({ dz: 'rabies', brgy: B[c.i], ym: ymFrom(start + c.t), c: c.n, c3: Math.round(c.n * share) });
      });
    });
    // leptospirosis: few cases; each one lands in a barangay-month, more likely in rainy months and flood-prone barangays
    var endL = ymIndex(ML.SAMPLE_END.lepto), TL = endL - start + 1, grid = {};
    for (t = 0; t < TL; t++) B.forEach(function (b) { grid[b + '|' + t] = 0; });
    Object.keys(ML.SAMPLE_TOTALS.lepto).forEach(function (y) {
      var total = ML.SAMPLE_TOTALS.lepto[y], cells = [], sum = 0;
      for (var t = 0; t < TL; t++) if (Math.floor((start + t) / 12) === +y) B.forEach(function (b) { var m = (start + t) % 12 + 1, w = (FLOOD[b] || 0.4) * (ML.RAINY.indexOf(m) >= 0 ? 4 : 1) * (1 + grid[b + '|' + (t - 1)] * 3 || 1); cells.push({ b: b, t: t, w: w }); sum += w; });
      for (var n = 0; n < total; n++) { var x = r() * sum, acc = 0; for (var j = 0; j < cells.length; j++) { acc += cells[j].w; if (acc >= x) { grid[cells[j].b + '|' + cells[j].t]++; break; } } }
    });
    for (t = 0; t < TL; t++) B.forEach(function (b) { out.push({ dz: 'lepto', brgy: b, ym: ymFrom(start + t), c: grid[b + '|' + t], c3: null }); });
    return out;
  };
  ML.sampleCSV = function (withMistakes) {
    var rows = [['barangay', 'year', 'month', 'disease', 'cases', 'cat3_cases']];
    ML.sampleData().forEach(function (d) { rows.push([d.brgy, d.ym.slice(0, 4), +d.ym.slice(5), d.dz === 'rabies' ? 'Rabies' : 'Leptospirosis', d.c, d.c3 == null ? '' : d.c3]); });
    if (withMistakes) {
      // a few typical encoding mistakes, to show the checks
      rows[15][0] = 'Labanggal';                 // misspelled barangay (a fix is suggested)
      rows[20][0] = 'Brgy. San Isidro';          // prefix is accepted as San Isidro
      rows[30][4] = '-3'; rows[30][5] = '';      // negative count
      rows[40][4] = ''; rows[40][5] = '';        // blank count
      rows[50][2] = '13';                        // month out of range
      rows[60][5] = String(+rows[60][4] + 5);    // more Category III than all cases
      rows[70][3] = 'Dengue';                    // disease not in the study
      rows[100][0] = 'Poblacion';                // not a barangay of General Santos City
      rows[110][4] = '12.5';                     // not a whole number
      rows.splice(81, 0, rows[80].slice());      // the same row twice
    }
    return ML.toCSV(rows);
  };
  ML.templateCSV = function () {
    return ML.toCSV([['barangay', 'year', 'month', 'disease', 'cases', 'cat3_cases'], ['Apopong', 2026, 7, 'Rabies', 41, 15], ['Apopong', 2026, 7, 'Leptospirosis', 0, ''], ['Baluan', 2026, 7, 'Rabies', 9, 3]]);
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = ML;
  else root.App = root.App || {}, root.App.ML = ML;
})(typeof window !== 'undefined' ? window : this);
