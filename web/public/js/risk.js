/* =========================================================
   risk.js — v4 main feature: risk prediction, working end to end.
     Data Upload (Admin) -> validation -> stored case counts
     Model Training (Admin) -> XGBoost + SHAP + evaluation -> activate
     Risk Map & XAI (Admin, Co-Admin, Nurse) -> map, SHAP reasons
     Early warning -> alert when P(High) >= theta
   The engine is js/ml.js.
   ========================================================= */
(function (A) {
  'use strict';
  const e = A.esc, ML = A.ML;
  const DZS = [['rabies', 'Rabies (animal bites)'], ['lepto', 'Leptospirosis'], ['salmo', 'Salmonellosis']];
  const DZN = { rabies: 'rabies (animal bites)', lepto: 'leptospirosis', salmo: 'salmonellosis' };
  A.RISK_COLORS = { High: '#C62828', Moderate: '#F08A24', Low: '#F6E08F' };
  const TONE = { High: 'danger', Moderate: 'orange', Low: 'navy' };
  const pct = v => (v * 100).toFixed(0) + '%';
  const n2 = v => v == null ? '—' : (+v).toFixed(2);
  const n3 = v => v == null ? '—' : (+v).toFixed(3);
  const fmtNum = v => Math.abs(v - Math.round(v)) < 1e-6 ? String(Math.round(v)) : (+v).toFixed(2);
  const latestDataMonth = () => ML.ymAdd(A.month(), -1); // data can go up to last month
  function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(16); }

  /* ---------- storage ---------- */
  function mlDb() {
    // Connected to the server: models, predictions and alerts come from the API (js/live.js)
    if (A.live) return A.liveMl || (A.liveMl = { surv: [], uploads: [], models: [], alerts: [], theta: 0.5, method: 'model', seq: 0 });
    const db = A.db;
    if (!db.ml) db.ml = { surv: [], uploads: [], models: [], alerts: [], theta: 0.5, method: 'model', seq: 0 };
    return db.ml;
  }
  A.mlDb = mlDb;
  const nextId = p => p + (++mlDb().seq);
  function activeModel(dz) { return mlDb().models.find(m => m.dz === dz && m.status === 'active'); }
  A.activeModel = activeModel;
  const existingMap = () => { const o = {}; mlDb().surv.forEach(r => { o[r.dz + '|' + r.brgy + '|' + r.ym] = r.c; }); return o; };

  function publishRows(rows, meta) {
    const M = mlDb(), idx = {};
    M.surv.forEach((r, i) => { idx[r.dz + '|' + r.brgy + '|' + r.ym] = i; });
    let added = 0, replaced = 0, same = 0;
    rows.forEach(v => {
      const k = v.dz + '|' + v.brgy + '|' + v.ym, rec = { dz: v.dz, brgy: v.brgy, ym: v.ym, c: v.c, c3: v.c3, up: meta.id };
      if (idx[k] != null) { const o = M.surv[idx[k]]; if (o.c !== rec.c || o.c3 !== rec.c3) replaced++; else same++; M.surv[idx[k]] = rec; } else { idx[k] = M.surv.length; M.surv.push(rec); added++; }
    });
    M.uploads.unshift(Object.assign(meta, { added, replaced, same }));
    return { added, replaced, same };
  }

  function trainAndStore(dz, params, by, activate) {
    const M = mlDb();
    const run = ML.run(M.surv, dz, params, M.theta);
    if (run.error) return run;
    const n = M.models.filter(m => m.dz === dz).length + 1;
    delete run.testRows;
    const model = Object.assign(run, { id: nextId('M'), version: dz + '-v' + n, status: 'candidate', trainedAt: A.today() + ' ' + A.now(), trainedBy: by, rows: M.surv.filter(r => r.dz === dz).length });
    M.models.unshift(model);
    if (activate) activateModel(model, by, true);
    return model;
  }
  function activateModel(model, by, quiet) {
    const M = mlDb();
    M.models.forEach(m => { if (m.dz === model.dz && m.status === 'active') { m.status = 'archived'; delete m.trees; } });
    model.status = 'active'; model.activatedAt = A.today(); model.activatedBy = by;
    // keep only the trees of active and candidate models (localStorage space)
    M.models.forEach(m => { if (m.status === 'archived') { delete m.trees; delete m.testRows; } });
    // keep the last 4 archived models per disease (metrics only)
    const arch = M.models.filter(m => m.dz === model.dz && m.status === 'archived');
    if (arch.length > 4) M.models = M.models.filter(m => arch.indexOf(m) < 4 || m.dz !== model.dz || m.status !== 'archived');
    raiseAlerts(model);
    if (!quiet) A.log('Update', 'Model', 'Activated ' + model.version + ' for ' + DZN[model.dz]);
  }
  // Early warning: one open alert for each barangay with P(High) >= theta in this prediction run
  function raiseAlerts(model) {
    const M = mlDb(), th = M.theta;
    M.alerts = M.alerts.filter(a => !(a.dz === model.dz && a.status === 'Open'));
    model.predictions.forEach(p => {
      if (p.p[2] < th) return;
      M.alerts.unshift({ id: nextId('AL'), dz: model.dz, brgy: p.brgy, modelId: model.id, version: model.version, target: model.target, pHigh: p.p[2], level: p.level, factors: topFactors(model, p, 3).up.map(f => f.label), status: 'Open', at: A.today() });
    });
  }
  function topFactors(model, p, n) {
    const fs = model.features.map((f, i) => ({ label: f.label, key: f.key, v: p.x[i], phi: p.phi[i] })).sort((a, b) => Math.abs(b.phi) - Math.abs(a.phi));
    return { up: fs.filter(f => f.phi > 0.005).slice(0, n || 2), down: fs.filter(f => f.phi < -0.005).slice(0, n || 2), all: fs };
  }
  A.topFactors = topFactors;

  // First run: load the sample dataset (built from the Appendix B city totals) and train the first models.
  A.mlInit = function () {
    const M = mlDb();
    if (M.surv.length) return;
    const text = ML.sampleCSV(false), res = ML.validate(text, {}, { latestYm: latestDataMonth() });
    publishRows(res.valid, { id: nextId('U'), file: 'CESU_monthly_2023-2026_SAMPLE.csv', office: 'CESU', by: 'System (sample data)', at: A.today(), total: res.total, valid: res.valid.length, errors: 0, warnings: 0, status: 'Published', hash: hash(text), summary: res.summary });
    ['rabies', 'lepto'].forEach(dz => trainAndStore(dz, {}, 'System', true));
  };
  const load0 = A.load;
  A.load = function () {
    load0();
    if (!A.live && (!A.db.ml || !A.db.ml.surv.length)) { try { A.mlInit(); A.save(); } catch (x) { if (window.console) console.error(x); } }
  };

  /* ---------- rows for the map, tables and dashboard ---------- */
  A.METHODS = { model: 'Model class (highest probability)', jenks: 'Jenks breaks on P(High)', quantile: 'Quantiles on P(High)' };
  A.riskRows = function (dz, method) {
    const m = activeModel(dz); if (!m) { const r = []; r.breaks = null; return r; }
    method = method || mlDb().method || 'model';
    const th = m.theta != null ? m.theta : mlDb().theta;
    const rows = m.predictions.map(p => ({ brgy: p.brgy, score: p.p[2], p: p.p, level: p.level, alert: p.p[2] >= th, phi: p.phi, base: p.base, margin: p.margin, x: p.x, trend: p.trend, last: p.last, mean: p.mean, sd: p.sd }));
    let br = null;
    if (method !== 'model') { br = A.breaks(rows.map(r => r.score), method); rows.forEach(r => { r.level = r.score >= br[1] ? 'High' : r.score >= br[0] ? 'Moderate' : 'Low'; }); }
    rows.breaks = br; rows.model = m;
    return rows.sort((a, b) => b.score - a.score);
  };
  A.riskFor = (dz, brgy) => A.riskRows(dz).find(r => r.brgy === brgy);

  /* ---------- small charts ---------- */
  function probBar(p) {
    return '<div class="pbar" title="Low ' + pct(p[0]) + ', Moderate ' + pct(p[1]) + ', High ' + pct(p[2]) + '">' + ['Low', 'Moderate', 'High'].map((l, i) => '<i style="width:' + (p[i] * 100).toFixed(1) + '%;background:' + A.RISK_COLORS[l] + '"></i>').join('') + '</div>';
  }
  function rocSvg(pts, auc) {
    const W = 220, P = 28, sc = v => P + v * (W - P - 8), sy = v => W - P - v * (W - P - 8);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + sc(p[0]).toFixed(1) + ' ' + sy(p[1]).toFixed(1)).join(' ');
    return '<svg class="roc" viewBox="0 0 ' + W + ' ' + W + '" role="img" aria-label="ROC curve for the High class, AUC ' + n3(auc) + '">' +
      '<rect x="' + sc(0) + '" y="' + sy(1) + '" width="' + (sc(1) - sc(0)) + '" height="' + (sy(0) - sy(1)) + '" fill="none" stroke="#c9cbe0"/>' +
      '<line x1="' + sc(0) + '" y1="' + sy(0) + '" x2="' + sc(1) + '" y2="' + sy(1) + '" stroke="#b5b8d3" stroke-dasharray="4 4"/>' +
      '<path d="' + d + '" fill="none" stroke="#C62828" stroke-width="2.5"/>' +
      '<text x="' + (W / 2) + '" y="' + (W - 6) + '" text-anchor="middle" font-size="11" fill="#5b5f7a">False positive rate</text>' +
      '<text x="10" y="' + (W / 2) + '" text-anchor="middle" font-size="11" fill="#5b5f7a" transform="rotate(-90 10 ' + (W / 2) + ')">True positive rate</text>' +
      '<text x="' + sc(0.95) + '" y="' + sy(0.06) + '" text-anchor="end" font-size="12" font-weight="700" fill="#C62828">AUC ' + n3(auc) + '</text></svg>';
  }

  /* =========================================================
     DATA UPLOAD (Admin)
     ========================================================= */
  function dataSummary() {
    const M = mlDb(), out = {};
    M.surv.forEach(r => {
      const o = out[r.dz] || (out[r.dz] = { from: r.ym, to: r.ym, rows: 0, years: {} });
      if (r.ym < o.from) o.from = r.ym; if (r.ym > o.to) o.to = r.ym; o.rows++; const y = r.ym.slice(0, 4); o.years[y] = (o.years[y] || 0) + r.c;
    });
    return out;
  }
  A.routes['/cho/data'] = {
    roles: ['admin'], layout: 'staff', nav: 'data', title: 'Data Upload',
    render() {
      const M = mlDb(), s = A.ui.up || (A.ui.up = {}), sum = dataSummary(), res = s.res;
      const errs = res ? res.issues.filter(i => i.sev === 'error') : [], warns = res ? res.issues.filter(i => i.sev === 'warning') : [];
      const errRows = res ? new Set(errs.map(i => i.row)).size : 0, canFix = errs.some(i => i.fix);
      return A.pageHead('Data Upload', 'Upload the monthly case counts per barangay from the CHO (City Health Office) and CESU (City Epidemiology and Surveillance Unit). The system checks the columns, numbers, duplicates and barangay names. Valid rows are stored for training.',
        '<button class="btn btn-ghost" data-act="tpl">Download template</button><button class="btn btn-outline" data-act="smp">Sample data</button><button class="btn btn-outline" data-act="smperr">Sample with mistakes</button>') +
        '<section class="card"><div class="card-title"><h2>1. Upload a file</h2><span class="small muted">CSV (comma-separated). One row per barangay, month and disease.</span></div>' +
        '<div class="form-grid c3">' + A.field('upOffice', 'Source office', s.office || 'CESU', { options: [['CESU', 'CESU'], ['CHO', 'CHO'], ['center', 'Center report']], placeholder: false, attrs: 'data-change="office"' }) +
        '<label class="field full" for="upfile" style="grid-column:span 2"><span>File</span><input class="inp" id="upfile" type="file" accept=".csv,text/csv" data-change="file"><span class="hint">Columns: barangay, year, month, disease, cases, and cat3_cases (Category III, rabies only, optional).</span></label></div>' +
        '<div class="note">Try it: click <b>Sample with mistakes</b>, then upload that file here. The checks find the misspelled barangay, the negative and blank counts, the month 13, the duplicate row and the others.</div></section>' +
        (res ? '<section class="card" aria-live="polite"><div class="card-title"><h2>2. Check results: ' + e(s.file) + '</h2>' +
          (res.fatal ? A.badge('Cannot be read', 'danger') : errs.length ? A.badge(errRows + ' row' + (errRows > 1 ? 's' : '') + ' need correction', 'orange') : A.badge('No errors', 'green')) + '</div>' +
          (res.fatal ? '<p class="err-text" role="alert">' + e(res.fatal) + '</p>' :
            '<div class="metric-grid">' + [['Rows read', res.total], ['Valid rows', res.valid.length], ['Errors', errs.length], ['Warnings', warns.length]].map(x => '<div class="metric"><span>' + x[0] + '</span><b>' + x[1].toLocaleString() + '</b></div>').join('') + '</div>' +
            (Object.keys(res.summary).length ? '<div class="table-wrap"><table class="t"><thead><tr><th>Disease</th><th>From</th><th>To</th><th>Barangay-months</th><th>Total cases</th></tr></thead><tbody>' +
              Object.keys(res.summary).map(dz => { const o = res.summary[dz]; return '<tr><td>' + e(ML.DZ[dz]) + '</td><td>' + e(ML.monthName(o.from)) + '</td><td>' + e(ML.monthName(o.to)) + '</td><td>' + o.rows.toLocaleString() + '</td><td>' + o.cases.toLocaleString() + '</td></tr>'; }).join('') + '</tbody></table></div>' : '') +
            (s.dupFile ? '<p class="note" style="margin:0">This same file was already uploaded on ' + e(A.fmt(s.dupFile.at)) + ' (' + e(s.dupFile.file) + '). Publishing it again changes nothing.</p>' : '') +
            (res.issues.length ? '<div class="table-wrap" style="max-height:360px;overflow:auto"><table class="t issues"><thead><tr><th>Row</th><th>Column</th><th>Problem</th><th>Value</th><th>Type</th></tr></thead><tbody>' +
              res.issues.slice(0, 200).map(i => '<tr class="' + (i.sev === 'error' ? 'err' : 'warn') + '"><td>' + (i.row || 'File') + '</td><td>' + e(i.col) + '</td><td>' + e(i.msg) + '</td><td><code>' + e(i.value) + '</code></td><td>' + A.badge(i.sev === 'error' ? 'Error' : 'Warning', i.sev === 'error' ? 'danger' : 'orange') + ' <span class="small muted">' + e(i.type) + '</span></td></tr>').join('') +
              '</tbody></table></div>' + (res.issues.length > 200 ? '<p class="small muted">Showing the first 200 of ' + res.issues.length + ' problems. Download the error report for all of them.</p>' : '') : '') +
            '<div class="actions">' +
            (canFix ? '<button class="btn btn-outline" data-act="fix">Apply suggested barangay names</button>' : '') +
            (res.issues.length ? '<button class="btn btn-ghost" data-act="errcsv">Download error report</button>' : '') +
            '<button class="btn btn-ghost" data-act="cancel">Cancel</button>' +
            (res.valid.length ? '<button class="btn btn-primary" data-act="publish">Publish ' + res.valid.length.toLocaleString() + ' valid rows' + (errRows ? ' and skip ' + errRows + ' with errors' : '') + '</button>' : '') + '</div>' +
            (errs.length ? '<p class="small muted" style="margin:0">Best practice: correct the rows in the file and upload it again, so the CESU copy and the system match. You can also publish only the valid rows now.</p>' : '')) +
          '</section>' : '') +
        '<section class="card"><div class="card-title"><h2>Stored data used for training</h2><button class="btn btn-ghost" data-act="resetdata">Reset to sample data</button></div>' +
        (Object.keys(sum).length ? '<div class="table-wrap"><table class="t"><thead><tr><th>Disease</th><th>Months</th><th>Rows</th>' + ['2023', '2024', '2025', '2026'].map(y => '<th class="num">' + y + '</th>').join('') + '</tr></thead><tbody>' +
          DZS.filter(d => sum[d[0]]).map(d => { const o = sum[d[0]]; return '<tr><td>' + e(d[1]) + '</td><td>' + e(ML.monthName(o.from)) + ' to ' + e(ML.monthName(o.to)) + '</td><td>' + o.rows.toLocaleString() + '</td>' + ['2023', '2024', '2025', '2026'].map(y => '<td class="num">' + (o.years[y] != null ? o.years[y].toLocaleString() : '—') + '</td>').join('') + '</tr>'; }).join('') +
          '</tbody></table></div><p class="small muted" style="margin:0">The yearly totals of the sample data match the city totals in Appendix B (animal bites 5,405 / 11,010 / 24,608 / 10,195; leptospirosis 0 / 11 / 11 / 7). How they are split by barangay and month is made up. No salmonellosis data has been received yet.</p>' : '<p class="muted">No data stored yet.</p>') + '</section>' +
        '<section class="card"><h2>Upload history</h2><div class="table-wrap"><table class="t"><thead><tr><th>Date</th><th>File</th><th>Office</th><th>By</th><th>Rows</th><th>Valid</th><th>Skipped</th><th>Status</th></tr></thead><tbody>' +
        M.uploads.map(u => '<tr><td>' + e(A.fmt(u.at)) + '</td><td>' + e(u.file) + '</td><td>' + e(u.office) + '</td><td>' + e(u.by) + '</td><td>' + (u.total || 0).toLocaleString() + '</td><td>' + (u.valid || 0).toLocaleString() + '</td><td>' + (u.skipped || 0) + '</td><td>' + A.badge(u.status, u.status === 'Published' ? 'green' : 'orange') + (u.replaced ? ' <span class="small muted">' + u.replaced + ' replaced</span>' : '') + '</td></tr>').join('') +
        '</tbody></table></div></section>';
    },
    actions: {
      tpl: () => A.downloadText('zoonotic_upload_template.csv', ML.templateCSV()),
      smp: () => A.downloadText('CESU_monthly_2023-2026_SAMPLE.csv', ML.sampleCSV(false)),
      smperr: () => A.downloadText('CESU_monthly_SAMPLE_with_mistakes.csv', ML.sampleCSV(true)),
      office: v => { A.ui.up.office = v; },
      file: (v, d, el) => {
        const f = el.files && el.files[0]; if (!f) return;
        if (!/\.csv$/i.test(f.name)) { A.ui.up = { office: A.ui.up.office, file: f.name, res: { fatal: 'Choose a .csv file. In Excel, use File, Save As, CSV (comma delimited).', issues: [], valid: [], summary: {}, total: 0 } }; A.render(); return; }
        const r = new FileReader();
        r.onload = () => {
          const text = String(r.result), h = hash(text);
          A.ui.up = { office: A.ui.up.office || 'CESU', file: f.name, text, fix: false, res: ML.validate(text, existingMap(), { latestYm: latestDataMonth() }), dupFile: mlDb().uploads.find(u => u.hash === h) };
          A.log('Create', 'Data upload', 'Checked ' + f.name); A.render();
        };
        r.readAsText(f);
      },
      fix: () => { const s = A.ui.up; s.fix = true; s.res = ML.validate(s.text, existingMap(), { latestYm: latestDataMonth(), applyFixes: true }); A.render(); A.toast('Suggested barangay names applied'); },
      errcsv: () => { const s = A.ui.up; A.downloadText('errors_' + s.file.replace(/\.csv$/i, '') + '.csv', ML.toCSV([['row', 'column', 'type', 'severity', 'value', 'problem', 'suggestion']].concat(s.res.issues.map(i => [i.row || 'file', i.col, i.type, i.sev, i.value, i.msg, i.fix])))); },
      cancel: () => { A.ui.up = { office: A.ui.up.office }; A.render(); },
      publish: () => {
        const s = A.ui.up, res = s.res, errRows = new Set(res.issues.filter(i => i.sev === 'error').map(i => i.row)).size;
        A.confirm({
          title: 'Publish ' + res.valid.length.toLocaleString() + ' rows?', ok: 'Publish',
          body: 'The rows are stored and used the next time a model is trained.' + (errRows ? ' ' + errRows + ' rows with errors are skipped.' : '') + ' Rows for a barangay and month already stored are replaced.',
          onOk: () => {
            const r = publishRows(res.valid, { id: nextId('U'), file: s.file, office: s.office || 'CESU', by: A.user.name, at: A.today(), total: res.total, valid: res.valid.length, skipped: errRows, errors: res.issues.filter(i => i.sev === 'error').length, warnings: res.issues.filter(i => i.sev === 'warning').length, status: 'Published', hash: hash(s.text), summary: res.summary });
            A.log('Update', 'Data upload', 'Published ' + s.file + ': ' + r.added + ' added, ' + r.replaced + ' replaced');
            A.ui.up = { office: s.office };
            A.toast(r.added + ' rows added, ' + r.replaced + ' changed, ' + r.same + ' already the same. Train a new model to use them.');
          }
        });
      },
      resetdata: () => A.confirm({
        title: 'Reset to the sample data?', danger: true, ok: 'Reset',
        body: 'All uploaded rows, models and alerts are removed, and the sample dataset and first models are loaded again.',
        onOk: () => { A.db.ml = null; A.mlInit(); A.log('Delete', 'Data upload', 'Reset to sample data'); A.toast('Sample data loaded and models trained again'); }
      })
    }
  };
  A.downloadText = function (name, text) {
    const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  };

  /* =========================================================
     MODEL TRAINING (Admin)
     ========================================================= */
  function metricTiles(m) {
    const ev = m.metrics;
    return '<div class="metric-grid c5">' + [['Accuracy', ev.accuracy, 'A16'], ['Precision', ev.precision, 'A17, macro'], ['Recall', ev.recall, 'A17, macro'], ['F1 score', ev.f1, 'A18, macro'], ['ROC-AUC', ev.auc, ev.aucNote || 'A19, one-vs-rest']].map(x => '<div class="metric"><span>' + x[0] + '</span><b>' + n3(x[1]) + '</b><em>' + x[2] + '</em></div>').join('') + '</div>';
  }
  function evalView(m) {
    const ev = m.metrics, cm = ev.confusion, C = ML.CLASSES, mx = Math.max.apply(null, cm.flat().concat([1]));
    const thin = !!m.trainClassCount && m.trainClassCount.some(c => c < 15);
    return metricTiles(m) +
      '<div class="g3 eval">' +
      '<div><h3 class="sec-title">Confusion matrix (test months)</h3><table class="cm"><thead><tr><th></th>' + C.map(c => '<th>Predicted ' + c + '</th>').join('') + '</tr></thead><tbody>' +
      cm.map((r, i) => '<tr><th>Actual ' + C[i] + '</th>' + r.map((v, j) => '<td style="background:rgba(' + (i === j ? '46,125,91' : '198,40,40') + ',' + (v / mx * 0.55).toFixed(2) + ')">' + v + '</td>').join('') + '</tr>').join('') + '</tbody></table>' +
      '<p class="small muted">' + ev.n + ' barangay-months from ' + e(ML.monthName(m.testFrom)) + ' to ' + e(ML.monthName(m.testTo)) + ', never seen in training.</p></div>' +
      '<div><h3 class="sec-title">Per class</h3><div class="table-wrap"><table class="t"><thead><tr><th>Class</th><th>Precision</th><th>Recall</th><th>F1</th><th>AUC</th><th>n</th></tr></thead><tbody>' +
      ev.perClass.map(p => '<tr><td>' + A.badge(p.cls, TONE[p.cls]) + '</td><td>' + n2(p.precision) + '</td><td>' + n2(p.recall) + '</td><td>' + n2(p.f1) + '</td><td>' + n2(p.auc) + '</td><td>' + p.support + '</td></tr>').join('') + '</tbody></table></div>' +
      (m.trainClassCount ? '<p class="small muted">Training rows per class: Low ' + m.trainClassCount[0] + ', Moderate ' + m.trainClassCount[1] + ', High ' + m.trainClassCount[2] + '.</p>' : '') + '</div>' +
      '<div><h3 class="sec-title">ROC curve, High vs the rest</h3>' + (ev.aucHigh != null && ev.roc ? rocSvg(ev.roc, ev.aucHigh) : ev.aucHigh != null ? '<p class="muted small">AUC for High: ' + n3(ev.aucHigh) + '. The curve points were not saved for this model; train it again to see the curve.</p>' : '<p class="muted small">No High month in the test period, so the curve cannot be drawn.</p>') + '</div></div>' +
      (thin ? '<p class="note warnnote" style="margin:0"><b>Too few cases to trust this model.</b> One class has fewer than 15 training examples. ' + (m.dz === 'lepto' ? 'Leptospirosis has only 29 cases from 2023 to September 2026 across 26 barangays, so almost every barangay-month is 0. Say this in the limitations, or predict a coarser unit (whole city, or quarter).' : '') + '</p>' : '') +
      (!ev.sweep ? '' : '<div><h3 class="sec-title">Early warning threshold θ (theta)</h3><p class="small muted" style="margin:0 0 6px">An alert is raised when P(High) ≥ θ. How the test months would have gone at each θ:</p>' +
      '<div class="table-wrap"><table class="t"><thead><tr><th>θ</th><th>Alerts</th><th>Correct alerts</th><th>Precision</th><th>Recall</th><th>F1</th></tr></thead><tbody>' +
      ev.sweep.map(r => '<tr' + (Math.abs(r.theta - mlDb().theta) < 1e-9 ? ' class="sel"' : '') + '><td>' + r.theta.toFixed(1) + '</td><td>' + r.alerts + '</td><td>' + r.tp + '</td><td>' + n2(r.precision) + '</td><td>' + n2(r.recall) + '</td><td>' + n2(r.f1) + '</td></tr>').join('') +
      '</tbody></table></div><p class="small muted" style="margin:4px 0 0">A lower θ catches more High months (recall) but sends more false alarms (precision). Agree on θ with the CHO and CESU. In the thesis, pick it on a validation period, not on these test months.</p></div>');
  }
  A.routes['/cho/model'] = {
    roles: ['admin'], layout: 'staff', nav: 'model', title: 'Model Training',
    render() {
      const M = mlDb(), s = A.ui.mdl || (A.ui.mdl = { dz: 'rabies' }), dz = s.dz;
      const act = activeModel(dz), cand = M.models.find(m => m.dz === dz && m.status === 'candidate'), show = cand || act;
      const P = Object.assign({}, ML.DEFAULT_PARAMS, (act || {}).params || {}, s.params || {});
      const have = M.surv.filter(r => r.dz === dz).length;
      const feats = ML.FEATURES[dz];
      return A.pageHead('Model Training', 'Train the XGBoost (eXtreme Gradient Boosting) model on the stored CHO / CESU data, check it on months it has never seen, and choose which model the risk map uses.',
        '<a class="btn btn-outline" href="#/cho/data">Data Upload</a><a class="btn btn-ghost" href="#/cho/risk">Risk Map & XAI</a>') +
        A.tabs(DZS, dz, 'mdz') +
        '<div class="split"><section class="card"><div class="card-title"><h2>Train a new ' + e(DZN[dz]) + ' model</h2>' + (act ? A.badge('Active: ' + act.version, 'green') : A.badge('No active model', 'orange')) + '</div>' +
        (!have ? '<p class="note" style="margin:0">No ' + e(DZN[dz]) + ' data has been uploaded yet' + (dz === 'salmo' ? ' (the CESU has no salmonellosis records so far)' : '') + '. Upload it in <a href="#/cho/data">Data Upload</a> first.</p>' :
          '<form data-submit="train" novalidate style="display:flex;flex-direction:column;gap:14px"><div class="form-grid c3">' +
          A.field('nRounds', 'Trees per class (K)', P.nRounds, { type: 'number', attrs: 'min="10" max="400" step="10"' }) +
          A.field('maxDepth', 'Maximum tree depth', P.maxDepth, { type: 'number', attrs: 'min="1" max="6"' }) +
          A.field('eta', 'Learning rate η (eta)', P.eta, { type: 'number', attrs: 'min="0.01" max="1" step="0.01"' }) +
          A.field('lambda', 'L2 penalty λ (lambda)', P.lambda, { type: 'number', attrs: 'min="0" max="20" step="0.5"' }) +
          A.field('gamma', 'Split penalty γ (gamma)', P.gamma, { type: 'number', attrs: 'min="0" max="20" step="0.5"' }) +
          A.field('minChildWeight', 'Minimum child weight', P.minChildWeight, { type: 'number', attrs: 'min="0" max="20" step="0.5"' }) +
          A.field('testMonths', 'Months held out for testing', P.testMonths, { type: 'number', attrs: 'min="3" max="12"' }) +
          A.field('theta', 'Alert threshold θ for P(High)', M.theta, { type: 'number', attrs: 'min="0.05" max="0.95" step="0.05"' }) + '</div>' +
          (s.err ? '<p class="err-text" role="alert">' + e(s.err) + '</p>' : '') +
          '<div class="actions"><button class="btn btn-primary">Train model</button><span class="small muted">' + have.toLocaleString() + ' stored rows. Training runs in this browser in about a second.</span></div></form>') + '</section>' +
        '<section class="card"><h2>What the model learns</h2><p style="margin:0;font-size:14px;line-height:1.6">For each barangay <i>b</i> and month <i>t</i>, the model predicts the class of next month <i>t+1</i> against the barangay\'s own normal level, the mean μ and standard deviation σ of its last 12 months:</p>' +
        '<div class="formula">Low: c<sub>b,t+1</sub> ≤ μ &nbsp;·&nbsp; Moderate: μ &lt; c<sub>b,t+1</sub> ≤ μ + σ &nbsp;·&nbsp; High: c<sub>b,t+1</sub> &gt; μ + σ</div>' +
        '<div class="formula">P(y<sub>b</sub> = c | x<sub>b</sub>) = softmax(Σ<sub>k</sub> f<sub>k,c</sub>(x<sub>b</sub>)) &nbsp;·&nbsp; level = argmax<sub>c</sub> P &nbsp;·&nbsp; alert if P(High) ≥ θ</div>' +
        '<p class="small muted" style="margin:0">Inputs (x<sub>b</sub>):</p><ul class="flist">' + feats.map(f => '<li><b>' + e(f.label) + '</b> <span class="muted small">' + e(f.code) + '</span></li>').join('') + '</ul>' +
        '<p class="small muted" style="margin:0">Months are split by time: the model trains on the early months and is tested on the last months, so it is never tested on data it has seen.</p></section></div>' +
        (show ? '<section class="card"><div class="card-title"><div><h2>' + (cand ? 'New model ' + e(cand.version) + ', not active yet' : 'Active model ' + e(act.version)) + '</h2><span class="small muted">Trained ' + e(show.trainedAt) + ' by ' + e(show.trainedBy) + ' in ' + show.trainMs + ' ms · ' + show.nTrain + ' training rows (' + e(ML.monthName(show.trainFrom)) + ' to ' + e(ML.monthName(show.trainTo)) + ') · ' + show.nTest + ' test rows · ' + show.params.nRounds + ' trees × 3 classes, depth ' + show.params.maxDepth + ', η ' + show.params.eta + '</span></div>' +
          (cand ? '<div class="actions"><button class="btn btn-ghost" data-act="discard">Discard</button><button class="btn btn-primary" data-act="activate">Use this model</button></div>' : A.badge('Used by the risk map', 'green')) + '</div>' +
          (cand && act ? '<p class="note" style="margin:0">Compare with the active model ' + e(act.version) + ': accuracy ' + n3(act.metrics.accuracy) + ', F1 ' + n3(act.metrics.f1) + ', ROC-AUC ' + n3(act.metrics.auc) + '.</p>' : '') +
          evalView(show) +
          '<div><h3 class="sec-title">What the model relies on most (global SHAP importance, High class)</h3>' + importanceBars(show) + '</div></section>' : '') +
        '<section class="card"><h2>Model history</h2><div class="table-wrap"><table class="t"><thead><tr><th>Version</th><th>Trained</th><th>By</th><th>Data</th><th>Accuracy</th><th>F1</th><th>ROC-AUC</th><th>Status</th></tr></thead><tbody>' +
        (M.models.filter(m => m.dz === dz).map(m => '<tr><td style="font-weight:500">' + e(m.version) + '</td><td>' + e(m.trainedAt) + '</td><td>' + e(m.trainedBy) + '</td><td>' + e(ML.monthName(m.dataFrom)) + ' to ' + e(ML.monthName(m.dataTo)) + '</td><td>' + n3(m.metrics.accuracy) + '</td><td>' + n3(m.metrics.f1) + '</td><td>' + n3(m.metrics.auc) + '</td><td>' + A.badge(m.status === 'active' ? 'Active' : m.status === 'candidate' ? 'New' : 'Archived', m.status === 'active' ? 'green' : m.status === 'candidate' ? 'orange' : 'grey') + '</td></tr>').join('') || '<tr><td colspan="8" class="muted">No models yet.</td></tr>') +
        '</tbody></table></div></section>';
    },
    actions: {
      mdz: d => { A.ui.mdl = { dz: d.t }; A.render(); },
      train: v => {
        const s = A.ui.mdl, P = { nRounds: +v.nRounds, maxDepth: +v.maxDepth, eta: +v.eta, lambda: +v.lambda, gamma: +v.gamma, minChildWeight: +v.minChildWeight, testMonths: +v.testMonths }, th = +v.theta;
        const bad = [];
        if (!(P.nRounds >= 10 && P.nRounds <= 400)) bad.push('trees 10 to 400');
        if (!(P.maxDepth >= 1 && P.maxDepth <= 6)) bad.push('depth 1 to 6');
        if (!(P.eta > 0 && P.eta <= 1)) bad.push('learning rate above 0, up to 1');
        if (!(P.lambda >= 0) || !(P.gamma >= 0) || !(P.minChildWeight >= 0)) bad.push('λ, γ and minimum child weight 0 or more');
        if (!(P.testMonths >= 3 && P.testMonths <= 12)) bad.push('3 to 12 test months');
        if (!(th > 0 && th < 1)) bad.push('θ between 0 and 1');
        s.params = P; s.err = bad.length ? 'Check: ' + bad.join(', ') + '.' : '';
        if (bad.length) { A.render(); return; }
        mlDb().theta = th;
        M_train(s.dz, P);
      },
      activate: () => {
        const cand = mlDb().models.find(m => m.dz === A.ui.mdl.dz && m.status === 'candidate');
        activateModel(cand, A.user.name); A.save(); A.render();
        const n = cand.predictions.filter(p => p.p[2] >= mlDb().theta).length;
        A.toast(cand.version + ' is now used by the risk map. ' + n + ' early warning' + (n === 1 ? '' : 's') + ' raised.');
      },
      discard: () => { const M = mlDb(); M.models = M.models.filter(m => !(m.dz === A.ui.mdl.dz && m.status === 'candidate')); A.save(); A.render(); }
    }
  };
  function M_train(dz, P) {
    A.modal({ state: {}, render: () => '<h2>Training the model</h2><ol class="xai-steps small"><li><b>Data</b><span>Reading the stored ' + e(DZN[dz]) + ' counts</span></li><li><b>Features</b><span>Building the inputs for every barangay and month</span></li><li><b>XGBoost</b><span>' + P.nRounds + ' boosting rounds × 3 classes</span></li><li><b>SHAP</b><span>Explaining each prediction (TreeSHAP)</span></li><li><b>Test</b><span>Scoring the last ' + P.testMonths + ' months</span></li></ol><div class="bar"><span class="indet"></span></div>', actions: {} });
    setTimeout(() => {
      const M = mlDb();
      M.models = M.models.filter(m => !(m.dz === dz && m.status === 'candidate'));
      const r = trainAndStore(dz, P, A.user.name, false);
      A.closeModal();
      if (r.error) { A.ui.mdl.err = r.error; A.render(); return; }
      A.log('Create', 'Model', 'Trained ' + r.version + ': accuracy ' + n3(r.metrics.accuracy) + ', F1 ' + n3(r.metrics.f1) + ', AUC ' + n3(r.metrics.auc));
      A.save(); A.render(); A.toast(r.version + ' trained in ' + r.trainMs + ' ms. Check the results, then click "Use this model".');
    }, 60);
  }
  function importanceBars(m) {
    const imp = m.features.map((f, i) => [f.label, m.importance[i]]).sort((a, b) => b[1] - a[1]), mx = imp[0][1] || 1;
    return imp.map(x => '<div class="ibar"><span class="small">' + e(x[0]) + '</span><div class="bar"><span style="width:' + Math.round(x[1] / mx * 100) + '%"></span></div><span class="small" style="text-align:right">' + n3(x[1]) + '</span></div>').join('') +
      '<p class="small muted" style="margin:4px 0 0">I<sub>j</sub> = (1/N) Σ |φ<sub>j</sub>|: the average size of each feature\'s SHAP value for the High class over the ' + m.nTest + ' test rows (formula A15).</p>';
  }

  /* =========================================================
     RISK MAP & XAI (all staff)
     ========================================================= */
  A.riskView = function (opts) {
    const s = A.ui.risk || (A.ui.risk = { dz: 'rabies', sel: null, method: '' });
    const M = mlDb(), admin = A.user.role === 'admin', method = s.method || M.method || 'model';
    const rows = A.riskRows(s.dz, method), m = rows.model;
    const head = A.tabs(DZS, s.dz, 'rdz');
    if (!m) return head + '<section class="card"><h2>No ' + e(DZN[s.dz]) + ' model yet</h2><p class="muted" style="margin:0">' + (s.dz === 'salmo' ? 'The CESU has no salmonellosis records so far, so there is nothing to train on. ' : '') + (admin ? 'Upload the data in <a href="#/cho/data">Data Upload</a>, then train a model in <a href="#/cho/model">Model Training</a>.' : 'The CHO / CESU has not trained one yet.') + '</p></section>';
    const sel = rows.find(r => r.brgy === s.sel) || rows[0], feats = m.features;
    const cnt = l => rows.filter(r => r.level === l).length;
    const legend = ['High', 'Moderate', 'Low'].map(l => '<span class="lg"><i style="background:' + A.RISK_COLORS[l] + '"></i>' + l + ' · ' + cnt(l) + '</span>').join('');
    const tf = topFactors(m, sel, 2);
    const alerts = rows.filter(r => r.alert);
    const sentKey = 'bhw-' + s.dz + '-' + sel.brgy + '-' + m.target;
    const say = f => f.label.toLowerCase() + ' (' + fmtNum(f.v) + ')';
    return head +
      '<section class="card" aria-label="Risk map"><div class="card-title" style="flex-wrap:wrap;gap:10px"><div><h2>Predicted risk for ' + e(ML.monthName(m.target)) + ', ' + e(DZN[s.dz]) + '</h2><span class="small muted">The month after the latest data (' + e(ML.monthName(m.dataTo)) + '). Model ' + e(m.version) + ', trained ' + e(m.trainedAt) + '. Click a barangay for the reasons.</span></div>' +
      '<label class="field" for="rmeth" style="min-width:230px"><span>How the levels are set</span><select class="inp" id="rmeth" data-change="rmeth">' + Object.keys(A.METHODS).map(k => '<option value="' + k + '"' + (k === method ? ' selected' : '') + '>' + e(A.METHODS[k]) + (k === 'model' ? ' (official)' : '') + '</option>').join('') + '</select></label></div>' +
      '<div class="legend">' + legend + '<span class="small muted">' + (method === 'model' ? 'Each barangay gets the class with the highest probability.' : 'Breaks on P(High): ' + rows.breaks[0].toFixed(2) + ' and ' + rows.breaks[1].toFixed(2) + '. For comparison only.') + ' Alert when P(High) ≥ ' + M.theta.toFixed(2) + '.</span></div>' +
      '<div data-mount="riskmap"></div>' + (m.trainClassCount && m.trainClassCount.some(c => c < 15) ? '<p class="note warnnote" style="margin:0"><b>Not reliable yet.</b> This model saw only ' + m.trainClassCount[2] + ' High and ' + m.trainClassCount[1] + ' Moderate barangay-months in training' + (s.dz === 'lepto' ? ' (29 leptospirosis cases from 2023 to September 2026)' : '') + ', so it predicts Low almost everywhere. Use the case counts, not this map, until there is more data.</p>' : '') + '</section>' +
      '<section class="card" aria-label="Early warnings"><div class="card-title"><h2>Early warnings for ' + e(ML.monthName(m.target)) + '</h2>' + A.badge(alerts.length + ' barangay' + (alerts.length === 1 ? '' : 's') + ' at P(High) ≥ ' + M.theta.toFixed(2), alerts.length ? 'danger' : 'green') + '</div>' +
      (alerts.length ? '<div class="alerts">' + alerts.map(r => {
        const al = M.alerts.find(a => a.dz === s.dz && a.brgy === r.brgy && a.modelId === m.id), f = topFactors(m, r, 2).up;
        return '<div class="alert-row"><div><b>' + e(r.brgy) + '</b> <span class="small muted">P(High) ' + pct(r.score) + '</span><br><span class="small">' + (f.length ? 'Main reasons: ' + e(f.map(say).join(', ')) + '.' : 'No single strong reason.') + '</span></div>' +
          '<div class="actions">' + (al && al.status === 'Sent' ? A.badge('Sent ' + A.fmt(al.sentAt), 'green') : al && al.status === 'Dismissed' ? A.badge('Dismissed', 'grey') : admin ? '<button class="btn btn-ghost btn-sm" data-act="aldismiss" data-b="' + e(r.brgy) + '">Dismiss</button><button class="btn btn-primary btn-sm" data-act="alsend" data-b="' + e(r.brgy) + '">Send to health workers</button>' : A.badge('Open', 'orange')) +
          '<button class="btn btn-ghost btn-sm" data-act="rsel" data-b="' + e(r.brgy) + '">Why?</button></div></div>';
      }).join('') + '</div>' : '<p class="muted" style="margin:0">No barangay reaches the threshold this month.</p>') + '</section>' +
      '<div class="split"><section class="card" aria-label="Barangay risk"><div class="card-title"><h2>All barangays</h2><span class="small muted">' + rows.length + ' barangays</span></div>' +
      '<div class="table-wrap"><table class="t"><thead><tr><th>Barangay</th><th>Low · Moderate · High</th><th class="num">P(High)</th><th>Level</th></tr></thead><tbody>' +
      rows.map(r => '<tr class="' + (r.brgy === sel.brgy ? 'sel' : '') + '"><td><button class="linkbtn" data-act="rsel" data-b="' + e(r.brgy) + '">' + e(r.brgy) + '</button>' + (r.alert ? ' <span class="alert-dot" title="Early warning">!</span>' : '') + '</td><td style="min-width:140px">' + probBar(r.p) + '</td><td class="num">' + r.score.toFixed(2) + '</td><td>' + A.badge(r.level, TONE[r.level]) + '</td></tr>').join('') +
      '</tbody></table></div></section>' +
      '<section class="card" aria-label="Why this risk"><div class="card-title" style="align-items:flex-start"><div><h2 style="font-size:20px;color:var(--navy)">' + e(sel.brgy) + '</h2><p class="muted" style="margin:4px 0 0;font-size:13px">' + e(ML.monthName(m.target)) + ' · Low ' + pct(sel.p[0]) + ', Moderate ' + pct(sel.p[1]) + ', High ' + pct(sel.p[2]) + '</p></div>' + A.badge(sel.level + ' risk', TONE[sel.level], true) + '</div>' +
      probBar(sel.p) +
      '<p style="margin:0;font-size:14px;line-height:1.5">' + (tf.up.length ? 'The chance of a High month is pushed up mostly by ' + e(tf.up.map(say).join(' and ')) + '.' : 'No input pushes the chance of a High month up much.') + (tf.down.length ? ' ' + e(say(tf.down[0]).charAt(0).toUpperCase() + say(tf.down[0]).slice(1)) + ' brings it down.' : '') + '</p>' +
      '<p class="small muted" style="margin:0">Last month: ' + fmtNum(sel.last) + ' cases. Normal level (12-month average): ' + (+sel.mean).toFixed(1) + (sel.sd != null ? ', so High means more than ' + (sel.mean + sel.sd).toFixed(0) + ' cases next month.' : '. High means more than this average plus one standard deviation of the last 12 months.') + '</p>' +
      '<div style="display:flex;flex-direction:column;gap:8px"><span class="small muted">What drives P(High) for ' + e(sel.brgy) + ' (SHAP values, log-odds)</span>' +
      shapBars(feats, sel) + '<span class="small muted">Red pushes the risk up. Green brings it down.</span></div>' +
      '<div class="actions mt-auto">' + ((A.db.flags || {})[sentKey] ? A.badge('Barangay health workers alerted', 'green') : '<button class="btn btn-primary" data-act="bhw">Alert barangay health workers</button>') + (opts && opts.extra ? opts.extra : '') + '</div></section></div>' +
      A.xaiView(s.dz, sel, rows, feats);
  };
  function shapBars(feats, r) {
    const max = Math.max.apply(null, r.phi.map(Math.abs).concat([0.05]));
    return feats.map((f, i) => {
      const v = r.phi[i], w = Math.min(100, Math.abs(v) / max * 100);
      return '<div class="shaprow"><span class="small">' + e(f.label) + ' <b>' + e(fmtNum(r.x[i])) + '</b></span><div class="shap"><div class="neg">' + (v < 0 ? '<i style="width:' + w + '%;background:#2E7D5B;border-radius:6px 0 0 6px"></i>' : '') + '</div><div class="pos">' + (v > 0 ? '<i style="width:' + w + '%;background:var(--danger);border-radius:0 6px 6px 0"></i>' : '') + '</div></div><span class="small" style="text-align:right">' + (v > 0 ? '+' : '') + v.toFixed(3) + '</span></div>';
    }).join('');
  }

  /* How XGBoost and SHAP are applied, with the real numbers of the selected barangay. */
  A.xaiView = function (dz, sel, rows, feats) {
    const m = rows.model;
    const steps = [['Data', 'Monthly case counts per barangay uploaded by the CHO / CESU (' + ML.monthName(m.dataFrom) + ' to ' + ML.monthName(m.dataTo) + ').'], ['Features', feats.map(f => f.label).join(', ') + '.'], ['XGBoost', m.params.nRounds + ' rounds × 3 classes = ' + (m.params.nRounds * 3) + ' small trees. Each new tree corrects the errors of the ones before it.'], ['Probability', 'Softmax turns the three tree totals into P(Low), P(Moderate) and P(High), which add up to 1.'], ['Risk level', 'The class with the highest probability is the level on the map.'], ['SHAP explanation', 'TreeSHAP splits P(High) into how much each input pushed it up or down.'], ['Early warning', 'If P(High) ≥ θ (' + mlDb().theta.toFixed(2) + '), an alert lists the top reasons so staff know where to act.']];
    // waterfall in log-odds for the High class
    let cur = sel.base; const items = feats.map((f, i) => [f.label, sel.phi[i]]).sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]));
    const marks = [sel.base]; items.forEach(x => { cur += x[1]; marks.push(cur); });
    const lo = Math.min.apply(null, marks) - 0.05, hi = Math.max.apply(null, marks) + 0.05, W = v => (v - lo) / (hi - lo) * 100;
    cur = sel.base;
    const wf = items.map(x => { const from = cur, to = cur + x[1]; cur = to; const a = Math.min(from, to), b = Math.max(from, to); return '<div class="wf-row"><span class="small">' + e(x[0]) + '</span><div class="wf-track"><i style="left:' + W(a) + '%;width:' + Math.max(0.6, W(b) - W(a)) + '%;background:' + (x[1] >= 0 ? 'var(--danger)' : '#2E7D5B') + '"></i></div><span class="small" style="text-align:right">' + (x[1] >= 0 ? '+' : '') + x[1].toFixed(3) + '</span></div>'; }).join('');
    const sum = sel.phi.reduce((a, b) => a + b, 0), err = Math.abs(sel.base + sum - sel.margin);
    return '<section class="card" aria-label="How XGBoost and XAI are applied"><div class="card-title"><h2>How XGBoost and XAI are applied</h2><span class="small muted">' + e(DZN[dz]) + ', model ' + e(m.version) + '</span></div>' +
      '<ol class="xai-steps">' + steps.map(x => '<li><b>' + e(x[0]) + '</b><span>' + e(x[1]) + '</span></li>').join('') + '</ol>' +
      '<div class="split"><div style="display:flex;flex-direction:column;gap:8px"><h3 class="sec-title" style="margin:0">SHAP waterfall for ' + e(sel.brgy) + ' (High class)</h3>' +
      '<div class="wf-row"><span class="small"><b>Base value φ<sub>0</sub> (average)</b></span><div class="wf-track"><i style="left:0;width:' + W(sel.base) + '%;background:#8C93E6"></i></div><span class="small" style="text-align:right">' + sel.base.toFixed(3) + '</span></div>' + wf +
      '<div class="wf-row"><span class="small"><b>Model output for High</b></span><div class="wf-track"><i style="left:0;width:' + W(sel.margin) + '%;background:' + A.RISK_COLORS.High + '"></i></div><span class="small" style="text-align:right"><b>' + sel.margin.toFixed(3) + '</b></span></div>' +
      (A.live ? '<p class="small muted" style="margin:0">Formula A14: φ<sub>0</sub> + Σφ<sub>j</sub> = ' + sel.base.toFixed(4) + ' + (' + sum.toFixed(4) + ') = ' + (sel.base + sum).toFixed(4) + ', the model output for High. Units are log-odds: softmax over the three classes turns them into P(High) = ' + pct(sel.score) + '.</p></div>'
        : '<p class="small muted" style="margin:0">Check (formula A14): φ<sub>0</sub> + Σφ<sub>j</sub> = ' + sel.base.toFixed(4) + ' + (' + sum.toFixed(4) + ') = ' + (sel.base + sum).toFixed(4) + ', and the model output is ' + sel.margin.toFixed(4) + ' (difference ' + err.toExponential(1) + '). Units are log-odds: softmax over the three classes turns them into P(High) = ' + pct(sel.score) + '.</p></div>') +
      '<div style="display:flex;flex-direction:column;gap:8px"><h3 class="sec-title" style="margin:0">What the model relies on most (all barangays)</h3>' + importanceBars(m) + '</div></div>' +
      (A.live ? '<p class="note" style="margin:0">This model was trained on the server with the Python xgboost and shap packages, on the case counts stored in the database. The probabilities and SHAP values shown here are the ones saved in the predictions and shap_local_values tables. Decision support only, not a diagnosis.</p></section>'
        : '<p class="note" style="margin:0">This is a real XGBoost model trained in the browser on the stored data, with exact TreeSHAP values. It gives the same probabilities and SHAP values as the Python xgboost and shap packages with the same settings (checked to 7 decimal places with ml/train_xgboost_v4.py on the sample file). The data itself is the sample dataset until the real CESU file is uploaded.</p></section>');
  };

  function sendAlert(dz, brgy, m) {
    const M = mlDb(), r = A.riskRows(dz).find(x => x.brgy === brgy);
    const tips = { rabies: 'Avoid stray dogs and keep pets vaccinated. Wash any bite with soap and water for 15 minutes and go to an animal bite center.', lepto: 'Avoid wading in flood water and wear boots. See a doctor for fever after a flood.', salmo: 'Drink safe or boiled water and wash hands before eating.' };
    const f = topFactors(m, r, 2).up.map(x => x.label.toLowerCase());
    A.db.notifications.unshift({ id: 'N' + Date.now() + brgy.length, username: '*', brgy, type: 'risk', title: 'High ' + DZN[dz] + ' risk in ' + brgy + ' for ' + ML.monthName(m.target), body: (f.length ? 'Main reasons: ' + f.join(', ') + '. ' : '') + tips[dz], date: A.today(), time: A.now(), read: false });
    let al = M.alerts.find(a => a.dz === dz && a.brgy === brgy && a.modelId === m.id);
    if (!al) { al = { id: nextId('AL'), dz, brgy, modelId: m.id, version: m.version, target: m.target, pHigh: r.score, factors: f, at: A.today() }; M.alerts.unshift(al); }
    al.status = 'Sent'; al.sentAt = A.today(); al.sentBy = A.user.name;
    (A.db.flags || (A.db.flags = {}))['bhw-' + dz + '-' + brgy + '-' + m.target] = true;
    A.log('Create', 'Risk alert', DZN[dz] + ' alert to ' + brgy + ' (P(High) ' + pct(r.score) + ')');
  }
  A.riskActs = {
    rdz: d => { A.ui.risk.dz = d.t; A.ui.risk.sel = null; A.render(); },
    rmeth: v => { A.ui.risk.method = v; A.render(); },
    rsel: d => { A.ui.risk.sel = d.b; A.render(); const c = document.querySelector('[aria-label="Why this risk"]'); if (c && c.scrollIntoView) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); },
    bhw: () => {
      const s = A.ui.risk, rows = A.riskRows(s.dz), r = rows.find(x => x.brgy === s.sel) || rows[0];
      A.confirm({ title: 'Alert health workers in ' + r.brgy + '?', body: 'Barangay health workers get an SMS (Short Message Service) about the ' + r.level.toLowerCase() + ' ' + DZN[s.dz] + ' risk in ' + r.brgy + ', with the main reasons.', ok: 'Send alert', onOk: () => { sendAlert(s.dz, r.brgy, rows.model); A.toast('Alert sent to ' + r.brgy); } });
    },
    alsend: d => { const s = A.ui.risk, m = activeModel(s.dz); A.confirm({ title: 'Send the early warning for ' + d.b + '?', body: 'Barangay health workers in ' + d.b + ' get an SMS with the predicted risk and the main reasons.', ok: 'Send', onOk: () => { sendAlert(s.dz, d.b, m); A.toast('Early warning sent to ' + d.b); } }); },
    aldismiss: d => { const s = A.ui.risk, m = activeModel(s.dz), al = mlDb().alerts.find(a => a.dz === s.dz && a.brgy === d.b && a.modelId === m.id); if (al) { al.status = 'Dismissed'; al.dismissedBy = A.user.name; } A.log('Update', 'Risk alert', 'Dismissed ' + DZN[s.dz] + ' alert for ' + d.b); A.save(); A.render(); }
  };
  A.riskUi = { evalView, importanceBars, metricTiles, probBar, DZS, DZN, TONE, n3, pct, hash };
  A.routes['/s/risk'] = {
    roles: ['coadmin', 'nurse'], layout: 'staff', nav: 'risk', title: 'Risk map',
    render() { return A.pageHead('Risk map', 'Barangay risk for next month from the XGBoost model, with the reasons behind each score (SHAP).') + A.riskView(); },
    actions: A.riskActs
  };
  A.routes['/cho/risk'] = {
    roles: ['admin'], layout: 'staff', nav: 'risk', title: 'Risk Map & XAI',
    render() {
      return A.pageHead('Risk Map & XAI', 'Barangay risk for next month from the active XGBoost model, explained with SHAP (SHapley Additive exPlanations). Early warnings go to barangay health workers.', '<a class="btn btn-outline" href="#/cho/model">Model Training</a><a class="btn btn-ghost" href="#/cho/data">Data Upload</a>') +
        A.riskView();
    },
    actions: A.riskActs
  };
})(window.App);
