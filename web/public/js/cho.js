/* =========================================================
   cho.js — Admin pages for the City Health Office (CHO) and the
   City Epidemiology and Surveillance Unit (CESU).
   All data management is here: centers, accounts, diseases, animals,
   symptoms, risk model, reports, audit log and settings.
   ========================================================= */
(function (A) {
  'use strict';
  const e = A.esc;
  const SA = ['admin'];
  const page = (nav, title, def) => Object.assign({ roles: SA, layout: 'staff', nav, title }, def);
  const clinics = () => A.db.centers.filter(f => f.clinic);
  const live = () => A.db.cases.filter(c => c.status !== 'Draft');

  /* progress modal used by backup and retrain */
  function progress(title, steps, done) {
    let i = 0;
    A.modal({
      state: { pct: 0, step: steps[0] },
      render: s => '<h2>' + e(title) + '</h2><p class="sub" role="status">' + e(s.step) + '</p><div class="bar" role="progressbar" aria-valuenow="' + s.pct + '" aria-valuemin="0" aria-valuemax="100"><span style="width:' + s.pct + '%"></span></div><p class="small muted" style="margin:0">' + s.pct + '%</p>',
      actions: {}
    });
    const timer = setInterval(() => {
      const m = A.modalState; if (!m) { clearInterval(timer); return; }
      i++; m.state.pct = Math.min(100, Math.round(i / (steps.length * 3) * 100)); m.state.step = steps[Math.min(steps.length - 1, Math.floor(i / 3))];
      if (m.state.pct >= 100) { clearInterval(timer); A.closeModal(); done(); A.save(); A.render(); return; }
      A.renderModal();
    }, 180);
  }

  /* ---------- DASHBOARD ---------- */
  A.routes['/cho/dashboard'] = page('dashboard', 'Dashboard', {
    render() {
      const m = A.month(), cs = live(), mc = cs.filter(c => A.month(c.createdAt) === m);
      const months = A.monthOptions(6).reverse();
      const counts = months.map(x => cs.filter(c => A.month(c.createdAt) === x).length), max = Math.max.apply(null, counts.concat([1]));
      const active = dz => cs.filter(c => c.disease === dz && !c.history && (c.care === 'Under treatment' || c.care === 'Referred')).length;
      const last = A.month(A.addDays(A.today().slice(0, 8) + '01', -1));
      const reps = clinics().map(f => [f, A.db.reports.find(r => r.centerId === f.id && r.month === last)]);
      const split = ['rabies', 'lepto', 'salmo'].map(dz => [dz, mc.filter(c => c.disease === dz).length]);
      const tot = Math.max(1, mc.length);
      return A.pageHead('City overview', 'All centers in General Santos City · ' + e(A.fmtDay(A.today())) + ', ' + new Date().getFullYear(), '<a class="btn btn-outline" href="#/cho/reports">Reports</a><a class="btn btn-primary" href="#/cho/risk">Risk prediction</a>') +
        '<section class="grid g4"><a class="stat" href="#/cho/cases"><span class="k">Cases this month</span><span class="v">' + mc.length + '</span><span class="s">' + mc.filter(c => c.status === 'Verified').length + ' verified</span></a>' +
        '<a class="stat" href="#/cho/cases"><span class="k">Rabies Category III</span><span class="v" style="color:var(--danger)">' + mc.filter(c => c.category === 'III').length + '</span><span class="s">This month</span></a>' +
        '<a class="stat" href="#/cho/cases"><span class="k">Under care now</span><span class="v">' + (active('lepto') + active('salmo')) + '</span><span class="s">Lepto ' + active('lepto') + ' · Salmonella ' + active('salmo') + '</span></a>' +
        '<a class="stat" href="#/cho/centers"><span class="k">Accredited centers</span><span class="v">' + A.db.centers.filter(c => A.centerStatus(c) === 'Accredited').length + '</span><span class="s">' + A.db.centers.filter(c => A.centerStatus(c) === 'Pending accreditation').length + ' pending · ' + A.db.centers.filter(c => c.ltoValid && c.ltoValid >= A.today() && A.diffDays(c.ltoValid, A.today()) <= 60).length + ' expire within 60 days</span></a></section>' +
        '<div class="split"><section class="card"><div class="card-title"><h2>Cases per month</h2><span class="small muted">All diseases, all centers</span></div><div class="chart" role="img" aria-label="Cases per month: ' + months.map((x, i) => A.fmtMonth(x) + ' ' + counts[i]).join(', ') + '">' +
        months.map((x, i) => '<div class="col"><span class="small">' + counts[i] + '</span><div class="colbar' + (x === m ? ' cur' : '') + '" style="height:' + Math.max(4, Math.round(counts[i] / max * 140)) + 'px"></div><span class="small muted">' + A.fmtMonth(x).slice(0, 3) + '</span></div>').join('') + '</div>' +
        '<h2 style="margin-top:8px">This month by disease</h2>' + split.map(x => '<div style="display:grid;grid-template-columns:130px 1fr 40px;gap:10px;align-items:center"><span class="small">' + e(A.DISEASES[x[0]]) + '</span><div class="bar"><span style="width:' + Math.round(x[1] / tot * 100) + '%"></span></div><span class="small" style="text-align:right">' + x[1] + '</span></div>').join('') + '</section>' +
        '<div style="display:flex;flex-direction:column;gap:16px"><section class="card"><div class="card-title"><h2>Highest predicted risk</h2><a class="small" href="#/cho/risk">Details</a></div>' +
        ['rabies', 'lepto', 'salmo'].map(dz => { const r = A.riskRows(dz)[0]; if (!r) return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--line-soft)"><span><b style="font-weight:500">No model yet</b><span class="sub2">' + e(A.DISEASES[dz]) + '</span></span>' + A.badge('No data', 'grey') + '</div>'; return '<div style="display:flex;justify-content:space-between;align-items:center;padding:6px 0;border-bottom:1px solid var(--line-soft)"><span><b style="font-weight:500">' + e(r.brgy) + '</b><span class="sub2">' + e(A.DISEASES[dz]) + '</span></span>' + A.badge(r.level + ' · ' + r.score.toFixed(2), r.level === 'High' ? 'danger' : r.level === 'Moderate' ? 'orange' : 'navy') + '</div>'; }).join('') + '</section>' +
        '<section class="card"><div class="card-title"><h2>' + e(A.fmtMonth(last)) + ' reports</h2><a class="small" href="#/cho/reports">All</a></div>' +
        reps.map(x => '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--line-soft)"><span>' + e(x[0].name) + '</span>' + (x[1] && x[1].status === 'Submitted' ? A.badge('Submitted', 'green') : A.badge('Not yet', 'orange')) + '</div>').join('') + '</section></div></div>' +
        '<section class="card"><div class="card-title"><h2>Recent activity</h2><a class="small" href="#/cho/audit">Audit log</a></div><div class="table-wrap"><table class="t"><thead><tr><th>Time</th><th>User</th><th>Action</th><th>Details</th></tr></thead><tbody>' +
        A.db.audit.slice(0, 6).map(a => '<tr><td>' + e(A.fmtShort(a.date)) + ' ' + e(a.time) + '</td><td style="font-weight:500">' + e(a.user) + '<span class="sub2">' + e(a.role) + '</span></td><td>' + e(a.action) + '</td><td>' + e(a.details) + '</td></tr>').join('') + '</tbody></table></div></section>';
    }
  });

  /* ---------- CENTERS ---------- */
  const LTO_HINT = 'The DOH certificate that lets the center operate as an Animal Bite Treatment Center (ABTC accreditation / License to Operate number).';
  const staffOf = id => A.db.users.filter(u => u.centerId === id && u.role === 'nurse');
  const ownerOf = c => c && c.ownerUser ? A.userBy(c.ownerUser) : null;
  const stTone = { Accredited: 'green', 'Pending accreditation': 'orange', 'Accreditation expired': 'danger', Deactivated: 'grey' };
  A.centerBadge = c => { const st = A.centerStatus(c); return A.badge(st, stTone[st]); };
  function centerModal(f) {
    const isNew = !f;
    A.resetPickMap();
    A.modal({
      wide: true,
      state: { vals: f ? Object.assign({}, f, { accredited: !!f.accredited }) : { type: 'Private animal bite center', rig: false, clinic: true, accredited: false } },
      render: s => {
        const v = s.vals, bad = k => s.tried && !v[k], acc = v.accredited === true || v.accredited === 'true';
        const inCity = v.lat && v.lng ? A.brgyAt(+v.lat, +v.lng) : '';
        return '<h2>' + (isNew ? 'Add center' : 'Edit ' + e(f.name)) + '</h2><p class="sub">Add the center, its exact location and its owner. Once the Department of Health (DOH) accreditation is confirmed, you create the owner\'s Co-Admin account.</p>' +
          '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px">' +
          '<h3 class="sec-title">Center</h3><div class="form-grid c4">' +
          A.field('name', 'Center name', v.name, { req: true, bad: bad('name') }) +
          A.field('type', 'Type', v.type, { options: ['Private animal bite center', 'Government animal bite center', 'Hospital', 'Health center'], placeholder: false }) +
          A.field('phone', 'Center phone', v.phone, { req: true, bad: bad('phone') }) +
          A.field('hours', 'Clinic hours', v.hours, { ph: 'Mon to Fri, 8 AM to 5 PM' }) + '</div>' +
          A.checkbox('rig', 'Has rabies immune globulin (RIG) in stock', v.rig) +
          '<h3 class="sec-title">Accreditation</h3>' + A.checkbox('accredited', 'DOH accreditation confirmed by the CHO / CESU', acc).replace('<input', '<input data-change="rerender"') +
          '<div class="form-grid c3">' +
          A.field('lto', 'DOH ABTC accreditation / LTO no.', v.lto, { req: acc, bad: acc && bad('lto'), hint: LTO_HINT }) +
          A.field('ltoValid', 'Valid until', v.ltoValid, { type: 'date', req: acc, bad: acc && bad('ltoValid') }) +
          A.field('permit', "Mayor's / business permit no.", v.permit, { hint: 'From the City Business Permits and Licensing Office.' }) + '</div>' +
          '<h3 class="sec-title">Owner (becomes the Co-Admin)</h3><div class="form-grid c4">' +
          A.field('owner', "Owner's full name", v.owner, { req: true, bad: bad('owner') }) +
          A.field('ownerMobile', "Owner's personal mobile", v.ownerMobile, { req: true, type: 'tel', ph: '09XX XXX XXXX', bad: bad('ownerMobile') || (s.tried && v.ownerMobile && !A.validMobile(v.ownerMobile)) }) +
          A.field('ownerEmail', "Owner's email", v.ownerEmail, { type: 'email' }) +
          A.field('ownerSex', "Owner's gender", v.ownerSex, { options: ['Male', 'Female'] }) + '</div>' +
          '<h3 class="sec-title">Address and exact location</h3><p class="small muted" style="margin:-6px 0 0">Click the map where the center is, or drag the pin. The barangay fills in by itself.</p>' +
          '<div data-mount="pickmap"></div>' +
          '<div class="form-grid c4">' + A.field('lat', 'Latitude', v.lat, { req: true, bad: bad('lat'), inputmode: 'decimal', attrs: 'data-change="rerender"' }) + A.field('lng', 'Longitude', v.lng, { req: true, bad: bad('lng'), inputmode: 'decimal', attrs: 'data-change="rerender"' }) + '<span></span><span></span>' +
          A.addrFields(v, { req: true, sreq: true, tried: s.tried }) + '</div>' +
          (v.lat && v.lng && !inCity ? '<p class="warn" style="margin:0">That point is outside General Santos City. Check the pin.</p>' : '') +
          A.checkbox('clinic', 'Sees patients (shows in reports and on the map)', v.clinic) +
          (s.err ? '<p class="err-text" role="alert">' + e(s.err) + '</p>' : '') +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary">' + (isNew ? 'Add center' : 'Save changes') + '</button></div></form>';
      },
      actions: {
        rerender: () => A.renderModal(),
        save: v => {
          const m = A.modalState; m.state.vals = Object.assign(m.state.vals, v);
          const req = ['name', 'phone', 'owner', 'ownerMobile', 'lat', 'lng', 'brgy', 'street'].concat(v.accredited ? ['lto', 'ltoValid'] : []);
          const miss = A.missing(v, req);
          const err = miss.length || !A.purokOk(v) ? 'Fill in all fields marked *.' : !A.validMobile(v.ownerMobile) ? "The owner's mobile must have 11 digits and start with 09." : !A.brgyAt(+v.lat, +v.lng) ? 'The location must be inside General Santos City.' : '';
          if (err) { m.state.tried = true; m.state.err = err; A.renderModal(); return; }
          A.resolvePurok(v);
          const rec = Object.assign({}, v, { lat: +(+v.lat).toFixed(6), lng: +(+v.lng).toFixed(6), ownerMobile: v.ownerMobile.replace(/\D/g, ''), accredited: !!v.accredited });
          let c;
          if (isNew) { const id = A.nextId('center'); c = Object.assign({ id, active: true, ownerUser: '' }, rec); A.db.centers.push(c); A.log('Create', id, 'Center ' + v.name + ' added' + (v.lto ? ' (' + v.lto + ')' : '')); }
          else { const was = A.centerStatus(f); Object.assign(f, rec); c = f; A.log('Update', f.id, 'Center details changed' + (was !== A.centerStatus(f) ? ', now ' + A.centerStatus(f) : '')); }
          A.closeModal(); A.save();
          const own = ownerOf(c);
          if (A.centerStatus(c) === 'Accredited' && !own) { A.go('#/cho/center?id=' + c.id); A.toast(c.name + ' is accredited. Create the owner\'s Co-Admin account.'); }
          else { A.render(); A.toast(isNew ? v.name + ' added' : 'Changes saved'); }
        }
      }
    });
  }
  function ownerAccount(c) {
    const p = (c.owner || '').replace(/^Dr\.\s*/, '').replace(/\s*\(.*\)$/, '').split(' ');
    A.accountModal({ role: 'coadmin', centerId: c.id, title: 'Create Co-Admin account for ' + (c.owner || 'the owner'), prefill: { first: p.slice(0, -1).join(' '), last: p.slice(-1)[0], mobile: c.ownerMobile, email: c.ownerEmail, sex: c.ownerSex, dob: c.ownerDob, position: 'Owner', brgy: c.brgy, purok: c.purok, street: c.street, houseNo: c.houseNo, username: (p[0] || 'owner').toLowerCase() + '.' + (c.id || '').toLowerCase() } });
  }
  A.routes['/cho/centers'] = page('centers', 'Centers', {
    render() {
      const s = A.ui.cen || (A.ui.cen = { st: '' });
      const rows = A.db.centers.filter(c => !s.st || A.centerStatus(c) === s.st);
      return A.pageHead('Centers', 'Animal bite treatment centers that use the system. Click a center to see its owner and nurses.', '<button class="btn btn-primary" data-act="add">+ Add center</button>') +
        '<section class="card"><div style="display:flex;gap:10px;flex-wrap:wrap">' + ['', 'Accredited', 'Pending accreditation', 'Accreditation expired', 'Deactivated'].map(x => '<button class="chip' + (s.st === x ? ' on' : '') + '" data-act="st" data-v="' + e(x) + '">' + e(x || 'All') + ' · ' + A.db.centers.filter(c => !x || A.centerStatus(c) === x).length + '</button>').join('') + '</div>' +
        '<div class="table-wrap"><table class="t"><thead><tr><th>Center name</th><th>Address</th><th>Phone</th><th>RIG</th><th>Staff</th><th>Patients</th><th>Status</th><th>Owner (Co-Admin)</th><th class="num">Action</th></tr></thead><tbody>' +
        rows.map(f => {
          const own = ownerOf(f), soon = A.centerStatus(f) === 'Accredited' && A.diffDays(f.ltoValid, A.today()) <= 60;
          return '<tr><td style="font-weight:500"><a href="#/cho/center?id=' + e(f.id) + '">' + e(f.name) + '</a><span class="sub2">' + e(f.type) + '</span></td><td>' + e(A.addrText(f)) + '</td><td>' + e(f.phone || '—') + '</td>' +
            '<td>' + (f.rig ? A.badge('Yes', 'green') : A.badge('No', 'grey')) + '</td><td>' + (staffOf(f.id).filter(u => u.active).length + (own ? 1 : 0)) + '<span class="sub2">' + staffOf(f.id).filter(u => u.active).length + ' nurse' + (staffOf(f.id).filter(u => u.active).length === 1 ? '' : 's') + (own ? ' + owner' : '') + '</span></td><td>' + A.db.patients.filter(p => p.centerId === f.id && !p.archivedHistory).length + '</td>' +
            '<td>' + A.centerBadge(f) + (f.ltoValid ? '<span class="sub2">' + (soon ? 'Expires soon: ' : 'Until ') + e(A.fmt(f.ltoValid)) + '</span>' : '') + '</td>' +
            '<td>' + e(f.owner || '—') + '<span class="sub2">' + (own ? 'Account: ' + e(own.username) : A.centerStatus(f) === 'Accredited' ? 'No account yet' : 'Account after accreditation') + '</span></td>' +
            '<td><div class="row-actions"><a class="btn btn-outline btn-sm" href="#/cho/center?id=' + e(f.id) + '">View</a><button class="btn btn-ghost btn-sm" data-act="edit" data-id="' + e(f.id) + '">Edit</button></div></td></tr>';
        }).join('') + '</tbody></table>' + (rows.length ? '' : '<p class="empty">No center here.</p>') + '</div></section>';
    },
    actions: {
      st: d => { A.ui.cen.st = d.v; A.render(); },
      add: () => centerModal(null),
      edit: d => centerModal(A.center(d.id))
    }
  });
  A.routes['/cho/center'] = page('centers', 'Center', {
    render() {
      const c = A.center(A.query().id); if (!c.id) return A.pageHead('Center not found', '<a href="#/cho/centers">Back to centers</a>');
      const st = A.centerStatus(c), own = ownerOf(c), nurses = staffOf(c.id), pats = A.db.patients.filter(p => p.centerId === c.id && !p.archivedHistory);
      const cs = A.db.cases.filter(x => x.centerId === c.id && !x.history && x.status !== 'Draft');
      const kv = (k, v) => '<div class="kv"><span>' + e(k) + '</span><span>' + (v === undefined || v === '' ? '—' : v) + '</span></div>';
      const ust = u => !u.active ? 'Deactivated' : u.locked ? 'Locked' : 'Active';
      return A.pageHead(c.name, '<a href="#/cho/centers">Centers</a> › ' + e(c.name), '<button class="btn btn-outline" data-act="edit">Edit center</button><button class="btn ' + (c.active ? 'btn-danger-outline' : 'btn-outline') + '" data-act="toggle">' + (c.active ? 'Deactivate' : 'Reactivate') + '</button>') +
        '<section class="grid g4"><div class="stat"><span class="k">Status</span><span class="v" style="font-size:18px">' + A.centerBadge(c) + '</span><span class="s">' + (c.ltoValid ? 'Valid until ' + e(A.fmt(c.ltoValid)) : 'No accreditation date') + '</span></div>' +
        '<div class="stat"><span class="k">Nurses</span><span class="v">' + nurses.filter(u => u.active).length + '</span><span class="s">' + nurses.filter(u => !u.active).length + ' deactivated</span></div>' +
        '<div class="stat"><span class="k">Patients</span><span class="v">' + pats.length + '</span><span class="s">' + cs.filter(x => x.care === 'Under treatment').length + ' under treatment now</span></div>' +
        '<div class="stat"><span class="k">RIG</span><span class="v" style="font-size:18px">' + (c.rig ? A.badge('Available', 'green') : A.badge('None', 'grey')) + '</span><span class="s">' + (c.rig ? 'In stock' : 'Not in stock') + '</span></div></section>' +
        '<div class="split"><section class="card"><h2>Center details</h2><div class="kv-grid">' + kv('Type', e(c.type)) + kv('Address', e(A.addrText(c))) + kv('Phone', e(c.phone)) + kv('Clinic hours', e(c.hours)) + kv('Map pin', c.lat ? e(c.lat + ', ' + c.lng) : 'None') + kv('DOH accreditation / LTO no.', e(c.lto)) + kv('Valid until', e(c.ltoValid ? A.fmt(c.ltoValid) : '')) + kv("Mayor's / business permit", e(c.permit)) + '</div>' +
        (st === 'Pending accreditation' ? '<p class="warn" style="margin:0">Not accredited yet. When the DOH accreditation is confirmed, click Edit center, tick "DOH accreditation confirmed" and add the number. Then you can create the owner\'s account.</p>' : st === 'Accreditation expired' ? '<p class="warn" style="margin:0">The accreditation has expired. Update the number and date after renewal.</p>' : '') + '</section>' +
        '<section class="card"><div class="card-title"><h2>Owner (Co-Admin)</h2>' + (own ? A.sbadge(ust(own)) : '') + '</div><div class="kv-grid">' + kv('Name', e(own ? own.name : c.owner)) + kv('Mobile', e(own ? own.mobile : c.ownerMobile)) + kv('Email', e(own ? own.email : c.ownerEmail)) + kv('Account', own ? e(own.username) + ' · last sign in ' + e(own.last ? A.fmtShort(own.last) : 'never') : 'None yet') + (own ? kv('Address', e(A.addrText(own.address))) + kv('PRC license', e(own.prc)) : '') + '</div>' +
        (own ? '<div class="actions">' + (own.locked ? '<button class="btn btn-outline btn-sm" data-act="unlock" data-u="' + e(own.username) + '">Unlock</button>' : '') + '<button class="btn btn-ghost btn-sm" data-act="reset" data-u="' + e(own.username) + '">Reset password</button><button class="btn ' + (own.active ? 'btn-danger-outline' : 'btn-outline') + ' btn-sm" data-act="utoggle" data-u="' + e(own.username) + '">' + (own.active ? 'Deactivate' : 'Reactivate') + '</button></div>'
          : st === 'Accredited' ? '<div class="actions"><button class="btn btn-primary" data-act="owner">Create Co-Admin account</button></div>' : '<p class="note" style="margin:0">The owner gets a Co-Admin account once the center is accredited.</p>') +
        '<p class="small muted" style="margin:0">The Co-Admin adds the center\'s nurses and handles patient transfers with other centers.</p></section></div>' +
        '<section class="card"><div class="card-title"><h2>Nurses</h2><span class="small muted">Added by the owner</span></div><div class="table-wrap"><table class="t"><thead><tr><th>Name</th><th>Gender / Age</th><th>PRC license</th><th>Mobile</th><th>Email</th><th>Address</th><th>Last sign in</th><th>Status</th></tr></thead><tbody>' +
        nurses.map(u => '<tr><td style="font-weight:500">' + e(u.name) + '<span class="sub2">' + e(u.username) + '</span></td><td>' + e(u.sex || '—') + ' / ' + A.age(u.dob) + '</td><td>' + e(u.prc || '—') + (u.prcValid ? '<span class="sub2">Until ' + e(A.fmt(u.prcValid)) + '</span>' : '') + '</td><td>' + e(u.mobile || '—') + '</td><td>' + e(u.email || '—') + '</td><td>' + e(A.addrText(u.address)) + '</td><td>' + e(u.last ? A.fmtShort(u.last) : 'Never') + '</td><td>' + A.sbadge(ust(u)) + '</td></tr>').join('') +
        '</tbody></table>' + (nurses.length ? '' : '<p class="empty">No nurses yet.</p>') + '</div></section>' +
        '<section class="card"><h2>Cases at this center</h2><div class="kv-grid">' + ['rabies', 'lepto', 'salmo'].concat(A.customDiseases().map(d => d.id)).map(dz => kv(A.DISEASES[dz] || dz, String(cs.filter(x => x.disease === dz).length))).join('') + '</div></section>';
    },
    actions: {
      edit: () => centerModal(A.center(A.query().id)),
      owner: () => ownerAccount(A.center(A.query().id)),
      toggle: () => { const f = A.center(A.query().id); A.confirm({ title: (f.active ? 'Deactivate ' : 'Reactivate ') + f.name + '?', body: f.active ? 'Its owner and nurses can no longer sign in. Records stay.' : 'Its owner and nurses can sign in again.', ok: f.active ? 'Deactivate' : 'Reactivate', danger: f.active, onOk: () => { f.active = !f.active; A.db.users.forEach(u => { if (u.centerId === f.id && (u.role === 'coadmin' || u.role === 'nurse')) u.active = f.active; }); A.log('Update', f.id, f.active ? 'Center reactivated' : 'Center deactivated'); A.toast(f.name + (f.active ? ' reactivated' : ' deactivated')); } }); },
      reset: d => A.userOps.reset(A.userBy(d.u)), utoggle: d => A.userOps.toggle(A.userBy(d.u)), unlock: d => A.userOps.unlock(A.userBy(d.u))
    }
  });

  /* ---------- ACCOUNTS ---------- */
  A.routes['/cho/accounts'] = page('accounts', 'Accounts', {
    render() {
      const s = A.ui.saacc || (A.ui.saacc = { role: '', cen: '', q: '' }), q = s.q.toLowerCase();
      const rows = A.db.users.filter(u => u.role !== 'patient' && (!s.role || u.role === s.role) && (!s.cen || u.centerId === s.cen) && (!q || (u.name + ' ' + u.username + ' ' + (u.email || '') + ' ' + (u.prc || '')).toLowerCase().includes(q)));
      const st = u => !u.active ? 'Deactivated' : u.locked ? 'Locked' : 'Active';
      return A.pageHead('Accounts', 'Profiles of all staff. The CHO / CESU creates the Co-Admin account of each accredited center\'s owner. Co-Admins add their own nurses.', '<button class="btn btn-primary" data-act="add">+ Add Co-Admin (owner)</button>') +
        '<section class="card"><div style="display:flex;gap:10px;flex-wrap:wrap"><label class="sr-only" for="sq">Search</label><input class="inp" id="sq" type="search" style="flex:1;min-width:200px" placeholder="Search name, username, email or license" value="' + e(s.q) + '" data-input="q">' +
        '<label class="sr-only" for="sr">Role</label><select class="inp" id="sr" style="width:auto" data-change="role"><option value="">All roles</option>' + [['admin', 'Admin (CHO/CESU)'], ['coadmin', 'Co-Admin (owner)'], ['nurse', 'Nurse']].map(r => '<option value="' + r[0] + '"' + (s.role === r[0] ? ' selected' : '') + '>' + r[1] + '</option>').join('') + '</select>' +
        '<label class="sr-only" for="sf">Center</label><select class="inp" id="sf" style="width:auto" data-change="cen"><option value="">All centers</option>' + A.db.centers.map(f => '<option value="' + e(f.id) + '"' + (s.cen === f.id ? ' selected' : '') + '>' + e(f.name) + '</option>').join('') + '</select></div>' +
        '<div class="table-wrap"><table class="t"><thead><tr><th>Name</th><th>Gender / Age</th><th>Role</th><th>Center</th><th>PRC license</th><th>Mobile / email</th><th>Address</th><th>Last sign in</th><th>Status</th><th class="num">Action</th></tr></thead><tbody>' +
        rows.map(u => '<tr><td style="font-weight:500">' + e(u.name) + '<span class="sub2">' + e(u.username) + '</span></td><td>' + e(u.sex || '—') + ' / ' + A.age(u.dob) + '</td><td>' + e(A.ROLE_NAMES[u.role]) + '</td><td>' + (u.role === 'admin' ? e(u.centerId === 'CESU' ? 'CESU' : 'CHO') : '<a href="#/cho/center?id=' + e(u.centerId) + '">' + e(A.center(u.centerId).name) + '</a>') + '</td><td>' + e(u.prc || '—') + '</td><td>' + e(u.mobile || '—') + '<span class="sub2">' + e(u.email || '') + '</span></td><td>' + e(A.addrText(u.address)) + '</td><td>' + e(u.last ? A.fmtShort(u.last) : 'Never') + '</td><td>' + A.sbadge(st(u)) + '</td><td><div class="row-actions">' +
          (u.locked ? '<button class="btn btn-outline btn-sm" data-act="unlock" data-u="' + e(u.username) + '">Unlock</button>' : '') +
          (u.username === A.user.username ? '<span class="small muted">You</span>' : '<button class="btn btn-ghost btn-sm" data-act="reset" data-u="' + e(u.username) + '">Reset password</button><button class="btn ' + (u.active ? 'btn-danger-outline' : 'btn-outline') + ' btn-sm" data-act="toggle" data-u="' + e(u.username) + '">' + (u.active ? 'Deactivate' : 'Reactivate') + '</button>') + '</div></td></tr>').join('') +
        '</tbody></table>' + (rows.length ? '' : '<p class="empty">No account matches.</p>') + '</div></section>';
    },
    actions: {
      q: v => { A.ui.saacc.q = v; A.render(); }, role: v => { A.ui.saacc.role = v; A.render(); }, cen: v => { A.ui.saacc.cen = v; A.render(); },
      add: () => A.accountModal({ role: 'coadmin', centerId: null, title: 'Add Co-Admin (center owner)' }),
      reset: d => A.userOps.reset(A.userBy(d.u)), toggle: d => A.userOps.toggle(A.userBy(d.u)), unlock: d => A.userOps.unlock(A.userBy(d.u))
    }
  });

  /* ---------- CASES (city-wide, read only) ---------- */
  function saRows(s) {
    const q = s.q.toLowerCase();
    return live().filter(c => (!s.dz || c.disease === s.dz) && (!s.fac || c.centerId === s.fac) && (!s.st || c.status === s.st) && (!s.month || A.month(c.createdAt) === s.month) && (!q || (c.id + ' ' + A.pname(c.patientId) + ' ' + ((A.patient(c.patientId) || {}).brgy || '')).toLowerCase().includes(q)))
      .sort((a, b) => a.createdAt < b.createdAt ? 1 : -1);
  }
  A.routes['/cho/cases'] = page('cases', 'Cases', {
    render() {
      const s = A.ui.sacases || (A.ui.sacases = { dz: '', fac: '', st: '', month: '', q: '', page: 0 });
      const rows = saRows(s), per = 15; if (s.page * per >= rows.length) s.page = 0;
      const sel = (id, act, cur, opts, all) => '<label class="sr-only" for="' + id + '">' + all + '</label><select class="inp" id="' + id + '" style="width:auto" data-change="' + act + '"><option value="">' + all + '</option>' + opts.map(o => '<option value="' + e(o[0]) + '"' + (cur === o[0] ? ' selected' : '') + '>' + e(o[1]) + '</option>').join('') + '</select>';
      return A.pageHead('Cases', 'All cases in the city. Centers encode and verify them; this view is read only.', '<button class="btn btn-outline" data-act="csv">Export CSV</button>') +
        '<section class="card"><div style="display:flex;gap:10px;flex-wrap:wrap"><label class="sr-only" for="scq">Search</label><input class="inp" id="scq" type="search" style="flex:1;min-width:180px" placeholder="Search case no., patient or barangay" value="' + e(s.q) + '" data-input="q">' +
        sel('sdz', 'dz', s.dz, [['rabies', 'Rabies'], ['lepto', 'Leptospirosis'], ['salmo', 'Salmonellosis']], 'All diseases') +
        sel('sfc', 'fac', s.fac, clinics().map(f => [f.id, f.name]), 'All centers') +
        sel('sst', 'st', s.st, [['Submitted', 'Submitted'], ['Verified', 'Verified'], ['Returned', 'Returned']], 'All statuses') +
        sel('smo', 'month', s.month, A.monthOptions(6).map(m => [m, A.fmtMonth(m)]), 'All months') + '</div>' +
        '<div class="table-wrap"><table class="t"><thead><tr><th>Case no.</th><th>Date</th><th>Disease</th><th>Center</th><th>Barangay</th><th>Age / Sex</th><th>Classification</th><th>Status</th></tr></thead><tbody>' +
        rows.slice(s.page * per, (s.page + 1) * per).map(c => { const p = A.patient(c.patientId) || {}; return '<tr><td style="font-weight:500">' + e(c.id) + '</td><td>' + e(A.fmtShort(c.createdAt)) + '</td><td>' + e(c.disease === 'rabies' ? 'Rabies' + (c.category ? ' ' + c.category : '') : A.DISEASES[c.disease]) + '</td><td>' + e(A.center(c.centerId).name) + '</td><td>' + e(p.brgy) + '</td><td>' + A.age(p.dob) + ' / ' + e((p.sex || '').charAt(0)) + '</td><td>' + e(c.classification) + '</td><td>' + A.sbadge(c.status) + '</td></tr>'; }).join('') +
        '</tbody></table>' + (rows.length ? '' : '<p class="empty">No case matches.</p>') + '</div>' + A.pager(rows.length, s.page, per) +
        '<p class="small muted" style="margin:0">Patient names are hidden in the city view. Centers see full records.</p></section>';
    },
    actions: {
      q: v => { A.ui.sacases.q = v; A.ui.sacases.page = 0; A.render(); },
      dz: v => { A.ui.sacases.dz = v; A.ui.sacases.page = 0; A.render(); }, fac: v => { A.ui.sacases.fac = v; A.ui.sacases.page = 0; A.render(); },
      st: v => { A.ui.sacases.st = v; A.ui.sacases.page = 0; A.render(); }, month: v => { A.ui.sacases.month = v; A.ui.sacases.page = 0; A.render(); },
      page: d => { A.ui.sacases.page = Math.max(0, +d.p); A.render(); },
      csv: () => A.downloadCSV('city-cases.csv', [['Case', 'Date', 'Disease', 'Category', 'Center', 'Barangay', 'Age', 'Sex', 'Classification', 'Status']].concat(saRows(A.ui.sacases).map(c => { const p = A.patient(c.patientId) || {}; return [c.id, c.createdAt, A.DISEASES[c.disease], c.category || '', A.center(c.centerId).name, p.brgy, A.age(p.dob), p.sex, c.classification, c.status]; })))
    }
  });

  /* Risk prediction, model training and data upload are in js/risk.js (v4). */

  /* ---------- REPORTS ---------- */
  A.routes['/cho/reports'] = page('reports', 'Reports', {
    render() {
      const s = A.ui.sarep || (A.ui.sarep = { month: A.month(A.addDays(A.today().slice(0, 8) + '01', -1)) });
      const r = A.reportData(null, s.month);
      return A.pageHead('Reports', 'Monthly reports from each center, and the city summary from verified cases.',
        '<label class="sr-only" for="srm">Month</label><select class="inp" id="srm" style="width:auto" data-change="month">' + A.monthOptions(6).map(m => '<option value="' + m + '"' + (m === s.month ? ' selected' : '') + '>' + A.fmtMonth(m) + '</option>').join('') + '</select>' +
        '<button class="btn btn-outline" data-act="csv">Download city CSV</button><button class="btn btn-ghost" data-act="print">Print</button>') +
        '<section class="card"><h2>Center reports for ' + e(A.fmtMonth(s.month)) + '</h2><div class="table-wrap"><table class="t"><thead><tr><th>Center</th><th>Verified cases</th><th>Not verified</th><th>Status</th><th>Submitted</th><th class="num">Action</th></tr></thead><tbody>' +
        clinics().map(f => {
          const rec = A.db.reports.find(x => x.centerId === f.id && x.month === s.month), fr = A.reportData(f.id, s.month), sent = rec && rec.status === 'Submitted';
          const reminded = (A.db.flags || {})['rem-' + f.id + '-' + s.month];
          return '<tr><td style="font-weight:500">' + e(f.name) + '</td><td>' + fr.ver.length + '</td><td>' + (fr.unverified.length ? A.badge(fr.unverified.length, 'orange') : '0') + '</td><td>' + (sent ? A.badge('Submitted', 'green') : A.badge(rec ? 'Draft' : 'Not started', 'orange')) + '</td><td>' + e(sent ? A.fmtShort(rec.at) + ' · ' + rec.by : '—') + '</td><td><div class="row-actions">' +
            (sent ? '' : reminded ? '<span class="small" style="color:var(--green)">Reminded</span>' : '<button class="btn btn-outline btn-sm" data-act="remind" data-id="' + e(f.id) + '">Send reminder</button>') + '</div></td></tr>';
        }).join('') + '</tbody></table></div></section>' +
        '<h2 style="font-size:18px;color:var(--navy);margin:4px 0 0">City summary, ' + e(A.fmtMonth(s.month)) + '</h2>' + A.reportTables(r);
    },
    actions: {
      month: v => { A.ui.sarep.month = v; A.render(); },
      remind: d => { const m = A.ui.sarep.month; A.alert(d.id, 'Reminder from the City Health Office: please submit your ' + A.fmtMonth(m) + ' report.', '#/s/reports'); (A.db.flags || (A.db.flags = {}))['rem-' + d.id + '-' + m] = true; A.log('Update', 'Report', 'Reminder sent to ' + A.center(d.id).name); A.save(); A.render(); A.toast('Reminder sent to ' + A.center(d.id).name); },
      csv: () => { const m = A.ui.sarep.month; A.downloadCSV('city-report-' + m + '.csv', A.reportCSV(A.reportData(null, m), 'General Santos City, ' + A.fmtMonth(m))); },
      print: () => window.print()
    }
  });

  /* ---------- ANIMAL SOURCES (drag and drop) ---------- */
  const zoo = () => A.db.zoo || (A.db.zoo = A.zooSeed());
  const chip = (drag, label, extra) => '<span class="dchip' + (A.ui.dragPick === drag ? ' picked' : '') + '" draggable="true" data-drag="' + e(drag) + '" tabindex="0">' + e(label) + (extra || '') + '</span>';
  A.routes['/cho/animals'] = page('animals', 'Animal sources', {
    render() {
      const z = zoo(), s = A.ui.zoo || (A.ui.zoo = { name: '', err: '' });
      const used = {}; Object.keys(z.links).forEach(d => z.links[d].forEach(a => { used[a] = (used[a] || 0) + 1; }));
      return A.pageHead('Animal sources', 'Sort which animals spread each zoonotic disease. Drag an animal into a disease box. One animal can be in more than one box.', '<button class="btn btn-ghost" data-act="reset">Reset to suggested</button>') +
        '<div class="zoo-grid"><section class="card" aria-label="Animals"><div class="card-title"><h2>Animals</h2><span class="small muted">' + z.animals.length + '</span></div>' +
        '<div class="dropzone pool" data-drop="pool"><div class="dchips">' + z.animals.map(a => chip('animal|' + a.name + '|', a.name, (used[a.name] ? '<small>' + used[a.name] + '</small>' : '') + (a.custom ? '<button type="button" class="x" data-act="delanimal" data-n="' + e(a.name) + '" aria-label="Delete ' + e(a.name) + '">×</button>' : ''))).join('') + '</div>' +
        '<span class="small muted">Drop an animal here to take it out of a disease box.</span></div>' +
        '<form data-submit="addanimal" novalidate style="display:flex;gap:10px;align-items:flex-end">' + A.field('name', 'Add an animal', s.name, { bad: !!s.err, ph: 'e.g. Civet cat', cls: 'grow' }) + '<button class="btn btn-primary">Add</button></form>' + (s.err ? '<p class="err-text" role="alert" style="margin:0">' + e(s.err) + '</p>' : '') +
        '<p class="small muted" style="margin:0">No mouse? Click an animal, then click a box.</p></section>' +
        '<div class="zoo-boxes">' + z.diseases.filter(d => d.active !== false).map(d => '<section class="card dropzone" data-drop="dz|' + e(d.id) + '" aria-label="' + e(d.name) + '"><div class="card-title"><h2>' + e(d.name) + '</h2>' + (d.core ? A.badge('In the study', 'navy') : A.badge('Added', 'grey')) + '</div>' +
          '<div class="dchips">' + ((z.links[d.id] || []).length ? z.links[d.id].map(a => chip('animal|' + a + '|' + d.id, a, '<button type="button" class="x" data-act="unlink" data-d="' + e(d.id) + '" data-n="' + e(a) + '" aria-label="Remove ' + e(a) + ' from ' + e(d.name) + '">×</button>')).join('') : '<p class="muted" style="margin:0">Drop animals here.</p>') + '</div></section>').join('') + '</div></div>' +
        '<p class="small muted" style="margin:0">Each box is the "Type of animal" list in that disease\'s New case form. Diseases are added in Zoonotic Diseases; the study covers only rabies, leptospirosis and salmonellosis.</p>';
    },
    actions: {
      __drop: (item, target) => {
        const z = zoo(), p = item.split('|'); if (p[0] !== 'animal') return;
        const name = p[1], from = p[2];
        if (target === 'pool') { if (from) z.links[from] = (z.links[from] || []).filter(x => x !== name); }
        else { const to = target.split('|')[1]; if (from && from !== to) z.links[from] = z.links[from].filter(x => x !== name); const l = z.links[to] || (z.links[to] = []); if (l.indexOf(name) < 0) l.push(name); A.log('Update', 'Animal sources', name + ' → ' + (z.diseases.find(d => d.id === to) || {}).name); }
        A.ui.dragPick = null; A.save(); A.render();
      },
      unlink: d => { const z = zoo(); z.links[d.d] = z.links[d.d].filter(x => x !== d.n); A.save(); A.render(); },
      addanimal: v => {
        const z = zoo(), s = A.ui.zoo, n = (v.name || '').trim();
        if (!n) { s.err = 'Type the animal name.'; A.render(); return; }
        if (z.animals.some(a => a.name.toLowerCase() === n.toLowerCase())) { s.err = n + ' is already on the list.'; s.name = n; A.render(); return; }
        z.animals.push({ name: n.charAt(0).toUpperCase() + n.slice(1), custom: true }); s.name = ''; s.err = '';
        A.log('Create', 'Animal sources', 'Animal ' + n + ' added'); A.save(); A.render(); A.toast(n + ' added. Drag it into a disease box.');
      },
      delanimal: d => { const z = zoo(); z.animals = z.animals.filter(a => a.name !== d.n); Object.keys(z.links).forEach(k => { z.links[k] = z.links[k].filter(x => x !== d.n); }); A.save(); A.render(); },
      reset: () => A.confirm({ title: 'Reset to the suggested lists?', body: 'Animals you added and the boxes go back to the suggested animals for rabies, leptospirosis and salmonellosis. Added diseases stay.', ok: 'Reset', onOk: () => { const z = zoo(), sd = A.zooSeed(); z.animals = sd.animals; Object.keys(sd.links).forEach(k => { z.links[k] = sd.links[k]; }); z.diseases.filter(d => !d.core).forEach(d => { z.links[d.id] = []; }); A.log('Update', 'Animal sources', 'Reset to suggested'); } })
    }
  });

  /* ---------- SYMPTOM CHECKER (drag and drop) ---------- */
  const sevTone = { Mild: 'green', Moderate: 'orange', Severe: 'danger' };
  A.sevBadge = l => A.badge(l || 'Mild', sevTone[l] || 'grey');
  A.routes['/cho/symptoms'] = page('symptoms', 'Symptom checker', {
    render() {
      const s = A.ui.sym || (A.ui.sym = { picked: [], q: '' });
      const all = A.allSymptoms(), q = s.q.toLowerCase(), pool = all.filter(x => s.picked.indexOf(x) < 0 && (!q || x.toLowerCase().includes(q)));
      const res = A.matchDiseases(s.picked), best = res[0];
      return A.pageHead('Symptom checker', 'Drag symptoms into the box to see which zoonotic disease they point to and how severe they are. A guide for the CHO / CESU, not a diagnosis.', '<a class="btn btn-outline" href="#/cho/diseases">Edit symptoms and severity</a>') +
        '<div class="sym-grid"><section class="card" aria-label="Symptoms"><div class="card-title"><h2>Symptoms</h2><span class="small muted">' + all.length + '</span></div>' +
        '<label class="sr-only" for="symq">Search symptoms</label><input class="inp" id="symq" type="search" placeholder="Search symptoms" value="' + e(s.q) + '" data-input="q">' +
        '<div class="dropzone pool" data-drop="pool"><div class="dchips">' + pool.map(x => chip('sym|' + x + '|', x)).join('') + '</div></div><p class="small muted" style="margin:0">No mouse? Click a symptom, then click the box.</p></section>' +
        '<section class="card dropzone check" data-drop="check" aria-label="Patient\'s symptoms"><div class="card-title"><h2>Symptoms seen</h2>' + (s.picked.length ? '<button class="btn btn-ghost btn-sm" data-act="clear">Clear</button>' : '') + '</div>' +
        (s.picked.length ? '<div class="dchips">' + s.picked.map(x => chip('sym|' + x + '|check', x, '<button type="button" class="x" data-act="unpick" data-n="' + e(x) + '" aria-label="Remove ' + e(x) + '">×</button>')).join('') + '</div>' : '<p class="empty" style="padding:28px 0">Drop symptoms here</p>') + '</section>' +
        '<section class="card" aria-label="Result"><h2>Which disease?</h2>' + (s.picked.length ? res.map((r, i) => {
          const pct = Math.round(r.fit * 100), top = i === 0 && r.fit > 0, sv = A.severityOf(r.d.id, s.picked);
          return '<div class="match' + (top ? ' top' : '') + '"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><b>' + e(r.d.name) + '</b><span style="display:flex;gap:6px">' + (sv ? A.sevBadge(sv.level) : '') + (top ? A.badge('Best match', 'danger') : r.hit.length ? A.badge('Possible', 'orange') : A.badge('No match', 'grey')) + '</span></div>' +
            '<div class="bar"><span style="width:' + pct + '%;background:' + (top ? 'var(--danger)' : 'var(--orange)') + '"></span></div><span class="small muted">' + r.hit.length + ' of ' + r.n + ' of its signs' + (r.key ? ', ' + r.key + ' key sign' + (r.key > 1 ? 's' : '') : '') + ' · explains ' + Math.round(r.expl * 100) + '% of what was seen · match ' + pct + '%' + (r.hit.length ? ': ' + e(r.hit.map(x => x[0]).join(', ')) : '') + '</span>' +
            (top && sv ? '<div class="note" style="margin:0"><b>' + e(sv.level) + '</b> because of "' + e(sv.symptom) + '". <span class="muted">Basis: ' + e(sv.basis) + '</span></div>' : '') + '</div>';
        }).join('') + (best && best.fit > 0 && !best.d.core ? '<p class="note" style="margin:0">' + e(best.d.name) + ' was added by the CHO / CESU and is outside the study.</p>' : '') : '<p class="muted" style="margin:0">Drop at least one symptom.</p>') + '</section></div>' +
        '<section class="card"><h2>How severity is decided</h2><div class="kv-grid">' + A.db.zoo.diseases.filter(d => d.active !== false).map(d => { const r = (A.db.zoo.sev || {})[d.id]; return '<div class="kv"><span>' + e(d.name) + '</span><span style="font-weight:400">' + (r ? e(r.ref) + '<br><b>Mild:</b> ' + e(r.Mild) + '<br><b>Moderate:</b> ' + e(r.Moderate) + '<br><b>Severe:</b> ' + e(r.Severe) : 'Set by the CHO / CESU for each symptom.') + '</span></div>'; }).join('') + '</div><p class="small muted" style="margin:0">The most severe symptom seen decides the level. Change the level or the basis of any symptom in Zoonotic Diseases.</p></section>';
    },
    actions: {
      q: v => { A.ui.sym.q = v; A.render(); },
      __drop: (item, target) => {
        const s = A.ui.sym, p = item.split('|'); if (p[0] !== 'sym') return;
        const name = p[1];
        if (target === 'check') { if (s.picked.indexOf(name) < 0) s.picked.push(name); }
        else if (target === 'pool') s.picked = s.picked.filter(x => x !== name);
        A.ui.dragPick = null; A.render();
      },
      unpick: d => { A.ui.sym.picked = A.ui.sym.picked.filter(x => x !== d.n); A.render(); },
      clear: () => { A.ui.sym.picked = []; A.render(); }
    }
  });

  /* ---------- AUDIT ---------- */
  A.routes['/cho/audit'] = page('audit', 'Audit log', {
    render() { return A.pageHead('Audit log', 'Every sign in, change and export in the system.', '<button class="btn btn-outline" data-act="csv">Export CSV</button>') + A.auditView(null); },
    actions: A.auditActs(null)
  });

  /* ---------- SETTINGS ---------- */
  A.routes['/cho/settings'] = page('settings', 'Settings', {
    render() {
      const st = A.db.settings, s = A.ui.set || (A.ui.set = {});
      return A.pageHead('Settings', 'System-wide settings for reminders, security and backups.') +
        '<div class="split"><section class="card"><h2>Reminders and security</h2><form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px"><div class="form-grid">' +
        A.field('reminderTime', 'SMS reminder time', st.reminderTime, { type: 'time' }) +
        A.field('reminderDays', 'Send reminders this many days before a dose', st.reminderDays, { options: [['1', '1 day'], ['2', '2 days']], placeholder: false }) +
        A.field('timeout', 'Sign out after no activity (minutes)', st.timeout, { type: 'number', req: true, bad: s.bad === 'timeout' }) +
        A.field('lockAfter', 'Lock account after wrong passwords', st.lockAfter, { type: 'number', req: true, bad: s.bad === 'lockAfter' }) + '</div>' +
        A.checkbox('sms', 'Send SMS reminders to patients', st.sms) + A.checkbox('twoFA', 'Require a one-time code for staff sign in', st.twoFA) +
        (s.bad ? '<p class="err-text" role="alert">Enter a number from 1 to 120.</p>' : '') +
        '<div class="actions"><button class="btn btn-primary">Save settings</button></div></form></section>' +
        '<div style="display:flex;flex-direction:column;gap:16px"><section class="card"><h2>Backup</h2><div class="kv-grid"><div class="kv"><span>Schedule</span><span>' + e(st.backup) + '</span></div><div class="kv"><span>Last backup</span><span>' + e(A.fmt(st.lastBackup)) + '</span></div></div>' +
        '<div class="actions"><button class="btn btn-outline" data-act="backup">Back up now</button><button class="btn btn-ghost" data-act="restore">Restore last backup</button></div></section>' +
        '<section class="card"><h2>Demo data</h2><p class="muted" style="margin:0;font-size:13px">This prototype keeps its data in this browser only. Reset to bring back the sample data.</p><div class="actions"><button class="btn btn-danger-outline" data-act="reset">Reset demo data</button></div></section></div></div>';
    },
    actions: {
      save: v => {
        const s = A.ui.set; s.bad = '';
        ['timeout', 'lockAfter'].forEach(k => { const n = +v[k]; if (!(n >= 1 && n <= 120)) s.bad = s.bad || k; });
        if (s.bad) { A.render(); return; }
        Object.assign(A.db.settings, { reminderTime: v.reminderTime, reminderDays: +v.reminderDays, timeout: +v.timeout, lockAfter: +v.lockAfter, sms: v.sms, twoFA: v.twoFA });
        A.log('Update', 'Settings', 'System settings changed'); A.save(); A.render(); A.toast('Settings saved');
      },
      backup: () => progress('Backing up', ['Copying patient records', 'Copying cases and doses', 'Copying audit log', 'Checking the backup'], () => {
        A.db.settings.lastBackup = A.today();
        try { localStorage.setItem('zoonotic_backup', JSON.stringify(A.db)); } catch (x) { /* storage full or blocked */ }
        A.log('Create', 'Backup', 'Manual backup'); A.toast('Backup finished');
      }),
      restore: () => A.confirm({ title: 'Restore the last backup?', body: 'Changes made after ' + A.fmt(A.db.settings.lastBackup) + ' are lost.', ok: 'Restore', danger: true, onOk: () => {
        let b = null; try { b = JSON.parse(localStorage.getItem('zoonotic_backup') || 'null'); } catch (x) { /* none */ }
        if (!b) { A.toast('No backup made in this browser yet. Click "Back up now" first.'); return; }
        A.db = b; A.log('Update', 'Backup', 'Restored backup'); A.toast('Backup restored');
      } }),
      reset: () => A.confirm({ title: 'Reset all demo data?', body: 'Everything you added or changed in this browser is removed, and the sample data comes back. You stay signed in.', ok: 'Reset data', danger: true, onOk: () => { A.resetData(); A.user = A.userBy('admin'); A.ui = {}; A.toast('Demo data was reset'); } })
    }
  });
})(window.App);
