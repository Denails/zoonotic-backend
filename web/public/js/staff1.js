/* =========================================================
   staff1.js — Admin and Nurse: Dashboard, Patients, New Case
   ========================================================= */
(function (A) {
  'use strict';
  const e = A.esc;
  const STAFF = ['coadmin', 'nurse'];
  const F = () => A.user.centerId;
  const isAdmin = () => A.user.role === 'coadmin';
  const facPatients = () => A.db.patients.filter(p => p.centerId === F() && !p.archivedHistory);
  const facCases = () => A.db.cases.filter(c => c.centerId === F() && !c.history);
  const facDoses = () => A.db.doses.filter(d => d.centerId === F());
  A.facPatients = facPatients; A.facCases = facCases; A.facDoses = facDoses;

  /* ---------- dose operations (shared with Vaccinations) ---------- */
  A.doseOps = {
    give(id) {
      const d = A.db.doses.find(x => x.id === id); if (!d) return;
      d.status = 'Given'; d.givenAt = A.today(); d.givenBy = A.user.name;
      const pu = A.patientUser(d.patientId);
      const rest = A.db.doses.filter(x => x.caseId === d.caseId && x.status !== 'Given');
      const c = A.caseById(d.caseId);
      if (!rest.length && c) { c.outcome = 'Completed treatment'; c.care = 'Recovered'; }
      if (pu) A.notify(pu.username, 'ok', d.label + ' dose recorded', 'Your ' + d.label + ' dose was recorded by ' + A.user.name + '.' + (rest.length ? ' Next: ' + rest[0].label + ' on ' + A.fmtDay(rest[0].due) + '.' : ' You finished the series.'));
      A.log('Update', d.patientId, d.label + ' dose marked given');
      A.save(); A.toast(d.label + ' for ' + A.pname(d.patientId) + ' marked as given' + (rest.length ? '. ' + rest[0].label + ' reminder is scheduled.' : '. Series complete.'));
    },
    miss(id) {
      const d = A.db.doses.find(x => x.id === id); if (!d) return;
      d.status = 'Missed';
      const pu = A.patientUser(d.patientId);
      if (pu) A.notify(pu.username, 'rem', 'You missed your ' + d.label + ' dose', 'Please go to ' + A.center(d.centerId).name + ' as soon as you can. The vaccine works best on schedule.');
      A.log('Update', d.patientId, d.label + ' dose marked missed');
      A.save(); A.toast(A.pname(d.patientId) + ' marked as missed. They will get an SMS.');
    },
    undo(id) { const d = A.db.doses.find(x => x.id === id); if (d) { d.status = 'Due'; d.givenAt = ''; A.save(); } },
    remind(id) {
      const d = A.db.doses.find(x => x.id === id); if (!d) return;
      d.reminded = true;
      const pu = A.patientUser(d.patientId);
      if (pu) A.notify(pu.username, 'rem', 'Reminder: ' + d.label + ' dose', 'You missed your dose on ' + A.fmtShort(d.due) + '. Please come to ' + A.center(d.centerId).name + ' today.');
      A.log('Update', d.patientId, 'Reminder sent for ' + d.label);
      A.save(); A.toast('Reminder sent to ' + A.pname(d.patientId) + ' by SMS');
    },
    reschedule(d) {
      A.modal({
        state: { vals: { date: '', why: 'Patient asked', sms: true } },
        render: s => {
          const v = s.vals;
          return '<h2>Reschedule ' + e(d.label) + '</h2><p class="sub">' + e(A.pname(d.patientId)) + ' · was due ' + e(A.fmt(d.due)) + '</p>' +
            '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px">' +
            A.field('date', 'New date', v.date, { type: 'date', req: true, bad: s.tried && !v.date }) +
            A.field('why', 'Reason', v.why, { options: ['Patient asked', 'Patient is sick', 'Out of vaccine stock', 'Clinic closed'], placeholder: false }) +
            A.checkbox('sms', 'Send the new date to the patient by SMS', v.sms !== false) +
            '<p class="note" style="margin:0">Later doses in this series move by the same number of days.</p>' +
            (s.tried && !v.date ? '<p class="err-text" role="alert">Choose the new date.</p>' : '') +
            '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary">Save new date</button></div></form>';
        },
        actions: {
          save: (v) => {
            const m = A.modalState; m.state.vals = v;
            if (!v.date) { m.state.tried = true; A.renderModal(); return; }
            const shift = A.diffDays(v.date, d.due);
            A.db.doses.filter(x => x.caseId === d.caseId && x.status !== 'Given' && x.due >= d.due).forEach(x => { x.due = A.addDays(x.due, shift); if (x.status === 'Missed') x.status = 'Due'; });
            const pu = A.patientUser(d.patientId);
            if (pu && v.sms) A.notify(pu.username, 'rem', d.label + ' dose moved', 'Your ' + d.label + ' dose is now on ' + A.fmtDay(v.date) + ' at ' + A.center(d.centerId).name + '.');
            A.log('Update', d.patientId, d.label + ' moved to ' + v.date + ' (' + v.why + ')');
            A.closeModal(); A.save(); A.render(); A.toast(A.pname(d.patientId) + ' moved to ' + A.fmtShort(v.date) + (v.sms ? '. SMS sent.' : '.'));
          }
        }
      });
    }
  };

  /* =========================================================
     DASHBOARD
     ========================================================= */
  A.routes['/s/dashboard'] = {
    roles: STAFF, layout: 'staff', nav: 'dashboard', title: 'Dashboard',
    render() {
      const u = A.user, t = A.today();
      const doses = facDoses();
      const todays = doses.filter(d => d.due === t || (d.status === 'Given' && d.givenAt === t)).sort((a, b) => a.patientId < b.patientId ? -1 : 1);
      const missed = doses.filter(d => d.status === 'Missed');
      const cases = facCases();
      const week = cases.filter(c => c.status !== 'Draft' && A.diffDays(t, c.createdAt) < 7);
      const toVerify = cases.filter(c => c.status === 'Submitted');
      const mine = cases.filter(c => c.createdBy === u.username);
      const returned = mine.filter(c => c.status === 'Returned');
      const hour = new Date().getHours();
      const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
      const attn = [];
      if (isAdmin()) {
        if (toVerify.length) attn.push(['#/s/cases', toVerify.length + ' case' + (toVerify.length > 1 ? 's' : '') + ' waiting for verification']);
        const tr = A.db.transfers.filter(x => x.from === F() && x.status === 'Pending');
        tr.forEach(x => attn.push(['#/s/transfers', 'Transfer request from ' + A.center(x.to).name + ' for ' + A.pname(x.patientId)]));
        const rep = A.db.reports.find(r => r.centerId === F() && r.month === A.month());
        if (!rep || rep.status !== 'Submitted') attn.push(['#/s/reports', A.fmtMonth(A.month()) + ' report is due on the 5th of next month']);
      } else {
        returned.forEach(c => attn.push(['#/s/cases', c.id + ' was returned: ' + (c.returnNote || 'needs a fix')]));
        const drafts = mine.filter(c => c.status === 'Draft');
        if (drafts.length) attn.push(['#/s/cases', drafts.length + ' draft case' + (drafts.length > 1 ? 's' : '') + ' not submitted yet']);
      }
      const stock = (A.db.stock[F()] || {});
      Object.keys(stock).forEach(k => { if (stock[k] <= 5) attn.push(['#/s/vaccinations', k + ' is low (' + stock[k] + ' left)']); });
      const alerts = A.db.alerts.filter(a => a.centerId === F() && !a.read);
      return A.pageHead(greet + ', ' + u.name, e(A.center(F()).name) + ' · ' + e(A.fmtDay(t)) + ', ' + new Date().getFullYear(),
        '<a class="btn btn-outline" href="#/s/patients?walkin=1">Register patient</a><a class="btn btn-primary" href="#/s/newcase">+ New case</a>') +
        '<section class="grid g4" aria-label="Summary">' +
        '<a class="stat" href="#/s/vaccinations"><span class="k">Doses due today</span><span class="v">' + todays.length + '</span><span class="s">' + todays.filter(d => d.status === 'Given').length + ' given so far</span></a>' +
        '<a class="stat" href="#/s/vaccinations?tab=missed"><span class="k">Missed doses</span><span class="v" style="color:var(--danger)">' + missed.length + '</span><span class="s">Need a call or reminder</span></a>' +
        (isAdmin() ? '<a class="stat" href="#/s/cases"><span class="k">Cases to verify</span><span class="v">' + toVerify.length + '</span><span class="s">Submitted by your nurses</span></a>'
          : '<a class="stat" href="#/s/cases"><span class="k">Returned to you</span><span class="v" style="color:var(--danger)">' + returned.length + '</span><span class="s">Co-admin asked for a fix</span></a>') +
        '<a class="stat" href="#/s/cases"><span class="k">New cases this week</span><span class="v">' + week.length + '</span><span class="s">Rabies ' + week.filter(c => c.disease === 'rabies').length + ' · Lepto ' + week.filter(c => c.disease === 'lepto').length + ' · Salmonella ' + week.filter(c => c.disease === 'salmo').length + '</span></a></section>' +
        '<div class="split"><section class="card" aria-label="Today\'s doses"><div class="card-title"><h2>Today\'s doses</h2><a href="#/s/vaccinations" class="small">Full schedule</a></div>' +
        (todays.length ? '<div class="table-wrap"><table class="t"><thead><tr><th>Patient</th><th>Dose</th><th>Vaccine</th><th>Status</th><th class="num">Action</th></tr></thead><tbody>' +
          todays.map(d => '<tr><td><b style="font-weight:500">' + e(A.pname(d.patientId)) + '</b><span class="sub2">' + e(d.patientId) + '</span></td><td>' + e(d.label) + '</td><td>' + e(d.vaccine) + '</td><td>' + A.sbadge(d.status) + '</td><td><div class="row-actions">' +
            (d.status === 'Due' ? '<button class="btn btn-primary btn-sm" data-act="give" data-id="' + d.id + '">Mark given</button><button class="btn btn-ghost btn-sm" data-act="miss" data-id="' + d.id + '">Missed</button>' : '<button class="btn btn-ghost btn-sm" data-act="undo" data-id="' + d.id + '">Undo</button>') +
            '</div></td></tr>').join('') + '</tbody></table></div>' : '<p class="empty">No doses due today.</p>') + '</section>' +
        '<div style="display:flex;flex-direction:column;gap:16px">' +
        '<section class="card" aria-label="Needs your attention"><h2>Needs your attention</h2>' +
        alerts.map(a => '<div class="warn" style="display:flex;justify-content:space-between;gap:10px;align-items:center"><span>' + e(a.text) + '<span class="sub2">' + e(A.fmtShort(a.date)) + ' · ' + e(a.time) + '</span></span><button class="btn btn-ghost btn-sm" data-act="readAlert" data-id="' + a.id + '">Done</button></div>').join('') +
        (attn.length ? attn.map(x => '<a class="todo" href="' + x[0] + '"><span>' + e(x[1]) + '</span><span aria-hidden="true">›</span></a>').join('') : (alerts.length ? '' : '<p class="empty">You are all caught up.</p>')) + '</section>' +
        '<section class="card" aria-label="Missed doses"><h2>Missed doses</h2>' +
        (missed.length ? missed.map(d => '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:6px 0;border-bottom:1px solid var(--line-soft)"><div><b style="font-weight:500">' + e(A.pname(d.patientId)) + '</b><span class="sub2">' + e(d.label) + ' · missed ' + e(A.fmtShort(d.due)) + '</span></div>' +
          (d.reminded ? '<button class="btn btn-sm btn-done" disabled style="background:var(--green-bg);color:var(--green)">Reminded</button>' : '<button class="btn btn-outline btn-sm" data-act="remind" data-id="' + d.id + '">Send reminder</button>') + '</div>').join('') : '<p class="empty">No missed doses.</p>') +
        '</section></div></div>';
    },
    actions: {
      give: d => { A.doseOps.give(d.id); A.render(); }, miss: d => { A.doseOps.miss(d.id); A.render(); },
      undo: d => { A.doseOps.undo(d.id); A.render(); }, remind: d => { A.doseOps.remind(d.id); A.render(); },
      readAlert: d => { const a = A.db.alerts.find(x => x.id === d.id); if (a) a.read = true; A.save(); A.render(); }
    }
  };


  /* =========================================================
     PATIENTS (register)
     ========================================================= */
  const P = () => A.ui.patients || (A.ui.patients = { q: '', sel: null });
  function nextDoseOf(pid) { const d = A.db.doses.filter(x => x.patientId === pid && x.status !== 'Given').sort((a, b) => a.due < b.due ? -1 : 1)[0]; return d ? d.label + ' · ' + (d.status === 'Missed' ? 'missed ' : '') + A.fmtShort(d.due) : '—'; }
  // Shared barangay + purok / block pair. attrs: extra attributes for both selects (e.g. data-change).
  A.brgyPurok = function (v, o) {
    o = o || {};
    const bk = o.bk || 'brgy', pk = o.pk || 'purok', list = A.puroksOf(v[bk]);
    const cur = v[pk] && v[pk] !== '__other' && list.indexOf(v[pk]) < 0 ? list.concat([v[pk]]) : list;
    return A.field(bk, o.bl || 'Barangay', v[bk], { req: o.req, bad: o.tried && o.req && !v[bk], options: A.brgyList(), attrs: o.attrs || 'data-change="rerender"' }) +
      A.field(pk, o.pl || 'Purok / block / sitio', v[pk], { req: o.preq, bad: o.tried && o.preq && (!v[pk] || (v[pk] === '__other' && !v[pk + 'Other'])), options: v[bk] ? cur.concat([['__other', 'Other (type it)']]) : [], placeholder: v[bk] ? 'Select purok' : 'Choose the barangay first', disabled: !v[bk], attrs: o.pattrs || 'data-change="rerender"' }) +
      (v[pk] === '__other' ? A.field(pk + 'Other', 'Type the purok, block or sitio', v[pk + 'Other'], { req: true, bad: o.tried && !v[pk + 'Other'], ph: 'e.g. Purok Malakas', attrs: o.oattrs || '' }) : '');
  };
  // Full address: house / lot / block no., street or subdivision, purok, barangay.
  A.addrFields = function (v, o) {
    o = o || {};
    return A.field(o.hk || 'houseNo', 'House / lot / block no.', v[o.hk || 'houseNo'], { ph: 'e.g. Blk 4 Lot 12' }) +
      A.field(o.sk || 'street', 'Street / subdivision', v[o.sk || 'street'], { req: o.sreq, bad: o.tried && o.sreq && !v[o.sk || 'street'], ph: 'e.g. Rizal St., Doña Soledad Subd.' }) +
      A.brgyPurok(v, Object.assign({ preq: true }, o));
  };
  A.purokOk = (v, pk) => { pk = pk || 'purok'; return !!v[pk] && (v[pk] !== '__other' || !!v[pk + 'Other']); };
  function patientModal(src) {
    const isNew = !src;
    const g = (src && src.guardian) || {};
    A.modal({
      wide: true, state: { vals: src ? Object.assign({}, src, { gName: g.name, gRel: g.rel, gMobile: g.mobile, gSex: g.sex, gDob: g.dob, gAddr: g.address, hasG: !!src.guardian }) : { civil: 'Single' } },
      render: s => {
        const v = s.vals, bad = k => s.tried && !v[k];
        const minor = v.dob && A.age(v.dob) < 18, showG = minor || v.hasG === true || v.hasG === 'true';
        const dupeP = isNew && v.mobile && A.db.patients.find(p => !p._park && p.mobile && p.mobile.replace(/\D/g, '') === v.mobile.replace(/\D/g, ''));
        return '<h2>' + (isNew ? 'Register patient' : 'Edit ' + e(A.pname(src))) + '</h2><p class="sub">Fields from the Animal Bite Clerking Sheet and the ABTC treatment record. Weight and temperature are taken at registration.</p>' +
          '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px"><h3 class="sec-title">Patient</h3><div class="form-grid c3">' +
          A.field('last', 'Last name', v.last, { req: true, bad: bad('last') }) + A.field('first', 'First name', v.first, { req: true, bad: bad('first') }) + A.field('mid', 'Middle name', v.mid) +
          A.field('dob', 'Birthdate', v.dob, { type: 'date', req: true, bad: bad('dob'), max: A.today(), attrs: 'data-change="rerender"' }) + A.field('sex', 'Sex', v.sex, { req: true, bad: bad('sex'), options: ['Male', 'Female'] }) + A.field('civil', 'Civil status', v.civil, { options: ['Single', 'Married', 'Widowed', 'Separated'], placeholder: false }) +
          A.field('mobile', 'Mobile number', v.mobile, { req: true, bad: bad('mobile') || (s.tried && v.mobile && !A.validMobile(v.mobile)), ph: '09XX XXX XXXX', type: 'tel', attrs: 'data-change="rerender"' }) +
          A.field('philhealth', 'PhilHealth PIN', v.philhealth) + (A.live ? '' : A.field('allergies', 'Allergies', v.allergies || 'None known')) +
          '</div><h3 class="sec-title">Address</h3><div class="form-grid c3">' + A.addrFields(v, { req: true, tried: s.tried }) + '</div>' +
          '<h3 class="sec-title">Vital signs</h3><div class="form-grid c3">' +
          A.field('weight', 'Weight (kg)', v.weight, { req: true, bad: bad('weight') || (s.tried && v.weight && !(+v.weight > 0)), inputmode: 'decimal', hint: 'Used to compute the RIG dose.' }) +
          A.field('temp', 'Temperature (°C)', v.temp, { req: true, bad: bad('temp') || (s.tried && v.temp && !(+v.temp >= 30 && +v.temp <= 45)), inputmode: 'decimal' }) + '</div>' +
          '<h3 class="sec-title">Guardian</h3>' + (minor ? '<p class="note" style="margin:0">The patient is a minor (' + A.age(v.dob) + ' years old), so a guardian is required.</p>' : A.checkbox('hasG', 'The patient comes with a guardian (for example an older adult or a person with a disability)', showG).replace('<input', '<input data-change="rerender"')) +
          (showG ? '<div class="form-grid c3">' + A.field('gName', "Guardian's full name", v.gName, { req: true, bad: bad('gName') }) + A.field('gRel', 'Relationship to the patient', v.gRel, { req: true, bad: bad('gRel'), options: A.RELATIONS }) +
            A.field('gMobile', 'Contact number', v.gMobile, { req: true, type: 'tel', ph: '09XX XXX XXXX', bad: bad('gMobile') || (s.tried && v.gMobile && !A.validMobile(v.gMobile)) }) + A.field('gSex', 'Sex', v.gSex, { options: ['Male', 'Female'], req: A.live, bad: A.live && bad('gSex') }) + A.field('gDob', 'Birthdate', v.gDob, { type: 'date', max: A.today() }) +
            A.field('gAddr', 'Address (if different)', v.gAddr) + '</div>' : '') +
          (dupeP ? '<p class="warn" role="alert" style="margin:0">A patient record with this mobile number already exists: ' + e(A.pname(dupeP)) + ' (' + e(dupeP.id) + ', ' + e(A.center(dupeP.centerId).name) + '). Ask the patient if it is the same person, or if it is a family number.</p>' : '') +
          (s.err ? '<p class="err-text" role="alert">' + e(s.err) + '</p>' : '') +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary"' + (s.busy ? ' disabled' : '') + '>' + (s.busy ? 'Saving…' : isNew ? 'Save patient' : 'Save changes') + '</button></div></form>';
      },
      actions: {
        rerender: () => A.renderModal(),
        save: v => {
          const m = A.modalState; m.state.vals = v;
          const minor = v.dob && A.age(v.dob) < 18, showG = minor || v.hasG;
          const req = ['last', 'first', 'dob', 'sex', 'mobile', 'brgy', 'weight', 'temp'].concat(showG ? ['gName', 'gRel', 'gMobile'].concat(A.live ? ['gSex'] : []) : []);
          const miss = A.missing(v, req);
          let err = miss.length || !A.purokOk(v) ? 'Please fill in all fields marked *.' : !A.validMobile(v.mobile) ? 'Mobile number must have 11 digits and start with 09.' : showG && !A.validMobile(v.gMobile) ? "The guardian's contact number must have 11 digits and start with 09." : !(+v.weight > 0) ? 'Weight must be a number in kg.' : !(+v.temp >= 30 && +v.temp <= 45) ? 'Temperature must be in °C, for example 36.8.' : '';
          if (err) { m.state.tried = true; m.state.err = err; A.renderModal(); return; }
          A.resolvePurok(v);
          const rec = { last: v.last, first: v.first, mid: v.mid, dob: v.dob, sex: v.sex, civil: v.civil, mobile: v.mobile.replace(/\D/g, ''), brgy: v.brgy, purok: v.purok || '', houseNo: v.houseNo || '', street: v.street, philhealth: v.philhealth, allergies: v.allergies || 'None known', weight: v.weight, temp: v.temp, vitalsAt: A.today(),
            guardian: showG ? { name: v.gName, rel: v.gRel, mobile: v.gMobile.replace(/\D/g, ''), sex: v.gSex, dob: v.gDob, address: v.gAddr } : null };
          if (A.live && A.liveStaff) { // saved on the server (js/live-staff.js)
            if (m.state.busy) return;
            m.state.busy = true; m.state.err = ''; A.renderModal();
            A.liveStaff.savePatient(isNew ? null : src, rec).then(id => {
              A.log(isNew ? 'Create' : 'Update', id, isNew ? 'Patient registered (server)' : 'Patient record updated (server)'); A.save();
              Object.assign(P(), { sel: id, q: '' }); A.closeModal(); A.render(); A.toast(isNew ? v.first + ' ' + v.last + ' registered as ' + id : 'Patient record saved');
            }, err => { m.state.busy = false; m.state.err = err.message; A.renderModal(); });
            return;
          }
          let id;
          if (isNew) { id = A.nextId('patient'); A.db.patients.push(Object.assign({ id, centerId: F(), account: 'No account', created: A.today() }, rec)); A.log('Create', id, 'Patient registered'); }
          else { id = src.id; Object.assign(src, rec); A.log('Update', id, 'Patient record updated'); }
          Object.assign(P(), { sel: id, q: '' });
          A.closeModal(); A.save(); A.render(); A.toast(isNew ? v.first + ' ' + v.last + ' registered as ' + id : 'Patient record saved');
        }
      }
    });
  }
  A.patientModal = patientModal;
  A.sendActivation = function (p) {
    p.account = 'Link sent';
    A.log('Update', p.id, 'Activation SMS sent');
    A.save(); A.toast('Activation SMS sent to ' + p.mobile + '. Code: 123456 (demo).');
  };
  A.routes['/s/patients'] = {
    roles: STAFF, layout: 'staff', nav: 'patients', title: 'Patients',
    enter() { const q = A.query(); if (q.walkin) setTimeout(() => patientModal(null), 0); },
    render() {
      const s = P(), list = facPatients().sort((a, b) => a.id < b.id ? 1 : -1);
      const q = s.q.toLowerCase();
      const rows = list.filter(p => !q || (p.id + ' ' + p.first + ' ' + p.last + ' ' + p.mobile).toLowerCase().includes(q));
      if (!s.sel || !list.find(p => p.id === s.sel)) s.sel = rows[0] ? rows[0].id : null;
      const p = A.patient(s.sel);
      const pcases = p ? A.db.cases.filter(c => c.patientId === p.id && !c.history) : [];
      const g = p && p.guardian;
      return A.pageHead('Patients', 'Patients of ' + e(A.center(F()).name) + '. Register walk-ins here. Patients get a web portal account by SMS.',
        '<button class="btn btn-primary" data-act="walkin">+ Register patient</button>') +
        '<div class="split"><section class="card" aria-label="Patient list">' +
        '<label class="sr-only" for="pq">Search patients</label><input class="inp" id="pq" type="search" placeholder="Search name, patient no. or mobile" value="' + e(s.q) + '" data-input="q">' +
        '<div class="table-wrap"><table class="t"><thead><tr><th>Patient no.</th><th>Name</th><th>Age / Sex</th><th>Barangay</th><th>Portal</th><th>Next dose</th></tr></thead><tbody>' +
        rows.map(r => '<tr class="' + (r.id === s.sel ? 'sel' : '') + '"><td><button class="linkbtn" data-act="pick" data-id="' + r.id + '">' + e(r.id) + '</button></td><td style="font-weight:500">' + e(r.first + ' ' + r.last) + '</td><td>' + A.age(r.dob) + ' / ' + e((r.sex || '—').charAt(0)) + '</td><td>' + e(r.brgy) + (r.purok ? '<span class="sub2">' + e(r.purok) + '</span>' : '') + '</td><td>' + A.sbadge(r.account) + '</td><td>' + e(nextDoseOf(r.id)) + '</td></tr>').join('') +
        '</tbody></table>' + (rows.length ? '' : '<p class="empty">No patient matches.</p>') + '</div></section>' +
        (p ? '<section class="card" aria-label="Patient profile"><div class="card-title" style="align-items:flex-start"><div><h2 style="font-size:20px;color:var(--navy)">' + e(p.first + ' ' + (p.mid ? p.mid + ' ' : '') + p.last) + '</h2><p class="muted" style="margin:4px 0 0;font-size:13px">' + e(p.id) + ' · ' + A.age(p.dob) + ' / ' + e(p.sex) + ' · ' + e(A.addrText(p)) + '</p></div>' + A.sbadge(p.account) + '</div>' +
          '<div class="kv-grid"><div class="kv"><span>Mobile</span><span>' + e(p.mobile || '—') + '</span></div><div class="kv"><span>PhilHealth</span><span>' + e(p.philhealth || '—') + '</span></div><div class="kv"><span>Birthdate</span><span>' + e(A.fmt(p.dob)) + '</span></div><div class="kv"><span>Allergies</span><span>' + e(p.allergies || '—') + '</span></div>' +
          '<div class="kv"><span>Weight</span><span>' + e(p.weight ? p.weight + ' kg' : '—') + '</span></div><div class="kv"><span>Temperature</span><span>' + e(p.temp ? p.temp + ' °C' : '—') + (+p.temp >= 37.8 ? ' ' + A.badge('Fever', 'danger') : '') + '</span></div><div class="kv"><span>Next dose</span><span>' + e(nextDoseOf(p.id)) + '</span></div></div>' +
          (g ? '<div style="display:flex;flex-direction:column;gap:6px"><span class="small muted">Guardian</span><div class="kv-grid"><div class="kv"><span>Name</span><span>' + e(g.name) + '</span></div><div class="kv"><span>Relationship</span><span>' + e(g.rel || '—') + '</span></div><div class="kv"><span>Contact</span><span>' + e(g.mobile || '—') + '</span></div><div class="kv"><span>Sex</span><span>' + e(g.sex || '—') + '</span></div>' + (g.dob ? '<div class="kv"><span>Birthdate</span><span>' + e(A.fmt(g.dob)) + '</span></div>' : '') + (g.address ? '<div class="kv"><span>Address</span><span>' + e(g.address) + '</span></div>' : '') + '</div></div>' : '') +
          '<div style="display:flex;flex-direction:column;gap:6px"><span class="small muted">Cases</span>' + (pcases.length ? pcases.map(c => '<a class="todo" href="#/s/' + (c.disease === 'lepto' || c.disease === 'salmo' ? c.disease + '?id=' : 'cases?id=') + c.id + '"><span>' + e(c.id) + ' · ' + e(A.DISEASES[c.disease]) + (c.category ? ', Category ' + e(c.category) : '') + '<span class="sub2">' + e(A.fmt(c.createdAt)) + '</span></span>' + A.sbadge(c.status) + '</a>').join('') : '<p class="muted" style="margin:0">No case yet.</p>') + '</div>' +
          (p.account !== 'Web account' ? '<div class="note" style="display:flex;justify-content:space-between;align-items:center;gap:10px"><span>' + (p.account === 'Link sent' ? 'Activation SMS sent. The patient has not finished setting up yet.' : 'No patient portal account yet. Send an SMS so they can see their schedule and get reminders.') + '</span><button class="btn btn-outline btn-sm" data-act="link">' + (p.account === 'Link sent' ? 'Resend SMS' : 'Send activation SMS') + '</button></div>' : '') +
          '<div class="actions mt-auto"><a class="btn btn-primary" href="#/s/newcase?p=' + e(p.id) + '">Start a new case</a><button class="btn btn-outline" data-act="edit">Edit patient</button><button class="btn btn-ghost" data-act="print">Print vaccination card</button></div></section>' : '<section class="card"><p class="empty">No patients yet.</p></section>') +
        '</div>';
    },
    actions: {
      q: v => { P().q = v; A.render(); },
      pick: d => { P().sel = d.id; A.render(); },
      walkin: () => patientModal(null),
      edit: () => patientModal(A.patient(P().sel)),
      link: () => { A.sendActivation(A.patient(P().sel)); A.render(); },
      print: () => { const p = A.patient(P().sel); A.printCard(p); }
    }
  };

  A.printCard = function (p) {
    const doses = A.db.doses.filter(d => d.patientId === p.id).sort((a, b) => a.due < b.due ? -1 : 1);
    const w = window.open('', '_blank', 'width=520,height=640');
    if (!w) { A.toast('Allow pop-ups to print the card'); return; }
    w.document.write('<!doctype html><title>Vaccination card</title><body style="font-family:Arial;padding:24px"><h2 style="color:#11168A;margin:0">Anti-rabies vaccination card</h2><p>' + e(p.first + ' ' + p.last) + ' · ' + e(p.id) + ' · ' + e(A.center(p.centerId).name) + '</p><table border="1" cellpadding="6" style="border-collapse:collapse;width:100%"><tr><th>Dose</th><th>Date</th><th>Status</th></tr>' +
      doses.map(d => '<tr><td>' + e(d.label) + '</td><td>' + e(A.fmt(d.due)) + '</td><td>' + e(d.status) + '</td></tr>').join('') + '</table><script>window.print()<\/script></body>');
    w.document.close();
  };

  /* =========================================================
     NEW CASE (rabies form + lepto / salmonella stepper forms)
     ========================================================= */
  A.DFORM = {
    common: [
      { name: 'Patient', note: 'From the patient record. Check the address where the patient stayed in the last 30 days.', fields: [
        ['curAddr', 'Current address (last 30 days)', 'text', null, true, true], ['permAddr', 'Permanent address', 'text', null, false, true],
        ['civil', 'Civil status', 'choice', ['Single', 'Married', 'Separated', 'Widowed']], ['ip', 'Indigenous people?', 'choice', ['No', 'Yes']], ['tribe', 'If yes, which tribe', 'text']] },
      { name: 'Consultation', note: '', fields: [
        ['consulted', 'Consulted anywhere before coming here?', 'choice', ['Yes', 'No']], ['firstDate', 'Date of first consultation', 'date'],
        ['firstPlace', 'Place of first consultation', 'text', null, false, true], ['admitted', 'Admitted to a hospital?', 'choice', ['Yes', 'No']],
        ['seenDate', 'Date admitted, seen or consulted here', 'date'], ['onset', 'Date of onset of illness (first symptom)', 'date', null, true]] }
    ],
    lepto: [
      { name: 'Signs and symptoms', note: 'Suspect case: fever in the past 2 weeks with at least 2 common findings, or at least 1 serious finding.', fields: [
        ['fever', 'Fever in the past 2 weeks?', 'choice', ['Yes', 'No'], true], ['temp', 'Temperature today (°C)', 'text'],
        ['common', 'Common findings', 'multi', ['Muscle pain (myalgia)', 'Headache', 'Jaundice (yellow eyes or skin)', 'Red eyes, no discharge', 'Rash'], false, true],
        ['serious', 'Serious findings', 'multi', ['Stiff neck or confusion (aseptic meningitis)', 'Abdominal pain, vomiting or diarrhea', 'Cough, breathlessness or coughing blood', 'Irregular heartbeat or ECG changes', 'Little or no urine', 'Bleeding', 'Jaundice with kidney failure'], false, true]] },
      { name: 'Exposure', note: 'Ask about the 2 weeks before the first symptom.', fields: [
        ['exp', 'Exposure', 'multi', ['Waded in flood water', 'Rice field or farm work', 'Drainage or canal', 'Contact with animals or animal urine', 'Adventure race or water sports', 'None known'], true, true],
        ['expDate', 'Date of exposure', 'date'], ['expBrgy', 'Barangay of exposure', 'brgy', 'expPurok'], ['expPlace', 'Specific place (landmark)', 'text'],
        ['occ', 'Occupation (field of work)', 'choice', ['Farmer', 'Fisher', 'Sanitation or drainage worker', 'Construction', 'Homemaker', 'Student', 'Other', 'None'], false, true],
        ['linked', 'Linked to a known case or the same exposure event?', 'choice', ['Yes', 'No', 'Unknown'], false, true]] },
      { name: 'Laboratory and outcome', note: '', fields: [
        ['specDate', 'Date specimen collected', 'date'], ['test', 'Laboratory test done', 'choice', ['RDT', 'MAT', 'PCR', 'Culture', 'Not done'], true],
        ['result', 'Result', 'choice', ['Positive', 'Negative', 'Pending']], ['treatment', 'Treatment started', 'choice', ['Doxycycline', 'Other antibiotic', 'Supportive care', 'None yet']],
        ['outcome', 'Outcome', 'choice', ['Alive', 'Died']], ['died', 'Date died (if died)', 'date']] }
    ],
    salmo: [
      { name: 'Signs and symptoms', note: 'Suspect case: fever for 3 days or more with stomach or other typhoid-like symptoms.', fields: [
        ['fever', 'Fever?', 'choice', ['Yes', 'No'], true], ['feverDays', 'How many days of fever?', 'choice', ['1 to 2 days', '3 to 6 days', '7 days or more']], ['temp', 'Temperature today (°C)', 'text'],
        ['sx', 'Symptoms', 'multi', ['Abdominal pain', 'Headache', 'Diarrhea', 'Constipation', 'Vomiting', 'Loss of appetite', 'Weakness', 'Rose spots on the trunk'], false, true],
        ['danger', 'Danger signs', 'multi', ['Blood in stool', 'Severe abdominal pain', 'Confusion', 'Cannot keep fluids down', 'None of these'], false, true]] },
      { name: 'Exposure', note: 'Ask about the 2 weeks before the first symptom.', fields: [
        ['water', 'Drinking water source', 'choice', ['Piped (Level III)', 'Refilling station', 'Well or pump (Level I)', 'Spring or river'], true, true],
        ['waterName', 'Name or location of the water source', 'text', null, false, true],
        ['food', 'Food eaten outside the home', 'multi', ['Street food', 'Party food (handaan)', 'Raw or undercooked eggs, meat or seafood', 'None'], false, true],
        ['others', 'Anyone at home sick the same way?', 'choice', ['Yes', 'No']], ['animals', 'Contact with poultry, pigs or reptiles?', 'choice', ['Yes', 'No']], ['handler', 'Is the patient a food handler?', 'choice', ['Yes', 'No']]] },
      { name: 'Laboratory and outcome', note: '', fields: [
        ['specDate', 'Date specimen collected', 'date'], ['test', 'Laboratory test done', 'choice', ['Blood culture', 'Stool culture', 'Typhidot', 'Widal', 'Not done'], true],
        ['result', 'Result', 'choice', ['Positive', 'Negative', 'Pending']], ['org', 'Organism (if given)', 'text'], ['treatment', 'Treatment started', 'choice', ['Antibiotic as prescribed', 'Oral rehydration', 'None yet']],
        ['outcome', 'Outcome', 'choice', ['Alive', 'Died']], ['died', 'Date died (if died)', 'date']] }
    ]
  };
  const WOUND_TYPES = ['bite', 'scratch', 'nibble', 'lick_broken'];
  const blankRabies = () => ({ date: A.today(), brgy: '', purok: '', place: '', desc: '', types: [], skinBroken: '', bleed: '', multi: '', wash: '', regions: [], animal: '', animalOther: '', own: '', avax: '', observe: '', behave: '', astat: '', prior: 'None', history: [], allergy: '', reg: 'PEP', vax: 'PVRV', route: 'Intradermal (2-site)', rig: 'Not indicated', tet: 'Td given', abx: 'No', day0: A.today(), catOverride: '', overrideWhy: '', catFor: '', notes: '', extra: {} });
  const blankGeneric = () => ({ date: A.today(), brgy: '', purok: '', place: '', desc: '', sx: [], animal: '', animalOther: '', contact: '', extra: {}, tx: [], day0: A.today(), notes: '' });
  const NC = () => A.ui.nc;
  const isCustom = d => ['rabies', 'lepto', 'salmo'].indexOf(d) < 0;
  function ncReset(q) {
    const pats = facPatients();
    const s = { d: q.d || 'rabies', pid: q.p || (pats[0] && pats[0].id) || '', f: blankRabies(), g: blankGeneric(), a: { fever: '', common: [], serious: [], exp: [], sx: [], danger: [], food: [], extra: {} }, sec: 0, tried: false, editId: '' };
    const src = q.edit ? A.caseById(q.edit) : null;
    if (src) {
      s.editId = src.id; s.d = src.disease; s.pid = src.patientId;
      const copy = JSON.parse(JSON.stringify(src.data || {}));
      if (src.disease === 'rabies') { s.f = Object.assign(blankRabies(), copy); s.f.catFor = A.rabiesAssess(Object.assign({}, s.f, { catOverride: '' })).auto; }
      else if (isCustom(src.disease)) s.g = Object.assign(blankGeneric(), copy);
      else s.a = Object.assign(s.a, copy);
    }
    const p = A.patient(s.pid);
    if (!src && p && s.d === 'rabies') { s.f.brgy = p.brgy; s.f.purok = p.purok || ''; }
    if (!src && p && isCustom(s.d)) { s.g.brgy = p.brgy; s.g.purok = p.purok || ''; }
    if (s.d !== 'rabies' && !isCustom(s.d) && !src && p) Object.assign(s.a, { curAddr: A.addrText(p), civil: p.civil, seenDate: A.today(), specDate: A.today() });
    A.ui.nc = s;
    normalize(s);
  }
  // Keep the treatment fields inside what the category allows.
  function normalize(s) {
    const f = s.f, cat = A.rabiesCategory(f), plan = A.rabiesPlan(cat, f, A.patient(s.pid));
    if (plan.regs.indexOf(f.reg) < 0) f.reg = plan.regs[0];
    if (plan.rigs.indexOf(f.rig) < 0) f.rig = plan.rigs[0];
    if (plan.routes.indexOf(f.route) < 0) f.route = plan.routes[0];
    if (f.reg === 'None, wash only') f.rig = 'Not indicated';
    if (plan.abx && !f._abxSet) f.abx = 'Yes';
    return plan;
  }
  function schedule(f) {
    if (!A.rabiesCategory(f)) return [];
    return A.doseDays(f).map(n => ({ n, label: (f.reg === 'Booster' ? 'Booster ' : 'Day ') + n, date: A.addDays(f.day0 || A.today(), n) }));
  }
  function needsSite(f) { return (f.types || []).some(t => WOUND_TYPES.indexOf(t) >= 0 || t === 'mucosa'); }
  const domestic = f => /^Domestic/.test(f.own || '');
  // What the nurse has to do next, per section. Each section opens only when the one before it is complete.
  function rabiesSteps(f) {
    const as = A.rabiesAssess(Object.assign({}, f, { catOverride: '' }));
    const has = t => (f.types || []).includes(t);
    return [
      ['Incident', [!f.date && 'date', !f.brgy && 'brgy', !A.purokOk(f) && 'purok'].filter(Boolean)],
      ['Exposure', [!(f.types || []).length && 'types', has('bite') && !f.skinBroken && 'skinBroken', has('scratch') && !f.bleed && 'bleed', !f.multi && 'multi', !f.wash && 'wash'].filter(Boolean)],
      ['Site of wound', [needsSite(f) && !(f.regions || []).length && 'regions'].filter(Boolean)],
      ['Animal', [!f.animal && 'animal', f.animal === 'Other' && !f.animalOther && 'animalOther', !f.own && 'own', domestic(f) && !f.avax && 'avax', !f.astat && 'astat', f.astat === 'Alive' && !f.observe && 'observe', f.astat === 'Alive' && !f.behave && 'behave'].filter(Boolean)],
      ['Category', [(f.catFor !== as.auto || !as.auto) && 'catFor', f.catOverride && !f.overrideWhy && 'overrideWhy'].filter(Boolean)],
      ['Medical history', [!f.prior && 'prior'].filter(Boolean)],
      ['Treatment', extraMissing(A.diseaseCfg('rabies'), f.extra)]
    ];
  }
  function rabiesMissing(f) { return rabiesSteps(f).reduce((m, x) => m.concat(x[1]), []); }
  const chips = (k, list, cur, multi, bad, act) => '<div class="chips">' + list.map(o => { const v = Array.isArray(o) ? o[0] : o, l = Array.isArray(o) ? o[1] : o, on = multi ? (cur || []).includes(v) : cur === v; return '<button type="button" class="chip' + (on ? ' on' : '') + (bad ? ' err' : '') + '" aria-pressed="' + on + '" data-act="' + (act || 'rpick') + '" data-k="' + k + '" data-v="' + e(v) + '" data-m="' + (multi ? 1 : 0) + '">' + (multi && on ? '✓ ' : '') + e(l) + '</button>'; }).join('') + '</div>';
  const group = (label, inner, o) => '<div class="field' + (o && o.full === false ? '' : ' full') + (o && o.bad ? ' bad' : '') + '" role="group" aria-label="' + e(label) + '"><span class="lbl">' + e(label) + (o && o.req ? ' *' : '') + '</span>' + inner + (o && o.hint ? '<span class="hint">' + e(o.hint) + '</span>' : '') + '</div>';
  // Section shell: open sections show their fields, later ones stay closed until the earlier ones are done.
  function sec(n, title, state, inner, left) {
    if (state === 'locked') return '<div class="nc-sec locked"><h2 class="sec-title"><span class="nc-num">' + n + '</span>' + e(title) + '</h2><p class="small muted" style="margin:0">Opens after you finish the part above.</p></div>';
    return '<div class="nc-sec' + (state === 'done' ? ' done' : ' open') + '"><h2 class="sec-title"><span class="nc-num">' + (state === 'done' ? '✓' : n) + '</span>' + e(title) + (state !== 'done' && left ? '<span class="small muted" style="font-weight:400;margin-left:auto">' + left + ' left</span>' : '') + '</h2>' + inner + '</div>';
  }

  /* ---------- extra fields added by the CHO / CESU ---------- */
  function extraMissing(cfg, vals) { vals = vals || {}; return ((cfg && cfg.fields) || []).filter(x => x.req && (vals[x.id] === undefined || vals[x.id] === '' || (Array.isArray(vals[x.id]) && !vals[x.id].length))).map(x => 'x_' + x.id); }
  function extraFields(cfg, vals, tried) {
    vals = vals || {};
    const miss = tried ? extraMissing(cfg, vals) : [];
    return '<div class="form-grid">' + ((cfg && cfg.fields) || []).map(x => {
      const v = vals[x.id], bad = miss.indexOf('x_' + x.id) >= 0, nm = 'x_' + x.id;
      if (x.type === 'choice' || x.type === 'multi' || x.type === 'yesno') { const multi = x.type === 'multi'; return group(x.label, chips(x.id, x.type === 'yesno' ? ['Yes', 'No'] : x.options, v, multi, bad, 'xpick'), { req: x.req, bad, hint: x.help || (multi ? 'Choose all that apply.' : '') }); }
      return A.field(nm, x.label, v || '', { type: x.type === 'textarea' ? 'textarea' : x.type === 'number' ? 'number' : x.type === 'date' ? 'date' : 'text', rows: 2, req: x.req, bad, hint: x.help, full: x.type === 'textarea', attrs: 'data-change="xset" data-x="' + e(x.id) + '"' });
    }).join('') + '</div>';
  }
  A.extraView = (cfg, vals) => ((cfg && cfg.fields) || []).filter(x => vals && vals[x.id] !== undefined && vals[x.id] !== '').map(x => [x.label, Array.isArray(vals[x.id]) ? vals[x.id].join(', ') : vals[x.id]]);

  // Plain words for "is treatment needed" after the exposure and animal are assessed.
  A.rabiesNeed = function (cat, f, plan) {
    if (!cat) return ['', 'Finish the exposure and animal questions to see the category.'];
    if (cat === 'I') return ['No', 'No vaccine and no RIG needed. Wash the area with soap and water.'];
    const delay = plan.notes.some(n => /may be delayed/.test(n));
    if (A.priorComplete(f)) return ['Yes', 'Booster vaccine only (Day 0 and Day 3). No RIG.'];
    if (cat === 'II') return ['Yes', 'Give the anti-rabies vaccine as PEP. RIG is not needed.' + (delay ? ' PEP may be delayed while the vaccinated dog or cat is watched for 14 days.' : '')];
    return ['Yes', 'Give the anti-rabies vaccine as PEP, and RIG on Day 0.'];
  };

  function rabiesForm(s) {
    const f = s.f, steps = rabiesSteps(f), miss = s.tried ? rabiesMissing(f) : [], bad = k => miss.indexOf(k) >= 0;
    const at = 'data-change="set"';
    const F4 = (k, l, o) => A.field(k, l, f[k], Object.assign({ attrs: at, placeholder: 'Select' }, o || {}));
    const cat = A.rabiesCategory(f), plan = A.rabiesPlan(cat, f, A.patient(s.pid));
    const as = A.rabiesAssess(Object.assign({}, f, { catOverride: '' }));
    const has = t => (f.types || []).includes(t);
    const animals = A.animalsFor('rabies').concat(['Other']);
    let open = true;
    const st = i => { if (!open) return 'locked'; if (steps[i][1].length) { open = false; return 'open'; } return 'done'; };
    const left = i => steps[i][1].length;
    const yn = (k, l, o) => group(l, chips(k, (o && o.opts) || ['Yes', 'No'], f[k], false, bad(k)), Object.assign({ req: true, bad: bad(k), full: false }, o || {}));
    const need = A.rabiesNeed(cat, f, plan);
    const out = [];
    out.push(sec(1, 'Incident', st(0), '<div class="form-grid c4">' +
      F4('date', 'Date of incident', { type: 'date', req: true, bad: bad('date'), max: A.today(), placeholder: false }) +
      A.brgyPurok(f, { req: true, preq: true, tried: s.tried, bl: 'Barangay where it happened', attrs: 'data-change="setb"', pattrs: at, oattrs: at }) +
      F4('place', 'Exact place or landmark', { ph: 'e.g. in front of the house, near the market', placeholder: false }) + '</div>' +
      A.field('desc', 'Description of the incident', f.desc, { type: 'textarea', rows: 2, attrs: at, ph: 'What happened, in the patient\'s words' }), left(0)));
    const s1 = st(1);
    out.push(sec(2, 'Exposure', s1, s1 === 'locked' ? '' :
      group('Type of exposure (how the virus could enter the body)', chips('types', A.EXPOSURE_TYPES.map(t => [t.id, t.label]), f.types, true, bad('types')), { req: true, bad: bad('types'), hint: 'Choose all that apply.' }) +
      ((f.types || []).length ? '<div class="form-grid c4">' +
        (has('bite') ? yn('skinBroken', 'Did the bite break the skin?') : '') +
        (has('scratch') ? yn('bleed', 'Did the wound bleed on its own?', { hint: 'Bleeding only when squeezed counts as No.' }) : '') +
        yn('multi', 'Multiple wounds?') + yn('wash', 'Washed with soap and water?') + '</div>' : ''), left(1)));
    const s2 = st(2);
    out.push(sec(3, 'Site of wound' + (needsSite(f) ? ' *' : ' (optional)'), s2, s2 === 'locked' ? '' :
      '<p class="small muted" style="margin:0">Point to the wound on the body figure. Click a part and it turns red. Click again to clear it.</p>' +
      '<div class="body-pick' + (bad('regions') ? ' bad' : '') + '"><div data-mount="body3d"></div><div class="body-side"><span class="small muted">Marked parts</span>' +
      ((f.regions || []).length ? '<div class="chips">' + f.regions.map(r => '<button type="button" class="chip on red" data-act="unreg" data-r="' + e(r) + '" aria-label="Remove ' + e(A.region(r).label) + '">' + e(A.region(r).label) + ' ×</button>').join('') + '</div>' : '<p class="muted" style="margin:0;font-size:13px">Nothing marked yet.</p>') +
      '<label class="field" for="regadd"><span>Or add from the list</span><select class="inp" id="regadd" data-change="addreg"><option value="">Select a body part</option>' + A.BODY_REGIONS.filter(r => !(f.regions || []).includes(r.id)).map(r => '<option value="' + r.id + '">' + e(r.label) + '</option>').join('') + '</select></label>' +
      (bad('regions') ? '<p class="err-text" role="alert" style="margin:0">Mark at least one part of the body.</p>' : '') +
      '<p class="small muted" style="margin:0">Head, face and neck turn a Category II exposure into Category III. Hand, face and genital wounds count for antibiotics.</p></div></div>', left(2)));
    const s3 = st(3);
    out.push(sec(4, 'Animal', s3, s3 === 'locked' ? '' : '<div class="form-grid c4">' +
      F4('animal', 'Type of animal', { req: true, bad: bad('animal'), options: animals.map(a => a === 'Other' ? ['Other', 'Other (type it)'] : a), hint: 'List from Animal Sources.' }) +
      (f.animal === 'Other' ? F4('animalOther', 'Type the animal', { req: true, bad: bad('animalOther'), placeholder: false, ph: 'e.g. Civet cat' }) : '') +
      (f.animal ? F4('own', 'Stray or domestic', { req: true, bad: bad('own'), options: ['Stray', 'Domestic, fully caged', 'Domestic, mixed with strays', 'Wild', 'Unknown'] }) : '') +
      (domestic(f) ? F4('avax', 'Vaccinated in the past 12 months?', { req: true, bad: bad('avax'), options: ['Yes, within 12 months', 'No', 'Unknown'] }) : '') +
      (f.own ? F4('astat', 'Animal status now', { req: true, bad: bad('astat'), options: ['Alive', 'Died', 'Killed', 'Lost or unknown'] }) : '') +
      (f.astat === 'Alive' ? F4('observe', 'Can it be watched for 14 days?', { req: true, bad: bad('observe'), options: ['Yes', 'No'] }) + F4('behave', 'Is it behaving normally?', { req: true, bad: bad('behave'), options: ['Yes', 'No', "Don't know"] }) : '') + '</div>', left(3)));
    const s4 = st(4);
    const pick = f.catOverride || (f.catFor === as.auto ? as.auto : '');
    out.push(sec(5, 'Category and need for treatment', s4, s4 === 'locked' ? '' :
      '<div class="assess"><div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap"><span class="small muted">Assessment from the answers above:</span>' + (as.auto ? A.badge('Category ' + as.auto, as.auto === 'III' ? 'danger' : as.auto === 'II' ? 'orange' : 'green', true) : '') + '</div>' +
      '<ul class="reasons">' + as.reasons.map(r => '<li>' + e(r) + '</li>').join('') + '</ul>' +
      '<p class="' + (need[0] === 'No' ? 'okbox' : 'warn') + '" style="margin:0"><b>Treatment needed: ' + e(need[0] || '—') + '.</b> ' + e(need[1]) + '</p></div>' +
      group('Category on record (you can choose a different one)', '<div class="chips">' + ['I', 'II', 'III'].map(c => '<button type="button" class="chip' + (pick === c ? ' on' : '') + (bad('catFor') ? ' err' : '') + '" aria-pressed="' + (pick === c) + '" data-act="catpick" data-c="' + c + '">Category ' + c + (c === as.auto ? ' (recommended)' : '') + '</button>').join('') + '</div>', { req: true, bad: bad('catFor'), hint: 'Click the recommended category to confirm it.' }) +
      (f.catOverride ? A.field('overrideWhy', 'Why a different category?', f.overrideWhy, { req: true, bad: bad('overrideWhy'), attrs: at, ph: 'e.g. doctor\'s assessment, animal tested positive' }) : ''), left(4)));
    const s5 = st(5);
    out.push(sec(6, 'Medical history', s5, s5 === 'locked' ? '' : '<div class="form-grid c3">' +
      F4('prior', 'Rabies vaccination before', { req: true, placeholder: false, options: ['None', 'Complete PrEP', 'PEP with at least Day 0, 3 and 7', 'Incomplete PrEP or only 1 to 2 PEP doses', 'Nerve tissue vaccine'] }) +
      F4('allergy', 'Drug allergy', { ph: 'None known', placeholder: false }) + '</div>' +
      group('Other conditions or treatment', chips('history', A.MED_HISTORY, f.history, true), { hint: 'Any of these means the IM (intramuscular) regimen is used.' }), left(5)));
    const s6 = st(6), xcfg = A.diseaseCfg('rabies');
    out.push(sec(7, 'Treatment' + (cat ? ' for Category ' + cat : ''), s6, s6 === 'locked' ? '' : '<div class="form-grid c4">' +
      F4('reg', 'Regimen', { options: plan.regs, placeholder: false }) +
      (f.reg === 'None, wash only' ? '' : F4('vax', 'Vaccine', { options: [['PVRV', 'PVRV (Purified Vero cell Rabies Vaccine)'], ['PCECV', 'PCECV (Purified Chick Embryo Cell Vaccine)']], placeholder: false }) + F4('route', 'Route', { options: plan.routes, placeholder: false }) + F4('day0', 'Day 0 date', { type: 'date', placeholder: false })) +
      F4('rig', 'Rabies immune globulin (RIG)', { options: plan.rigs.map(r => r === 'HRIG' ? ['HRIG', 'HRIG (Human RIG)'] : r === 'ERIG' ? ['ERIG', 'ERIG (Equine RIG)'] : r), placeholder: false, disabled: plan.rigs.length === 1, hint: plan.rigs.length === 1 ? 'Not indicated for this category.' : '' }) +
      F4('tet', 'Tetanus', { placeholder: false, options: ['Td given', 'TT given', 'Tdap given', 'Up to date', 'Referred'] }) +
      F4('abx', 'Antibiotics', { placeholder: false, options: ['No', 'Yes'], attrs: 'data-change="setabx"', hint: plan.abx ? 'Indicated' : '' }) + '</div>' +
      (plan.rigDose ? '<p class="note" style="margin:0">' + e(plan.rigDose) + '</p>' : '') + (plan.abxWhy ? '<p class="warn" style="margin:0">' + e(plan.abxWhy) + '</p>' : '') +
      ((xcfg && xcfg.fields || []).length ? '<h3 class="sec-title">Additional questions (from the CHO / CESU)</h3>' + extraFields(xcfg, f.extra, s.tried) : '') +
      A.field('notes', 'Other plan or notes', f.notes, { type: 'textarea', rows: 2, attrs: at }), left(6)));
    return out.join('');
  }

  /* ---------- form for diseases the CHO / CESU added ---------- */
  function genericSteps(s) {
    const g = s.g, cfg = A.diseaseCfg(s.d) || {};
    return [
      ['Incident', [!g.date && 'date', !g.brgy && 'brgy', !A.purokOk(g) && 'purok'].filter(Boolean)],
      ['Symptoms', [!(g.sx || []).length && 'sx'].filter(Boolean)],
      ['Animal', [!g.animal && 'animal', g.animal === 'Other' && !g.animalOther && 'animalOther'].filter(Boolean)],
      ['Questions', extraMissing(cfg, g.extra)],
      ['Treatment', []]
    ];
  }
  function genericForm(s) {
    const g = s.g, cfg = A.diseaseCfg(s.d) || { fields: [], vaccines: [] }, steps = genericSteps(s), miss = s.tried ? steps.reduce((m, x) => m.concat(x[1]), []) : [], bad = k => miss.indexOf(k) >= 0;
    const at = 'data-change="gset"';
    let open = true;
    const st = i => { if (!open) return 'locked'; if (steps[i][1].length) { open = false; return 'open'; } return 'done'; };
    const sx = (A.db.zoo.symptoms[s.d] || []), sv = A.severityOf(s.d, g.sx || []);
    const animals = A.animalsFor(s.d).concat(['Other']);
    const out = [];
    out.push(sec(1, 'Incident', st(0), '<div class="form-grid c4">' + A.field('date', 'Date of incident', g.date, { type: 'date', req: true, bad: bad('date'), max: A.today(), attrs: at }) +
      A.brgyPurok(g, { req: true, preq: true, tried: s.tried, bl: 'Barangay where it happened', attrs: 'data-change="gsetb"', pattrs: at, oattrs: at }) + A.field('place', 'Exact place or landmark', g.place, { attrs: at }) + '</div>' +
      A.field('desc', 'What happened', g.desc, { type: 'textarea', rows: 2, attrs: at }), steps[0][1].length));
    const s1 = st(1);
    out.push(sec(2, 'Symptoms', s1, s1 === 'locked' ? '' : (sx.length ? group('Symptoms the patient has', chips('sx', sx.map(x => [x[0], x[0] + (x[2] === 'Severe' ? ' (severe)' : '')]), g.sx, true, bad('sx'), 'gpick'), { req: true, bad: bad('sx') }) : '<p class="note" style="margin:0">No symptoms are set for this disease yet. Ask the CHO / CESU to add them.</p>') +
      (sv ? '<p class="' + (sv.level === 'Severe' ? 'warn' : 'note') + '" style="margin:0"><b>Severity: ' + e(sv.level) + '</b> (' + e(sv.symptom) + '). ' + e(sv.basis) + '</p>' : ''), steps[1][1].length));
    const s2 = st(2);
    out.push(sec(3, 'Animal', s2, s2 === 'locked' ? '' : '<div class="form-grid c3">' + A.field('animal', 'Animal involved', g.animal, { req: true, bad: bad('animal'), options: animals.map(a => a === 'Other' ? ['Other', 'Other (type it)'] : a), attrs: at }) +
      (g.animal === 'Other' ? A.field('animalOther', 'Type the animal', g.animalOther, { req: true, bad: bad('animalOther'), attrs: at }) : '') + A.field('contact', 'Kind of contact', g.contact, { attrs: at, ph: 'e.g. handled a sick animal, ate its meat' }) + '</div>', steps[2][1].length));
    const s3 = st(3);
    out.push(sec(4, 'Questions from the CHO / CESU', s3, s3 === 'locked' ? '' : ((cfg.fields || []).length ? extraFields(cfg, g.extra, s.tried) : '<p class="muted" style="margin:0">No extra questions for this disease.</p>'), steps[3][1].length));
    const s4 = st(4), vx = cfg.vaccines || [];
    out.push(sec(5, 'Treatment', s4, s4 === 'locked' ? '' : (vx.length ? group('Vaccines or medicines given', chips('tx', vx.map(x => [x.name, x.name + (x.days ? ' · days ' + x.days : '')]), g.tx, true, false, 'gpick'), { hint: 'The patient sees the dates of the scheduled days on the patient portal.' }) : '<p class="muted" style="margin:0">No vaccine or medicine is set for this disease yet.</p>') +
      '<div class="form-grid c3">' + A.field('day0', 'Day 0 (start)', g.day0, { type: 'date', attrs: at }) + '</div>' + A.field('notes', 'Plan or notes', g.notes, { type: 'textarea', rows: 2, attrs: at }), 0));
    return out.join('');
  }
  function genericSchedule(s) {
    const g = s.g, cfg = A.diseaseCfg(s.d) || {}, out = [];
    (cfg.vaccines || []).filter(x => (g.tx || []).indexOf(x.name) >= 0).forEach(x => A.parseDays(x.days).forEach(n => out.push({ n, label: x.name + ' · Day ' + n, date: A.addDays(g.day0 || A.today(), n), vaccine: x.name })));
    return out.sort((a, b) => a.n - b.n);
  }

  /* ---------- leptospirosis / salmonellosis stepper ---------- */
  // Some questions only show when an earlier answer makes them relevant.
  const WHEN = {
    tribe: a => a.ip === 'Yes', firstDate: a => a.consulted === 'Yes', firstPlace: a => a.consulted === 'Yes',
    feverDays: a => a.fever === 'Yes', result: a => a.test && a.test !== 'Not done', org: a => a.result === 'Positive', died: a => a.outcome === 'Died',
    expDate: a => (a.exp || []).length && !(a.exp || []).includes('None known'), expBrgy: a => (a.exp || []).length && !(a.exp || []).includes('None known'), expPlace: a => (a.exp || []).length && !(a.exp || []).includes('None known'),
    waterName: a => !!a.water
  };
  const shown = (a, fdef) => !WHEN[fdef[0]] || WHEN[fdef[0]](a);
  function dfSections(dz) {
    const cfg = A.diseaseCfg(dz), secs = A.DFORM.common.concat(A.DFORM[dz]);
    return (cfg && (cfg.fields || []).length) ? secs.concat([{ name: 'Additional questions', note: 'Added by the CHO / CESU.', extra: true, fields: [] }]) : secs;
  }
  function dfMissing(s, f) { if (!shown(s.a, f)) return false; const v = s.a[f[0]]; return f[4] && (!v || (Array.isArray(v) && !v.length)); }
  function secMissing(s, sec) { return sec.extra ? extraMissing(A.diseaseCfg(s.d), s.a.extra).length : sec.fields.filter(f => dfMissing(s, f)).length; }
  function stepForm(s) {
    const secs = dfSections(s.d), cur = secs[s.sec];
    const miss = secs.map(sec => secMissing(s, sec));
    const reach = i => secs.slice(0, i).every((x, j) => !miss[j]);
    return '<div style="display:grid;grid-template-columns:210px minmax(0,1fr);gap:16px;align-items:start" class="stepgrid"><nav class="stepper" aria-label="Form sections">' +
      secs.map((sec, i) => { const bad = s.tried && miss[i], ok = !miss[i], can = reach(i); return '<button type="button" class="step' + (i === s.sec ? ' on' : '') + '" data-act="sec" data-i="' + i + '"' + (i === s.sec ? ' aria-current="step"' : '') + (can ? '' : ' disabled') + '><span class="dot' + (ok ? ' ok' : bad ? ' bad' : '') + '">' + (ok ? '✓' : i + 1) + '</span><span><b style="font-weight:500">' + e(sec.name) + '</b><small' + (bad ? ' class="bad"' : '') + '>' + (!can ? 'Finish the steps above first' : bad ? miss[i] + ' required missing' : ok ? 'Complete' : miss[i] + ' required left') + '</small></span></button>'; }).join('') +
      '</nav><div style="display:flex;flex-direction:column;gap:16px;min-width:0"><div class="card-title"><h2 style="font-size:18px;color:var(--navy)">' + (s.sec + 1) + '. ' + e(cur.name) + '</h2><span class="small muted">* required</span></div>' +
      (cur.note ? '<p class="muted" style="margin:-8px 0 0;font-size:13px">' + e(cur.note) + '</p>' : '') +
      (cur.extra ? extraFields(A.diseaseCfg(s.d), s.a.extra, s.tried || s.triedSec === s.sec) :
      '<div class="form-grid">' + cur.fields.filter(f => shown(s.a, f)).map(f => {
        const k = f[0], type = f[2], v = s.a[k], bad = (s.tried || s.triedSec === s.sec) && dfMissing(s, f);
        if (type === 'text' || type === 'date') return A.field(k, f[1], v || '', { type: type === 'date' ? 'date' : 'text', req: f[4], bad, full: f[5], attrs: 'data-change="aset"' });
        if (type === 'brgy') return A.brgyPurok(s.a, { bk: k, pk: f[3], bl: f[1], attrs: 'data-change="asetb"', pattrs: 'data-change="aset"', oattrs: 'data-change="aset"' });
        const multi = type === 'multi';
        const hint = k === 'serious' && (v || []).length ? 'Serious finding present. Consider referral to a hospital.' : k === 'danger' && (v || []).some(x => x !== 'None of these') ? 'Danger sign present. Refer to a hospital.' : multi ? 'Choose all that apply.' : '';
        return '<div class="field' + (f[5] ? ' full' : '') + (bad ? ' bad' : '') + '" role="group" aria-label="' + e(f[1]) + '"><span class="lbl">' + e(f[1]) + (f[4] ? ' *' : '') + '</span><div class="chips">' +
          f[3].map(o => { const on = multi ? (v || []).includes(o) : v === o; return '<button type="button" class="chip' + (on ? ' on' : '') + (bad ? ' err' : '') + '" aria-pressed="' + on + '" data-act="pick" data-k="' + k + '" data-v="' + e(o) + '" data-m="' + (multi ? 1 : 0) + '">' + (multi && on ? '✓ ' : '') + e(o) + '</button>'; }).join('') +
          '</div>' + (hint ? '<span class="hint" style="' + (hint.includes('present') ? 'color:var(--danger)' : '') + '">' + e(hint) + '</span>' : '') + '</div>';
      }).join('') + '</div>') +
      (s.triedSec === s.sec && miss[s.sec] ? '<p class="warn" role="alert" style="margin:0">Answer the ' + miss[s.sec] + ' required question' + (miss[s.sec] > 1 ? 's' : '') + ' before you go on.</p>' : '') +
      '<div class="actions" style="justify-content:space-between"><button type="button" class="btn btn-ghost" data-act="prev"' + (s.sec === 0 ? ' disabled' : '') + '>Back</button>' +
      (s.sec < secs.length - 1 ? '<button type="button" class="btn btn-primary" data-act="next">Next: ' + e(secs[s.sec + 1].name) + '</button>' : '') + '</div></div></div>';
  }
  // 3D body is wired to the rabies form
  A.Body3D.get = () => (A.ui.nc && A.ui.nc.f && A.ui.nc.f.regions) || [];
  A.Body3D.toggle = id => { const f = A.ui.nc && A.ui.nc.f; if (!f) return; f.regions = f.regions.includes(id) ? f.regions.filter(x => x !== id) : f.regions.concat([id]); normalize(A.ui.nc); A.render(); };
  const dzTabs = () => [['rabies', 'Rabies exposure'], ['lepto', 'Leptospirosis'], ['salmo', 'Salmonellosis']].concat(A.customDiseases().map(d => [d.id, d.name]));
  A.routes['/s/newcase'] = {
    roles: STAFF, layout: 'staff', nav: 'newcase', title: 'New case',
    enter() { ncReset(A.query()); },
    render() {
      const s = NC(), pats = facPatients().sort((a, b) => a.last < b.last ? -1 : 1), p = A.patient(s.pid);
      let side = '', err = '', form;
      if (s.d === 'rabies') {
        const f = s.f, as = A.rabiesAssess(f), cat = as.cat, plan = normalize(s), sch = schedule(f), need = A.rabiesNeed(cat, f, plan), stepsLeft = rabiesSteps(f).filter(x => x[1].length);
        form = rabiesForm(s);
        side = '<div class="card"><span class="small muted">Exposure category</span><div style="display:flex;align-items:center;gap:12px">' + (cat ? A.badge('Category ' + cat, cat === 'III' ? 'danger' : cat === 'II' ? 'orange' : 'green', true) : A.badge('Not yet', 'grey', true)) + (f.catOverride ? A.badge('Changed by nurse', 'accent') : '') + '</div>' +
          (cat ? '<p style="margin:0;font-size:13px"><b>Treatment needed: ' + e(need[0]) + '.</b> ' + e(need[1]) + '</p>' : '<p class="small muted" style="margin:0">Fill in the form from the top. Each part opens when the one before it is done.</p>') +
          '<div class="small muted">' + (stepsLeft.length ? 'Next: ' + e(stepsLeft[0][0]) : 'All parts complete') + '</div></div>' +
          '<div class="card"><span class="small muted">Management (DOH)</span><ul class="reasons">' + plan.notes.map(n => '<li>' + e(n) + '</li>').join('') + '</ul></div>' +
          '<div class="card"><span class="small muted">Dose schedule</span>' + (sch.length ? sch.map(d => '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line-soft)"><b style="font-weight:500">' + e(d.label) + '</b><span>' + e(A.fmt(d.date)) + '</span></div>').join('') : '<p class="muted" style="margin:0">' + (cat === 'I' ? 'No vaccine doses for Category I.' : 'No doses yet.') + '</p>') + '<span class="small muted">SMS (text message) reminders go out the day before each dose.</span></div>';
        const miss = rabiesMissing(f);
        if (s.tried && miss.length) err = 'Fill in the ' + miss.length + ' required field' + (miss.length > 1 ? 's' : '') + ' marked in orange before you submit.';
      } else if (isCustom(s.d)) {
        const cfg = A.diseaseCfg(s.d) || {}, sch = genericSchedule(s), sv = A.severityOf(s.d, s.g.sx || []), miss = genericSteps(s).reduce((m, x) => m.concat(x[1]), []);
        form = genericForm(s);
        side = '<div class="card"><span class="small muted">' + e(cfg.name) + '</span><p style="margin:0;font-size:13px">' + e(cfg.desc || 'Added by the CHO / CESU. Not part of the study.') + '</p>' + (sv ? '<div>' + A.badge(sv.level, sv.level === 'Severe' ? 'danger' : sv.level === 'Moderate' ? 'orange' : 'green', true) + '</div>' : '') + '</div>' +
          '<div class="card"><span class="small muted">Schedule</span>' + (sch.length ? sch.map(d => '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line-soft)"><b style="font-weight:500">' + e(d.label) + '</b><span>' + e(A.fmt(d.date)) + '</span></div>').join('') : '<p class="muted" style="margin:0">Choose a vaccine or medicine to schedule dates.</p>') + '</div>';
        if (s.tried && miss.length) err = miss.length + ' required field' + (miss.length > 1 ? 's are' : ' is') + ' missing.';
      } else {
        form = stepForm(s);
        const cl = (s.d === 'lepto' ? A.classifyLepto : A.classifySalmo)(s.a);
        const tone = { Confirmed: 'danger', Probable: 'orange', Suspect: 'navy' }[cl[0]] || 'grey';
        const defs = s.d === 'salmo' ? [['Suspect', 'Fever for 3 days or more with abdominal pain, headache, diarrhea, constipation or other typhoid-like symptoms.'], ['Probable', 'Suspect case with a positive Typhidot or Widal, or linked to another case.'], ['Confirmed', 'Suspect case with Salmonella grown in a blood or stool culture.']]
          : [['Suspect', 'Fever in the past 2 weeks with 2 common findings, or 1 serious finding, possibly after exposure to animal urine.'], ['Probable', 'Linked to an exposure event or a confirmed case, or positive by rapid test.'], ['Confirmed', 'Positive MAT, PCR or culture.']];
        side = '<div class="card"><span class="small muted">Case classification (suggested)</span>' + A.badge(cl[0], tone, true) + '<p style="margin:0;font-size:13px">' + e(cl[1]) + '</p><span class="small muted">' + (isAdmin() ? 'You confirm the classification when you verify the case.' : 'The co-admin confirms the classification when verifying.') + '</span></div>' +
          '<div class="card"><span class="small muted">Case definition' + (s.d === 'lepto' ? ' (PIDSR Leptospirosis CRF, 2022)' : '') + '</span>' + defs.map(d => '<div class="small"><b>' + d[0] + '</b><br><span class="muted">' + e(d[1]) + '</span></div>').join('') + '</div>';
        const tot = dfSections(s.d).reduce((n, sec) => n + secMissing(s, sec), 0);
        if (s.tried && tot) err = tot + ' required field' + (tot > 1 ? 's are' : ' is') + ' missing. Sections marked in orange need attention.';
      }
      return A.pageHead(s.editId ? 'Edit case ' + s.editId : 'New case', 'Each disease has its own form, based on the DOH case investigation forms and the Animal Bite Clerking Sheet. Questions open one part at a time so nothing is skipped.') +
        '<div class="card" style="flex-direction:row;flex-wrap:wrap;align-items:flex-end;gap:16px"><label class="field" for="ncp" style="min-width:280px;flex:1"><span>Patient *</span><select class="inp" id="ncp" data-change="patient"' + (s.editId ? ' disabled' : '') + '>' +
        pats.map(x => '<option value="' + x.id + '"' + (x.id === s.pid ? ' selected' : '') + '>' + e(x.id + ' · ' + x.first + ' ' + x.last) + '</option>').join('') + '</select></label>' +
        (p ? '<div class="small muted" style="padding-bottom:12px">' + A.age(p.dob) + ' / ' + e(p.sex) + ' · ' + e(A.addrText(p)) + ' · ' + e(p.weight ? p.weight + ' kg' : 'no weight') + ' · ' + e(p.temp ? p.temp + ' °C' : 'no temperature') + (p.guardian ? ' · guardian ' + e(p.guardian.name) + ' (' + e(p.guardian.rel || '') + ')' : '') + '</div>' : '') +
        '<a class="btn btn-ghost" href="#/s/patients?walkin=1">Patient not listed? Register</a></div>' +
        '<div class="tabs" role="tablist" aria-label="Disease">' + dzTabs().map(t => '<button class="tab' + (s.d === t[0] ? ' on' : '') + '" role="tab" aria-selected="' + (s.d === t[0]) + '" data-act="dz" data-d="' + e(t[0]) + '"' + (s.editId ? ' disabled' : '') + ' style="min-height:44px;font-size:14px;padding:0 20px">' + e(t[1]) + '</button>').join('') + '</div>' +
        '<div class="split-r"><section class="card" aria-label="Case form" style="gap:14px">' + form + '</section>' +
        '<aside style="display:flex;flex-direction:column;gap:16px">' + side + (err ? '<p class="warn" role="alert" style="margin:0">' + e(err) + '</p>' : '') +
        '<button class="btn btn-primary btn-block" data-act="submit">' + (s.editId && A.caseById(s.editId).status !== 'Draft' ? 'Resubmit for verification' : 'Submit for verification') + '</button><button class="btn btn-outline btn-block" data-act="draft">Save draft</button></aside></div>';
    },
    actions: {
      patient: v => { const s = NC(); s.pid = v; const p = A.patient(v); if (p && !s.editId) { if (s.d === 'rabies') { s.f.brgy = p.brgy; s.f.purok = p.purok || ''; } if (isCustom(s.d)) { s.g.brgy = p.brgy; s.g.purok = p.purok || ''; } } A.render(); },
      dz: d => { const s = NC(); ncReset({ d: d.d, p: s.pid }); A.render(); },
      set: (v, d, el) => {
        const s = NC(), f = s.f; f[el.name] = v;
        if (el.name === 'animal' && v !== 'Other') f.animalOther = '';
        if (el.name === 'own' && !domestic(f)) f.avax = '';
        if (el.name === 'astat' && v !== 'Alive') { f.observe = ''; f.behave = ''; }
        normalize(s); A.render();
      },
      setb: (v, d, el) => { const s = NC(); s.f[el.name] = v; s.f.purok = ''; A.render(); },
      setabx: v => { const s = NC(); s.f.abx = v; s.f._abxSet = true; A.render(); },
      rpick: d => {
        const s = NC(), f = s.f, k = d.k, v = d.v;
        if (d.m === '1') { let arr = (f[k] || []).slice(); arr = arr.includes(v) ? arr.filter(x => x !== v) : arr.concat([v]); f[k] = arr; if (k === 'history') f.route = arr.length ? 'Intramuscular' : 'Intradermal (2-site)'; }
        else f[k] = f[k] === v ? '' : v;
        normalize(s); A.render();
      },
      catpick: d => {
        const s = NC(), f = s.f, auto = A.rabiesAssess(Object.assign({}, f, { catOverride: '' })).auto;
        f.catFor = auto; f.catOverride = d.c === auto ? '' : d.c; if (!f.catOverride) f.overrideWhy = '';
        normalize(s); A.render();
      },
      xset: (v, d) => { const s = NC(), o = s.d === 'rabies' ? s.f : isCustom(s.d) ? s.g : s.a; (o.extra || (o.extra = {}))[d.x] = v; A.render(); },
      xpick: d => {
        const s = NC(), o = s.d === 'rabies' ? s.f : isCustom(s.d) ? s.g : s.a, x = o.extra || (o.extra = {});
        if (d.m === '1') { let arr = (x[d.k] || []).slice(); arr = arr.includes(d.v) ? arr.filter(y => y !== d.v) : arr.concat([d.v]); x[d.k] = arr; } else x[d.k] = x[d.k] === d.v ? '' : d.v;
        A.render();
      },
      gset: (v, d, el) => { const g = NC().g; g[el.name] = v; if (el.name === 'animal' && v !== 'Other') g.animalOther = ''; A.render(); },
      gsetb: (v, d, el) => { const g = NC().g; g[el.name] = v; g.purok = ''; A.render(); },
      gpick: d => { const g = NC().g; let arr = (g[d.k] || []).slice(); arr = arr.includes(d.v) ? arr.filter(x => x !== d.v) : arr.concat([d.v]); g[d.k] = arr; A.render(); },
      unreg: d => { A.Body3D.toggle(d.r); },
      addreg: v => { if (v) A.Body3D.toggle(v); },
      aset: (v, d, el) => { NC().a[el.name] = v; A.render(); },
      asetb: (v, d, el) => { const a = NC().a; a[el.name] = v; a.expPurok = ''; A.render(); },
      pick: d => {
        const s = NC(), k = d.k, v = d.v;
        if (d.m === '1') { let arr = (s.a[k] || []).slice(); const none = /^None/.test(v); if (arr.includes(v)) arr = arr.filter(x => x !== v); else arr = none ? [v] : arr.filter(x => !/^None/.test(x)).concat([v]); s.a[k] = arr; }
        else s.a[k] = s.a[k] === v ? '' : v;
        A.render();
      },
      sec: d => { NC().sec = +d.i; A.render(); }, prev: () => { NC().sec--; A.render(); },
      next: () => { const s = NC(), secs = dfSections(s.d); if (secMissing(s, secs[s.sec])) { s.triedSec = s.sec; A.render(); return; } s.triedSec = null; s.sec++; A.render(); window.scrollTo(0, 0); },
      draft: () => {
        const s = NC(); if (!s.pid) { A.toast('Choose a patient first'); return; }
        if (A.live && A.liveStaff) { A.liveStaff.submitCase(s, false); return; } // saved on the server (js/live-staff.js)
        let c = s.editId ? A.caseById(s.editId) : null;
        if (!c) { c = { id: A.nextId('draft'), patientId: s.pid, disease: s.d, centerId: F(), status: 'Draft', classification: '', outcome: '', care: 'Under treatment', createdBy: A.user.username, createdAt: A.today(), data: {}, timeline: [] }; A.db.cases.push(c); s.editId = c.id; }
        c.data = JSON.parse(JSON.stringify(s.d === 'rabies' ? s.f : isCustom(s.d) ? s.g : s.a)); c.category = s.d === 'rabies' ? A.rabiesCategory(s.f) : '';
        if (c.status !== 'Draft') c.status = 'Draft';
        A.log('Update', c.id, 'Draft saved'); A.save(); A.render(); A.toast('Draft saved as ' + c.id + '. Find it under Cases, Drafts.');
      },
      submit: () => {
        const s = NC(); if (!s.pid) { A.toast('Choose a patient first'); return; }
        let missing;
        if (s.d === 'rabies') missing = rabiesMissing(s.f).length;
        else if (isCustom(s.d)) missing = genericSteps(s).reduce((n, x) => n + x[1].length, 0);
        else missing = dfSections(s.d).reduce((n, sec) => n + secMissing(s, sec), 0);
        if (missing) { s.tried = true; A.render(); window.scrollTo(0, 0); return; }
        // a purok typed by hand joins the barangay's list
        if (s.d === 'rabies') A.resolvePurok(s.f); else if (isCustom(s.d)) A.resolvePurok(s.g); else A.resolvePurok(s.a, 'expBrgy', 'expPurok');
        if (A.live && A.liveStaff) { A.liveStaff.submitCase(s, true); return; } // saved on the server (js/live-staff.js)
        let c = s.editId ? A.caseById(s.editId) : null;
        const wasDraft = !c || c.status === 'Draft', isNew = !c;
        if (!c) { c = { centerId: F(), createdBy: A.user.username, createdAt: A.today(), timeline: [], verifiedBy: '', verifiedAt: '' }; A.db.cases.push(c); }
        if (!c.id || c.id.indexOf('DRAFT') === 0) c.id = A.nextId('case');
        Object.assign(c, { patientId: s.pid, disease: s.d, status: 'Submitted', returnNote: '', outcome: 'Ongoing treatment', care: 'Under treatment' });
        const p = A.patient(s.pid), pu = A.patientUser(s.pid);
        let msg;
        const addDoses = (sch, vaccine, rigNow) => {
          A.db.doses = A.db.doses.filter(x => x.caseId !== c.id);
          sch.forEach((d, i) => A.db.doses.push({ id: 'D' + (A.db.seq.dose++), caseId: c.id, patientId: s.pid, label: d.label, day: d.n, due: d.date, status: i === 0 && d.date <= A.today() ? 'Given' : 'Due', givenAt: i === 0 && d.date <= A.today() ? A.today() : '', givenBy: i === 0 ? A.user.name : '', vaccine: d.vaccine || vaccine, rig: i === 0 ? (rigNow || '') : '', reminded: false, centerId: F() }));
          if (pu && sch.length) A.notify(pu.username, 'link', 'Your schedule is ready', sch.length + ' dates were scheduled at ' + A.center(F()).name + '. Next: ' + (sch[1] ? sch[1].label + ' on ' + A.fmtDay(sch[1].date) : sch[0].label) + '.');
        };
        if (s.d === 'rabies') {
          c.data = JSON.parse(JSON.stringify(s.f)); c.category = A.rabiesCategory(s.f); c.classification = 'Suspect';
          if (wasDraft) {
            const sch = schedule(s.f), rigNow = s.f.rig !== 'Not indicated' && s.f.rig !== 'Not available yet' ? s.f.rig : '';
            addDoses(sch, s.f.vax + (s.f.route === 'Intramuscular' ? ' intramuscular' : ' intradermal'), rigNow);
            msg = 'Category ' + c.category + '. ' + (sch.length ? sch.length + ' doses were scheduled' + (sch[0].date <= A.today() ? ' and Day 0 was recorded as given' : '') + '. SMS reminders are on.' : 'No vaccine doses.');
          } else msg = 'The dose schedule did not change.';
        } else if (isCustom(s.d)) {
          c.data = JSON.parse(JSON.stringify(s.g)); c.category = ''; c.classification = 'Suspect';
          const sch = genericSchedule(s); if (wasDraft) addDoses(sch, '');
          const sv = A.severityOf(s.d, s.g.sx || []);
          msg = (sv ? 'Severity ' + sv.level.toLowerCase() + '. ' : '') + (sch.length ? sch.length + ' dates scheduled.' : 'No dates scheduled.');
        } else {
          c.data = Object.assign({}, s.a);
          const cl = (s.d === 'lepto' ? A.classifyLepto : A.classifySalmo)(s.a);
          c.classification = cl[0] === 'Not a case yet' ? 'Suspect' : cl[0];
          if (s.a.outcome === 'Died') { c.care = 'Died'; c.outcome = 'Died'; }
          if (isNew || wasDraft) c.timeline = [{ date: A.today(), text: 'Consult. ' + (s.a.test && s.a.test !== 'Not done' ? s.a.test + ' ' + (s.a.result || 'pending').toLowerCase() + '.' : 'No test yet.') }].concat(s.a.treatment && s.a.treatment !== 'None yet' ? [{ date: A.today(), text: s.a.treatment + ' started' }] : []);
          msg = 'Saved as ' + c.classification + '.';
        }
        A.log(isNew ? 'Create' : 'Update', c.id, (isNew ? 'New ' : 'Submitted ') + String(A.DISEASES[s.d] || s.d).toLowerCase() + ' case' + (c.category ? ', Category ' + c.category : ''));
        A.save();
        const id = c.id, dz = s.d, link = (dz === 'lepto' || dz === 'salmo') ? '#/s/' + dz + '?id=' : '#/s/cases?id=';
        A.modal({
          render: () => '<div style="width:48px;height:48px;border-radius:50%;background:var(--green-bg);display:flex;align-items:center;justify-content:center;color:var(--green)">' + A.icon('M5 12l5 5 9-10', 26) + '</div><h2>Case ' + e(id) + ' submitted</h2>' +
            '<p style="margin:0;font-size:14px;line-height:1.5;color:var(--muted)">' + e(A.DISEASES[dz]) + ' case for ' + e(A.pname(p)) + ' is waiting for verification. ' + e(msg) + '</p>' +
            '<div class="foot"><button class="btn btn-ghost" data-act="again">Start another case</button><a class="btn btn-primary" href="' + link + e(id) + '" data-act="__close" onclick="location.hash=this.getAttribute(\'href\')">View the case</a></div>',
          actions: { again: () => { A.closeModal(); ncReset({ d: dz }); A.render(); } }
        });
        ncReset({ d: dz }); A.render();
      }
    }
  };
})(window.App);
