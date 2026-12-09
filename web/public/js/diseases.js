/* =========================================================
   diseases.js — Zoonotic Diseases module (Admin: CHO / CESU only)
   Add, edit and remove diseases. For each disease: details, extra
   fields of the New case form, animals that spread it, symptoms with
   severity and its basis, and vaccines / medicines with their schedule.
   ========================================================= */
(function (A) {
  'use strict';
  const e = A.esc;
  const page = (nav, title, def) => Object.assign({ roles: ['admin'], layout: 'staff', nav, title }, def);
  const Z = () => A.db.zoo;
  const dz = () => A.diseaseCfg(A.query().id);
  const FIELD_TYPES = [['text', 'Short text'], ['textarea', 'Long text'], ['number', 'Number'], ['date', 'Date'], ['yesno', 'Yes / No'], ['choice', 'One choice'], ['multi', 'Several choices']];
  A.FIELD_TYPES = FIELD_TYPES;
  const typeName = t => (FIELD_TYPES.find(x => x[0] === t) || [t, t])[1];
  const done = (msg) => { A.syncDiseases(); A.save(); A.render(); if (msg) A.toast(msg); };

  /* ---------- list ---------- */
  A.routes['/cho/diseases'] = page('diseases', 'Zoonotic diseases', {
    render() {
      const s = A.ui.dl || (A.ui.dl = { name: '', err: '' }), z = Z();
      return A.pageHead('Zoonotic diseases', 'Add or update diseases, their New case form, the animals that spread them, their symptoms and severity, and their vaccines or medicines. Only the CHO / CESU can change these.') +
        '<div class="zoo-boxes">' + z.diseases.map(d => {
          const sx = (z.symptoms[d.id] || []);
          return '<section class="card"><div class="card-title"><h2>' + e(d.name) + '</h2>' + (d.core ? A.badge('In the study', 'navy') : d.active === false ? A.badge('Hidden', 'grey') : A.badge('Added by CHO / CESU', 'accent')) + '</div>' +
            '<p class="small muted" style="margin:0">' + e(d.agent || 'Agent not set') + (d.icd ? ' · ICD-10 ' + e(d.icd) : '') + '</p>' +
            '<div class="kv-grid">' + [['Form fields', (d.fields || []).length + (d.core ? ' added' : '')], ['Animals', (z.links[d.id] || []).length], ['Symptoms', sx.length + ' (' + sx.filter(x => x[2] === 'Severe').length + ' severe)'], ['Vaccines / medicines', (d.vaccines || []).length]].map(x => '<div class="kv"><span>' + e(x[0]) + '</span><span>' + e(x[1]) + '</span></div>').join('') + '</div>' +
            '<div class="actions mt-auto"><a class="btn btn-primary btn-sm" href="#/cho/disease?id=' + e(d.id) + '">Open and edit</a></div></section>';
        }).join('') +
        '<section class="card"><h2>Add a zoonotic disease</h2><p class="small muted" style="margin:0">The paper covers only rabies, leptospirosis and salmonellosis. Added diseases are for the system to grow; they get their own New case form from the fields you add.</p>' +
        '<form data-submit="add" novalidate style="display:flex;flex-direction:column;gap:10px">' + A.field('name', 'Disease name', s.name, { req: true, bad: !!s.err, ph: 'e.g. Anthrax' }) + (s.err ? '<p class="err-text" role="alert" style="margin:0">' + e(s.err) + '</p>' : '') + '<button class="btn btn-primary">Add disease</button></form></section></div>';
    },
    actions: {
      add: v => {
        const s = A.ui.dl, z = Z(), n = (v.name || '').trim();
        if (!n) { s.err = 'Type the disease name.'; A.render(); return; }
        if (z.diseases.some(d => d.name.toLowerCase() === n.toLowerCase())) { s.err = n + ' is already on the list.'; s.name = n; A.render(); return; }
        const id = 'x' + Date.now().toString(36);
        z.diseases.push({ id, name: n, core: false, active: true, code: n.toUpperCase().replace(/\W+/g, '_'), icd: '', agent: '', spread: '', desc: '', fields: [], vaccines: [] });
        z.symptoms[id] = []; z.links[id] = []; (z.sev || (z.sev = {}))[id] = { ref: '', Mild: '', Moderate: '', Severe: '' };
        s.name = ''; s.err = ''; A.log('Create', 'Disease', n + ' added');
        A.syncDiseases(); A.save(); A.go('#/cho/disease?id=' + id); A.toast(n + ' added. Add its form fields, animals and symptoms.');
      }
    }
  });

  /* ---------- editor ---------- */
  const T = () => A.ui.de || (A.ui.de = { tab: 'details', f: {}, ferr: '', v: {}, verr: '', s: {}, serr: '', a: '' });
  function fieldModal(d, i) {
    const f = i === undefined ? null : d.fields[i];
    A.modal({
      state: { vals: f ? Object.assign({}, f, { options: (f.options || []).join(', ') }) : { type: 'text', req: false } },
      render: s => {
        const v = s.vals, opt = v.type === 'choice' || v.type === 'multi';
        return '<h2>' + (f ? 'Edit field' : 'Add a field') + '</h2><p class="sub">This field shows in the New case form for ' + e(d.name) + '.</p>' +
          '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px">' +
          A.field('label', 'Question or label', v.label, { req: true, bad: s.tried && !v.label, ph: 'e.g. Was the animal slaughtered at home?' }) +
          '<div class="form-grid">' + A.field('type', 'Answer type', v.type, { options: FIELD_TYPES, placeholder: false, attrs: 'data-change="rerender"' }) + '<span></span></div>' +
          (opt ? A.field('options', 'Choices (separate with commas)', v.options, { req: true, bad: s.tried && !v.options, ph: 'e.g. Cattle, Goat, Carabao' }) : '') +
          A.field('help', 'Help text for the nurse', v.help, { ph: 'Optional' }) +
          A.checkbox('req', 'Required', v.req === true || v.req === 'true') +
          (s.err ? '<p class="err-text" role="alert">' + e(s.err) + '</p>' : '') +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary">' + (f ? 'Save field' : 'Add field') + '</button></div></form>';
      },
      actions: {
        rerender: () => A.renderModal(),
        save: v => {
          const m = A.modalState; m.state.vals = v;
          const opt = v.type === 'choice' || v.type === 'multi', opts = String(v.options || '').split(',').map(x => x.trim()).filter(Boolean);
          if (!v.label || (opt && opts.length < 2)) { m.state.tried = true; m.state.err = !v.label ? 'Type the question.' : 'Give at least 2 choices.'; A.renderModal(); return; }
          const rec = { id: f ? f.id : 'f' + Date.now().toString(36), label: v.label, type: v.type, options: opt ? opts : [], req: !!v.req, help: v.help || '' };
          if (f) d.fields[i] = rec; else d.fields.push(rec);
          A.log(f ? 'Update' : 'Create', 'Disease', d.name + ': form field "' + v.label + '"');
          A.closeModal(); done(f ? 'Field saved' : 'Field added to the ' + d.name + ' form');
        }
      }
    });
  }
  function vaxModal(d, i) {
    const x = i === undefined ? null : d.vaccines[i];
    A.modal({
      state: { vals: x ? Object.assign({}, x) : { kind: 'Vaccine' } },
      render: s => {
        const v = s.vals;
        return '<h2>' + (x ? 'Edit ' + e(x.name) : 'Add a vaccine or medicine') + '</h2><p class="sub">For ' + e(d.name) + '. The schedule days are counted from Day 0, the day treatment starts.</p>' +
          '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px"><div class="form-grid">' +
          A.field('name', 'Name', v.name, { req: true, bad: s.tried && !v.name }) +
          A.field('kind', 'Kind', v.kind, { options: ['Vaccine', 'Immune globulin', 'Medicine', 'Other treatment'], placeholder: false }) +
          A.field('route', 'Route and dose', v.route, { ph: 'e.g. IM 0.5 ml' }) +
          A.field('days', 'Schedule days', v.days, { ph: 'e.g. 0, 3, 7', hint: 'Used to schedule the patient\'s dates for added diseases.' }) + '</div>' +
          A.field('notes', 'Notes', v.notes, { type: 'textarea', rows: 2 }) +
          (s.err ? '<p class="err-text" role="alert">' + e(s.err) + '</p>' : '') +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary">Save</button></div></form>';
      },
      actions: {
        save: v => {
          const m = A.modalState; m.state.vals = v;
          if (!v.name) { m.state.tried = true; m.state.err = 'Type the name.'; A.renderModal(); return; }
          const rec = { name: v.name, kind: v.kind, route: v.route, days: v.days, notes: v.notes };
          if (x) d.vaccines[i] = rec; else d.vaccines.push(rec);
          A.log(x ? 'Update' : 'Create', 'Disease', d.name + ': ' + v.kind.toLowerCase() + ' ' + v.name);
          A.closeModal(); done('Saved');
        }
      }
    });
  }
  function tabDetails(d) {
    return '<form data-submit="details" novalidate style="display:flex;flex-direction:column;gap:14px"><div class="form-grid c3">' +
      A.field('name', 'Disease name', d.name, { req: true }) + A.field('code', 'Short code', d.code) + A.field('icd', 'ICD-10 code', d.icd, { hint: 'International Classification of Diseases, 10th Revision.' }) +
      A.field('agent', 'Cause (agent)', d.agent, { ph: 'e.g. Bacteria (Bacillus anthracis)' }) + '</div>' +
      A.field('spread', 'How it spreads to people', d.spread, { type: 'textarea', rows: 2 }) +
      A.field('desc', 'Description', d.desc, { type: 'textarea', rows: 2 }) +
      (d.core ? '' : A.checkbox('active', 'Show this disease in New case, Animal Sources and the Symptom checker', d.active !== false)) +
      '<div class="actions"><button class="btn btn-primary">Save details</button>' + (d.core ? '<span class="small muted">The 3 diseases of the study cannot be deleted.</span>' : '<button type="button" class="btn btn-danger-outline" data-act="del">Delete disease</button>') + '</div></form>';
  }
  function tabForm(d) {
    const fl = d.fields || [];
    return '<p class="note" style="margin:0">' + (d.core ? 'The ' + e(d.name) + ' form already follows the DOH forms. Fields you add here show at the end of it, under "Additional questions".' : 'This is the New case form for ' + e(d.name) + '. Every case also asks for the date of incident, the place (barangay and purok), the symptoms and the animal.') + '</p>' +
      '<div class="table-wrap"><table class="t"><thead><tr><th>#</th><th>Question</th><th>Answer type</th><th>Choices</th><th>Required</th><th class="num">Action</th></tr></thead><tbody>' +
      fl.map((f, i) => '<tr><td>' + (i + 1) + '</td><td style="font-weight:500">' + e(f.label) + (f.help ? '<span class="sub2">' + e(f.help) + '</span>' : '') + '</td><td>' + e(typeName(f.type)) + '</td><td>' + e((f.options || []).join(', ') || '—') + '</td><td>' + (f.req ? A.badge('Yes', 'navy') : 'No') + '</td><td><div class="row-actions">' +
        '<button class="btn btn-ghost btn-sm" data-act="fup" data-i="' + i + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="Move up">↑</button><button class="btn btn-ghost btn-sm" data-act="fdown" data-i="' + i + '"' + (i === fl.length - 1 ? ' disabled' : '') + ' aria-label="Move down">↓</button>' +
        '<button class="btn btn-outline btn-sm" data-act="fedit" data-i="' + i + '">Edit</button><button class="btn btn-danger-outline btn-sm" data-act="fdel" data-i="' + i + '">Remove</button></div></td></tr>').join('') +
      '</tbody></table>' + (fl.length ? '' : '<p class="empty">No added fields yet.</p>') + '</div><div class="actions"><button class="btn btn-primary" data-act="fadd">+ Add field</button></div>';
  }
  function tabAnimals(d) {
    const z = Z(), linked = z.links[d.id] || [], rest = z.animals.filter(a => linked.indexOf(a.name) < 0);
    return '<p class="small muted" style="margin:0">These animals are the "Type of animal" choices in the ' + e(d.name) + ' case form. You can also drag them on the Animal Sources board.</p>' +
      '<div class="dchips">' + (linked.length ? linked.map(a => '<span class="dchip">' + e(a) + '<button type="button" class="x" data-act="aunlink" data-n="' + e(a) + '" aria-label="Remove ' + e(a) + '">×</button></span>').join('') : '<p class="muted" style="margin:0">No animal yet.</p>') + '</div>' +
      '<form data-submit="alink" novalidate style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">' + A.field('pick', 'Add an animal from the list', '', { options: rest.map(a => a.name), cls: 'grow' }) + '<button class="btn btn-outline">Add</button></form>' +
      '<form data-submit="anew" novalidate style="display:flex;gap:10px;align-items:flex-end;flex-wrap:wrap">' + A.field('name', 'Or type a new animal', '', { ph: 'e.g. Civet cat', cls: 'grow' }) + '<button class="btn btn-outline">Add new animal</button></form>' +
      '<a class="small" href="#/cho/animals">Open the Animal Sources board</a>';
  }
  function tabSymptoms(d) {
    const z = Z(), list = z.symptoms[d.id] || (z.symptoms[d.id] = []), rule = (z.sev || (z.sev = {}))[d.id] || (z.sev[d.id] = { ref: '', Mild: '', Moderate: '', Severe: '' }), t = T();
    return '<div class="table-wrap"><table class="t"><thead><tr><th>Symptom</th><th>Key sign</th><th>Severity</th><th style="min-width:280px">Basis for the severity</th><th class="num">Action</th></tr></thead><tbody>' +
      list.map((x, i) => '<tr><td style="font-weight:500">' + e(x[0]) + '</td><td><button type="button" class="switch' + (x[1] ? ' on' : '') + '" role="switch" aria-checked="' + !!x[1] + '" aria-label="' + e(x[0]) + ' key sign" data-act="skey" data-i="' + i + '"><span></span></button></td>' +
        '<td><label class="sr-only" for="sv' + i + '">Severity</label><select class="inp" id="sv' + i + '" data-change="ssev" data-i="' + i + '" style="width:auto">' + A.SEV_LEVELS.map(l => '<option' + ((x[2] || 'Mild') === l ? ' selected' : '') + '>' + l + '</option>').join('') + '</select></td>' +
        '<td><label class="sr-only" for="sb' + i + '">Basis</label><textarea class="inp" id="sb' + i + '" rows="2" data-change="sbasis" data-i="' + i + '">' + e(x[3] || '') + '</textarea></td>' +
        '<td><div class="row-actions"><button class="btn btn-danger-outline btn-sm" data-act="srm" data-i="' + i + '">Remove</button></div></td></tr>').join('') +
      '</tbody></table>' + (list.length ? '' : '<p class="empty">No symptom yet.</p>') + '</div>' +
      '<form data-submit="sadd" novalidate style="display:flex;flex-direction:column;gap:10px"><h3 class="sec-title">Add a symptom</h3><div class="form-grid c3">' +
      A.field('name', 'Symptom', t.s.name, { req: true, bad: !!t.serr, list: 'symlist' }) + A.field('sev', 'Severity', t.s.sev || 'Mild', { options: A.SEV_LEVELS, placeholder: false }) + A.checkbox('key', 'Key sign (counts double in the checker)', false) + '</div>' +
      A.field('basis', 'Basis for the severity', t.s.basis, { ph: 'Leave blank to use the rule below' }) + (t.serr ? '<p class="err-text" role="alert" style="margin:0">' + e(t.serr) + '</p>' : '') + '<div class="actions"><button class="btn btn-primary">Add symptom</button></div></form>' +
      '<form data-submit="srule" novalidate style="display:flex;flex-direction:column;gap:10px"><h3 class="sec-title">Severity rules and source</h3><p class="small muted" style="margin:0">The guideline the levels are based on. New symptoms get this text as their basis.</p>' +
      A.field('ref', 'Guideline or source', rule.ref, { ph: 'e.g. DOH Manual of Procedures, 2019' }) + '<div class="form-grid c3">' +
      A.field('Mild', 'Mild means', rule.Mild, { type: 'textarea', rows: 2 }) + A.field('Moderate', 'Moderate means', rule.Moderate, { type: 'textarea', rows: 2 }) + A.field('Severe', 'Severe means', rule.Severe, { type: 'textarea', rows: 2 }) + '</div>' +
      '<div class="actions"><button class="btn btn-outline">Save rules</button></div></form>';
  }
  function tabVaccines(d) {
    const vx = d.vaccines || (d.vaccines = []);
    let reg = '';
    if (d.id === 'rabies') {
      const r = A.regimens(), t = T();
      reg = '<form data-submit="reg" novalidate style="display:flex;flex-direction:column;gap:10px"><h3 class="sec-title">Rabies dose schedules (days from Day 0)</h3><p class="small muted" style="margin:0">New case uses these days to build each patient\'s schedule. Default values follow the DOH guidelines.</p><div class="form-grid c4">' +
        A.field('pepId', 'PEP, intradermal (ID)', r.pepId.join(', ')) + A.field('pepIm', 'PEP, intramuscular (IM)', r.pepIm.join(', ')) + A.field('booster', 'Booster (previously vaccinated)', r.booster.join(', ')) + A.field('prep', 'PrEP (before exposure)', r.prep.join(', ')) + '</div>' +
        (t.rerr ? '<p class="err-text" role="alert" style="margin:0">' + e(t.rerr) + '</p>' : '') + '<div class="actions"><button class="btn btn-primary">Save schedules</button><button type="button" class="btn btn-ghost" data-act="regreset">Back to DOH defaults</button></div></form>';
    }
    return reg + '<h3 class="sec-title">Vaccines, immune globulins and medicines</h3><div class="table-wrap"><table class="t"><thead><tr><th>Name</th><th>Kind</th><th>Route and dose</th><th>Schedule days</th><th>Notes</th><th class="num">Action</th></tr></thead><tbody>' +
      vx.map((x, i) => '<tr><td style="font-weight:500">' + e(x.name) + '</td><td>' + e(x.kind) + '</td><td>' + e(x.route || '—') + '</td><td>' + e(x.days || '—') + '</td><td>' + e(x.notes || '') + '</td><td><div class="row-actions"><button class="btn btn-outline btn-sm" data-act="vedit" data-i="' + i + '">Edit</button><button class="btn btn-danger-outline btn-sm" data-act="vdel" data-i="' + i + '">Remove</button></div></td></tr>').join('') +
      '</tbody></table>' + (vx.length ? '' : '<p class="empty">None yet.</p>') + '</div><div class="actions"><button class="btn btn-primary" data-act="vadd">+ Add vaccine or medicine</button></div>';
  }
  A.routes['/cho/disease'] = page('diseases', 'Disease', {
    enter() { const q = A.query(); T().tab = q.tab || 'details'; T().serr = ''; T().rerr = ''; },
    render() {
      const d = dz(); if (!d) return A.pageHead('Disease not found', '<a href="#/cho/diseases">Back to Zoonotic diseases</a>');
      const t = T(), z = Z();
      const tabs = [['details', 'Details'], ['form', 'Case form fields · ' + (d.fields || []).length], ['animals', 'Animals · ' + (z.links[d.id] || []).length], ['symptoms', 'Symptoms and severity · ' + (z.symptoms[d.id] || []).length], ['vaccines', 'Vaccines and treatment · ' + (d.vaccines || []).length]];
      const body = { details: tabDetails, form: tabForm, animals: tabAnimals, symptoms: tabSymptoms, vaccines: tabVaccines }[t.tab](d);
      return A.pageHead(d.name, '<a href="#/cho/diseases">Zoonotic diseases</a> › ' + e(d.name) + (d.core ? ' · in the study' : ' · added by the CHO / CESU')) +
        A.tabs(tabs, t.tab, 'dtab') + '<section class="card" style="gap:14px">' + body + '</section>';
    },
    actions: {
      dtab: x => { T().tab = x.t; A.render(); },
      details: v => {
        const d = dz(); if (!v.name) { A.toast('The disease needs a name'); return; }
        if (Z().diseases.some(x => x !== d && x.name.toLowerCase() === v.name.toLowerCase())) { A.toast(v.name + ' is already on the list'); return; }
        Object.assign(d, { name: v.name, code: v.code, icd: v.icd, agent: v.agent, spread: v.spread, desc: v.desc }); if (!d.core) d.active = !!v.active;
        A.log('Update', 'Disease', d.name + ' details saved'); done('Details saved');
      },
      del: () => { const d = dz(), z = Z(); A.confirm({ title: 'Delete ' + d.name + '?', body: 'Its form fields, symptoms and animal links are removed. Cases already saved keep their answers.', ok: 'Delete', danger: true, onOk: () => { z.diseases = z.diseases.filter(x => x !== d); delete z.symptoms[d.id]; delete z.links[d.id]; A.log('Delete', 'Disease', d.name + ' removed'); A.syncDiseases(); location.hash = '#/cho/diseases'; } }); },
      fadd: () => fieldModal(dz()), fedit: x => fieldModal(dz(), +x.i),
      fdel: x => { const d = dz(), f = d.fields[+x.i]; A.confirm({ title: 'Remove "' + f.label + '"?', body: 'New cases will not ask this anymore. Saved answers stay in old cases.', ok: 'Remove', danger: true, onOk: () => { d.fields.splice(+x.i, 1); A.log('Delete', 'Disease', d.name + ': field "' + f.label + '" removed'); } }); },
      fup: x => { const l = dz().fields, i = +x.i; if (i > 0) { [l[i - 1], l[i]] = [l[i], l[i - 1]]; done(); } },
      fdown: x => { const l = dz().fields, i = +x.i; if (i < l.length - 1) { [l[i + 1], l[i]] = [l[i], l[i + 1]]; done(); } },
      aunlink: x => { const z = Z(), d = dz(); z.links[d.id] = (z.links[d.id] || []).filter(a => a !== x.n); A.log('Update', 'Animal sources', x.n + ' removed from ' + d.name); done(); },
      alink: v => { if (!v.pick) return; const z = Z(), d = dz(), l = z.links[d.id] || (z.links[d.id] = []); if (l.indexOf(v.pick) < 0) l.push(v.pick); A.log('Update', 'Animal sources', v.pick + ' → ' + d.name); done(v.pick + ' added'); },
      anew: v => {
        const n = (v.name || '').trim(); if (!n) return; const z = Z(), d = dz(), name = n.charAt(0).toUpperCase() + n.slice(1);
        if (!z.animals.some(a => a.name.toLowerCase() === n.toLowerCase())) z.animals.push({ name, custom: true });
        const real = z.animals.find(a => a.name.toLowerCase() === n.toLowerCase()).name, l = z.links[d.id] || (z.links[d.id] = []); if (l.indexOf(real) < 0) l.push(real);
        A.log('Create', 'Animal sources', real + ' added to ' + d.name); done(real + ' added');
      },
      skey: x => { const r = Z().symptoms[dz().id][+x.i]; r[1] = r[1] ? 0 : 1; done(); },
      ssev: (v, x) => { const d = dz(), r = Z().symptoms[d.id][+x.i], rule = (Z().sev || {})[d.id] || {}; const old = r[2]; r[2] = v; if (!r[3] || (rule.ref && r[3] === rule.ref + '. ' + rule[old])) r[3] = rule.ref ? rule.ref + '. ' + (rule[v] || '') : r[3]; A.log('Update', 'Symptoms', d.name + ': ' + r[0] + ' is now ' + v); done(); },
      sbasis: (v, x) => { const r = Z().symptoms[dz().id][+x.i]; r[3] = v; A.save(); },
      srm: x => { const d = dz(), l = Z().symptoms[d.id], r = l[+x.i]; l.splice(+x.i, 1); A.log('Delete', 'Symptoms', r[0] + ' removed from ' + d.name); done(); },
      sadd: v => {
        const t = T(), d = dz(), n = (v.name || '').trim(), l = Z().symptoms[d.id], rule = (Z().sev || {})[d.id] || {};
        if (!n) { t.serr = 'Type the symptom.'; t.s = v; A.render(); return; }
        if (l.some(x => x[0].toLowerCase() === n.toLowerCase())) { t.serr = n + ' is already listed.'; t.s = v; A.render(); return; }
        l.push([n, v.key ? 1 : 0, v.sev || 'Mild', v.basis || (rule.ref ? rule.ref + '. ' + (rule[v.sev || 'Mild'] || '') : '')]);
        t.s = {}; t.serr = ''; A.log('Create', 'Symptoms', n + ' (' + v.sev + ') added to ' + d.name); done(n + ' added');
      },
      srule: v => { const d = dz(), z = Z(); (z.sev || (z.sev = {}))[d.id] = { ref: v.ref, Mild: v.Mild, Moderate: v.Moderate, Severe: v.Severe }; A.log('Update', 'Symptoms', d.name + ': severity rules saved'); done('Severity rules saved'); },
      vadd: () => vaxModal(dz()), vedit: x => vaxModal(dz(), +x.i),
      vdel: x => { const d = dz(), v = d.vaccines[+x.i]; A.confirm({ title: 'Remove ' + v.name + '?', body: 'It is no longer offered in New case. Doses already scheduled stay.', ok: 'Remove', danger: true, onOk: () => { d.vaccines.splice(+x.i, 1); A.log('Delete', 'Disease', d.name + ': ' + v.name + ' removed'); } }); },
      reg: v => {
        const t = T(), d = dz(), out = {};
        for (const k of ['pepId', 'pepIm', 'booster', 'prep']) { const days = A.parseDays(v[k]); if (!days.length || days[0] !== 0) { t.rerr = 'Each schedule needs days that start at 0, for example 0, 3, 7, 28.'; A.render(); return; } out[k] = days; }
        d.regimens = out; t.rerr = ''; A.log('Update', 'Disease', 'Rabies dose schedules changed: ID ' + out.pepId.join('/') + ', IM ' + out.pepIm.join('/')); done('Dose schedules saved');
      },
      regreset: () => { const d = dz(); d.regimens = { pepId: [0, 3, 7, 28], pepIm: [0, 3, 7, 14, 28], booster: [0, 3], prep: [0, 7, 21] }; A.log('Update', 'Disease', 'Rabies dose schedules reset to DOH defaults'); done('Back to DOH defaults'); }
    }
  });
})(window.App);
