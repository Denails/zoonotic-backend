/* =========================================================
   core.js — helpers, router, layout, modals, toasts, login
   Pages register in App.routes and declare:
     render()  -> HTML string
     actions   -> { name(dataset, element, event, formValues) }
   Buttons use data-act="name", forms use data-submit="name",
   inputs use data-change="name" (on change) or data-input="name" (as you type).
   ========================================================= */
(function (A) {
  'use strict';
  A.routes = {};
  A.ui = {};          // per-page UI state, kept while the session lasts
  A.page = null;
  A.modalState = null;

  /* ---------- tiny helpers ---------- */
  var ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  A.esc = function (s) { return s === undefined || s === null ? '' : String(s).replace(/[&<>"']/g, function (c) { return ESC[c]; }); };
  var e = A.esc;
  A.$ = function (sel, root) { return (root || document).querySelector(sel); };
  A.badge = function (text, tone, big) { return '<span class="b b-' + (tone || 'grey') + (big ? ' b-lg' : '') + '">' + e(text) + '</span>'; };
  A.tone = {
    Verified: 'green', Submitted: 'orange', Draft: 'grey', Returned: 'danger', Given: 'green', Due: 'navy', Missed: 'danger',
    Active: 'green', Deactivated: 'grey', 'Invite sent': 'navy', 'Link sent': 'navy', Locked: 'orange', 'App account': 'navy', 'Web account': 'navy', 'No account': 'orange',
    Pending: 'orange', Approved: 'green', Declined: 'grey', Cancelled: 'grey', 'Waiting for you': 'accent',
    Positive: 'danger', Negative: 'green', 'Not done': 'grey', 'Under treatment': 'navy', Referred: 'danger', Recovered: 'green', Died: 'dark', 'Lost to follow-up': 'grey',
    High: 'danger', Mid: 'orange', Moderate: 'orange', Mild: 'green', Severe: 'danger', Accredited: 'green', 'Pending accreditation': 'orange', 'Accreditation expired': 'danger', Upcoming: 'navy', Done: 'green', Today: 'accent', Low: 'navy', Confirmed: 'danger', Probable: 'orange', Suspect: 'navy', New: 'accent', Admitted: 'green'
  };
  A.sbadge = function (t, big) { return A.badge(t, A.tone[t] || 'grey', big); };
  A.icon = function (d, size) { return '<svg width="' + (size || 20) + '" height="' + (size || 20) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"></path></svg>'; };
  A.ICONS = {
    dashboard: 'M3 3h7v9H3zM14 3h7v5h-7zM14 12h7v9h-7zM3 16h7v5H3z', centers: 'M3 21h18M5 21V7l7-4 7 4v14M9 9h1M14 9h1M9 13h1M14 13h1M10 21v-4h4v4',
    accounts: 'M9 4a4 4 0 1 1 0 8a4 4 0 1 1 0-8zM2 21c1-4 4-6 7-6s6 2 7 6M17 11h6M20 8v6', cases: 'M7 3h10a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM9 12l2 2 4-4',
    transfers: 'M4 8h14l-4-4M20 16H6l4 4', risk: 'M3 20h18M6 16l4-5 3 3 5-7', advisories: 'M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2zM4 21V5M8 7h6M8 11h6M18 19v2', data: 'M12 3v12M7 8l5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4', model: 'M5 6a2 2 0 1 1 0.01 0M12 18a2 2 0 1 1 0.01 0M19 6a2 2 0 1 1 0.01 0M12 11a2 2 0 1 1 0.01 0M6 7l5 3M18 7l-5 3M12 13v3', reports: 'M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9zM14 3v6h6M8 17v-3M12 17v-6M16 17v-2',
    lookups: 'M4 6h16M4 12h16M4 18h10', diseases: 'M9 3h6v4l4 7a4 4 0 0 1-3.5 6h-7A4 4 0 0 1 5 14l4-7zM8 14h8', audit: 'M12 3a9 9 0 1 1 0 18a9 9 0 1 1 0-18zM12 7v5l3 3', settings: 'M12 9a3 3 0 1 1 0 6a3 3 0 1 1 0-6zM19 12l2-1-1-3-2 .5-1.5-1.5.5-2-3-1-1 2h-2l-1-2-3 1 .5 2L6 7.5 4 7 3 10l2 1v2l-2 1 1 3 2-.5 1.5 1.5-.5 2 3 1 1-2h2l1 2 3-1-.5-2 1.5-1.5 2 .5 1-3-2-1z',
    patients: 'M9 4a4 4 0 1 1 0 8a4 4 0 1 1 0-8zM2 21c1-4 4-6 7-6s6 2 7 6M16 4a4 4 0 0 1 0 8M22 21c-.6-2.5-2-4.3-4-5.2', newcase: 'M12 5v14M5 12h14',
    vaccinations: 'M18 2l4 4M17 7l3-3M19 9L9 19l-4 1 1-4L16 6zM12 8l4 4', lepto: 'M12 3c3 4.5 6 8 6 11a6 6 0 0 1-12 0c0-3 3-6.5 6-11z', salmo: 'M9 3h6M10 3v5l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3M7.5 14h9',
    logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9', menu: 'M3 6h18M3 12h18M3 18h18', back: 'M15 18l-6-6 6-6', bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4',
    home: 'M3 11l9-8 9 8M5 9v12h14V9M10 21v-6h4v6', schedule: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4', check: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9',
    clinics: 'M12 21s-7-6.5-7-12a7 7 0 0 1 14 0c0 5.5-7 12-7 12zM12 6v6M9 9h6', profile: 'M12 4a4 4 0 1 1 0 8a4 4 0 1 1 0-8zM4 21c1.5-4 4.5-6 8-6s6.5 2 8 6', shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6zM9 12l2 2 4-4', alert: 'M12 3l10 18H2zM12 10v4M12 17h.01',
    animals: 'M5 9a2 2 0 1 1 0.01 0M9 5a2 2 0 1 1 0.01 0M15 5a2 2 0 1 1 0.01 0M19 9a2 2 0 1 1 0.01 0M12 11c3 0 6 4 6 7a2.5 2.5 0 0 1-3 2.4c-1-.3-2-.4-3-.4s-2 .1-3 .4A2.5 2.5 0 0 1 6 18c0-3 3-7 6-7z', symptoms: 'M6 3v6a4 4 0 0 0 8 0V3M10 13v3a5 5 0 0 0 10 0v-2M20 10a2 2 0 1 1 0 4a2 2 0 1 1 0-4z',
    upcoming: 'M4 5h16v16H4zM4 10h16M9 3v4M15 3v4M12 13v4l2 1', history: 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2', reminders: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM8 9h8M8 13h5'
  };
  A.avatar = '<div class="avatar"><svg width="40" height="40" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9" r="4" fill="#8C93E6"></circle><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" fill="#8C93E6"></path></svg></div>';

  /* ---------- form field builders ---------- */
  // opts: { type, req, bad, full, hint, ph, options:[str|[value,label]], disabled, rows, cls }
  A.field = function (name, label, value, o) {
    o = o || {};
    var id = 'f_' + name.replace(/\W/g, '_');
    var attrs = ' id="' + id + '" name="' + e(name) + '"' + (o.disabled ? ' disabled' : '') + (o.req ? ' aria-required="true"' : '') + (o.bad ? ' aria-invalid="true"' : '') + (o.attrs ? ' ' + o.attrs : '');
    var ctl;
    if (o.options) {
      ctl = '<select class="inp"' + attrs + '>' + (o.placeholder === false ? '' : '<option value="">' + e(o.placeholder || 'Select') + '</option>') + o.options.map(function (op) {
        var v = Array.isArray(op) ? op[0] : op, l = Array.isArray(op) ? op[1] : op;
        return '<option value="' + e(v) + '"' + (String(v) === String(value === undefined ? '' : value) ? ' selected' : '') + '>' + e(l) + '</option>';
      }).join('') + '</select>';
    } else if (o.type === 'textarea') {
      ctl = '<textarea class="inp" rows="' + (o.rows || 3) + '"' + attrs + (o.ph ? ' placeholder="' + e(o.ph) + '"' : '') + '>' + e(value) + '</textarea>';
    } else {
      ctl = '<input class="inp" type="' + (o.type || 'text') + '"' + attrs + ' value="' + e(value) + '"' + (o.ph ? ' placeholder="' + e(o.ph) + '"' : '') + (o.inputmode ? ' inputmode="' + o.inputmode + '"' : '') + (o.max ? ' max="' + o.max + '"' : '') + '>';
    }
    return '<label class="field' + (o.bad ? ' bad' : '') + (o.full ? ' full' : '') + (o.cls ? ' ' + o.cls : '') + '" for="' + id + '"><span>' + e(label) + (o.req ? ' *' : '') + '</span>' + ctl + (o.hint ? '<span class="hint">' + e(o.hint) + '</span>' : '') + '</label>';
  };
  A.checkbox = function (name, label, checked) {
    return '<label class="check"><input type="checkbox" name="' + e(name) + '"' + (checked ? ' checked' : '') + '><span>' + e(label) + '</span></label>';
  };
  A.formData = function (form) {
    var o = {};
    Array.prototype.forEach.call(form.elements, function (el) {
      if (!el.name || el.disabled) return;
      if (el.type === 'checkbox') o[el.name] = el.checked;
      else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = el.value.trim();
    });
    return o;
  };
  A.missing = function (vals, keys) { return keys.filter(function (k) { var v = vals[k]; return v === undefined || v === '' || v === false || (Array.isArray(v) && !v.length); }); };
  A.validMobile = function (m) { return /^09\d{9}$/.test(String(m || '').replace(/\D/g, '')); };

  /* ---------- toast ---------- */
  var tt;
  A.toast = function (msg) {
    var old = A.$('.toast'); if (old) old.remove();
    var host = A.$('.phone') || document.body;
    var t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status');
    t.innerHTML = '<span>' + e(msg) + '</span><button type="button">Dismiss</button>';
    t.querySelector('button').onclick = function () { t.remove(); };
    host.appendChild(t); clearTimeout(tt); tt = setTimeout(function () { t.remove(); }, 3800);
  };

  /* ---------- modal ---------- */
  // A.modal({ render(state) -> inner HTML, actions, sheet: bool, wide: bool, state })
  A.modal = function (m) { A.closeModal(); m.state = m.state || {}; A.modalState = m; A.renderModal(); };
  A.closeModal = function () { A.modalState = null; var r = A.$('#modal-root'); if (r) r.innerHTML = ''; };
  // A change event can fire while the old HTML is being replaced (the focused field blurs).
  // Run that second render after the first one instead of inside it.
  var busy = { m: false, p: false };
  A.renderModal = function () {
    if (busy.m) { setTimeout(A.renderModal, 0); return; }
    busy.m = true; try { renderModalNow(); } finally { busy.m = false; }
  };
  function renderModalNow() {
    var r = A.$('#modal-root'), m = A.modalState; if (!r) return;
    if (!m) { r.innerHTML = ''; return; }
    var keep = r.querySelector('form') ? A.formData(r.querySelector('form')) : null;
    if (keep && m.keepValues !== false) m.state.vals = Object.assign({}, m.state.vals || {}, keep);
    r.innerHTML = m.sheet
      ? '<div class="sheet-wrap" data-act="__backdrop"><div class="sheet" role="dialog" aria-modal="true"><div class="grab"></div>' + m.render(m.state) + '</div></div>'
      : '<div class="overlay" data-act="__backdrop"><div class="dialog' + (m.wide ? ' wide' : '') + '" role="dialog" aria-modal="true">' + m.render(m.state) + '</div></div>';
    try { A.enhanceTables(r); } catch (x) { /* never block a render */ }
    try { A.expandAbbr(r); } catch (x) { /* never block a render */ }
    A.mountAll(r);
    var f = r.querySelector('input:not([type=hidden]), select, textarea, button'); if (f && !A._noFocus) f.focus();
  }
  A.confirm = function (o) {
    A.modal({
      render: function () {
        return '<h2>' + e(o.title) + '</h2><p style="margin:0;font-size:14px;line-height:1.5;color:var(--muted)">' + e(o.body) + '</p>' +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button type="button" class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" data-act="ok">' + e(o.ok || 'Confirm') + '</button></div>';
      },
      actions: { ok: function () { A.closeModal(); o.onOk(); A.save(); A.render(); } }
    });
  };

  /* ---------- persistent widgets (3D body, maps) ----------
     A page writes <div data-mount="name"></div>. After each render the same live element
     (WebGL canvas, Leaflet map) is moved into that placeholder, so it is not rebuilt. */
  A.mounts = {}; A.mountFactories = {};
  A.mountAll = function (root) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-mount]'), function (ph) {
      var name = ph.getAttribute('data-mount'), el = A.mounts[name];
      if (!el && A.mountFactories[name]) { try { el = A.mounts[name] = A.mountFactories[name](); } catch (x) { el = null; if (window.console) console.error(x); } }
      if (!el) return;
      ph.appendChild(el);
      if (el._onMount) el._onMount(ph);
    });
  };

  /* Turn multi-column data tables (4+ cols) into stacked mobile cards on <= 768px */
  A.enhanceTables = function (root) {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('table.t'), function (tbl) {
      var ths = tbl.querySelectorAll('thead tr th');
      if (ths.length < 4) return;
      var labels = Array.prototype.map.call(ths, function (th) {
        return (th.textContent || '').replace(/\s+/g, ' ').trim();
      });
      tbl.classList.add('m-cards');
      var wrap = tbl.closest('.table-wrap');
      if (wrap) wrap.classList.add('has-m-cards');
      Array.prototype.forEach.call(tbl.querySelectorAll('tbody tr'), function (tr) {
        var tds = tr.children;
        if (tds.length === 1 && tds[0].hasAttribute('colspan')) {
          tr.classList.add('m-span-row');
          return;
        }
        if (tds.length !== labels.length) return;
        Array.prototype.forEach.call(tds, function (td, idx) {
          var lbl = labels[idx] || '';
          td.setAttribute('data-label', lbl);
          if (idx === 0) {
            td.classList.add('m-card-head');
            return;
          }
          var isAction = !!td.querySelector('.row-actions') || /^actions?$/i.test(lbl);
          var isField = !isAction && !!td.querySelector('.inp, .switch');
          if (isAction) td.classList.add('m-card-actions');
          else if (isField) td.classList.add('m-card-field');
          var val = document.createElement('div');
          val.className = 'm-val';
          while (td.firstChild) val.appendChild(td.firstChild);
          td.appendChild(val);
        });
      });
    });
  };


  /* ---------- abbreviations ----------
     The first time an abbreviation shows on a screen it is written in full, e.g. "PEP (Post-Exposure Prophylaxis)".
     Later ones on the same screen get a tooltip. */
  A.ABBR = {
    'PEP': 'Post-Exposure Prophylaxis', 'PrEP': 'Pre-Exposure Prophylaxis', 'RIG': 'Rabies Immune Globulin', 'HRIG': 'Human Rabies Immune Globulin', 'ERIG': 'Equine Rabies Immune Globulin',
    'PVRV': 'Purified Vero cell Rabies Vaccine', 'PCECV': 'Purified Chick Embryo Cell Vaccine', 'ABTC': 'Animal Bite Treatment Center', 'CHO': 'City Health Office', 'CESU': 'City Epidemiology and Surveillance Unit',
    'DOH': 'Department of Health', 'PRC': 'Professional Regulation Commission', 'LTO': 'License to Operate', 'XGBoost': 'eXtreme Gradient Boosting', 'XAI': 'Explainable Artificial Intelligence',
    'SHAP': 'SHapley Additive exPlanations', 'ML': 'Machine Learning', 'BHW': 'Barangay Health Worker', 'PIDSR': 'Philippine Integrated Disease Surveillance and Response', 'CRF': 'Case Report Form',
    'MAT': 'Microscopic Agglutination Test', 'PCR': 'Polymerase Chain Reaction', 'RDT': 'Rapid Diagnostic Test', 'Tdap': 'Tetanus, diphtheria and pertussis vaccine', 'Td': 'Tetanus-diphtheria vaccine', 'TT': 'Tetanus Toxoid',
    'ICD-10': 'International Classification of Diseases, 10th Revision', 'SMS': 'text message', 'PSGC': 'Philippine Standard Geographic Code', 'IU': 'International Units', 'AUC': 'Area Under the Curve',
    'CSV': 'Comma-Separated Values file', 'PSA': 'Philippine Statistics Authority', 'NAMRIA': 'National Mapping and Resource Information Authority', 'OCHA': 'UN Office for the Coordination of Humanitarian Affairs',
    'PSMID': 'Philippine Society for Microbiology and Infectious Diseases', 'WHO': 'World Health Organization', 'IM': 'intramuscular', 'ID': 'intradermal', 'FHSIS': 'Field Health Services Information System'
  };
  var ABBR_KEYS = Object.keys(A.ABBR).sort(function (a, b) { return b.length - a.length; });
  var ABBR_RE = new RegExp('(^|[^A-Za-z0-9-])(' + ABBR_KEYS.map(function (k) { return k.replace(/[-]/g, '\\-'); }).join('|') + ')(?![A-Za-z0-9-])', 'g');
  var ABBR_SKIP = 'script,style,textarea,select,option,button,abbr,th,table.t td,.b,.nav,.sb-head,.topbar,svg,.chip,.dchip,.leaflet-container,.body3d,.no-abbr,.demo-list';
  A.expandAbbr = function (root) {
    if (!root || !document.createTreeWalker) return;
    var seen = {}, nodes = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null), n;
    while ((n = w.nextNode())) { if (n.nodeValue && /[A-Z]{2}|Td|PrEP|XGBoost/.test(n.nodeValue) && !(n.parentElement && n.parentElement.closest(ABBR_SKIP))) nodes.push(n); }
    nodes.forEach(function (node) {
      var t = node.nodeValue, out = document.createDocumentFragment(), last = 0, m, changed = false;
      ABBR_RE.lastIndex = 0;
      while ((m = ABBR_RE.exec(t))) {
        var key = m[2], start = m.index + m[1].length, end = start + key.length, full = A.ABBR[key];
        // only IM / ID when they mean the route
        if ((key === 'IM' || key === 'ID') && !/\(\s*$|^\s*\)|\b(PEP|route|regimen|ml|0\.\d)/i.test(t.slice(Math.max(0, start - 12), end + 8))) continue;
        var already = t.slice(end, end + 2) === ' (' || t.indexOf(full) >= 0;
        out.appendChild(document.createTextNode(t.slice(last, start)));
        if (!seen[key] && !already) { out.appendChild(document.createTextNode(key + ' (' + full + ')')); }
        else { var ab = document.createElement('abbr'); ab.title = full; ab.textContent = key; out.appendChild(ab); }
        seen[key] = true; last = end; changed = true;
      }
      if (!changed) return;
      out.appendChild(document.createTextNode(t.slice(last)));
      node.parentNode.replaceChild(out, node);
    });
  };

  /* ---------- auth ---------- */
  var SKEY = 'zoonotic_session';
  A.user = null;
  A.restoreSession = function () {
    var u = null; try { u = sessionStorage.getItem(SKEY); } catch (x) { /* blocked */ }
    A.user = u ? A.userBy(u) : null;
    if (A.user && !A.user.active) A.user = null;
  };
  A.login = function (username, password) {
    var u = A.userBy(String(username || '').trim().toLowerCase());
    if (!u) return 'Wrong username or password.';
    if (!u.active) return 'This account is deactivated. Ask your administrator.';
    if (u.locked) return 'This account is locked after too many wrong tries. Ask your center or administrator to unlock it.';
    if (u.password !== password) {
      u.fails = (u.fails || 0) + 1;
      var lim = (A.db.settings && +A.db.settings.lockAfter) || 5;
      if (u.fails >= lim) { u.locked = true; A.save(); return 'Too many wrong tries. This account is now locked.'; }
      A.save(); return 'Wrong username or password. ' + (lim - u.fails) + ' tr' + (lim - u.fails === 1 ? 'y' : 'ies') + ' left before the account locks.';
    }
    u.fails = 0;
    A.user = u; u.last = A.today();
    try { sessionStorage.setItem(SKEY, u.username); } catch (x) { /* blocked */ }
    A.log('Login', '—', 'Signed in');
    A.save();
    return '';
  };
  A.logout = function () { A.log('Login', '—', 'Signed out'); A.save(); A.user = null; try { sessionStorage.removeItem(SKEY); } catch (x) { /* blocked */ } location.hash = '#/login'; };
  A.home = function (u) { u = u || A.user; if (!u) return '#/login'; return { admin: '#/cho/dashboard', coadmin: '#/s/dashboard', nurse: '#/s/dashboard', patient: '#/p/home' }[u.role]; };

  /* ---------- navigation ---------- */
  A.NAV = {
    admin: [['dashboard', 'Dashboard', '#/cho/dashboard'], ['centers', 'Centers', '#/cho/centers'], ['accounts', 'Accounts', '#/cho/accounts'], ['cases', 'Cases', '#/cho/cases'], ['data', 'Data Upload', '#/cho/data'], ['model', 'Model Training', '#/cho/model'], ['risk', 'Risk Map & XAI', '#/cho/risk'], ['diseases', 'Zoonotic Diseases', '#/cho/diseases'], ['animals', 'Animal Sources', '#/cho/animals'], ['symptoms', 'Symptom Checker', '#/cho/symptoms'], ['advisories', 'Health Advisories', '#/cho/advisories'], ['reports', 'Reports', '#/cho/reports'], ['audit', 'Audit Log', '#/cho/audit'], ['settings', 'Settings', '#/cho/settings']],
    coadmin: [['dashboard', 'Dashboard', '#/s/dashboard'], ['patients', 'Patients', '#/s/patients'], ['newcase', 'New Case', '#/s/newcase'], ['cases', 'Cases & Verification', '#/s/cases'], ['vaccinations', 'Vaccinations', '#/s/vaccinations'], ['lepto', 'Leptospirosis', '#/s/lepto'], ['salmo', 'Salmonellosis', '#/s/salmo'], ['accounts', 'Staff & Accounts', '#/s/accounts'], ['transfers', 'Transfers', '#/s/transfers'], ['reports', 'Monthly Report', '#/s/reports'], ['risk', 'Risk Map', '#/s/risk'], ['audit', 'Activity Log', '#/s/audit']],
    nurse: [['dashboard', 'Dashboard', '#/s/dashboard'], ['patients', 'Patients', '#/s/patients'], ['newcase', 'New Case', '#/s/newcase'], ['cases', 'My Cases', '#/s/cases'], ['vaccinations', 'Vaccinations', '#/s/vaccinations'], ['lepto', 'Leptospirosis', '#/s/lepto'], ['salmo', 'Salmonellosis', '#/s/salmo'], ['risk', 'Risk Map', '#/s/risk']]
  };
  A.navBadges = function () {
    var u = A.user, f = u.centerId, b = {};
    if (u.role === 'coadmin') {
      b.cases = A.db.cases.filter(function (c) { return c.centerId === f && c.status === 'Submitted'; }).length;
      b.transfers = A.db.transfers.filter(function (t) { return t.from === f && t.status === 'Pending'; }).length;
    }
    if (u.role === 'nurse') b.cases = A.db.cases.filter(function (c) { return c.centerId === f && c.createdBy === u.username && c.status === 'Returned'; }).length;
    var lab = function (dz) { return A.db.cases.filter(function (c) { return c.centerId === f && c.disease === dz && !c.history && (c.care === 'Under treatment' || c.care === 'Referred') && (!c.data.result || c.data.result === 'Pending'); }).length; };
    if (u.role !== 'admin') { b.lepto = lab('lepto'); b.salmo = lab('salmo'); }
    return b;
  };
  function sidebar(active) {
    var u = A.user, nav = A.NAV[u.role], badges = A.navBadges();
    var sub = u.role === 'admin' ? 'City Health Office' : (u.role === 'coadmin' ? 'Owner · ' : 'Nurse · ') + A.center(u.centerId).name;
    return '<aside class="sidebar" aria-label="Main menu"><button type="button" class="sb-close" data-act="__menu_close" aria-label="Close menu">&times;</button><div class="sb-head">' + A.avatar + '<p class="sb-role">' + e(A.ROLE_NAMES[u.role].toUpperCase()) + '</p><p class="sb-sub">' + e(u.name) + '<br>' + e(sub) + '</p></div>' +
      '<nav class="nav">' + nav.map(function (n) {
        return '<a href="' + n[2] + '"' + (n[0] === active ? ' class="on" aria-current="page"' : '') + '>' + A.icon(A.ICONS[n[0]]) + '<span class="lbl">' + e(n[1]) + '</span>' + (badges[n[0]] ? '<span class="pill">' + badges[n[0]] + '</span>' : '') + '</a>';
      }).join('') + '</nav><button type="button" class="logout" data-act="__logout">' + A.icon(A.ICONS.logout) + 'Log out</button></aside>';
  }
  A.pageHead = function (title, sub, actions) {
    return '<header class="page-head"><div><h1>' + e(title) + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (actions ? '<div class="actions">' + actions + '</div>' : '') + '</header>';
  };

  /* ---------- render ---------- */
  A.render = function () {
    if (busy.p) { setTimeout(A.render, 0); return; }
    busy.p = true; try { renderNow(); } finally { busy.p = false; }
  };
  function renderNow() {
    var root = A.$('#app');
    var act = document.activeElement, focusId = act && act.id, selS = null, selE = null;
    try { if (act && act.selectionStart !== undefined) { selS = act.selectionStart; selE = act.selectionEnd; } } catch (x) { /* not a text input */ }
    var p = A.page;
    if (!p || (!p.public && !A.user)) return;
    // Connected to the server (js/live.js): wait for the page's data, and mark screens that still use sample data
    var html = p._loading ? '<section class="card" aria-busy="true"><p class="muted" style="margin:0">Loading from the server…</p></section>'
      : p._error ? '<section class="card"><h2>Could not load this page</h2><p class="err-text" role="alert">' + e(p._error) + '</p><div class="actions"><button type="button" class="btn btn-primary" data-act="__reload">Try again</button></div></section>'
        : p.render();
    if (A.live && !p.public && !p.connected && !p._loading) html = '<p class="note sample-note">Sample data: this screen is not connected to the server yet, so changes stay in this browser.</p>' + html;
    else if (A.live && p.connected === 'partial' && !p._loading) html = '<p class="note sample-note">' + e(p.connectedNote || 'Parts of this screen still use sample data.') + '</p>' + html;
    if (p.layout === 'staff') {
      var open = root.firstElementChild && root.firstElementChild.classList.contains('menu-open');
      html = '<div class="layout' + (open ? ' menu-open' : '') + '"><div class="topbar"><button type="button" data-act="__menu" aria-label="Open menu" aria-expanded="' + (open ? 'true' : 'false') + '">' + A.icon(A.ICONS.menu, 22) + '</button><strong>' + e(p.title || '') + '</strong><span class="topbar-role">' + e(A.ROLE_NAMES[A.user.role] || '') + '</span></div><div class="nav-backdrop" data-act="__menu_close" aria-hidden="true"></div>' + sidebar(p.nav) + '<main class="main" id="main">' + html + '</main></div>';
      document.body.classList.toggle('menu-lock', !!open);
    } else {
      document.body.classList.remove('menu-lock');
    }
    root.innerHTML = html;
    try { A.enhanceTables(root.querySelector('#main') || root); } catch (x) { /* never block a render */ }
    try { A.expandAbbr(root.querySelector('#main') || root); } catch (x) { /* never block a render */ }
    A.mountAll(root);
    document.title = (p.title ? p.title + ' · ' : '') + 'Zoonotic Disease Risk System';
    if (focusId) { var el = document.getElementById(focusId); if (el) { el.focus(); try { if (selS !== null) el.setSelectionRange(selS, selE); } catch (x) { /* ignore */ } } }
    A._noFocus = true; A.renderModal(); A._noFocus = false;
  }

  A.route = function () {
    var h = location.hash || '#/login';
    var path = h.replace(/^#/, '').split('?')[0];
    var page = A.routes[path];
    if (A.live && page && page.live) page = page.live; // the server version of the page (js/live.js)
    if (!A.user && !(page && page.public)) { location.hash = '#/login'; return; }
    if (A.user && (path === '/login' || path === '/' || !page)) { location.hash = A.home(); return; }
    if (page && page.roles && page.roles.indexOf(A.user.role) < 0) { location.hash = A.home(); return; }
    A.closeModal();
    var lay = A.$('.layout'); if (lay) lay.classList.remove('menu-open');
    document.body.classList.remove('menu-lock');
    A.page = page;
    if (page.enter) page.enter();
    if (A.live && page.load) A.reload(true); else A.render();
    window.scrollTo(0, 0);
  };
  // Pages connected to the server have load() -> Promise. While it runs the page shows "Loading".
  // quiet: keep the current screen while loading (after an action).
  A.reload = function (showLoading) {
    var p = A.page; if (!p || !p.load) { A.render(); return Promise.resolve(); }
    p._error = ''; if (showLoading) { p._loading = true; A.render(); }
    return Promise.resolve().then(function () { return p.load(); }).then(function () {
      p._loading = false; if (A.page === p) A.render();
    }, function (err) {
      p._loading = false; p._error = (err && err.message) || 'The server did not answer.';
      if (A.page === p) A.render();
    });
  };
  A.query = function () { var q = {}; new URLSearchParams(location.hash.split('?')[1] || '').forEach(function (v, k) { q[k] = v; }); return q; };
  A.go = function (hash) { if (location.hash === hash) A.route(); else location.hash = hash; };

  /* ---------- events ---------- */
  function handler(name) {
    var m = A.modalState;
    if (m && m.actions && m.actions[name]) return m.actions[name];
    if (A.page && A.page.actions && A.page.actions[name]) return A.page.actions[name];
    return A.globalActs[name];
  }
  A.globalActs = {
    __logout: function () { A.logout(); },
    __reload: function () { A.reload(true); },
    __close: function () { A.closeModal(); },
    __backdrop: function (d, el, ev) { if (ev.target === el) A.closeModal(); },
    __menu: function () {
      var l = A.$('.layout'); if (!l) return;
      var open = l.classList.toggle('menu-open');
      document.body.classList.toggle('menu-lock', open);
      var b = A.$('.topbar button[data-act="__menu"]'); if (b) b.setAttribute('aria-expanded', open ? 'true' : 'false');
    },
    __menu_close: function () {
      var l = A.$('.layout'); if (l) l.classList.remove('menu-open');
      document.body.classList.remove('menu-lock');
      var b = A.$('.topbar button[data-act="__menu"]'); if (b) b.setAttribute('aria-expanded', 'false');
    }
  };
  document.addEventListener('click', function (ev) {
    var el = ev.target.closest('[data-act]'); if (!el) return;
    var fn = handler(el.dataset.act); if (!fn) return;
    if (el.tagName === 'A') ev.preventDefault();
    fn(el.dataset, el, ev);
  });
  document.addEventListener('submit', function (ev) {
    var f = ev.target.closest('form[data-submit]'); if (!f) return;
    ev.preventDefault();
    var fn = handler(f.dataset.submit); if (fn) fn(A.formData(f), f, ev);
  });
  document.addEventListener('change', function (ev) {
    var el = ev.target.closest('[data-change]'); if (!el) return;
    var fn = handler(el.dataset.change); if (fn) fn(el.type === 'checkbox' ? el.checked : el.value, el.dataset, el);
  });
  document.addEventListener('input', function (ev) {
    var el = ev.target.closest('[data-input]'); if (!el) return;
    var fn = handler(el.dataset.input); if (fn) fn(el.value, el.dataset, el);
  });
  document.addEventListener('keydown', function (ev) {
    if (ev.key !== 'Escape') return;
    if (A.modalState) A.closeModal();
    else if (A.$('.layout.menu-open')) A.globalActs.__menu_close();
  });

  /* ---------- drag and drop (data-drag items, data-drop zones, page action __drop) ----------
     Click or Enter works too: pick an item, then pick a zone. */
  function zoneOf(t) { return t && t.closest ? t.closest('[data-drop]') : null; }
  function dropTo(item, zone) { var fn = handler('__drop'); if (fn) fn(item, zone); }
  document.addEventListener('dragstart', function (ev) {
    var el = ev.target.closest && ev.target.closest('[data-drag]'); if (!el) return;
    A._drag = el.dataset.drag; try { ev.dataTransfer.setData('text/plain', el.dataset.drag); ev.dataTransfer.effectAllowed = 'copyMove'; } catch (x) { /* old browser */ }
    el.classList.add('dragging');
  });
  document.addEventListener('dragend', function (ev) { var el = ev.target.closest && ev.target.closest('[data-drag]'); if (el) el.classList.remove('dragging'); Array.prototype.forEach.call(document.querySelectorAll('[data-drop].over'), function (z) { z.classList.remove('over'); }); });
  document.addEventListener('dragover', function (ev) { var z = zoneOf(ev.target); if (!z) return; ev.preventDefault(); z.classList.add('over'); });
  document.addEventListener('dragleave', function (ev) { var z = zoneOf(ev.target); if (z && !z.contains(ev.relatedTarget)) z.classList.remove('over'); });
  document.addEventListener('drop', function (ev) {
    var z = zoneOf(ev.target); if (!z) return; ev.preventDefault();
    var item = ''; try { item = ev.dataTransfer.getData('text/plain'); } catch (x) { /* ignore */ }
    dropTo(item || A._drag, z.dataset.drop);
  });
  function pickOrDrop(ev) {
    if (ev.target.closest('[data-act]') || ev.target.closest('input, select, textarea, label')) return false;
    var ch = ev.target.closest('[data-drag]');
    if (ch) { A.ui.dragPick = A.ui.dragPick === ch.dataset.drag ? null : ch.dataset.drag; A.render(); return true; }
    var z = zoneOf(ev.target);
    if (z && A.ui.dragPick) { dropTo(A.ui.dragPick, z.dataset.drop); return true; }
    return false;
  }
  document.addEventListener('click', pickOrDrop);
  document.addEventListener('keydown', function (ev) { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.closest && ev.target.closest('[data-drag]')) { if (pickOrDrop(ev)) ev.preventDefault(); } });

  /* ---------- login page ---------- */
  A.routes['/login'] = {
    public: true, title: 'Sign in',
    render: function () {
      var s = A.ui.login || (A.ui.login = { err: '' });
      var demo = [['admin', 'Admin', 'CHO / CESU'], ['coadmin', 'Co-Admin', 'Owner of Center A'], ['nurse', 'Nurse', 'Center A'], ['patient', 'Patient', 'Patient web portal']];
      return '<div class="auth"><section class="auth-side"><div class="logo">' + A.icon(A.ICONS.shield, 32).replace('currentColor', '#11168A') + '</div>' +
        '<div style="display:flex;flex-direction:column;gap:14px"><h1>Explainable ML System for Zoonotic Disease Risk Prediction and Management</h1><p>Rabies, leptospirosis and salmonellosis in General Santos City. Cases, vaccinations, center-to-center transfers, monthly reports and a barangay risk map with explanations.</p></div>' +
        '<p class="small" style="color:#C9CCF5">Prototype with sample data. Data is saved only in this browser.</p></section>' +
        '<form class="auth-form" data-submit="signin" novalidate><h2>Sign in</h2>' +
        A.field('username', 'Username', s.username || '', { req: true }) + A.field('password', 'Password', s.password || '', { req: true, type: 'password' }) +
        (s.err ? '<p class="warn" role="alert">' + e(s.err) + '</p>' : '') +
        '<button class="btn btn-primary btn-block" type="submit">Sign in</button>' +
        '<p style="margin:0;text-align:center" class="muted">Got an activation SMS from your center? <a href="#/activate">Activate your patient account</a></p>' +
        '<div style="display:flex;flex-direction:column;gap:8px;margin-top:8px"><span class="small muted">Demo accounts (password 1234). Click to fill in.</span><div class="demo-list">' +
        demo.map(function (d) { return '<button type="button" data-act="fill" data-u="' + d[0] + '"><b>' + d[1] + '</b><span>' + d[0] + ' · ' + d[2] + '</span></button>'; }).join('') + '</div>' +
        '<button type="button" class="linkbtn" data-act="reset" style="align-self:flex-start">Reset all demo data</button></div></form></div>';
    },
    actions: {
      fill: function (d) { A.ui.login = { username: d.u, password: '1234', err: '' }; A.render(); },
      signin: function (v) {
        var err = A.login(v.username, v.password);
        if (err) { A.ui.login = { username: v.username, password: '', err: err }; A.render(); return; }
        A.ui = {}; A.go(A.home());
      },
      reset: function () { A.confirm({ title: 'Reset all demo data?', body: 'Everything you added or changed in this browser is removed, and the sample data comes back.', ok: 'Reset data', danger: true, onOk: function () { A.resetData(); A.toast('Demo data was reset'); } }); }
    }
  };

  /* ---------- start ---------- */
  A.start = function () {
    var go = function () {
      A.load(); A.restoreSession();
      window.addEventListener('hashchange', A.route);
      A.route();
    };
    // js/live.js checks if the backend is there (same server, /api). If not, the app runs on sample data.
    if (A.detectServer) A.detectServer().then(go, go); else go();
  };
})(window.App);
