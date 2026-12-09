/* =========================================================
   live.js — connects the web app to the backend (Laravel API under /api).

   When this page is served by the backend, App.live is true and:
     - Sign in uses the server accounts (token kept for this browser tab only)
     - Data Upload, Model Training, Risk Map & XAI and the early warnings
       read and write the database through the API
     - the risk card on the Admin dashboard and the advisory drafts use the
       server's early warnings
   Screens that are not connected yet keep the sample data saved in this
   browser, and say so at the top.
   Opened as a plain file (or without the API), the app works as before.
   ========================================================= */
(function (A) {
  'use strict';
  const e = A.esc;
  const TOKEN = 'zoonotic_token', PROFILE = 'zoonotic_profile';
  const CODE = { rabies: 'ANIMAL_BITE', lepto: 'LEPTOSPIROSIS', salmo: 'SALMONELLOSIS' };
  const ROLE = { administrator: 'admin', co_admin: 'coadmin', nurse: 'nurse', patient: 'patient' };
  const CL = ['low', 'moderate', 'high'], CN = ['Low', 'Moderate', 'High'];
  A.API_BASE = 'api/';   // relative, so it also works when the app is in a sub-folder
  A.live = false;

  const store = {
    get: k => { try { return sessionStorage.getItem(k); } catch (x) { return null; } },
    set: (k, v) => { try { sessionStorage.setItem(k, v); } catch (x) { /* blocked */ } },
    del: k => { try { sessionStorage.removeItem(k); } catch (x) { /* blocked */ } }
  };

  /* ---------- HTTP ---------- */
  function firstError(body, status) {
    if (body && body.errors) { const k = Object.keys(body.errors)[0]; if (k && body.errors[k] && body.errors[k][0]) return body.errors[k][0]; }
    if (status === 429) return 'Too many tries. Wait a minute, then try again.';
    if (status === 403) return 'Your account is not allowed to do this.';
    if (status === 404) return 'Not found on the server. Reload the page.';
    if (status >= 500) return 'The server had a problem (error ' + status + '). Details are in storage/logs/laravel.log on the server.';
    if (body && body.message) return body.message;
    return 'The server answered with error ' + status + '.';
  }
  // A.api('GET', 'admin/uploads') -> Promise of the JSON answer. body: object (sent as JSON) or FormData.
  A.api = function (method, path, body) {
    const h = { Accept: 'application/json' }, tok = store.get(TOKEN);
    if (tok) h.Authorization = 'Bearer ' + tok;
    let data = body;
    if (body && !(body instanceof FormData)) { h['Content-Type'] = 'application/json'; data = JSON.stringify(body); }
    return fetch(A.API_BASE + path, { method, headers: h, body: data, cache: 'no-store' }).then(res => res.text().then(t => {
      let j = null; try { j = t ? JSON.parse(t) : null; } catch (x) { /* not JSON */ }
      if (res.status === 401 && path !== 'login') { sessionEnded(); throw new Error('Your session ended. Sign in again.'); }
      if (!res.ok) { const err = new Error(firstError(j, res.status)); err.status = res.status; err.body = j; throw err; }
      return j;
    }), () => { throw new Error('Cannot reach the server. Check that it is still running.'); });
  };
  const fail = err => { A.closeModal(); A.toast(err && err.message ? err.message : 'Something went wrong.'); };

  // Called by A.start (core.js) before anything else.
  A.detectServer = function () {
    if (location.protocol === 'file:' || !window.fetch) return Promise.resolve(false);
    const ctl = window.AbortController ? new AbortController() : null, t = setTimeout(() => { if (ctl) ctl.abort(); }, 6000);
    return fetch(A.API_BASE + 'health', { headers: { Accept: 'application/json' }, cache: 'no-store', signal: ctl ? ctl.signal : undefined })
      .then(r => r.ok ? r.json() : null)
      .then(j => { clearTimeout(t); if (j && j.app === 'zoonotic') { A.live = true; A.server = j; document.documentElement.classList.add('is-live'); } return A.live; })
      .catch(() => { clearTimeout(t); return false; });
  };

  /* ---------- small formatters ---------- */
  const num = v => v === null || v === undefined || v === '' ? null : +v;
  const ym = s => s ? String(s).slice(0, 7) : null;
  const cap = s => s ? s.charAt(0).toUpperCase() + s.slice(1) : '';
  const parse = v => { if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch (x) { return null; } };
  const pad = n => (n < 10 ? '0' : '') + n;
  function toDate(s) { if (!s) return null; const d = new Date(/T/.test(s) ? s : String(s).replace(' ', 'T')); return isNaN(d) ? null : d; }
  const localDay = s => { const d = toDate(s); return d ? d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) : ''; };
  const when = s => { const d = toDate(s); if (!d) return s || '—'; const h = d.getHours(); return localDay(s) + ' ' + ((h % 12) || 12) + ':' + pad(d.getMinutes()) + ' ' + (h < 12 ? 'AM' : 'PM'); };
  const monthName = v => v ? A.ML.monthName(v) : '—';

  /* ---------- sign in ---------- */
  // Screens that are not connected yet read the sample data, so a server account
  // borrows the sample account of the same role (and its center) for those screens.
  function asUser(profile) {
    const role = ROLE[profile.role] || 'nurse', sample = A.userBy(role) || {};
    return Object.assign({}, sample, { name: profile.name || sample.name, role, active: true, api: profile });
  }
  function clearSession() { if (A.restoreSample) A.restoreSample(); store.del(TOKEN); store.del(PROFILE); A.user = null; A.liveMl = null; A.ui = {}; }
  function sessionEnded() { if (!A.user) return; clearSession(); A.closeModal(); location.hash = '#/login'; A.toast('Your session ended. Sign in again.'); }

  const restore0 = A.restoreSession, logout0 = A.logout;
  A.restoreSession = function () {
    if (!A.live) return restore0();
    const p = parse(store.get(PROFILE) || 'null');
    A.user = store.get(TOKEN) && p ? asUser(p) : null;
  };
  A.logout = function () {
    if (!A.live) return logout0();
    A.api('POST', 'logout').catch(() => { /* already signed out */ });
    clearSession(); location.hash = '#/login';
  };

  const DEMO = [['cho.admin', 'Admin', 'CHO'], ['cesu.staff', 'Admin', 'CESU'], ['centera.owner', 'Co-Admin', 'Owner of Center A'], ['centera.nurse', 'Nurse', 'Center A'], ['patient.demo', 'Patient', 'Patient web portal']];
  A.routes['/login'].live = {
    public: true, title: 'Sign in', connected: true,
    render() {
      const s = A.ui.login || (A.ui.login = { err: '' }), demo = A.server && A.server.demo_accounts;
      return '<div class="auth"><section class="auth-side"><div class="logo">' + A.icon(A.ICONS.shield, 32).replace('currentColor', '#11168A') + '</div>' +
        '<div style="display:flex;flex-direction:column;gap:14px"><h1>Explainable ML System for Zoonotic Disease Risk Prediction and Management</h1><p>Rabies, leptospirosis and salmonellosis in General Santos City. Cases, vaccinations, center-to-center transfers, monthly reports and a barangay risk map with explanations.</p></div>' +
        '<p class="small" style="color:#C9CCF5">Prototype connected to the server. Uploads, models, the risk map and early warnings are saved in the database.</p></section>' +
        '<form class="auth-form" data-submit="signin" novalidate><h2>Sign in</h2>' +
        A.field('username', 'Username or email', s.username || '', { req: true, attrs: 'autocomplete="username"' }) +
        A.field('password', 'Password', s.password || '', { req: true, type: 'password', attrs: 'autocomplete="current-password"' }) +
        (s.err ? '<p class="warn" role="alert">' + e(s.err) + '</p>' : '') +
        '<button class="btn btn-primary btn-block" type="submit"' + (s.busy ? ' disabled' : '') + '>' + (s.busy ? 'Signing in…' : 'Sign in') + '</button>' +
        (demo ? '<div style="display:flex;flex-direction:column;gap:8px;margin-top:8px"><span class="small muted">Demo accounts (password Password123!). Click to fill in.</span><div class="demo-list">' +
          DEMO.map(d => '<button type="button" data-act="fill" data-u="' + d[0] + '"><b>' + d[1] + '</b><span>' + d[0] + ' · ' + d[2] + '</span></button>').join('') + '</div></div>' : '') +
        '</form></div>';
    },
    actions: {
      fill: d => { A.ui.login = { username: d.u, password: 'Password123!', err: '' }; A.render(); },
      signin: v => {
        if (!v.username || !v.password) { A.ui.login = { username: v.username, err: 'Enter your username and password.' }; A.render(); return; }
        A.ui.login = { username: v.username, password: v.password, busy: true }; A.render();
        A.api('POST', 'login', { login: v.username, password: v.password, device_name: 'web' }).then(r => {
          store.set(TOKEN, r.token); store.set(PROFILE, JSON.stringify(r.user));
          A.user = asUser(r.user); A.ui = {}; A.liveMl = null;
          A.go(A.home());
        }, err => { A.ui.login = { username: v.username, password: '', err: err.message }; A.render(); });
      }
    }
  };

  /* =========================================================
     Models, predictions and early warnings from the server,
     in the same shape as the browser models of js/risk.js,
     so the risk map, SHAP bars and waterfall are drawn the same way.
     ========================================================= */
  function toModel(d, dz, status) {
    const m = d.model, evs = m.ml_model_evaluations || [], ev = evs.find(x => x.split === 'test') || evs[0] || {};
    const hp = parse(m.hyperparameters) || {}, pc = parse(ev.per_class_metrics) || {}, cm = parse(ev.confusion_matrix) || [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const feats = (m.ml_model_features || []).slice().sort((a, b) => a.id - b.id).map(f => ({ key: f.feature_key, label: f.display_label, code: f.feature_key }));
    const g = {}; (d.global_shap || []).forEach(x => { g[x.feature_key] = +x.mean_abs_shap; });
    const perClass = CL.map((c, i) => { const o = pc[c] || {}; return { cls: CN[i], precision: +o.precision || 0, recall: +o.recall || 0, f1: +o.f1 || 0, auc: num(o.auc), support: +o.support || 0 }; });
    const aucs = perClass.filter(p => p.auc != null), train = CL.map(c => pc[c] && pc[c].train_support != null ? +pc[c].train_support : null);
    const hasTrain = train.every(v => v != null), hi = pc.high || {};
    return {
      id: 'S' + m.id, apiId: m.id, dz, version: m.version, status: status || m.status,
      trainedAt: when(m.trained_at), trainedBy: m.trained_by_name || 'Server', activatedAt: m.activated_at ? when(m.activated_at) : '',
      params: { nRounds: hp.n_estimators, maxDepth: hp.max_depth, eta: hp.learning_rate, lambda: hp.reg_lambda, gamma: hp.gamma, minChildWeight: hp.min_child_weight, testMonths: hp.test_months },
      metrics: {
        accuracy: +ev.accuracy || 0, precision: +ev.precision_score || 0, recall: +ev.recall_score || 0, f1: +ev.f1_score || 0,
        auc: aucs.length ? aucs.reduce((a, p) => a + p.auc, 0) / aucs.length : num(ev.roc_auc), aucNote: aucs.length ? 'A19, one-vs-rest' : 'A19, High vs rest',
        aucHigh: num(ev.roc_auc), confusion: cm, perClass, n: +ev.sample_size || 0, roc: hi.roc || null, sweep: hi.theta_sweep || null
      },
      trainClassCount: hasTrain ? train : null, nTrain: hasTrain ? train.reduce((a, b) => a + b, 0) : null, nTest: +ev.sample_size || 0,
      trainFrom: ym(m.train_start), trainTo: ym(m.train_end), testFrom: ym(m.test_start), testTo: ym(m.test_end),
      dataFrom: d.data_from || ym(m.train_start), dataTo: d.data_to || ym(m.test_end),
      features: feats, importance: feats.map(f => g[f.key] || 0),
      theta: num(m.alert_threshold) != null ? +m.alert_threshold : 0.5, base: num(m.shap_base_value) || 0,
      predictions: [], target: null
    };
  }
  function addPredictions(model, rows) {
    const keys = model.features.map(f => f.key), at = k => keys.indexOf(k);
    model.predictions = rows.map(r => {
      const by = {}; (r.shap || []).forEach(s => { by[s.feature_key] = s; });
      const x = keys.map(k => by[k] ? +by[k].feature_value : 0), phi = keys.map(k => by[k] ? +by[k].shap_value : 0);
      const sum = phi.reduce((a, b) => a + b, 0);
      return {
        brgy: r.barangay, predictionId: r.prediction_id, p: [+r.prob_low, +r.prob_moderate, +r.prob_high], level: cap(r.risk_level), alert: !!+r.is_alert,
        phi, x, base: model.base, margin: model.base + sum, trend: r.trend,
        last: at('last_month') >= 0 ? x[at('last_month')] : null, mean: at('avg_12m') >= 0 ? x[at('avg_12m')] : null, sd: null
      };
    });
    model.target = rows.length ? ym(rows[0].target_month) : null;
    if (model.target) model.dataTo = A.ML.ymAdd(model.target, -1);
  }
  const ALERT_STATUS = { open: 'Open', sent: 'Sent', acknowledged: 'Acknowledged', actioned: 'Actioned', dismissed: 'Dismissed' };
  function toAlerts(list, models) {
    const owner = {};
    models.forEach(m => m.predictions.forEach(p => { owner[p.predictionId] = [m, p]; }));
    return list.filter(a => owner[a.prediction_id]).map(a => {
      const mp = owner[a.prediction_id], m = mp[0], p = mp[1], f = parse(a.top_factors) || [];
      return { id: 'S' + a.id, apiId: a.id, dz: m.dz, brgy: p.brgy, modelId: m.id, version: m.version, target: m.target, pHigh: +a.probability_high, level: p.level,
        factors: f.map(x => x.label), status: ALERT_STATUS[a.status] || cap(a.status), sentAt: localDay(a.sent_at), at: localDay(a.created_at), title: a.title, message: a.message };
    });
  }

  // The latest published prediction run of each disease (what the risk map shows) and, for the Admin, its early warnings.
  A.loadRisk = function () {
    const M = A.mlDb(), admin = A.user && A.user.role === 'admin';
    const maps = Object.keys(CODE).map(dz => A.api('GET', 'risk-map/predictive?disease=' + CODE[dz]).then(d => {
      if (!d || !d.model || !d.barangays || !d.barangays.length) return null;
      const m = toModel(d.model, dz, 'active'); addPredictions(m, d.barangays); m.disclaimer = d.disclaimer; return m;
    }, err => { if (err.status === 401) throw err; return null; }));
    // Admin: every early warning. Co-Admin and nurse: the ones the CHO / CESU sent to them.
    const mine = A.api('GET', admin ? 'admin/alerts' : 'my-alerts').catch(err => { if (err.status === 401) throw err; return null; });
    return Promise.all(maps.concat([mine])).then(res => {
      const models = res.slice(0, 3).filter(Boolean), list = res[3] ? res[3].data || [] : [];
      M.models = models;
      M.theta = models.length ? models[0].theta : 0.5;
      M.alerts = toAlerts(admin ? list : list.map(a => Object.assign({}, a, { status: 'sent' })), models);
    });
  };

  /* ---------- risk map actions on the server ---------- */
  const acts = A.riskActs, send0 = acts.alsend, dismiss0 = acts.aldismiss, bhw0 = acts.bhw;
  const findAlert = (dz, brgy) => { const m = A.activeModel(dz); return m ? A.mlDb().alerts.find(a => a.dz === dz && a.brgy === brgy && a.modelId === m.id) : null; };
  function sendAlert(al) {
    A.confirm({
      title: 'Send the early warning for ' + al.brgy + '?', ok: 'Send',
      body: 'The warning goes to the staff accounts assigned to ' + al.brgy + ' for this disease (alert designations), with the main reasons. They see it in the app.',
      onOk: () => A.api('POST', 'admin/alerts/' + al.apiId + '/send', {}).then(r => {
        A.toast(r.recipients ? 'Early warning for ' + al.brgy + ' sent to ' + r.recipients + ' staff account' + (r.recipients === 1 ? '' : 's') + '. They see it on their risk map.'
          : 'Marked as sent, but no staff account is assigned to ' + al.brgy + ' yet (alert designations), so nobody received it.');
        return A.reload();
      }).catch(fail)
    });
  }
  acts.alsend = d => {
    if (!A.live) return send0(d);
    const al = findAlert(A.ui.risk.dz, d.b);
    if (al) sendAlert(al); else A.toast('This early warning is no longer on the server. Reload the page.');
  };
  acts.aldismiss = d => {
    if (!A.live) return dismiss0(d);
    const al = findAlert(A.ui.risk.dz, d.b); if (!al) return;
    A.api('POST', 'admin/alerts/' + al.apiId + '/review', { status: 'dismissed' }).then(() => { A.toast('Early warning for ' + d.b + ' dismissed.'); return A.reload(); }).catch(fail);
  };
  acts.bhw = () => {
    if (!A.live) return bhw0();
    const s = A.ui.risk, rows = A.riskRows(s.dz), r = rows.find(x => x.brgy === s.sel) || rows[0], al = r && findAlert(s.dz, r.brgy);
    if (al && al.status === 'Open') return sendAlert(al);
    if (al) { A.toast('The early warning for ' + r.brgy + ' was already ' + al.status.toLowerCase() + '.'); return; }
    bhw0();
    A.toast('There is no early warning for ' + (r ? r.brgy : 'this barangay') + ' on the server, so this alert is a sample kept in this browser.');
  };

  ['/cho/risk', '/s/risk'].forEach(p => { A.routes[p].load = A.loadRisk; A.routes[p].connected = true; });
  Object.assign(A.routes['/cho/dashboard'], { load: A.loadRisk, connected: 'partial', connectedNote: 'The risk card comes from the server. Cases, centers and reports on this page are still sample data.' });
  if (A.routes['/cho/advisories']) Object.assign(A.routes['/cho/advisories'], { load: A.loadRisk, connected: 'partial', connectedNote: 'The early warnings come from the server. Advisory drafts and the knowledge base are still kept in this browser.' });

  /* =========================================================
     DATA UPLOAD (Admin) on the server
     ========================================================= */
  const R = () => A.riskUi;
  const up = { list: [], stored: {}, cur: null, office: 'CESU' };
  const UP_STATUS = { validating: ['Checking', 'orange'], validated: ['Checked', 'navy'], needs_review: ['Needs correction', 'orange'], published: ['Published', 'green'], rejected: ['Cancelled', 'grey'] };
  function toRes(r) {
    const u = r.upload, list = (r.issues && r.issues.data) || [], c = r.counts || {};
    return {
      upload: u, total: +u.total_rows || 0, valid: +u.valid_rows || 0, errRows: +u.rows_skipped || 0,
      errors: c.error != null ? c.error : list.filter(i => i.severity === 'error').length,
      warnings: c.warning != null ? c.warning : list.filter(i => i.severity === 'warning').length,
      fixable: c.fixable || 0, issueTotal: r.issues ? r.issues.total : list.length,
      issues: list.map(i => ({ row: i.source_row, col: i.column_name || '', msg: i.message, value: i.raw_value == null ? '' : i.raw_value, sev: i.severity, type: i.issue_type, fix: i.suggested_value, resolution: i.resolution }))
    };
  }
  const yearsOf = st => { const y = {}; Object.keys(st).forEach(k => Object.keys(st[k].years || {}).forEach(x => { y[x] = 1; })); return Object.keys(y).sort(); };
  const byName = u => u ? ((u.first_name || '') + ' ' + (u.last_name || '')).trim() : '—';

  A.routes['/cho/data'].live = {
    roles: ['admin'], layout: 'staff', nav: 'data', title: 'Data Upload', connected: true,
    load: () => Promise.all([A.api('GET', 'admin/uploads'), A.api('GET', 'admin/stored-data')]).then(r => { up.list = r[0].data || []; up.stored = r[1] || {}; }),
    render() {
      const c = up.cur, res = c && c.res, u = res && res.upload, open = u && (u.status === 'validated' || u.status === 'needs_review');
      const st = up.stored, yrs = yearsOf(st), DZS = R().DZS;
      return A.pageHead('Data Upload', 'Upload the monthly case counts per barangay from the CHO (City Health Office) and CESU (City Epidemiology and Surveillance Unit). The server checks the columns, numbers, duplicates and barangay names. Valid rows are stored in the database for training.',
        '<button class="btn btn-ghost" data-act="tpl">Download template</button><button class="btn btn-outline" data-act="smp">Sample data</button><button class="btn btn-outline" data-act="smperr">Sample with mistakes</button>') +
        '<section class="card"><div class="card-title"><h2>1. Upload a file</h2><span class="small muted">CSV (comma-separated). One row per barangay, month and disease.</span></div>' +
        '<div class="form-grid c3">' + A.field('upOffice', 'Source office', up.office, { options: [['CESU', 'CESU'], ['CHO', 'CHO'], ['center', 'Center report']], placeholder: false, attrs: 'data-change="office"' }) +
        '<label class="field full" for="upfile" style="grid-column:span 2"><span>File</span><input class="inp" id="upfile" type="file" accept=".csv,text/csv" data-change="file"' + (c && c.busy ? ' disabled' : '') + '><span class="hint">Columns: barangay, year, month, disease, cases, and cat3_cases (Category III, rabies only, optional). Columns with names or addresses are never read.</span></label></div>' +
        '<div class="note">Try it: click <b>Sample with mistakes</b>, then upload that file here. The server finds the misspelled barangay, the negative and blank counts, the month 13, the duplicate row and the others. The same file can only be uploaded once.</div></section>' +
        (c ? '<section class="card" aria-live="polite"><div class="card-title"><h2>2. Check results: ' + e(c.file) + '</h2>' +
          (c.busy ? A.badge('Checking', 'navy') : c.fatal ? A.badge('Not accepted', 'danger') : u.status === 'published' ? A.badge('Published', 'green') : res.errRows ? A.badge(res.errRows + ' row' + (res.errRows > 1 ? 's' : '') + ' need correction', 'orange') : A.badge('No errors', 'green')) + '</div>' +
          (c.busy ? '<p class="muted" style="margin:0">' + e(c.busy) + '</p>' : c.fatal ? '<p class="err-text" role="alert">' + e(c.fatal) + '</p>' :
            '<div class="metric-grid">' + [['Rows read', res.total], ['Valid rows', res.valid], ['Errors', res.errors], ['Warnings', res.warnings]].map(x => '<div class="metric"><span>' + x[0] + '</span><b>' + x[1].toLocaleString() + '</b></div>').join('') + '</div>' +
            '<p class="small muted" style="margin:0">Upload #' + u.id + (u.disease ? ' · ' + e(u.disease.name) : ' · several diseases') + ' · ' + e(monthName(ym(u.coverage_start))) + ' to ' + e(monthName(ym(u.coverage_end))) + (u.pii_removed ? ' · personal-data columns were found and ignored' : '') + '</p>' +
            (res.issues.length ? '<div class="table-wrap" style="max-height:360px;overflow:auto"><table class="t issues"><thead><tr><th>Row</th><th>Column</th><th>Problem</th><th>Value</th><th>Type</th></tr></thead><tbody>' +
              res.issues.map(i => '<tr class="' + (i.sev === 'error' ? 'err' : 'warn') + '"><td>' + (i.row || 'File') + '</td><td>' + e(i.col) + '</td><td>' + e(i.msg) + (i.fix ? ' <span class="small muted">Suggested: ' + e(i.fix) + '</span>' : '') + '</td><td><code>' + e(i.value) + '</code></td><td>' + A.badge(i.sev === 'error' ? 'Error' : 'Warning', i.sev === 'error' ? 'danger' : 'orange') + ' <span class="small muted">' + e(i.type) + '</span></td></tr>').join('') +
              '</tbody></table></div>' + (res.issueTotal > res.issues.length ? '<p class="small muted">Showing the first ' + res.issues.length + ' of ' + res.issueTotal + ' problems. Download the error report for all of them.</p>' : '') : '') +
            (open ? '<div class="actions">' +
              (res.fixable ? '<button class="btn btn-outline" data-act="fix">Apply suggested barangay names</button>' : '') +
              (res.issueTotal ? '<button class="btn btn-ghost" data-act="errcsv">Download error report</button>' : '') +
              '<button class="btn btn-ghost" data-act="cancel">Cancel upload</button>' +
              (res.valid ? '<button class="btn btn-primary" data-act="publish">Publish ' + res.valid.toLocaleString() + ' valid rows' + (res.errRows ? ' and skip ' + res.errRows + ' with errors' : '') + '</button>' : '') + '</div>' +
              (res.errRows ? '<p class="small muted" style="margin:0">Best practice: correct the rows in the file and upload it again, so the CESU copy and the database match. You can also publish only the valid rows now.</p>' : '')
              : '<div class="actions"><button class="btn btn-ghost" data-act="clear">Close</button></div>')) +
          '</section>' : '') +
        '<section class="card"><h2>Stored data used for training</h2>' +
        (Object.keys(st).length ? '<div class="table-wrap"><table class="t"><thead><tr><th>Disease</th><th>Months</th><th>Rows</th>' + yrs.map(y => '<th class="num">' + y + '</th>').join('') + '</tr></thead><tbody>' +
          DZS.filter(d => st[CODE[d[0]]]).map(d => { const o = st[CODE[d[0]]]; return '<tr><td>' + e(d[1]) + '</td><td>' + e(monthName(o.from)) + ' to ' + e(monthName(o.to)) + '</td><td>' + o.rows.toLocaleString() + '</td>' + yrs.map(y => '<td class="num">' + (o.years[y] != null ? o.years[y].toLocaleString() : '—') + '</td>').join('') + '</tr>'; }).join('') +
          '</tbody></table></div><p class="small muted" style="margin:0">Monthly rows in the case_counts table (source: uploaded files). Totals per year are cases, all barangays.</p>' : '<p class="muted" style="margin:0">No data stored yet. Upload a file above.</p>') + '</section>' +
        '<section class="card"><h2>Upload history</h2><div class="table-wrap"><table class="t"><thead><tr><th>Date</th><th>File</th><th>Office</th><th>By</th><th>Rows</th><th>Valid</th><th>Skipped</th><th>Status</th></tr></thead><tbody>' +
        (up.list.map(x => { const s = UP_STATUS[x.status] || [x.status, 'grey']; return '<tr><td>' + e(when(x.created_at)) + '</td><td>' + e(x.original_filename) + '</td><td>' + e(x.source_office) + '</td><td>' + e(byName(x.uploaded_by)) + '</td><td>' + (+x.total_rows || 0).toLocaleString() + '</td><td>' + (+x.valid_rows || 0).toLocaleString() + '</td><td>' + (+x.rows_skipped || 0) + '</td><td>' + A.badge(s[0], s[1]) + (x.rows_replaced ? ' <span class="small muted">' + x.rows_replaced + ' replaced</span>' : '') + '</td></tr>'; }).join('') || '<tr><td colspan="8" class="muted">No uploads yet.</td></tr>') +
        '</tbody></table></div></section>';
    },
    actions: {
      tpl: () => A.downloadText('zoonotic_upload_template.csv', A.ML.templateCSV()),
      smp: () => A.downloadText('CESU_monthly_2023-2026_SAMPLE.csv', A.ML.sampleCSV(false)),
      smperr: () => A.downloadText('CESU_monthly_SAMPLE_with_mistakes.csv', A.ML.sampleCSV(true)),
      office: v => { up.office = v; },
      file: (v, d, el) => {
        const f = el.files && el.files[0]; if (!f) return;
        if (!/\.csv$/i.test(f.name)) { up.cur = { file: f.name, fatal: 'Choose a .csv file. In Excel, use File, Save As, CSV (comma delimited).' }; A.render(); return; }
        const fd = new FormData(); fd.append('file', f); fd.append('source_office', up.office);
        up.cur = { file: f.name, busy: 'Uploading and checking the file on the server…' }; A.render();
        A.api('POST', 'admin/uploads', fd).then(r => { up.cur = { file: f.name, res: toRes(r) }; return A.reload(); }, err => { up.cur = { file: f.name, fatal: err.message }; A.render(); });
      },
      fix: () => {
        const u = up.cur.res.upload;
        A.api('POST', 'admin/uploads/' + u.id + '/apply-suggestions', {}).then(r => { up.cur.res = toRes(r); A.render(); A.toast('Suggested barangay names applied and the file checked again'); }).catch(fail);
      },
      errcsv: () => {
        const u = up.cur.res.upload, rows = [['row', 'column', 'type', 'severity', 'value', 'problem', 'suggestion']];
        const page = n => A.api('GET', 'admin/uploads/' + u.id + '?page=' + n).then(r => {
          (r.issues.data || []).forEach(i => rows.push([i.source_row || 'file', i.column_name, i.issue_type, i.severity, i.raw_value, i.message, i.suggested_value]));
          return r.issues.current_page < r.issues.last_page ? page(n + 1) : null;
        });
        page(1).then(() => A.downloadText('errors_' + u.original_filename.replace(/\.csv$/i, '') + '.csv', A.ML.toCSV(rows))).catch(fail);
      },
      clear: () => { up.cur = null; A.render(); },
      cancel: () => {
        const u = up.cur.res.upload;
        A.api('POST', 'admin/uploads/' + u.id + '/reject', { reason: 'Cancelled after the check' }).then(() => { up.cur = null; A.toast('Upload cancelled. Nothing was stored.'); return A.reload(); }).catch(fail);
      },
      publish: () => {
        const res = up.cur.res, u = res.upload;
        A.confirm({
          title: 'Publish ' + res.valid.toLocaleString() + ' rows?', ok: 'Publish',
          body: 'The rows are stored in the database and used the next time a model is trained.' + (res.errRows ? ' ' + res.errRows + ' rows with errors are skipped.' : '') + ' Rows for a barangay and month already stored are replaced.',
          onOk: () => A.api('POST', 'admin/uploads/' + u.id + '/publish', {}).then(x => {
            up.cur = null;
            A.toast((+x.rows_added || 0) + ' rows added, ' + (+x.rows_replaced || 0) + ' changed. Train a new model to use them.');
            return A.reload();
          }).catch(fail)
        });
      }
    }
  };

  /* =========================================================
     MODEL TRAINING (Admin) on the server (Python XGBoost + SHAP)
     ========================================================= */
  const md = { list: {}, detail: {}, stored: {} };
  const DEF = { nRounds: 100, maxDepth: 3, eta: 0.1, lambda: 1, gamma: 0, minChildWeight: 1, testMonths: 6 };
  const evOf = x => (x.ml_model_evaluations || []).find(v => v.split === 'test') || (x.ml_model_evaluations || [])[0] || {};
  function busyModal(title, steps) {
    A.modal({ state: {}, actions: {}, render: () => '<h2>' + e(title) + '</h2><ol class="xai-steps small">' + steps.map(s => '<li><b>' + e(s[0]) + '</b><span>' + e(s[1]) + '</span></li>').join('') + '</ol><div class="bar"><span class="indet"></span></div><p class="small muted" style="margin:0">This runs on the server and can take up to a minute.</p>' });
  }
  // Wait until the new model is in the list (right away with QUEUE_CONNECTION=sync, later with a queue worker).
  function waitForModel(dz, afterId) {
    const t0 = Date.now();
    const look = () => A.api('GET', 'admin/models?disease=' + CODE[dz]).then(l => {
      const m = (l.data || []).find(x => x.id > afterId);
      if (m) return m;
      if (Date.now() - t0 > 180000) throw new Error('Training has not finished after 3 minutes. If the server uses QUEUE_CONNECTION=database, start the worker with: php artisan queue:work');
      return new Promise(r => setTimeout(r, 3000)).then(look);
    });
    return look();
  }
  function predictNow(dz, modelId) {
    return A.api('POST', 'admin/prediction-runs', { disease: CODE[dz], publish: true })
      .then(() => A.api('GET', 'admin/prediction-runs'))
      .then(l => { const r = (l.data || [])[0]; return r && r.ml_model_id === modelId && r.status === 'completed' ? r : null; });
  }

  A.routes['/cho/model'].live = {
    roles: ['admin'], layout: 'staff', nav: 'model', title: 'Model Training', connected: true,
    load() {
      const dz = (A.ui.mdl || (A.ui.mdl = { dz: 'rabies' })).dz;
      return Promise.all([A.api('GET', 'admin/models?disease=' + CODE[dz]), A.api('GET', 'admin/stored-data')]).then(r => {
        md.list[dz] = r[0].data || []; md.stored = r[1] || {};
        const show = md.list[dz].find(m => m.status === 'candidate') || md.list[dz].find(m => m.status === 'active');
        if (!show) { md.detail[dz] = null; return null; }
        return A.api('GET', 'admin/models/' + show.id).then(d => { md.detail[dz] = toModel(d, dz); });
      });
    },
    render() {
      const U = R(), s = A.ui.mdl, dz = s.dz, list = md.list[dz] || [], show = md.detail[dz];
      const act = list.find(m => m.status === 'active'), cand = list.find(m => m.status === 'candidate');
      const st = md.stored[CODE[dz]], have = st ? st.rows : 0;
      const P = Object.assign({}, DEF, act && show && show.apiId === act.id ? show.params : {}, s.params || {});
      const theta = s.theta != null ? s.theta : (act ? +act.alert_threshold : 0.5);
      const feats = A.ML.FEATURES[dz] || [];
      return A.pageHead('Model Training', 'Train the XGBoost (eXtreme Gradient Boosting) model on the server with the stored CHO / CESU data, check it on months it has never seen, and choose which model the risk map uses.',
        '<a class="btn btn-outline" href="#/cho/data">Data Upload</a><a class="btn btn-ghost" href="#/cho/risk">Risk Map & XAI</a>') +
        A.tabs(U.DZS, dz, 'mdz') +
        '<div class="split"><section class="card"><div class="card-title"><h2>Train a new ' + e(U.DZN[dz]) + ' model</h2>' + (act ? A.badge('Active: ' + act.version, 'green') : A.badge('No active model', 'orange')) + '</div>' +
        (!have ? '<p class="note" style="margin:0">No ' + e(U.DZN[dz]) + ' data is stored yet' + (dz === 'salmo' ? ' (the CESU has no salmonellosis records so far)' : '') + '. Upload it in <a href="#/cho/data">Data Upload</a> first.</p>' :
          '<form data-submit="train" novalidate style="display:flex;flex-direction:column;gap:14px"><div class="form-grid c3">' +
          A.field('nRounds', 'Trees per class (K)', P.nRounds, { type: 'number', attrs: 'min="10" max="400" step="10"' }) +
          A.field('maxDepth', 'Maximum tree depth', P.maxDepth, { type: 'number', attrs: 'min="1" max="6"' }) +
          A.field('eta', 'Learning rate η (eta)', P.eta, { type: 'number', attrs: 'min="0.01" max="1" step="0.01"' }) +
          A.field('lambda', 'L2 penalty λ (lambda)', P.lambda, { type: 'number', attrs: 'min="0" max="20" step="0.5"' }) +
          A.field('gamma', 'Split penalty γ (gamma)', P.gamma, { type: 'number', attrs: 'min="0" max="20" step="0.5"' }) +
          A.field('minChildWeight', 'Minimum child weight', P.minChildWeight, { type: 'number', attrs: 'min="0" max="20" step="0.5"' }) +
          A.field('testMonths', 'Months held out for testing', P.testMonths, { type: 'number', attrs: 'min="3" max="12"' }) +
          A.field('theta', 'Alert threshold θ for P(High)', theta, { type: 'number', attrs: 'min="0.05" max="0.95" step="0.05"' }) + '</div>' +
          (s.err ? '<p class="err-text" role="alert">' + e(s.err) + '</p>' : '') +
          '<div class="actions"><button class="btn btn-primary">Train model</button><span class="small muted">' + have.toLocaleString() + ' stored rows. Training runs on the server (Python) in a few seconds.</span></div></form>') + '</section>' +
        '<section class="card"><h2>What the model learns</h2><p style="margin:0;font-size:14px;line-height:1.6">For each barangay <i>b</i> and month <i>t</i>, the model predicts the class of next month <i>t+1</i> against the barangay\'s own normal level, the mean μ and standard deviation σ of its last 12 months:</p>' +
        '<div class="formula">Low: c<sub>b,t+1</sub> ≤ μ &nbsp;·&nbsp; Moderate: μ &lt; c<sub>b,t+1</sub> ≤ μ + σ &nbsp;·&nbsp; High: c<sub>b,t+1</sub> &gt; μ + σ</div>' +
        '<div class="formula">P(y<sub>b</sub> = c | x<sub>b</sub>) = softmax(Σ<sub>k</sub> f<sub>k,c</sub>(x<sub>b</sub>)) &nbsp;·&nbsp; level = argmax<sub>c</sub> P &nbsp;·&nbsp; alert if P(High) ≥ θ</div>' +
        '<p class="small muted" style="margin:0">Inputs (x<sub>b</sub>):</p><ul class="flist">' + (show ? show.features : feats).map(f => '<li><b>' + e(f.label) + '</b> <span class="muted small">' + e(f.code) + '</span></li>').join('') + '</ul>' +
        '<p class="small muted" style="margin:0">Months are split by time: the model trains on the early months and is tested on the last months, so it is never tested on data it has seen.</p></section></div>' +
        (show ? '<section class="card"><div class="card-title"><div><h2>' + (show.status === 'candidate' ? 'New model ' + e(show.version) + ', not active yet' : 'Active model ' + e(show.version)) + '</h2><span class="small muted">Trained ' + e(show.trainedAt) + ' by ' + e(show.trainedBy) + (show.nTrain != null ? ' · ' + show.nTrain + ' training rows' : '') + ' (' + e(monthName(show.trainFrom)) + ' to ' + e(monthName(show.trainTo)) + ') · ' + show.nTest + ' test rows · ' + show.params.nRounds + ' trees × 3 classes, depth ' + show.params.maxDepth + ', η ' + show.params.eta + '</span></div>' +
          (show.status === 'candidate' ? '<div class="actions"><button class="btn btn-ghost" data-act="discard">Discard</button><button class="btn btn-primary" data-act="activate">Use this model</button></div>'
            : '<div class="actions">' + A.badge('Used by the risk map', 'green') + '<button class="btn btn-ghost btn-sm" data-act="repredict">Predict next month again</button></div>') + '</div>' +
          (show.status === 'candidate' && act ? '<p class="note" style="margin:0">Compare with the active model ' + e(act.version) + ': accuracy ' + U.n3(evOf(act).accuracy) + ', F1 ' + U.n3(evOf(act).f1_score) + ', AUC for High ' + U.n3(evOf(act).roc_auc) + '.</p>' : '') +
          U.evalView(show) +
          '<div><h3 class="sec-title">What the model relies on most (global SHAP importance, High class)</h3>' + U.importanceBars(show) + '</div></section>' : '') +
        '<section class="card"><h2>Model history</h2><div class="table-wrap"><table class="t"><thead><tr><th>Version</th><th>Trained</th><th>By</th><th>Training months</th><th>Accuracy</th><th>F1</th><th>AUC (High)</th><th>Status</th></tr></thead><tbody>' +
        (list.map(m => { const ev = evOf(m); return '<tr><td style="font-weight:500">' + e(m.version) + '</td><td>' + e(when(m.trained_at)) + '</td><td>' + e(m.trained_by_name || '—') + '</td><td>' + e(monthName(ym(m.train_start))) + ' to ' + e(monthName(ym(m.train_end))) + '</td><td>' + U.n3(ev.accuracy) + '</td><td>' + U.n3(ev.f1_score) + '</td><td>' + U.n3(ev.roc_auc) + '</td><td>' + A.badge(m.status === 'active' ? 'Active' : m.status === 'candidate' ? 'New' : 'Archived', m.status === 'active' ? 'green' : m.status === 'candidate' ? 'orange' : 'grey') + '</td></tr>'; }).join('') || '<tr><td colspan="8" class="muted">No models yet.</td></tr>') +
        '</tbody></table></div></section>';
    },
    actions: {
      mdz: d => { A.ui.mdl = { dz: d.t }; A.reload(true); },
      train: v => {
        const s = A.ui.mdl, dz = s.dz, P = { nRounds: +v.nRounds, maxDepth: +v.maxDepth, eta: +v.eta, lambda: +v.lambda, gamma: +v.gamma, minChildWeight: +v.minChildWeight, testMonths: +v.testMonths }, th = +v.theta;
        const bad = [];
        if (!(P.nRounds >= 10 && P.nRounds <= 400)) bad.push('trees 10 to 400');
        if (!(P.maxDepth >= 1 && P.maxDepth <= 6)) bad.push('depth 1 to 6');
        if (!(P.eta > 0 && P.eta <= 1)) bad.push('learning rate above 0, up to 1');
        if (!(P.lambda >= 0 && P.lambda <= 20) || !(P.gamma >= 0 && P.gamma <= 20) || !(P.minChildWeight >= 0 && P.minChildWeight <= 20)) bad.push('λ, γ and minimum child weight 0 to 20');
        if (!(P.testMonths >= 3 && P.testMonths <= 12)) bad.push('3 to 12 test months');
        if (!(th > 0 && th < 1)) bad.push('θ between 0 and 1');
        s.params = P; s.theta = th; s.err = bad.length ? 'Check: ' + bad.join(', ') + '.' : '';
        if (bad.length) { A.render(); return; }
        const list = md.list[dz] || [], last = list.reduce((a, m) => Math.max(a, m.id), 0), old = list.filter(m => m.status === 'candidate');
        busyModal('Training the model on the server', [['Data', 'Reading the stored ' + R().DZN[dz] + ' counts from the database'], ['Features', 'Building the inputs for every barangay and month'], ['XGBoost', P.nRounds + ' boosting rounds × 3 classes (Python xgboost)'], ['SHAP', 'Explaining the test months (TreeSHAP, Python shap)'], ['Test', 'Scoring the last ' + P.testMonths + ' months']]);
        A.api('POST', 'admin/models/train', { disease: CODE[dz], params: { n_estimators: P.nRounds, max_depth: P.maxDepth, learning_rate: P.eta, reg_lambda: P.lambda, gamma: P.gamma, min_child_weight: P.minChildWeight, test_months: P.testMonths, alert_threshold: th } })
          .then(() => waitForModel(dz, last))
          .then(m => Promise.all(old.map(o => A.api('POST', 'admin/models/' + o.id + '/archive', {}))).then(() => m)) // one new model at a time, like before
          .then(m => { A.closeModal(); s.params = null; const ev = evOf(m); A.toast('Model ' + m.version + ' trained: accuracy ' + R().n3(ev.accuracy) + ', F1 ' + R().n3(ev.f1_score) + '. Check the results, then click "Use this model".'); return A.reload(); })
          .catch(err => { A.closeModal(); s.err = err.message; A.render(); });
      },
      activate: () => {
        const dz = A.ui.mdl.dz, cand = (md.list[dz] || []).find(m => m.status === 'candidate'); if (!cand) return;
        busyModal('Switching the risk map to ' + cand.version, [['Activate', cand.version + ' becomes the model for ' + R().DZN[dz] + '; the old one is archived'], ['Predict', 'Next month\'s risk for every barangay, with SHAP reasons'], ['Early warning', 'An alert for every barangay with P(High) ≥ θ']]);
        A.api('POST', 'admin/models/' + cand.id + '/activate', {})
          .then(() => predictNow(dz, cand.id))
          .then(run => {
            A.closeModal(); A.liveMl = null;
            A.toast(run ? cand.version + ' is now used by the risk map. ' + run.alerts_count + ' early warning' + (run.alerts_count === 1 ? '' : 's') + ' raised.' : cand.version + ' is active. The prediction is waiting for the queue worker (php artisan queue:work).');
            return A.reload();
          }).catch(err => { fail(err); A.reload(); });
      },
      repredict: () => {
        const dz = A.ui.mdl.dz, act = (md.list[dz] || []).find(m => m.status === 'active'); if (!act) return;
        busyModal('Predicting next month', [['Data', 'The latest stored counts'], ['Predict', 'Model ' + act.version + ' for every barangay, with SHAP reasons'], ['Early warning', 'An alert for every barangay with P(High) ≥ θ']]);
        predictNow(dz, act.id).then(run => {
          A.closeModal(); A.liveMl = null;
          A.toast(run ? 'Risk map updated for ' + monthName(ym(run.target_start)) + '. ' + run.alerts_count + ' early warning' + (run.alerts_count === 1 ? '' : 's') + '.' : 'The prediction is waiting for the queue worker (php artisan queue:work).');
        }).catch(fail);
      },
      discard: () => {
        const dz = A.ui.mdl.dz, cand = (md.list[dz] || []).find(m => m.status === 'candidate'); if (!cand) return;
        A.api('POST', 'admin/models/' + cand.id + '/archive', {}).then(() => { A.toast(cand.version + ' discarded (archived).'); return A.reload(); }).catch(fail);
      }
    }
  };
})(window.App);
