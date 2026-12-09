/* =========================================================
   staff2.js — Admin and Nurse: Cases, Vaccinations, Leptospirosis,
   Salmonellosis, Staff & Accounts, Transfers, Monthly Report,
   Risk Map, Activity Log. Also shared helpers (tabs, CSV, risk view).
   ========================================================= */
(function (A) {
  'use strict';
  const e = A.esc;
  const STAFF = ['coadmin', 'nurse'];
  const F = () => A.user.centerId;
  const isAdmin = () => A.user.role === 'coadmin';

  /* ---------- shared helpers ---------- */
  A.tabs = (list, cur, act) => '<div class="tabs" role="tablist">' + list.map(t => '<button class="tab' + (cur === t[0] ? ' on' : '') + '" role="tab" aria-selected="' + (cur === t[0]) + '" data-act="' + (act || 'tab') + '" data-t="' + e(t[0]) + '">' + e(t[1]) + '</button>').join('') + '</div>';
  A.downloadCSV = function (name, rows) {
    const csv = rows.map(r => r.map(v => { v = v === undefined || v === null ? '' : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(',')).join('\r\n');
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    A.log('Export', name, 'Downloaded CSV');
    A.save();
  };
  A.pager = (total, page, per) => {
    const pages = Math.max(1, Math.ceil(total / per));
    return '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span class="small muted">' + (total ? (page * per + 1) + ' to ' + Math.min(total, (page + 1) * per) + ' of ' + total : 'No records') + '</span><div class="row-actions">' +
      '<button class="btn btn-ghost btn-sm" data-act="page" data-p="' + (page - 1) + '"' + (page <= 0 ? ' disabled' : '') + '>Previous</button><span class="small">Page ' + (page + 1) + ' of ' + pages + '</span>' +
      '<button class="btn btn-ghost btn-sm" data-act="page" data-p="' + (page + 1) + '"' + (page >= pages - 1 ? ' disabled' : '') + '>Next</button></div></div>';
  };
  const kv = (k, v) => '<div class="kv"><span>' + e(k) + '</span><span>' + (v === undefined || v === '' || v === null ? '—' : e(Array.isArray(v) ? v.join(', ') : v)) + '</span></div>';
  const caseLink = c => c.disease === 'rabies' ? '#/s/cases?id=' + c.id : '#/s/' + c.disease + '?id=' + c.id;
  A.caseLink = caseLink;

  /* =========================================================
     CASES & VERIFICATION (admin) / MY CASES (nurse)
     ========================================================= */
  const CS = () => A.ui.cases || (A.ui.cases = { tab: isAdmin() ? 'Submitted' : 'All', dz: 'all', q: '', sel: null });
  function myCases() {
    return A.facCases().filter(c => isAdmin() || c.createdBy === A.user.username).sort((a, b) => (b.createdAt + b.id) < (a.createdAt + a.id) ? -1 : 1);
  }
  function verifyModal(c) {
    A.modal({
      state: { vals: { classification: c.classification || 'Suspect', outcome: c.outcome || 'Ongoing treatment', note: '', ok: false } },
      render: s => {
        const v = s.vals;
        return '<h2>Verify ' + e(c.id) + '</h2><p class="sub">' + e(A.DISEASES[c.disease]) + ' · ' + e(A.pname(c.patientId)) + (c.category ? ' · Category ' + e(c.category) : '') + '</p>' +
          '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px"><div class="form-grid">' +
          A.field('classification', 'Case classification', v.classification, { options: ['Suspect', 'Probable', 'Confirmed'], placeholder: false, req: true }) +
          A.field('outcome', 'Outcome', v.outcome, { options: ['Ongoing treatment', 'Completed treatment', 'Recovered', 'Referred', 'Died', 'Lost to follow-up'], placeholder: false }) + '</div>' +
          A.field('note', 'Note for the record (optional)', v.note, { type: 'textarea', rows: 2 }) +
          A.checkbox('ok', 'I checked the form against the patient record and it is complete.', v.ok) +
          (s.tried && !v.ok ? '<p class="err-text" role="alert">Tick the box to confirm you checked the form.</p>' : '') +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary">Verify case</button></div></form>';
      },
      actions: {
        save: v => {
          const m = A.modalState; m.state.vals = v;
          if (!v.ok) { m.state.tried = true; A.renderModal(); return; }
          Object.assign(c, { status: 'Verified', classification: v.classification, outcome: v.outcome, verifiedBy: A.user.username, verifiedAt: A.today(), returnNote: '' });
          if (v.outcome === 'Died') c.care = 'Died';
          if (v.note) (c.timeline = c.timeline || []).push({ date: A.today(), text: 'Verified: ' + v.note });
          A.log('Verify', c.id, 'Verified as ' + v.classification);
          A.alert(F(), c.id + ' was verified by ' + A.user.name + '.', caseLink(c));
          A.closeModal(); A.save(); A.render(); A.toast(c.id + ' verified. It now counts in the monthly report.');
        }
      }
    });
  }
  function returnModal(c) {
    A.modal({
      state: { vals: { note: '' } },
      render: s => '<h2>Return ' + e(c.id) + ' to ' + e(A.uname(c.createdBy)) + '</h2><p class="sub">Say what needs fixing. The nurse sees this note and can edit and resubmit.</p>' +
        '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px">' +
        A.field('note', 'What needs fixing', s.vals.note, { type: 'textarea', rows: 3, req: true, bad: s.tried && !s.vals.note, ph: 'e.g. The animal status is missing.' }) +
        (s.tried && !s.vals.note ? '<p class="err-text" role="alert">Write a note so the nurse knows what to fix.</p>' : '') +
        '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-danger">Return case</button></div></form>',
      actions: {
        save: v => {
          const m = A.modalState; m.state.vals = v;
          if (!v.note) { m.state.tried = true; A.renderModal(); return; }
          c.status = 'Returned'; c.returnNote = v.note;
          A.log('Update', c.id, 'Returned to ' + A.uname(c.createdBy) + ': ' + v.note);
          A.alert(F(), c.id + ' was returned to ' + A.uname(c.createdBy) + ': ' + v.note, '#/s/cases?id=' + c.id);
          A.closeModal(); A.save(); A.render(); A.toast(c.id + ' returned to ' + A.uname(c.createdBy));
        }
      }
    });
  }
  function caseDetail(c) {
    const p = A.patient(c.patientId) || {}, d = c.data || {}, mine = c.createdBy === A.user.username;
    let body = '';
    if (c.disease === 'rabies') {
      const doses = A.db.doses.filter(x => x.caseId === c.id).sort((a, b) => a.due < b.due ? -1 : 1);
      const types = (d.types || []).map(t => (A.EXPOSURE_TYPES.find(x => x.id === t) || { label: t }).label);
      const as = A.rabiesAssess(d);
      body = '<div class="kv-grid">' + kv('Date of incident', A.fmt(d.date)) + kv('Place', [d.place, d.purok, d.brgy].filter(Boolean).join(', ')) + kv('Type of exposure', types) + kv('Site of wound', A.regionLabels(d.regions)) +
        kv('Skin broken / bled', (d.skinBroken || '—') + ' / ' + (d.bleed || '—')) + kv('Multiple wounds', d.multi) +
        kv('Animal', [d.animal === 'Other' ? d.animalOther : d.animal, d.own].filter(Boolean).join(', ')) + kv('Animal status', d.astat) + kv('Vaccinated (12 months)', d.avax) + kv('Can be observed 14 days', d.observe) + kv('Behaving normally', d.behave) +
        kv('Prior rabies vaccine', d.prior) + kv('Medical history', (d.history || []).length ? d.history : 'None') +
        kv('Regimen', [d.reg, d.reg === 'None, wash only' ? '' : d.vax, d.reg === 'None, wash only' ? '' : d.route].filter(Boolean).join(' · ')) + kv('Immune globulin', d.rig) + kv('Tetanus', d.tet) + kv('Antibiotics', d.abx) + kv('Washed with soap', d.wash) + A.extraView(A.diseaseCfg('rabies'), d.extra).map(x => kv(x[0], x[1])).join('') + '</div>' +
        (as.reasons.length ? '<div class="note" style="margin:0"><b>Why Category ' + e(c.category || as.cat) + ':</b> ' + e(as.reasons.join('; ')) + '</div>' : '') +
        (d.desc ? '<p class="note" style="margin:0">' + e(d.desc) + '</p>' : '') + (d.notes ? '<p class="note" style="margin:0">' + e(d.notes) + '</p>' : '') +
        '<div style="display:flex;flex-direction:column;gap:6px"><span class="small muted">Doses</span>' + (doses.length ? doses.map(x => '<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--line-soft)"><span>' + e(x.label) + ' · ' + e(A.fmtShort(x.due)) + (x.rig ? ' · ' + e(x.rig) : '') + '</span>' + A.sbadge(x.status) + '</div>').join('') : '<p class="muted" style="margin:0">No doses scheduled.</p>') + '</div>';
    } else if (['lepto', 'salmo'].indexOf(c.disease) < 0) {
      const cfg = A.diseaseCfg(c.disease) || { name: c.disease }, sv = A.severityOf(c.disease, d.sx || []);
      const doses = A.db.doses.filter(x => x.caseId === c.id).sort((a, b) => a.due < b.due ? -1 : 1);
      body = '<div class="kv-grid">' + kv('Date of incident', A.fmt(d.date)) + kv('Place', [d.place, d.purok, d.brgy].filter(Boolean).join(', ')) + kv('Symptoms', d.sx) + kv('Severity', sv ? sv.level + ' (' + sv.symptom + ')' : '') +
        kv('Animal', d.animal === 'Other' ? d.animalOther : d.animal) + kv('Kind of contact', d.contact) + kv('Treatment', d.tx) + A.extraView(cfg, d.extra).map(x => kv(x[0], x[1])).join('') + '</div>' +
        (sv ? '<p class="note" style="margin:0"><b>Basis for the severity:</b> ' + e(sv.basis) + '</p>' : '') + (d.desc ? '<p class="note" style="margin:0">' + e(d.desc) + '</p>' : '') +
        '<div style="display:flex;flex-direction:column;gap:6px"><span class="small muted">Schedule</span>' + (doses.length ? doses.map(x => '<div style="display:flex;justify-content:space-between;gap:10px;padding:6px 0;border-bottom:1px solid var(--line-soft)"><span>' + e(x.label) + ' · ' + e(A.fmtShort(x.due)) + '</span>' + A.sbadge(x.status) + '</div>').join('') : '<p class="muted" style="margin:0">No dates scheduled.</p>') + '</div>';
    } else {
      body = '<div class="kv-grid">' + kv('Onset', A.fmt(d.onset)) + kv('Fever', d.fever + (d.feverDays ? ', ' + d.feverDays : '')) +
        (c.disease === 'lepto' ? kv('Common findings', d.common) + kv('Serious findings', d.serious) + kv('Exposure', d.exp) + kv('Occupation', d.occ)
          : kv('Symptoms', d.sx) + kv('Danger signs', d.danger) + kv('Water source', (d.waterName && d.water && d.waterName.indexOf(d.water) === 0 ? d.waterName : [d.water, d.waterName].filter(Boolean).join(', '))) + kv('Others sick at home', d.others)) +
        kv('Lab test', d.test) + kv('Result', d.result) + kv('Treatment', d.treatment) + kv('Care status', c.care) + A.extraView(A.diseaseCfg(c.disease), d.extra).map(x => kv(x[0], x[1])).join('') + '</div>' +
        '<a class="todo" href="#/s/' + c.disease + '?id=' + c.id + '"><span>Open in ' + e(A.DISEASES[c.disease]) + ' for lab results, follow-ups and referral</span><span aria-hidden="true">›</span></a>';
    }
    let acts = '';
    if (isAdmin() && c.status === 'Submitted') acts = '<button class="btn btn-primary" data-act="verify">Verify</button><button class="btn btn-danger-outline" data-act="ret">Return to nurse</button>';
    if (c.status === 'Returned' && (mine || isAdmin())) acts = '<a class="btn btn-primary" href="#/s/newcase?edit=' + e(c.id) + '">Edit and resubmit</a>';
    if (!isAdmin() && c.status === 'Submitted' && mine) acts = '<button class="btn btn-outline" data-act="withdraw">Withdraw to edit</button>';
    if (c.status === 'Draft' && (mine || isAdmin())) acts = '<a class="btn btn-primary" href="#/s/newcase?edit=' + e(c.id) + '">Continue draft</a><button class="btn btn-danger-outline" data-act="delDraft">Delete draft</button>';
    if (A.live && A.liveCaseActs && c.srv) acts = A.liveCaseActs(c, mine, isAdmin()); // case on the server (js/live-staff.js)
    return '<section class="card" aria-label="Case details"><div class="card-title" style="align-items:flex-start"><div><h2 style="font-size:20px;color:var(--navy)">' + e(c.id) + '</h2><p class="muted" style="margin:4px 0 0;font-size:13px">' + e(A.DISEASES[c.disease]) + (c.category ? ', Category ' + e(c.category) : '') + ' · ' + e(A.pname(p)) + ' (' + e(p.id || '') + ', ' + A.age(p.dob) + ' / ' + e(p.sex || '') + ')</p></div>' + A.sbadge(c.status, true) + '</div>' +
      (c.status === 'Returned' ? '<div class="warn"><b>Returned by the co-admin:</b> ' + e(c.returnNote) + '</div>' : '') +
      '<div class="kv-grid">' + kv('Encoded by', A.uname(c.createdBy)) + kv('Date', A.fmt(c.createdAt)) + kv('Classification', c.classification) + kv('Verified', c.verifiedAt ? A.fmt(c.verifiedAt) + ' by ' + A.uname(c.verifiedBy) : '') + '</div>' +
      body + (acts ? '<div class="actions mt-auto">' + acts + '</div>' : '') + '</section>';
  }
  A.routes['/s/cases'] = {
    roles: STAFF, layout: 'staff', nav: 'cases', get title() { return A.user && A.user.role === 'nurse' ? 'My cases' : 'Cases & verification'; },
    enter() { const q = A.query(), s = CS(); if (q.id) { s.sel = q.id; const c = A.caseById(q.id); if (c) { s.tab = 'All'; s.dz = 'all'; } } },
    render() {
      const s = CS(), all = myCases();
      const by = st => all.filter(c => st === 'All' || c.status === st);
      const tabs = isAdmin() ? ['Submitted', 'Returned', 'Verified', 'Draft', 'All'] : ['All', 'Returned', 'Submitted', 'Draft', 'Verified'];
      const q = s.q.toLowerCase();
      const rows = by(s.tab).filter(c => (s.dz === 'all' || c.disease === s.dz) && (!q || (c.id + ' ' + A.pname(c.patientId) + ' ' + c.patientId).toLowerCase().includes(q)));
      if (!s.sel || !rows.find(c => c.id === s.sel)) s.sel = rows[0] ? rows[0].id : null;
      const c = s.sel && A.caseById(s.sel);
      return A.pageHead(isAdmin() ? 'Cases & verification' : 'My cases', isAdmin() ? 'Check cases your nurses submitted. Verified cases count in the monthly report.' : 'Cases you encoded. Fix the ones the co-admin returned.', '<a class="btn btn-primary" href="#/s/newcase">+ New case</a>') +
        '<div class="split"><section class="card" aria-label="Case list">' + A.tabs(tabs.map(t => [t, t + ' · ' + by(t).length]), s.tab) +
        '<div style="display:flex;gap:10px;flex-wrap:wrap"><label class="sr-only" for="cq">Search cases</label><input class="inp" id="cq" type="search" style="flex:1;min-width:180px" placeholder="Search case no. or patient" value="' + e(s.q) + '" data-input="q">' +
        '<label class="sr-only" for="cdz">Disease</label><select class="inp" id="cdz" style="width:auto" data-change="dz">' + [['all', 'All diseases'], ['rabies', 'Rabies'], ['lepto', 'Leptospirosis'], ['salmo', 'Salmonellosis']].concat(A.customDiseases().map(d => [d.id, d.name])).map(o => '<option value="' + o[0] + '"' + (s.dz === o[0] ? ' selected' : '') + '>' + o[1] + '</option>').join('') + '</select></div>' +
        '<div class="table-wrap"><table class="t"><thead><tr><th>Case no.</th><th>Patient</th><th>Disease</th><th>Date</th>' + (isAdmin() ? '<th>Encoded by</th>' : '') + '<th>Status</th></tr></thead><tbody>' +
        rows.map(r => '<tr class="' + (r.id === s.sel ? 'sel' : '') + '"><td><button class="linkbtn" data-act="pick" data-id="' + e(r.id) + '">' + e(r.id) + '</button></td><td style="font-weight:500">' + e(A.pname(r.patientId)) + '</td><td>' + e(r.disease === 'rabies' ? 'Rabies' + (r.category ? ' ' + r.category : '') : A.DISEASES[r.disease]) + '</td><td>' + e(A.fmtShort(r.createdAt)) + '</td>' + (isAdmin() ? '<td>' + e(A.uname(r.createdBy)) + '</td>' : '') + '<td>' + A.sbadge(r.status) + '</td></tr>').join('') +
        '</tbody></table>' + (rows.length ? '' : '<p class="empty">No cases here.</p>') + '</div></section>' +
        (c ? caseDetail(c) : '<section class="card"><p class="empty">Choose a case to see the details.</p></section>') + '</div>';
    },
    actions: {
      tab: d => { CS().tab = d.t; CS().sel = null; A.render(); },
      dz: v => { CS().dz = v; A.render(); },
      q: v => { CS().q = v; A.render(); },
      pick: d => { CS().sel = d.id; A.render(); },
      verify: () => verifyModal(A.caseById(CS().sel)),
      ret: () => returnModal(A.caseById(CS().sel)),
      withdraw: () => { const c = A.caseById(CS().sel); A.confirm({ title: 'Withdraw ' + c.id + '?', body: 'The case goes back to your drafts so you can edit it. The dose schedule stays as it is.', ok: 'Withdraw', onOk: () => { c.status = 'Draft'; A.log('Update', c.id, 'Withdrawn to draft'); CS().tab = 'Draft'; A.toast(c.id + ' moved to drafts'); } }); },
      delDraft: () => { const c = A.caseById(CS().sel); A.confirm({ title: 'Delete ' + c.id + '?', body: 'This draft is removed. This cannot be undone.', ok: 'Delete draft', danger: true, onOk: () => { A.db.cases = A.db.cases.filter(x => x !== c); A.db.doses = A.db.doses.filter(x => x.caseId !== c.id); A.log('Delete', c.id, 'Draft deleted'); CS().sel = null; A.toast('Draft deleted'); } }); }
    }
  };

  /* =========================================================
     VACCINATIONS
     ========================================================= */
  const VS = () => A.ui.vax || (A.ui.vax = { tab: 'today' });
  function stockModal() {
    const st = A.db.stock[F()] || (A.db.stock[F()] = { 'PVRV vials': 0, 'PCECV vials': 0, 'ERIG vials': 0, 'Td ampules': 0 });
    A.modal({
      state: { vals: Object.assign({}, st) },
      render: s => '<h2>Update stock</h2><p class="sub">Count what is on the shelf now. Items at 5 or fewer show as low.</p><form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px"><div class="form-grid">' +
        Object.keys(st).map(k => A.field(k, k, s.vals[k], { type: 'number', req: true, bad: s.tried && (s.vals[k] === '' || +s.vals[k] < 0), attrs: 'min="0"' })).join('') + '</div>' +
        (s.tried ? '<p class="err-text" role="alert">Enter a number of 0 or more for every item.</p>' : '') +
        '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary">Save stock</button></div></form>',
      actions: {
        save: v => {
          const m = A.modalState; m.state.vals = v;
          if (Object.keys(st).some(k => v[k] === '' || isNaN(+v[k]) || +v[k] < 0)) { m.state.tried = true; A.renderModal(); return; }
          Object.keys(st).forEach(k => { st[k] = +v[k]; });
          A.log('Update', 'Stock', Object.keys(st).map(k => k + ' ' + st[k]).join(', '));
          A.closeModal(); A.save(); A.render(); A.toast('Stock updated');
        }
      }
    });
  }
  A.routes['/s/vaccinations'] = {
    roles: STAFF, layout: 'staff', nav: 'vaccinations', title: 'Vaccinations',
    enter() { const q = A.query(); if (q.tab) VS().tab = q.tab; },
    render() {
      const s = VS(), t = A.today(), all = A.facDoses();
      const lists = {
        today: all.filter(d => d.due === t || (d.status === 'Given' && d.givenAt === t)),
        week: all.filter(d => d.status === 'Due' && d.due > t && A.diffDays(d.due, t) <= 7),
        missed: all.filter(d => d.status === 'Missed' || (d.status === 'Due' && d.due < t)),
        upcoming: all.filter(d => d.status === 'Due' && A.diffDays(d.due, t) > 7)
      };
      const rows = lists[s.tab].slice().sort((a, b) => a.due < b.due ? -1 : a.due > b.due ? 1 : a.patientId < b.patientId ? -1 : 1);
      const tg = lists.today, given = tg.filter(d => d.status === 'Given').length, pct = tg.length ? Math.round(given / tg.length * 100) : 0;
      const stock = A.db.stock[F()] || {};
      return A.pageHead('Vaccinations', 'Anti-rabies doses for ' + e(A.center(F()).name) + '. Patients get an SMS the day before each dose.') +
        '<div class="split"><section class="card" aria-label="Dose list">' +
        A.tabs([['today', 'Today · ' + lists.today.length], ['week', 'Next 7 days · ' + lists.week.length], ['missed', 'Missed · ' + lists.missed.length], ['upcoming', 'Later · ' + lists.upcoming.length]], s.tab) +
        '<div class="table-wrap"><table class="t"><thead><tr><th>Patient</th><th>Dose</th><th>Due</th><th>Vaccine</th><th>Status</th><th class="num">Action</th></tr></thead><tbody>' +
        rows.map(d => {
          const late = d.status === 'Due' && d.due < t;
          let act = '';
          if (d.status === 'Given') act = d.givenAt === t ? '<button class="btn btn-ghost btn-sm" data-act="undo" data-id="' + d.id + '">Undo</button>' : '<span class="small muted">' + e(A.fmtShort(d.givenAt)) + '</span>';
          else {
            if (d.due <= t) act += '<button class="btn btn-primary btn-sm" data-act="give" data-id="' + d.id + '">Mark given</button>';
            if (d.status === 'Due' && d.due === t) act += '<button class="btn btn-ghost btn-sm" data-act="miss" data-id="' + d.id + '">Missed</button>';
            if (d.status === 'Missed' || late) act += d.reminded ? '<span class="small" style="color:var(--green)">Reminded</span>' : '<button class="btn btn-outline btn-sm" data-act="remind" data-id="' + d.id + '">Remind</button>';
            act += '<button class="btn btn-ghost btn-sm" data-act="resched" data-id="' + d.id + '">Reschedule</button>';
          }
          return '<tr><td><b style="font-weight:500">' + e(A.pname(d.patientId)) + '</b><span class="sub2">' + e(d.patientId) + ' · ' + e(d.caseId) + '</span></td><td>' + e(d.label) + '</td><td>' + e(A.fmtDay(d.due)) + '</td><td>' + e(d.vaccine) + '</td><td>' + A.sbadge(late ? 'Missed' : d.status) + '</td><td><div class="row-actions">' + act + '</div></td></tr>';
        }).join('') + '</tbody></table>' + (rows.length ? '' : '<p class="empty">Nothing in this list.</p>') + '</div></section>' +
        '<div style="display:flex;flex-direction:column;gap:16px"><section class="card" aria-label="Today\'s progress"><h2>Today\'s progress</h2><div style="display:flex;align-items:baseline;gap:8px"><span style="font-size:32px;font-weight:700;color:var(--navy)">' + given + '</span><span class="muted">of ' + tg.length + ' doses given</span></div><div class="bar" role="progressbar" aria-valuenow="' + pct + '" aria-valuemin="0" aria-valuemax="100"><span style="width:' + pct + '%"></span></div></section>' +
        '<section class="card" aria-label="Vaccine stock"><div class="card-title"><h2>Vaccine stock</h2>' + (isAdmin() ? '<button class="btn btn-outline btn-sm" data-act="stock">Update stock</button>' : '') + '</div>' +
        (Object.keys(stock).length ? Object.keys(stock).map(k => '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--line-soft)"><span>' + e(k) + '</span><span>' + (stock[k] <= 5 ? A.badge(stock[k] + ' left · low', 'danger') : '<b>' + stock[k] + '</b>') + '</span></div>').join('') : '<p class="muted" style="margin:0">No stock recorded yet.</p>') +
        (isAdmin() ? '' : '<span class="small muted">Tell the co-admin when stock is low.</span>') + '</section></div></div>';
    },
    actions: {
      tab: d => { VS().tab = d.t; A.render(); },
      give: d => { A.doseOps.give(d.id); A.render(); }, miss: d => { A.doseOps.miss(d.id); A.render(); },
      undo: d => { A.doseOps.undo(d.id); A.render(); }, remind: d => { A.doseOps.remind(d.id); A.render(); },
      resched: d => A.doseOps.reschedule(A.db.doses.find(x => x.id === d.id)),
      stock: () => stockModal()
    }
  };

  /* =========================================================
     LEPTOSPIROSIS / SALMONELLOSIS
     ========================================================= */
  const HOSPITALS = ['Hospital 1', 'Hospital 2', 'Hospital 3'];
  const flags = () => A.db.flags || (A.db.flags = {});
  function reclassify(c) {
    const cl = (c.disease === 'lepto' ? A.classifyLepto : A.classifySalmo)(c.data);
    const next = cl[0] === 'Not a case yet' ? 'Suspect' : cl[0];
    const changed = next !== c.classification;
    c.classification = next;
    return changed;
  }
  function labModal(c) {
    const d = c.data, tests = c.disease === 'lepto' ? ['RDT', 'MAT', 'PCR', 'Culture'] : ['Blood culture', 'Stool culture', 'Typhidot', 'Widal'];
    A.modal({
      state: { vals: { test: d.test && d.test !== 'Not done' ? d.test : '', result: '', org: d.org || '', date: A.today() } },
      render: s => {
        const v = s.vals, bad = k => s.tried && !v[k];
        return '<h2>Add lab result</h2><p class="sub">' + e(c.id) + ' · ' + e(A.pname(c.patientId)) + '. The classification updates from the case definition.</p>' +
          '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px"><div class="form-grid">' +
          A.field('test', 'Test', v.test, { options: tests, req: true, bad: bad('test') }) + A.field('result', 'Result', v.result, { options: ['Positive', 'Negative', 'Pending'], req: true, bad: bad('result') }) +
          A.field('date', 'Date released', v.date, { type: 'date', max: A.today() }) + (c.disease === 'salmo' ? A.field('org', 'Organism (if given)', v.org, { ph: 'e.g. Salmonella Typhi' }) : '') + '</div>' +
          (s.tried && (bad('test') || bad('result')) ? '<p class="err-text" role="alert">Choose the test and the result.</p>' : '') +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary">Save result</button></div></form>';
      },
      actions: {
        save: v => {
          const m = A.modalState; m.state.vals = v;
          if (!v.test || !v.result) { m.state.tried = true; A.renderModal(); return; }
          const before = c.classification;
          Object.assign(c.data, { test: v.test, result: v.result }); if (v.org) c.data.org = v.org;
          const changed = reclassify(c);
          c.timeline.push({ date: v.date || A.today(), text: v.test + ' ' + v.result.toLowerCase() + (v.org ? ': ' + v.org : '') + (changed ? '. Now ' + c.classification + ' (was ' + before + ').' : '') });
          if (changed && c.status === 'Verified') { c.status = 'Submitted'; c.timeline.push({ date: A.today(), text: 'Sent back for verification because the classification changed' }); }
          const pu = A.patientUser(c.patientId);
          if (pu && v.result !== 'Pending') A.notify(pu.username, 'info', 'Your lab result is in', 'Your ' + v.test + ' result is ready. The nurse will explain it on your next visit.');
          A.log('Update', c.id, 'Lab: ' + v.test + ' ' + v.result + (changed ? ', reclassified ' + before + ' to ' + c.classification : ''));
          A.closeModal(); A.save(); A.render(); A.toast(changed ? 'Result saved. ' + c.id + ' is now ' + c.classification + '.' : 'Result saved');
        }
      }
    });
  }
  function followModal(c) {
    const dangers = c.disease === 'lepto' ? ['Little or no urine', 'Yellow eyes or skin', 'Bleeding', 'Hard to breathe or coughing blood', 'Stiff neck or confusion'] : ['Blood in stool', 'Severe abdominal pain', 'Confusion', 'Cannot keep fluids down'];
    A.modal({
      state: { vals: { temp: '', cond: '', meds: 'Yes' }, picked: [] },
      render: s => {
        const v = s.vals;
        return '<h2>Record follow-up</h2><p class="sub">' + e(c.id) + ' · ' + e(A.pname(c.patientId)) + '</p><form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px"><div class="form-grid">' +
          A.field('temp', 'Temperature (°C)', v.temp, { inputmode: 'decimal', ph: '37.5' }) + A.field('cond', 'Compared to last visit', v.cond, { options: ['Better', 'Same', 'Worse'], req: true, bad: s.tried && !v.cond }) +
          A.field('meds', 'Taking medicine as prescribed?', v.meds, { options: ['Yes', 'Missed some doses', 'Stopped'], placeholder: false }) + A.field('next', 'Next follow-up visit', v.next, { type: 'date', hint: 'Shows on the patient portal and gets an SMS reminder.' }) + '</div>' +
          '<div class="field" role="group" aria-label="Danger signs"><span class="lbl">Danger signs now</span><div class="chips">' + dangers.map(x => { const on = s.picked.includes(x); return '<button type="button" class="chip' + (on ? ' on' : '') + '" aria-pressed="' + on + '" data-act="pk" data-v="' + e(x) + '">' + (on ? '✓ ' : '') + e(x) + '</button>'; }).join('') + '</div></div>' +
          (s.picked.length ? '<p class="warn" style="margin:0" role="alert">Danger sign present. Refer the patient to a hospital today.</p>' : '') +
          (s.tried && !v.cond ? '<p class="err-text" role="alert">Choose how the patient is compared to the last visit.</p>' : '') +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary">Save follow-up</button></div></form>';
      },
      actions: {
        pk: d => { const s = A.modalState.state; s.picked = s.picked.includes(d.v) ? s.picked.filter(x => x !== d.v) : s.picked.concat([d.v]); A.renderModal(); },
        save: v => {
          const m = A.modalState; m.state.vals = v; const picked = m.state.picked;
          if (!v.cond) { m.state.tried = true; A.renderModal(); return; }
          c.timeline.push({ date: A.today(), text: 'Follow-up: ' + v.cond.toLowerCase() + (v.temp ? ', ' + v.temp + ' °C' : '') + (v.meds !== 'Yes' ? ', medicine: ' + v.meds.toLowerCase() : '') + (picked.length ? '. Danger signs: ' + picked.join(', ').toLowerCase() : '') });
          if (c.disease === 'lepto' && picked.length) c.data.serious = Array.from(new Set((c.data.serious || []).concat(picked.includes('Little or no urine') ? ['Little or no urine'] : [])));
          if (v.next) { c.data.nextVisit = v.next; const pu = A.patientUser(c.patientId); if (pu) A.notify(pu.username, 'rem', 'Next check-up on ' + A.fmtDay(v.next), 'Please come back to ' + A.center(c.centerId).name + ' on ' + A.fmtDay(v.next) + ' for your follow-up.'); }
          A.log('Update', c.id, 'Follow-up recorded');
          A.closeModal(); A.save(); A.render();
          if (picked.length) { A.toast('Danger sign recorded. Refer the patient now.'); referModal(c, 'Danger sign: ' + picked.join(', ').toLowerCase()); } else A.toast('Follow-up saved');
        }
      }
    });
  }
  function referModal(c, why) {
    A.modal({
      state: { vals: { hosp: '', reason: why || '', sms: true } },
      render: s => '<h2>Refer to hospital</h2><p class="sub">' + e(c.id) + ' · ' + e(A.pname(c.patientId)) + '</p><form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px">' +
        A.field('hosp', 'Hospital', s.vals.hosp, { options: HOSPITALS, req: true, bad: s.tried && !s.vals.hosp }) +
        A.field('reason', 'Reason for referral', s.vals.reason, { type: 'textarea', rows: 2, req: true, bad: s.tried && !s.vals.reason }) +
        A.checkbox('sms', 'Tell the patient by SMS', s.vals.sms !== false) +
        (s.tried && (!s.vals.hosp || !s.vals.reason) ? '<p class="err-text" role="alert">Choose a hospital and write the reason.</p>' : '') +
        '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-danger">Refer patient</button></div></form>',
      actions: {
        save: v => {
          const m = A.modalState; m.state.vals = v;
          if (!v.hosp || !v.reason) { m.state.tried = true; A.renderModal(); return; }
          c.care = 'Referred'; c.outcome = 'Referred'; c.data.referredTo = v.hosp;
          c.timeline.push({ date: A.today(), text: 'Referred to ' + v.hosp + ': ' + v.reason });
          const pu = A.patientUser(c.patientId);
          if (pu && v.sms) A.notify(pu.username, 'rem', 'Please go to ' + v.hosp + ' today', 'Your nurse referred you to ' + v.hosp + '. Bring your ID and this case number: ' + c.id + '.');
          A.log('Update', c.id, 'Referred to ' + v.hosp);
          A.closeModal(); A.save(); A.render(); A.toast(A.pname(c.patientId) + ' referred to ' + v.hosp);
        }
      }
    });
  }
  function diseasePage(dz) {
    const name = A.DISEASES[dz];
    const ST = () => A.ui[dz] || (A.ui[dz] = { tab: 'active', sel: null });
    const list = () => A.facCases().filter(c => c.disease === dz && c.status !== 'Draft').sort((a, b) => a.createdAt < b.createdAt ? 1 : -1);
    const active = c => c.care === 'Under treatment' || c.care === 'Referred';
    const pending = c => active(c) && (!c.data.result || c.data.result === 'Pending');
    function cluster(rows) {
      const recent = rows.filter(c => active(c) && A.diffDays(A.today(), c.createdAt) <= 14);
      if (dz === 'lepto') {
        const fl = recent.filter(c => (c.data.exp || []).some(x => /flood|field|canal|Drainage/i.test(x)));
        if (fl.length < 2) return null;
        const br = Array.from(new Set(fl.map(c => (A.patient(c.patientId) || {}).brgy).filter(Boolean)));
        return { key: 'lepto-' + A.month(), n: fl.length, br, text: fl.length + ' active cases had flood or water exposure in the past 2 weeks', sub: 'Barangays: ' + br.join(', ') + '. High lepto risk in San Isidro and Bula this month.' };
      }
      const g = {};
      recent.forEach(c => { const w = c.data.waterName; if (w) (g[w] = g[w] || []).push(c); });
      const top = Object.keys(g).sort((a, b) => g[b].length - g[a].length)[0];
      if (!top || g[top].length < 2) return null;
      return { key: 'salmo-' + top, n: g[top].length, src: top, text: 'Possible cluster: ' + g[top].length + ' cases drank from ' + top, sub: 'Report to CESU so the water source can be tested.' };
    }
    function detail(c) {
      const p = A.patient(c.patientId) || {}, d = c.data;
      const cks = (d.checkins || []).slice(-3).reverse();
      const meds = d.meds ? Object.keys(d.meds).length : 0;
      return '<section class="card" aria-label="Case details"><div class="card-title" style="align-items:flex-start"><div><h2 style="font-size:20px;color:var(--navy)">' + e(A.pname(p)) + '</h2><p class="muted" style="margin:4px 0 0;font-size:13px">' + e(c.id) + ' · ' + A.age(p.dob) + ' / ' + e(p.sex || '') + ' · ' + e(p.brgy || '') + ' · ' + e(p.mobile || '') + '</p></div><div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">' + A.sbadge(c.classification) + A.sbadge(c.care) + '</div></div>' +
        '<div class="kv-grid">' + kv('Onset', A.fmt(d.onset)) +
        (dz === 'lepto' ? kv('Exposure', d.exp) + kv('Place', [d.expPlace, d.expPurok, d.expBrgy].filter(Boolean).join(', ')) + kv('Serious findings', (d.serious || []).length ? d.serious : 'None') : kv('Symptoms', d.sx) + kv('Water', (d.waterName && d.water && d.waterName.indexOf(d.water) === 0 ? d.waterName : [d.water, d.waterName].filter(Boolean).join(', '))) + kv('Danger signs', d.danger)) +
        kv('Lab', (d.test || 'Not done') + (d.result ? ' · ' + d.result : '') + (d.org ? ' · ' + d.org : '')) + kv('Treatment', d.treatment) + kv('Referred to', d.referredTo) + kv('Case status', c.status) + '</div>' +
        (cks.length ? '<div style="display:flex;flex-direction:column;gap:6px"><span class="small muted">Patient check-ins</span>' + cks.map(k => '<div class="' + (k.warn && k.warn.length ? 'warn' : 'note') + '" style="margin:0">' + e(A.fmtShort(k.date)) + ': feels ' + e((k.feel || '').toLowerCase()) + (k.temp ? ', ' + e(k.temp) + ' °C' : '') + (k.warn && k.warn.length ? '. Warning: ' + e(k.warn.join(', ').toLowerCase()) : '') + '</div>').join('') + '</div>' : '') +
        (meds ? '<p class="small muted" style="margin:0">Medicine doses ticked in the app: ' + meds + '</p>' : '') +
        '<div style="display:flex;flex-direction:column;gap:6px"><span class="small muted">Timeline</span><div class="timeline">' + (c.timeline || []).map(t => '<div><i></i><span><b style="font-weight:500">' + e(A.fmtShort(t.date)) + '</b> · ' + e(t.text) + '</span></div>').join('') + '</div></div>' +
        (active(c) ? '<div class="actions mt-auto"><button class="btn btn-primary" data-act="lab">Add lab result</button><button class="btn btn-outline" data-act="follow">Record follow-up</button>' +
          (c.care !== 'Referred' ? '<button class="btn btn-danger-outline" data-act="refer">Refer to hospital</button>' : '') +
          '<button class="btn btn-ghost" data-act="tips">Send care tips</button><button class="btn btn-ghost" data-act="recover">Mark recovered</button></div>'
          : '<div class="actions mt-auto"><button class="btn btn-ghost" data-act="reopen">Reopen case</button></div>') + '</section>';
    }
    return {
      roles: STAFF, layout: 'staff', nav: dz, title: name,
      enter() { const q = A.query(); if (q.id) { ST().sel = q.id; ST().tab = 'all'; } },
      render() {
        const s = ST(), all = list();
        const tabs = { active: all.filter(active), lab: all.filter(pending), closed: all.filter(c => !active(c)), all };
        const rows = tabs[s.tab];
        if (!s.sel || !rows.find(c => c.id === s.sel)) s.sel = rows[0] ? rows[0].id : null;
        const c = s.sel && A.caseById(s.sel), cl = cluster(all), done = cl && flags()[cl.key];
        const month = all.filter(c => A.month(c.createdAt) === A.month());
        return A.pageHead(name, (dz === 'lepto' ? 'Patients with fever after flood or animal urine exposure.' : 'Patients with typhoid-like fever or stomach illness.') + ' Follow them until they recover.', '<a class="btn btn-primary" href="#/s/newcase?d=' + dz + '">+ New ' + (dz === 'lepto' ? 'leptospirosis' : 'salmonellosis') + ' case</a>') +
          '<section class="grid g4" aria-label="Summary">' +
          '<div class="stat"><span class="k">Under care</span><span class="v">' + tabs.active.length + '</span><span class="s">Under treatment or referred</span></div>' +
          '<div class="stat"><span class="k">Waiting for lab</span><span class="v">' + tabs.lab.length + '</span><span class="s">Result still pending</span></div>' +
          '<div class="stat"><span class="k">Referred</span><span class="v" style="color:var(--danger)">' + all.filter(c => c.care === 'Referred').length + '</span><span class="s">To ' + HOSPITALS.join(', ') + '</span></div>' +
          '<div class="stat"><span class="k">This month</span><span class="v">' + month.length + '</span><span class="s">Confirmed ' + month.filter(c => c.classification === 'Confirmed').length + ' · Probable ' + month.filter(c => c.classification === 'Probable').length + ' · Suspect ' + month.filter(c => c.classification === 'Suspect').length + '</span></div></section>' +
          (cl ? '<div class="banner" role="status">' + A.icon(A.ICONS.alert, 28) + '<div class="grow"><b>' + e(cl.text) + '</b><span class="small">' + e(cl.sub) + '</span></div>' +
            (done ? A.badge(done, 'green') : dz === 'lepto' ? '<button class="btn btn-danger" data-act="advisory">Send flood advisory</button>' : '<button class="btn btn-danger" data-act="report">' + (isAdmin() ? 'Report to CESU' : 'Tell the co-admin') + '</button>') + '</div>' : '') +
          '<div class="split"><section class="card" aria-label="Case list">' + A.tabs([['active', 'Under care · ' + tabs.active.length], ['lab', 'Waiting for lab · ' + tabs.lab.length], ['closed', 'Closed · ' + tabs.closed.length], ['all', 'All · ' + all.length]], s.tab) +
          '<div class="table-wrap"><table class="t"><thead><tr><th>Patient</th><th>Onset</th><th>Classification</th><th>Lab</th><th>Care</th></tr></thead><tbody>' +
          rows.map(r => {
            const warn = (r.data.checkins || []).some(k => k.warn && k.warn.length && A.diffDays(A.today(), k.date) <= 1);
            return '<tr class="' + (r.id === s.sel ? 'sel' : '') + '"><td><button class="linkbtn" data-act="pick" data-id="' + e(r.id) + '">' + e(A.pname(r.patientId)) + '</button><span class="sub2">' + e(r.id) + (warn ? ' · <b style="color:var(--danger)">warning sign</b>' : '') + '</span></td><td>' + e(A.fmtShort(r.data.onset)) + '</td><td>' + A.sbadge(r.classification) + '</td><td>' + e(r.data.test || '—') + '<span class="sub2">' + e(r.data.result || '') + '</span></td><td>' + A.sbadge(r.care) + '</td></tr>';
          }).join('') + '</tbody></table>' + (rows.length ? '' : '<p class="empty">No cases in this list.</p>') + '</div></section>' +
          (c ? detail(c) : '<section class="card"><p class="empty">Choose a patient to see the details.</p></section>') + '</div>';
      },
      actions: {
        tab: d => { ST().tab = d.t; ST().sel = null; A.render(); },
        pick: d => { ST().sel = d.id; A.render(); },
        lab: () => labModal(A.caseById(ST().sel)),
        follow: () => followModal(A.caseById(ST().sel)),
        refer: () => referModal(A.caseById(ST().sel)),
        tips: () => {
          const c = A.caseById(ST().sel), pu = A.patientUser(c.patientId);
          const body = dz === 'lepto' ? 'Take all your doxycycline. Drink water. Go to a hospital right away if you pass little or no urine, turn yellow, bleed, or find it hard to breathe.'
            : 'Drink safe or boiled water and finish your antibiotic. Wash hands before eating. Go to a hospital if you see blood in your stool or cannot keep fluids down.';
          if (pu) A.notify(pu.username, 'info', 'Care tips from your nurse', body);
          c.timeline.push({ date: A.today(), text: 'Care tips sent' + ' by SMS' });
          A.log('Update', c.id, 'Care tips sent'); A.save(); A.render(); A.toast('Care tips sent to ' + A.pname(c.patientId) + ' by SMS');
        },
        recover: () => { const c = A.caseById(ST().sel); A.confirm({ title: 'Mark ' + A.pname(c.patientId) + ' as recovered?', body: 'The case closes and leaves the "Under care" list. You can reopen it later.', ok: 'Mark recovered', onOk: () => { c.care = 'Recovered'; c.outcome = 'Recovered'; c.timeline.push({ date: A.today(), text: 'Recovered' }); A.log('Update', c.id, 'Marked recovered'); A.toast(c.id + ' closed as recovered'); } }); },
        reopen: () => { const c = A.caseById(ST().sel); c.care = 'Under treatment'; c.outcome = 'Ongoing treatment'; c.timeline.push({ date: A.today(), text: 'Case reopened' }); A.log('Update', c.id, 'Reopened'); A.save(); ST().tab = 'active'; A.render(); },
        advisory: () => {
          const cl = cluster(list());
          const br = Array.from(new Set(cl.br.concat(['San Isidro', 'Bula'])));
          A.confirm({ title: 'Send flood advisory?', body: 'App users in ' + br.join(', ') + ' get a notice about leptospirosis: avoid wading in flood water, wear boots, and see a doctor for fever after a flood.', ok: 'Send advisory',
            onOk: () => {
              br.forEach(b => A.db.notifications.unshift({ id: 'N' + Date.now() + b.length, username: '*', brgy: b, type: 'risk', title: 'Flood advisory: leptospirosis', body: 'Avoid wading in flood water. Wear boots. If you get a fever within 2 weeks after a flood, go to a health center and say you were in flood water.', date: A.today(), time: A.now(), read: false }));
              flags()[cl.key] = 'Advisory sent ' + A.fmtShort(A.today());
              A.log('Create', 'Advisory', 'Flood advisory to ' + br.join(', ')); A.toast('Advisory sent by SMS to registered patients in ' + br.length + ' barangays');
            } });
        },
        report: () => {
          const cl = cluster(list());
          const to = isAdmin() ? 'CESU' : F();
          A.confirm({ title: isAdmin() ? 'Report cluster to CESU?' : 'Tell the co-admin?', body: cl.n + ' salmonellosis cases are linked to ' + cl.src + '. ' + (isAdmin() ? 'CESU gets an alert with the case numbers so they can test the water source.' : 'The co-admin sees an alert on their dashboard and can report it to CESU.'), ok: isAdmin() ? 'Send report' : 'Send alert',
            onOk: () => {
              A.alert(to, 'Salmonellosis cluster from ' + A.center(F()).name + ': ' + cl.n + ' cases linked to ' + cl.src + '.', '#/s/salmo');
              flags()[cl.key] = isAdmin() ? 'Reported to CESU' : 'Co-admin told';
              A.log('Create', 'Cluster', cl.n + ' cases linked to ' + cl.src + (isAdmin() ? ', reported to CESU' : ', co-admin alerted')); A.toast(isAdmin() ? 'Reported to CESU' : 'Co-admin alerted');
            } });
        }
      }
    };
  }
  A.routes['/s/lepto'] = diseasePage('lepto');
  A.routes['/s/salmo'] = diseasePage('salmo');

  /* =========================================================
     STAFF & ACCOUNTS (admin)
     ========================================================= */
  const AC = () => A.ui.acc || (A.ui.acc = { tab: 'nurses', q: '' });
  A.fullName = v => [v.first, v.mid, v.last].filter(Boolean).join(' ') + (v.suffix ? ' ' + v.suffix : '');
  A.accountModal = function (opt) {
    // opt: { role: 'nurse' | 'coadmin', centerId (fixed) or null to choose, title, prefill }
    const isOwner = opt.role === 'coadmin';
    const choices = () => A.db.centers.filter(f => f.active && A.centerStatus(f) === 'Accredited' && (!isOwner || !f.ownerUser || !A.userBy(f.ownerUser)));
    A.modal({
      wide: true, state: { vals: Object.assign({ centerId: opt.centerId || '' }, opt.prefill || {}) },
      render: s => {
        const v = s.vals, bad = k => s.tried && !v[k];
        const taken = v.username && A.userBy(v.username.toLowerCase());
        const prcReq = !isOwner;
        return '<h2>' + e(opt.title) + '</h2><p class="sub">' + (isOwner ? 'The owner of an accredited center becomes its Co-Admin. They add their own nurses and handle transfers.' : 'Basic information for profiling by the CHO / CESU. ') + ' The account starts with the temporary password <b>1234</b>.</p>' +
          '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px">' +
          (opt.centerId ? '<p class="note" style="margin:0">Center: <b>' + e(A.center(opt.centerId).name) + '</b></p>' : '<h3 class="sec-title">Center</h3><div class="form-grid">' + A.field('centerId', 'Accredited center', v.centerId, { req: true, bad: bad('centerId'), options: choices().map(f => [f.id, f.name + ' · ' + f.brgy]), placeholder: choices().length ? 'Select' : 'No accredited center without an owner account', attrs: 'data-change="rerender"' }) + '</div>') +
          '<h3 class="sec-title">Full name</h3><div class="form-grid c4">' +
          A.field('first', 'First name', v.first, { req: true, bad: bad('first') }) + A.field('mid', 'Middle name', v.mid) + A.field('last', 'Last name', v.last, { req: true, bad: bad('last') }) + A.field('suffix', 'Suffix', v.suffix, { options: ['Jr.', 'Sr.', 'II', 'III', 'IV'], placeholder: 'None' }) + '</div>' +
          '<h3 class="sec-title">Personal information</h3><div class="form-grid c4">' +
          A.field('sex', 'Gender', v.sex, { req: true, bad: bad('sex'), options: ['Male', 'Female'] }) +
          A.field('dob', 'Birthdate', v.dob, { req: true, type: 'date', max: A.today(), bad: bad('dob') || (s.tried && v.dob && A.age(v.dob) < 18), hint: v.dob ? A.age(v.dob) + ' years old' : '' }) +
          A.field('civil', 'Civil status', v.civil, { options: ['Single', 'Married', 'Widowed', 'Separated'], placeholder: 'Select' }) +
          A.field('position', 'Position / designation', v.position || (isOwner ? 'Owner' : 'Nurse'), {}) + '</div>' +
          '<h3 class="sec-title">Contact</h3><div class="form-grid c3">' +
          A.field('mobile', 'Mobile number', v.mobile, { req: true, type: 'tel', bad: bad('mobile') || (s.tried && v.mobile && !A.validMobile(v.mobile)), ph: '09XX XXX XXXX' }) +
          A.field('email', 'Email', v.email, { req: true, type: 'email', bad: bad('email') || (s.tried && v.email && !/^\S+@\S+\.\S+$/.test(v.email)) }) + '</div>' +
          '<h3 class="sec-title">License</h3><div class="form-grid c3">' +
          A.field('prc', 'PRC license no.', v.prc, { req: prcReq, bad: prcReq && bad('prc'), hint: 'Professional Regulation Commission (PRC) license.' + (isOwner ? ' Leave blank if the owner is not a licensed professional.' : '') }) +
          A.field('prcValid', 'License valid until', v.prcValid, { type: 'date', req: prcReq, bad: prcReq && (bad('prcValid') || (s.tried && v.prcValid && v.prcValid < A.today())) }) + '</div>' +
          '<h3 class="sec-title">Full address</h3><div class="form-grid c4">' + A.addrFields(v, { req: true, tried: s.tried }) + '</div>' +
          '<h3 class="sec-title">Sign in</h3><div class="form-grid c3">' + A.field('username', 'Username', v.username, { req: true, bad: bad('username') || !!taken, hint: 'Lowercase, no spaces.' }) + '</div>' +
          (taken ? '<p class="err-text" role="alert">That username is taken.</p>' : '') + (s.err ? '<p class="err-text" role="alert">' + e(s.err) + '</p>' : '') +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary">Create account</button></div></form>';
      },
      actions: {
        rerender: () => A.renderModal(),
        save: v => {
          const m = A.modalState; m.state.vals = v;
          const req = ['first', 'last', 'sex', 'dob', 'mobile', 'email', 'brgy', 'username'].concat(opt.centerId ? [] : ['centerId']).concat(isOwner ? [] : ['prc', 'prcValid']);
          const miss = A.missing(v, req), uname = (v.username || '').toLowerCase().replace(/\s/g, '');
          const err = miss.length || !A.purokOk(v) ? 'Fill in all fields marked *.' : !A.validMobile(v.mobile) ? 'Mobile number must have 11 digits and start with 09.' : !/^\S+@\S+\.\S+$/.test(v.email) ? 'Check the email address.' : A.age(v.dob) < 18 ? 'The birthdate makes this person younger than 18.' : (!isOwner && v.prcValid < A.today()) ? 'The PRC license has expired.' : A.userBy(uname) ? 'That username is taken.' : '';
          if (err) { m.state.tried = true; m.state.err = err; A.renderModal(); return; }
          A.resolvePurok(v);
          const cen = opt.centerId || v.centerId;
          A.db.users.push({ username: uname, password: '1234', role: opt.role, name: A.fullName(v), first: v.first, mid: v.mid, lastName: v.last, suffix: v.suffix, sex: v.sex, dob: v.dob, civil: v.civil, position: v.position, address: { houseNo: v.houseNo, street: v.street, purok: v.purok || '', brgy: v.brgy }, centerId: cen, email: v.email, mobile: v.mobile.replace(/\D/g, ''), prc: v.prc, prcValid: v.prcValid, active: true, last: '', mustChange: true, createdBy: A.user.username, created: A.today() });
          if (isOwner) { const c = A.center(cen); c.ownerUser = uname; c.owner = A.fullName(v); c.ownerMobile = v.mobile.replace(/\D/g, ''); c.ownerEmail = v.email; }
          A.log('Create', 'Account', (isOwner ? 'Co-Admin (owner)' : 'Nurse') + ' account ' + uname + ' for ' + A.center(cen).name);
          A.closeModal(); A.save(); A.render(); A.toast('Account ' + uname + ' created. Temporary password: 1234');
        }
      }
    });
  };
  A.userOps = {
    reset: u => A.confirm({ title: 'Reset password for ' + u.name + '?', body: 'The password becomes 1234 and the account is unlocked. Tell the person to change it after signing in.', ok: 'Reset password', onOk: () => { u.password = '1234'; u.locked = false; u.fails = 0; u.mustChange = true; A.log('Update', u.username, 'Password reset'); A.toast('Password for ' + u.username + ' reset to 1234'); } }),
    toggle: u => A.confirm({ title: (u.active ? 'Deactivate ' : 'Reactivate ') + u.name + '?', body: u.active ? 'They can no longer sign in. Their records stay.' : 'They can sign in again with their current password.', ok: u.active ? 'Deactivate' : 'Reactivate', danger: u.active, onOk: () => { u.active = !u.active; A.log('Update', u.username, u.active ? 'Account reactivated' : 'Account deactivated'); A.toast(u.name + (u.active ? ' reactivated' : ' deactivated')); } }),
    unlock: u => { u.locked = false; u.fails = 0; A.log('Update', u.username, 'Account unlocked'); A.save(); A.render(); A.toast(u.name + ' unlocked'); }
  };
  A.routes['/s/accounts'] = {
    roles: ['coadmin'], layout: 'staff', nav: 'accounts', title: 'Staff & accounts',
    render() {
      const s = AC(), q = s.q.toLowerCase();
      const nurses = A.db.users.filter(u => u.role === 'nurse' && u.centerId === F());
      const pats = A.db.users.filter(u => u.role === 'patient' && u.patientId && (A.patient(u.patientId) || {}).centerId === F());
      const noAcc = A.facPatients().filter(p => p.account !== 'Web account');
      const match = u => !q || (u.name + ' ' + u.username + ' ' + u.mobile).toLowerCase().includes(q);
      const st = u => !u.active ? 'Deactivated' : u.locked ? 'Locked' : 'Active';
      let body;
      if (s.tab === 'nurses') {
        body = '<table class="t"><thead><tr><th>Name</th><th>Sex / Age</th><th>Address</th><th>Username</th><th>PRC no.</th><th>Mobile</th><th>Last sign in</th><th>Status</th><th class="num">Action</th></tr></thead><tbody>' +
          nurses.filter(match).map(u => '<tr><td style="font-weight:500">' + e(u.name) + '</td><td>' + e((u.sex || '—').charAt(0)) + ' / ' + A.age(u.dob) + '</td><td>' + e(A.addrText(u.address)) + '</td><td>' + e(u.username) + '</td><td>' + e(u.prc || '—') + '</td><td>' + e(u.mobile) + '</td><td>' + e(u.last ? A.fmtShort(u.last) : 'Never') + '</td><td>' + A.sbadge(st(u)) + '</td><td><div class="row-actions">' +
            (u.locked ? '<button class="btn btn-outline btn-sm" data-act="unlock" data-u="' + e(u.username) + '">Unlock</button>' : '') +
            '<button class="btn btn-ghost btn-sm" data-act="reset" data-u="' + e(u.username) + '">Reset password</button><button class="btn ' + (u.active ? 'btn-danger-outline' : 'btn-outline') + ' btn-sm" data-act="toggle" data-u="' + e(u.username) + '">' + (u.active ? 'Deactivate' : 'Reactivate') + '</button></div></td></tr>').join('') + '</tbody></table>';
      } else if (s.tab === 'patients') {
        body = '<table class="t"><thead><tr><th>Name</th><th>Username</th><th>Patient no.</th><th>Mobile</th><th>Last sign in</th><th>Status</th><th class="num">Action</th></tr></thead><tbody>' +
          pats.filter(match).map(u => '<tr><td style="font-weight:500">' + e(u.name) + '</td><td>' + e(u.username) + '</td><td>' + e(u.patientId) + '</td><td>' + e(u.mobile) + '</td><td>' + e(u.last ? A.fmtShort(u.last) : 'Never') + '</td><td>' + A.sbadge(st(u)) + '</td><td><div class="row-actions">' +
            (u.locked ? '<button class="btn btn-outline btn-sm" data-act="unlock" data-u="' + e(u.username) + '">Unlock</button>' : '') +
            '<button class="btn btn-ghost btn-sm" data-act="reset" data-u="' + e(u.username) + '">Reset password</button></div></td></tr>').join('') + '</tbody></table>';
      } else {
        body = '<table class="t"><thead><tr><th>Patient</th><th>Patient no.</th><th>Mobile</th><th>Account</th><th class="num">Action</th></tr></thead><tbody>' +
          noAcc.filter(p => !q || (p.first + ' ' + p.last + ' ' + p.id).toLowerCase().includes(q)).map(p => '<tr><td style="font-weight:500">' + e(A.pname(p)) + '</td><td>' + e(p.id) + '</td><td>' + e(p.mobile || '—') + '</td><td>' + A.sbadge(p.account) + '</td><td><div class="row-actions"><button class="btn btn-outline btn-sm" data-act="link" data-id="' + e(p.id) + '"' + (p.mobile ? '' : ' disabled') + '>' + (p.account === 'Link sent' ? 'Resend SMS' : 'Send activation SMS') + '</button></div></td></tr>').join('') + '</tbody></table>';
      }
      return A.pageHead('Staff & accounts', 'Nurse accounts and patient portal accounts for ' + e(A.center(F()).name) + '.', '<button class="btn btn-primary" data-act="add">+ Add nurse</button>') +
        '<section class="card">' + A.tabs([['nurses', 'Nurses · ' + nurses.length], ['patients', 'Patient portal accounts · ' + pats.length], ['noacc', 'Patients without an account · ' + noAcc.length]], s.tab) +
        '<label class="sr-only" for="acq">Search</label><input class="inp" id="acq" type="search" placeholder="Search name, username or mobile" value="' + e(s.q) + '" data-input="q">' +
        '<div class="table-wrap">' + body + '</div></section>';
    },
    actions: {
      tab: d => { AC().tab = d.t; A.render(); }, q: v => { AC().q = v; A.render(); },
      add: () => A.accountModal({ role: 'nurse', centerId: F(), title: 'Add nurse' }),
      reset: d => A.userOps.reset(A.userBy(d.u)), toggle: d => A.userOps.toggle(A.userBy(d.u)), unlock: d => A.userOps.unlock(A.userBy(d.u)),
      link: d => { A.sendActivation(A.patient(d.id)); A.render(); }
    }
  };

  /* =========================================================
     TRANSFERS (admin). from = center that has the patient now,
     to = center that asked for the patient.
     ========================================================= */
  A.approveTransfer = function (t) {
    t.status = 'Approved'; t.decidedAt = A.today(); t.decidedBy = A.user.name;
    const p = A.patient(t.patientId); if (p) p.centerId = t.to;
    A.db.cases.forEach(c => { if (c.patientId === t.patientId && !c.history && c.care !== 'Recovered') c.centerId = t.to; });
    A.db.doses.forEach(d => { if (d.patientId === t.patientId && d.status !== 'Given') d.centerId = t.to; });
    const pu = A.patientUser(t.patientId);
    if (pu) A.notify(pu.username, 'link', 'Your record moved to ' + A.center(t.to).name, 'Your next doses and follow-ups are now at ' + A.center(t.to).name + '. Your schedule stays the same.');
    A.alert(t.to, 'Transfer ' + t.id + ' approved. ' + A.pname(t.patientId) + ' is now your patient.', '#/s/patients');
    A.log('Transfer', t.id, 'Approved: ' + A.pname(t.patientId) + ' to ' + A.center(t.to).name);
  };
  A.declineModal = function (t) {
    A.modal({
      state: { vals: { note: '' } },
      render: s => '<h2>Decline ' + e(t.id) + '</h2><p class="sub">' + e(A.center(t.to).name) + ' asked for ' + e(A.pname(t.patientId)) + '.</p><form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px">' +
        A.field('note', 'Reason', s.vals.note, { type: 'textarea', rows: 2, req: true, bad: s.tried && !s.vals.note, ph: 'e.g. The patient is mid-series here.' }) +
        (s.tried && !s.vals.note ? '<p class="err-text" role="alert">Give a reason so the other center knows why.</p>' : '') +
        '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-danger">Decline</button></div></form>',
      actions: {
        save: v => {
          const m = A.modalState; m.state.vals = v;
          if (!v.note) { m.state.tried = true; A.renderModal(); return; }
          t.status = 'Declined'; t.note = v.note; t.decidedAt = A.today(); t.decidedBy = A.user.name;
          A.alert(t.to, 'Transfer ' + t.id + ' for ' + A.pname(t.patientId) + ' was declined: ' + v.note, '#/s/transfers');
          A.log('Transfer', t.id, 'Declined: ' + v.note);
          A.closeModal(); A.save(); A.render(); A.toast(t.id + ' declined');
        }
      }
    });
  };
  function requestModal() {
    A.modal({
      wide: true, state: { q: '', pid: '', vals: { reason: '' } },
      render: s => {
        const q = s.q.toLowerCase();
        const pool = A.db.patients.filter(p => !p.archivedHistory && p.centerId !== F() && (!q || (p.first + ' ' + p.last + ' ' + p.id + ' ' + p.mobile).toLowerCase().includes(q))).slice(0, 8);
        const open = A.db.transfers.find(t => t.patientId === s.pid && t.status === 'Pending');
        return '<h2>Request a patient</h2><p class="sub">Ask another center to move a patient\'s record to ' + e(A.center(F()).name) + '. Their co-admin (owner) approves it.</p>' +
          '<label class="field" for="rq"><span>Search patient name, number or mobile</span><input class="inp" id="rq" type="search" data-input="q" value="' + e(s.q) + '" placeholder="e.g. Lim or P-0954"></label>' +
          '<div style="display:flex;flex-direction:column;gap:6px">' + (pool.length ? pool.map(p => '<button type="button" class="opt' + (s.pid === p.id ? ' on' : '') + '" data-act="choose" data-id="' + e(p.id) + '" style="min-height:48px;font-size:14px"><span class="mk"></span><span><b style="font-weight:500">' + e(A.pname(p)) + '</b> · ' + e(p.id) + '<span class="sub2">' + e(A.center(p.centerId).name) + ' · ' + e(p.brgy) + '</span></span></button>').join('') : '<p class="muted" style="margin:0">No patient matches.</p>') + '</div>' +
          '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px">' +
          A.field('reason', 'Reason', s.vals.reason, { options: ['Moved near our center', 'Works near our center', 'Patient asked', 'Closer for the remaining doses'], req: true, bad: s.tried && !s.vals.reason }) +
          (open ? '<p class="warn" style="margin:0">There is already a pending request for this patient (' + e(open.id) + ').</p>' : '') +
          (s.tried && (!s.pid || !s.vals.reason) ? '<p class="err-text" role="alert">Choose a patient and a reason.</p>' : '') +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary"' + (open ? ' disabled' : '') + '>Send request</button></div></form>';
      },
      actions: {
        q: v => { A.modalState.state.q = v; A.renderModal(); const i = A.$('#rq'); if (i) { i.focus(); i.setSelectionRange(v.length, v.length); } },
        choose: d => { A.modalState.state.pid = d.id; A.renderModal(); },
        save: v => {
          const m = A.modalState; m.state.vals = v;
          if (!m.state.pid || !v.reason) { m.state.tried = true; A.renderModal(); return; }
          const p = A.patient(m.state.pid), id = A.nextId('transfer');
          A.db.transfers.unshift({ id, patientId: p.id, from: p.centerId, to: F(), reason: v.reason, status: 'Pending', date: A.today(), note: '' });
          A.alert(p.centerId, A.center(F()).name + ' asked for ' + A.pname(p) + ' (' + id + ').', '#/s/transfers');
          A.log('Transfer', id, 'Requested ' + A.pname(p) + ' from ' + A.center(p.centerId).name);
          A.closeModal(); A.save(); A.render(); A.toast('Request ' + id + ' sent to ' + A.center(p.centerId).name);
        }
      }
    });
  }
  A.transferRow = (t, acts) => '<tr><td>' + e(t.id) + '</td><td style="font-weight:500">' + e(A.pname(t.patientId)) + '<span class="sub2">' + e(t.patientId) + '</span></td><td>' + e(A.center(t.from).name) + '</td><td>' + e(A.center(t.to).name) + '</td><td>' + e(t.reason) + (t.note ? '<span class="sub2">' + e(t.note) + '</span>' : '') + '</td><td>' + e(A.fmtShort(t.date)) + '</td><td>' + A.sbadge(t.status) + '</td><td><div class="row-actions">' + (acts || '') + '</div></td></tr>';
  A.TRANSFER_HEAD = '<thead><tr><th>No.</th><th>Patient</th><th>From (has the record)</th><th>To (asked)</th><th>Reason</th><th>Date</th><th>Status</th><th class="num">Action</th></tr></thead>';
  A.routes['/s/transfers'] = {
    roles: ['coadmin'], layout: 'staff', nav: 'transfers', title: 'Transfers',
    render() {
      const s = A.ui.tr || (A.ui.tr = { tab: 'in' });
      const inc = A.db.transfers.filter(t => t.from === F()), out = A.db.transfers.filter(t => t.to === F());
      const rows = s.tab === 'in' ? inc : out;
      return A.pageHead('Transfers', 'Move a patient\'s record between centers. Doses and open cases move with the patient.', '<button class="btn btn-primary" data-act="req">Request a patient</button>') +
        '<section class="card">' + A.tabs([['in', 'Asked of us · ' + inc.filter(t => t.status === 'Pending').length + ' pending'], ['out', 'Our requests · ' + out.length]], s.tab) +
        '<div class="table-wrap"><table class="t">' + A.TRANSFER_HEAD + '<tbody>' +
        rows.map(t => A.transferRow(t, t.status !== 'Pending' ? '' : s.tab === 'in' ? '<button class="btn btn-primary btn-sm" data-act="ok" data-id="' + t.id + '">Approve</button><button class="btn btn-ghost btn-sm" data-act="no" data-id="' + t.id + '">Decline</button>' : '<button class="btn btn-ghost btn-sm" data-act="cancel" data-id="' + t.id + '">Cancel</button>')).join('') +
        '</tbody></table>' + (rows.length ? '' : '<p class="empty">No transfers here.</p>') + '</div></section>';
    },
    actions: {
      tab: d => { A.ui.tr.tab = d.t; A.render(); },
      req: () => requestModal(),
      ok: d => { const t = A.db.transfers.find(x => x.id === d.id); A.confirm({ title: 'Approve ' + t.id + '?', body: A.pname(t.patientId) + ' and their remaining doses and open cases move to ' + A.center(t.to).name + '. They no longer show in your lists.', ok: 'Approve transfer', onOk: () => { A.approveTransfer(t); A.toast(A.pname(t.patientId) + ' moved to ' + A.center(t.to).name); } }); },
      no: d => A.declineModal(A.db.transfers.find(x => x.id === d.id)),
      cancel: d => { const t = A.db.transfers.find(x => x.id === d.id); A.confirm({ title: 'Cancel ' + t.id + '?', body: 'The request is withdrawn.', ok: 'Cancel request', danger: true, onOk: () => { t.status = 'Cancelled'; A.log('Transfer', t.id, 'Cancelled'); A.toast(t.id + ' cancelled'); } }); }
    }
  };

  /* =========================================================
     MONTHLY REPORT (admin)
     ========================================================= */
  A.monthOptions = n => { const out = []; const d = new Date(); d.setDate(1); for (let i = 0; i < (n || 6); i++) { out.push(A.iso(d).slice(0, 7)); d.setMonth(d.getMonth() - 1); } return out; };
  A.reportData = function (fac, month) {
    const inMonth = A.db.cases.filter(c => (!fac || c.centerId === fac) && c.status !== 'Draft' && A.month(c.createdAt) === month);
    const ver = inMonth.filter(c => c.status === 'Verified');
    const rab = ver.filter(c => c.disease === 'rabies');
    const sexOf = c => (A.patient(c.patientId) || {}).sex;
    const cat = ['I', 'II', 'III'].map(k => { const r = rab.filter(c => c.category === k); return [k, r.filter(c => sexOf(c) === 'Male').length, r.filter(c => sexOf(c) === 'Female').length, r.length]; });
    const under15 = rab.filter(c => { const a = A.age((A.patient(c.patientId) || {}).dob); return a !== '—' && a < 15; }).length;
    const animals = ['Dog', 'Cat', 'Other'].map(k => [k, rab.filter(c => (c.data.animal || 'Other') === k).length]);
    const rig = rab.filter(c => c.data.rig && ['Not needed', 'Not indicated', 'Not available yet'].indexOf(c.data.rig) < 0).length;
    const cls = dz => ['Suspect', 'Probable', 'Confirmed'].map(k => [k, ver.filter(c => c.disease === dz && c.classification === k).length]);
    const deaths = ver.filter(c => c.care === 'Died' || c.outcome === 'Died').length;
    return { inMonth, ver, unverified: inMonth.filter(c => c.status !== 'Verified'), rab, cat, under15, animals, rig, lepto: cls('lepto'), salmo: cls('salmo'), deaths };
  };
  A.reportTables = function (r) {
    const tbl = (head, rows) => '<table class="t"><thead><tr>' + head.map((h, i) => '<th' + (i ? ' class="num"' : '') + '>' + e(h) + '</th>').join('') + '</tr></thead><tbody>' + rows.map(row => '<tr>' + row.map((v, i) => '<td' + (i ? ' class="num"' : '') + '>' + e(v) + '</td>').join('') + '</tr>').join('') + '</tbody></table>';
    return '<div class="grid g2"><section class="card"><h2>Rabies exposures by category</h2>' + tbl(['Category', 'Male', 'Female', 'Total'], r.cat.map(c => ['Category ' + c[0], c[1], c[2], c[3]]).concat([['Total', r.cat.reduce((n, c) => n + c[1], 0), r.cat.reduce((n, c) => n + c[2], 0), r.rab.length]])) +
      '<div class="kv-grid">' + kv('Under 15 years old', String(r.under15)) + kv('Given immune globulin', String(r.rig)) + '</div></section>' +
      '<section class="card"><h2>Biting animal</h2>' + tbl(['Animal', 'Cases'], r.animals) + '</section>' +
      '<section class="card"><h2>Leptospirosis</h2>' + tbl(['Classification', 'Cases'], r.lepto) + '</section>' +
      '<section class="card"><h2>Salmonellosis</h2>' + tbl(['Classification', 'Cases'], r.salmo) + '<div class="kv-grid">' + kv('Deaths, all diseases', String(r.deaths)) + '</div></section></div>';
  };
  A.reportCSV = function (r, label) {
    const rows = [['Report', label], [], ['Rabies category', 'Male', 'Female', 'Total']].concat(r.cat.map(c => ['Category ' + c[0], c[1], c[2], c[3]]))
      .concat([['Under 15', r.under15], ['Given RIG', r.rig], [], ['Animal', 'Cases']]).concat(r.animals)
      .concat([[], ['Leptospirosis', 'Cases']]).concat(r.lepto).concat([[], ['Salmonellosis', 'Cases']]).concat(r.salmo).concat([[], ['Deaths', r.deaths]]);
    return rows;
  };
  A.routes['/s/reports'] = {
    roles: ['coadmin'], layout: 'staff', nav: 'reports', title: 'Monthly report',
    render() {
      const s = A.ui.rep || (A.ui.rep = { month: A.month(), ack: false });
      const r = A.reportData(F(), s.month), rec = A.db.reports.find(x => x.centerId === F() && x.month === s.month);
      const sent = rec && rec.status === 'Submitted';
      const hist = A.db.reports.filter(x => x.centerId === F()).sort((a, b) => a.month < b.month ? 1 : -1);
      return A.pageHead('Monthly report', 'Counts come from verified cases. Submit by the 5th of the next month.',
        '<label class="sr-only" for="rm">Month</label><select class="inp" id="rm" style="width:auto" data-change="month">' + A.monthOptions(6).map(m => '<option value="' + m + '"' + (m === s.month ? ' selected' : '') + '>' + A.fmtMonth(m) + '</option>').join('') + '</select>' +
        '<button class="btn btn-outline" data-act="csv">Download CSV</button><button class="btn btn-ghost" data-act="print">Print</button>') +
        (sent ? '<div class="okbox">Submitted on ' + e(A.fmt(rec.at)) + ' by ' + e(rec.by) + '. The City Health Office can see it.</div>'
          : r.unverified.length ? '<div class="warn" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap"><span>' + r.unverified.length + ' case' + (r.unverified.length > 1 ? 's' : '') + ' in ' + e(A.fmtMonth(s.month)) + ' are not verified yet, so they are not counted.</span><a class="btn btn-outline btn-sm" href="#/s/cases">Go to verification</a></div>' : '') +
        '<section class="grid g4"><div class="stat"><span class="k">Verified cases</span><span class="v">' + r.ver.length + '</span><span class="s">' + e(A.fmtMonth(s.month)) + '</span></div><div class="stat"><span class="k">Rabies exposures</span><span class="v">' + r.rab.length + '</span><span class="s">Category III: ' + r.cat[2][3] + '</span></div><div class="stat"><span class="k">Leptospirosis</span><span class="v">' + r.lepto.reduce((n, x) => n + x[1], 0) + '</span><span class="s">Confirmed ' + r.lepto[2][1] + '</span></div><div class="stat"><span class="k">Salmonellosis</span><span class="v">' + r.salmo.reduce((n, x) => n + x[1], 0) + '</span><span class="s">Confirmed ' + r.salmo[2][1] + '</span></div></section>' +
        A.reportTables(r) +
        '<div class="split"><section class="card"><h2>Submit to the City Health Office</h2>' + (sent ? '<p class="muted" style="margin:0">This month is already submitted.</p>' :
          '<label class="check"><input type="checkbox" data-change="ack"' + (s.ack ? ' checked' : '') + '><span>I checked these counts against our logbook and they are correct.</span></label>' +
          (s.tried && !s.ack ? '<p class="err-text" role="alert">Tick the box to confirm the counts.</p>' : '') +
          '<div class="actions"><button class="btn btn-primary" data-act="submit">Submit report</button></div>') + '</section>' +
        '<section class="card"><h2>History</h2>' + hist.map(h => '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line-soft)"><span>' + e(A.fmtMonth(h.month)) + '</span>' + A.sbadge(h.status === 'Submitted' ? 'Submitted' : 'Draft') + '</div>').join('') + '</section></div>';
    },
    actions: {
      month: v => { Object.assign(A.ui.rep, { month: v, ack: false, tried: false }); A.render(); },
      ack: v => { A.ui.rep.ack = v; A.render(); },
      csv: () => { const s = A.ui.rep; A.downloadCSV('report-' + F() + '-' + s.month + '.csv', A.reportCSV(A.reportData(F(), s.month), A.center(F()).name + ', ' + A.fmtMonth(s.month))); },
      print: () => window.print(),
      submit: () => {
        const s = A.ui.rep;
        if (!s.ack) { s.tried = true; A.render(); return; }
        let rec = A.db.reports.find(x => x.centerId === F() && x.month === s.month);
        if (!rec) { rec = { centerId: F(), month: s.month }; A.db.reports.push(rec); }
        Object.assign(rec, { status: 'Submitted', at: A.today(), by: A.user.name });
        A.log('Create', 'Report', A.fmtMonth(s.month) + ' report submitted');
        A.save(); A.render(); A.toast(A.fmtMonth(s.month) + ' report submitted');
      }
    }
  };

  /* Risk map, XAI and early warnings are in js/risk.js (v4). */


  /* =========================================================
     ACTIVITY LOG (admin) — also used by the CHO/CESU Admin
     ========================================================= */
  A.auditView = function (center) {
    const s = A.ui.audit || (A.ui.audit = { q: '', act: '', page: 0 });
    const q = s.q.toLowerCase(), per = 15;
    const rows = A.db.audit.filter(a => (!center || a.centerId === center) && (!s.act || a.action === s.act) && (!q || (a.user + ' ' + a.record + ' ' + a.details).toLowerCase().includes(q)));
    const acts = Array.from(new Set(A.db.audit.map(a => a.action))).sort();
    if (s.page * per >= rows.length) s.page = 0;
    return '<section class="card"><div style="display:flex;gap:10px;flex-wrap:wrap"><label class="sr-only" for="aud">Search</label><input class="inp" id="aud" type="search" style="flex:1;min-width:200px" placeholder="Search user, record or details" value="' + e(s.q) + '" data-input="aq">' +
      '<label class="sr-only" for="aua">Action</label><select class="inp" id="aua" style="width:auto" data-change="aact"><option value="">All actions</option>' + acts.map(a => '<option' + (a === s.act ? ' selected' : '') + '>' + e(a) + '</option>').join('') + '</select></div>' +
      '<div class="table-wrap"><table class="t"><thead><tr><th>Date</th><th>Time</th><th>User</th><th>Role</th>' + (center ? '' : '<th>Center</th>') + '<th>Action</th><th>Record</th><th>Details</th></tr></thead><tbody>' +
      rows.slice(s.page * per, (s.page + 1) * per).map(a => '<tr><td>' + e(A.fmtShort(a.date)) + '</td><td>' + e(a.time) + '</td><td style="font-weight:500">' + e(a.user) + '</td><td>' + e(a.role) + '</td>' + (center ? '' : '<td>' + e(a.centerId === '—' ? '—' : A.center(a.centerId).name) + '</td>') + '<td>' + A.badge(a.action, a.action === 'Delete' ? 'danger' : a.action === 'Create' ? 'green' : a.action === 'Login' ? 'grey' : 'navy') + '</td><td>' + e(a.record) + '</td><td>' + e(a.details) + '</td></tr>').join('') +
      '</tbody></table>' + (rows.length ? '' : '<p class="empty">No activity matches.</p>') + '</div>' + A.pager(rows.length, s.page, per) + '</section>';
  };
  A.auditActs = center => ({
    aq: v => { A.ui.audit.q = v; A.ui.audit.page = 0; A.render(); },
    aact: v => { A.ui.audit.act = v; A.ui.audit.page = 0; A.render(); },
    page: d => { A.ui.audit.page = Math.max(0, +d.p); A.render(); },
    csv: () => {
      const fac = typeof center === 'function' ? center() : center;
      A.downloadCSV('activity-log.csv', [['Date', 'Time', 'User', 'Role', 'Center', 'Action', 'Record', 'Details']].concat(A.db.audit.filter(a => !fac || a.centerId === fac).map(a => [a.date, a.time, a.user, a.role, a.centerId, a.action, a.record, a.details])));
    }
  });
  A.routes['/s/audit'] = {
    roles: ['coadmin'], layout: 'staff', nav: 'audit', title: 'Activity log',
    render() { return A.pageHead('Activity log', 'Everything staff and patients did in ' + e(A.center(F()).name) + '.', '<button class="btn btn-outline" data-act="csv">Export CSV</button>') + A.auditView(F()); },
    actions: A.auditActs(() => F())
  };
})(window.App);
