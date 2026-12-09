/* =========================================================
   live-staff.js — the center screens on the server (nurse and Co-Admin):
   Patients, New case (rabies exposure, leptospirosis, salmonellosis),
   Cases and verification, Vaccinations, and the counts on the dashboard.

   GET api/center/workspace returns the center's patients, cases and doses.
   They are put in the same shape as the sample data (A.db), so the screens
   draw them the same way. Saving goes to the API, then the data is loaded
   again. While a center account is signed in, the sample records of that
   center are set aside (still there for the screens that are not connected),
   and only the sample data is ever saved in this browser.
   ========================================================= */
(function (A) {
  'use strict';
  const e = A.esc;
  const F = () => A.user.centerId;
  const cap = s => s ? String(s).charAt(0).toUpperCase() + String(s).slice(1) : '';
  const pad = n => (n < 10 ? '0' : '') + n;
  const localDay = s => { if (!s) return ''; if (/^\d{4}-\d\d-\d\d$/.test(s)) return s; const d = new Date(s); return isNaN(d) ? '' : d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  const fail = err => { A.toast(err && err.message ? err.message : 'Something went wrong.'); };

  /* ---------- browser labels <-> server codes ---------- */
  const DZ = { ANIMAL_BITE: 'rabies', RABIES: 'rabies', LEPTOSPIROSIS: 'lepto', SALMONELLOSIS: 'salmo' };
  const CASE_PATH = { rabies: 'cases/rabies', lepto: 'cases/leptospirosis', salmo: 'cases/salmonellosis' };
  const REL = { Mother: 'mother', Father: 'father', Grandparent: 'grandparent', Sibling: 'sibling', 'Aunt or uncle': 'aunt_uncle', Spouse: 'spouse', 'Legal guardian': 'legal_guardian', 'Other relative': 'other_relative', Other: 'other' };
  const ACCOUNT = { none: 'No account', link_sent: 'Link sent', active: 'Web account' };
  const OWN = { Stray: 'stray', 'Domestic, fully caged': 'owned', 'Domestic, mixed with strays': 'owned', Wild: 'wild', Unknown: 'unknown' };
  const OWN_BACK = { owned: 'Domestic', neighbor: 'Domestic (neighbor)', stray: 'Stray', wild: 'Wild', unknown: 'Unknown' };
  const AVAX = { 'Yes, within 12 months': 'yes', No: 'no', Unknown: 'unknown' };
  const ASTAT = { Alive: 'alive', Died: 'died', Killed: 'killed', 'Lost or unknown': 'lost' };
  const YN = { Yes: 'yes', No: 'no', "Don't know": 'unknown' };
  const PRIOR = { None: 'none', 'Complete PrEP': 'prep_complete', 'PEP with at least Day 0, 3 and 7': 'pep_complete', 'Incomplete PrEP or only 1 to 2 PEP doses': 'incomplete', 'Nerve tissue vaccine': 'none' };
  const RIG = { 'Not indicated': 'not_indicated', HRIG: 'HRIG', ERIG: 'ERIG', 'Not available yet': 'not_available' };
  const TET = { 'Td given': 'td', 'TT given': 'tt', 'Tdap given': 'td', 'Up to date': 'up_to_date', Referred: 'none' };
  const TET_BACK = { td: 'Td given', tt: 'TT given', tig: 'TIG given', up_to_date: 'Up to date', none: 'None' };
  const OCC = { Farmer: 'farmer', Fisher: 'fisher', 'Sanitation or drainage worker': 'sanitation', None: 'none' };
  const LEPTO_TEST = { RDT: 'rdt', MAT: 'mat', PCR: 'pcr', 'Not done': 'none' };
  const SALMO_TEST = { 'Blood culture': 'blood_culture', 'Stool culture': 'stool_culture', 'Not done': 'none' };
  const WATER = { 'Piped (Level III)': 'piped', 'Refilling station': 'refilling_station', 'Well or pump (Level I)': 'shallow_well', 'Spring or river': 'other' };
  const FEVER_DAYS = { '1 to 2 days': 1, '3 to 6 days': 3, '7 days or more': 7 };
  const OUTCOME = { Died: 'died', 'Lost to follow-up': 'unknown' };   // anything else: alive
  const back = (map, v) => Object.keys(map).find(k => map[k] === v) || '';
  const yesNo = v => v === null || v === undefined || v === '' ? '' : (v === true || v === 1 || v === '1' ? 'Yes' : 'No');
  const boolOf = v => v === 'Yes' ? true : v === 'No' ? false : null;

  /* ---------- the last answer of api/center/workspace ---------- */
  const W = { lk: null, today: '', bySid: {}, caseBySid: {}, staff: {} };
  const srvNames = {};
  const find = (list, f) => (list || []).find(f);
  const lc = s => String(s || '').trim().toLowerCase();
  const brgyId = n => { const b = W.lk && find(W.lk.barangays, x => lc(x.name) === lc(n)); return b ? b.id : null; };
  const brgyName = id => { const b = W.lk && find(W.lk.barangays, x => x.id === id); return b ? b.name : ''; };
  const purokId = (bid, n) => { const p = bid && n && W.lk && find(W.lk.puroks, x => x.barangay_id === bid && lc(x.name) === lc(n)); return p ? p.id : null; };
  const purokName = id => { const p = id && W.lk && find(W.lk.puroks, x => x.id === id); return p ? p.name : ''; };
  const animalId = n => { const a = n && W.lk && find(W.lk.animals, x => lc(x.name) === lc(n)); return a ? a.id : null; };
  const animalName = id => { const a = id && W.lk && find(W.lk.animals, x => x.id === id); return a ? a.name : ''; };
  const condName = id => { const c = W.lk && find(W.lk.medical_conditions, x => x.id === id); return c ? c.name : ''; };
  const condIds = names => (names || []).map(n => { const c = W.lk && find(W.lk.medical_conditions, x => x.name === n); return c ? c.id : null; }).filter(Boolean);
  const serverToday = () => W.today || A.today();

  /* ---------- the sample records of the center are set aside, never mixed ---------- */
  let parked = null;   // { centerId, centerName }
  const KINDS = ['patients', 'cases', 'doses'];
  function park() {
    const c = F();
    if (parked && parked.centerId === c) return;
    A.restoreSample();
    KINDS.forEach(k => A.db[k].forEach(x => { if (x.centerId === c && !x.srv) { x._park = c; x.centerId = '~' + c; } }));
    parked = { centerId: c, centerName: A.center(c).name };
  }
  A.restoreSample = function () {
    if (!parked || !A.db) return;
    KINDS.forEach(k => { A.db[k] = A.db[k].filter(x => !x.srv); A.db[k].forEach(x => { if (x._park) { x.centerId = x._park; delete x._park; } }); });
    const ce = A.db.centers.find(x => x.id === parked.centerId); if (ce) ce.name = parked.centerName;
    parked = null;
  };
  // what A.save writes to this browser: the sample data only (js/data.js)
  A.persistable = function (db) {
    if (!parked) return db;
    const out = Object.assign({}, db);
    KINDS.forEach(k => { out[k] = db[k].filter(x => !x.srv).map(x => x._park ? Object.assign({}, x, { centerId: x._park, _park: undefined }) : x); });
    out.centers = db.centers.map(x => x.id === parked.centerId ? Object.assign({}, x, { name: parked.centerName }) : x);
    return out;
  };

  /* ---------- server -> browser shapes ---------- */
  function toPatient(p) {
    const gs = (p.patient_guardians || []).slice().sort((a, b) => (b.is_primary ? 1 : 0) - (a.is_primary ? 1 : 0)), g = gs[0];
    return {
      id: p.patient_code, sid: p.id, srv: true, centerId: F(),
      first: p.first_name, mid: p.middle_name || '', last: p.last_name, dob: p.birthdate, sex: cap(p.sex), civil: cap(p.civil_status),
      mobile: p.mobile_number || '', brgy: p.barangay ? p.barangay.name : brgyName(p.barangay_id), purok: p.purok ? p.purok.name : '',
      houseNo: p.house_no || '', street: p.street_address || '', philhealth: p.philhealth_no || '', allergies: '',
      weight: p.weight_kg != null ? String(+p.weight_kg) : '', temp: p.temperature_c != null ? String(+p.temperature_c) : '', vitalsAt: localDay(p.vitals_taken_at),
      account: ACCOUNT[p.portal_status] || 'No account', created: localDay(p.created_at),
      conditions: (p.medical_condition_ids || []).map(condName).filter(Boolean),
      guardian: g ? { name: g.full_name, rel: back(REL, g.relationship) || 'Other', mobile: g.mobile_number || '', sex: cap(g.sex), dob: g.birthdate ? String(g.birthdate).slice(0, 10) : '', address: g.street_address || '' } : null
    };
  }
  function biteData(x, doses, p) {
    const b = x.animal_bite_detail, an = animalName(b.animal_id), d0 = doses.find(d => d.dose_day === 0) || doses[0];
    const reg = b.regimen === 'booster' ? 'Booster' : (b.regimen === 'pep_id' || b.regimen === 'pep_im') ? 'PEP' : 'None, wash only';
    return {
      date: String(b.incident_date || x.consultation_date).slice(0, 10), brgy: brgyName(b.incident_barangay_id), purok: purokName(b.incident_purok_id),
      place: b.incident_place || '', desc: b.incident_description || '',
      types: x.exposure_types || [], skinBroken: back(YN, b.skin_broken), bleed: back(YN, b.bled_spontaneously),
      multi: yesNo(b.multiple_wounds), wash: yesNo(b.wound_washed), regions: x.wound_sites || [],
      animal: an || (b.animal_other ? 'Other' : ''), animalOther: b.animal_other || '', own: OWN_BACK[b.animal_ownership] || '',
      avax: back(AVAX, b.animal_vaccinated_12m), astat: back(ASTAT, b.animal_status) || 'Lost or unknown',
      observe: back(YN, b.animal_observable_14d), behave: back(YN, b.animal_behaving_normally),
      catOverride: b.category_overridden ? b.exposure_category : '', overrideWhy: b.override_reason || '',
      prior: back(PRIOR, b.prior_vaccination) || 'None', history: p ? p.conditions : [], allergy: b.drug_allergy || '',
      reg, vax: d0 && d0.vaccine_name ? d0.vaccine_name : 'PVRV', route: b.regimen === 'pep_im' || b.vaccine_route === 'IM' ? 'Intramuscular' : 'Intradermal (2-site)',
      rig: back(RIG, b.rig_type) || 'Not indicated', tet: TET_BACK[b.tetanus_given] || '', abx: b.antibiotics_given ? 'Yes' : 'No',
      day0: d0 ? d0.scheduled_date : x.consultation_date, notes: '', extra: {}
    };
  }
  const outcomeOf = x => x.outcome === 'died' ? 'Died' : x.outcome === 'alive' ? 'Alive' : '';
  function leptoData(x) {
    const l = x.leptospirosis_detail;
    return { onset: x.onset_date || '', seenDate: x.consultation_date, fever: '', common: [], serious: [], exp: l.flood_exposure ? ['Waded in flood water'] : [],
      expBrgy: brgyName(l.exposure_barangay_id), expPurok: purokName(l.exposure_purok_id), occ: back(OCC, l.occupation_risk) || (l.occupation_risk === 'other' ? 'Other' : ''),
      test: back(LEPTO_TEST, l.lab_test), result: cap(l.lab_result), treatment: '', outcome: outcomeOf(x), nextVisit: l.next_visit_date || '', extra: {} };
  }
  function salmoData(x) {
    const s = x.salmonellosis_detail;
    return { onset: x.onset_date || '', seenDate: x.consultation_date, fever: '', sx: [], danger: [], water: back(WATER, s.water_source), waterName: '',
      food: s.suspected_food_source ? s.suspected_food_source.split(', ') : [], others: yesNo(s.part_of_cluster),
      test: back(SALMO_TEST, s.lab_test), result: cap(s.lab_result), treatment: '', outcome: outcomeOf(x), nextVisit: s.next_visit_date || '', extra: {} };
  }
  function toCase(x, doses, who) {
    const p = W.bySid[x.patient_id], code = x.disease ? x.disease.code : '';
    const open = doses.some(d => d.status === 'scheduled' || d.status === 'missed'), done = doses.length && !open;
    const c = {
      id: x.case_code, sid: x.id, srv: true, patientId: p ? p.id : '', disease: DZ[code] || lc(code), centerId: F(),
      status: x.status === 'rejected' ? 'Returned' : cap(x.status), classification: cap(x.case_classification) || 'Suspect',
      outcome: x.outcome === 'died' ? 'Died' : done ? 'Completed treatment' : 'Ongoing treatment', care: x.outcome === 'died' ? 'Died' : done ? 'Recovered' : 'Under treatment',
      createdBy: who(x.reported_by), createdAt: x.consultation_date, verifiedBy: who(x.verified_by), verifiedAt: localDay(x.verified_at), returnNote: x.return_reason || '',
      category: '', data: { extra: {} }, timeline: []
    };
    if (x.animal_bite_detail) { c.category = x.animal_bite_detail.exposure_category || ''; c.data = biteData(x, doses, p); }
    else if (x.leptospirosis_detail) c.data = leptoData(x);
    else if (x.salmonellosis_detail) c.data = salmoData(x);
    if (c.disease === 'lepto' || c.disease === 'salmo') c.timeline = [{ date: x.consultation_date, text: 'Consult. ' + (c.data.test && c.data.test !== 'Not done' ? c.data.test + ' ' + lc(c.data.result || 'pending') + '.' : 'No test yet.') }];
    return c;
  }
  function toDose(d) {
    const c = W.caseBySid[d.case_report_id], who = W.staff[d.given_by];
    return {
      id: 'S' + d.id, sid: d.id, srv: true, caseId: c.id, patientId: c.patientId, label: (c.data.reg === 'Booster' ? 'Booster ' : 'Day ') + d.dose_day, day: d.dose_day, due: d.scheduled_date,
      status: d.status === 'given' ? 'Given' : d.status === 'missed' ? 'Missed' : 'Due', givenAt: d.given_date || '', givenBy: who ? who.name : '',
      vaccine: (d.vaccine_name || '') + (d.route === 'IM' ? ' intramuscular' : d.route === 'ID' ? ' intradermal' : ''),
      rig: d.with_rig ? (c.data.rig && c.data.rig !== 'Not indicated' ? c.data.rig : 'RIG') : '', reminded: !!d.reminded, centerId: F()
    };
  }
  function apply(w) {
    park();
    W.lk = w.lookups; W.today = w.today; W.staff = w.staff || {}; W.bySid = {}; W.caseBySid = {};
    Object.keys(srvNames).forEach(k => delete srvNames[k]);
    Object.keys(W.staff).forEach(id => { srvNames['srv:' + W.staff[id].username] = W.staff[id].name; });
    const me = A.user.api && A.user.api.id;
    const who = id => !id ? '' : (+id === me ? A.user.username : 'srv:' + (W.staff[id] ? W.staff[id].username : id));
    const pats = w.patients.map(p => (W.bySid[p.id] = toPatient(p)));
    const byCase = {}; w.doses.forEach(d => (byCase[d.case_report_id] = byCase[d.case_report_id] || []).push(d));
    const cases = w.cases.filter(x => W.bySid[x.patient_id]).map(x => (W.caseBySid[x.id] = toCase(x, byCase[x.id] || [], who)));
    // allergy: the latest rabies case's answer
    cases.forEach(c => { const p = pats.find(x => x.id === c.patientId); if (p && !p.allergies && c.data.allergy) p.allergies = c.data.allergy; });
    const doses = w.doses.filter(d => d.status !== 'skipped' && W.caseBySid[d.case_report_id]).map(toDose);
    const c = F(), keep = x => x.centerId !== c && !x.srv;
    A.db.patients = A.db.patients.filter(keep).concat(pats);
    A.db.cases = A.db.cases.filter(keep).concat(cases);
    A.db.doses = A.db.doses.filter(keep).concat(doses);
    const ce = A.db.centers.find(x => x.id === c); if (ce) ce.name = w.center.name;
  }
  A.loadCenter = () => A.api('GET', 'center/workspace').then(apply);
  const refresh = () => A.loadCenter().then(() => A.render());

  // names of the server's staff on cases ("Encoded by", "Verified by")
  const uname0 = A.uname;
  A.uname = u => (A.live && srvNames[u]) || (A.live && A.user && u === A.user.username ? A.user.name : uname0(u));

  /* =========================================================
     Saving: called from js/staff1.js and js/staff2.js when A.live
     ========================================================= */
  function guardianBody(g) {
    return g ? { full_name: g.name, relationship: REL[g.rel] || 'other', sex: lc(g.sex), birthdate: g.dob || null, mobile_number: g.mobile, street_address: g.address || null } : null;
  }
  function syncConditions(p, names) {
    const want = condIds(names).sort().join(','), have = condIds(p.conditions).sort().join(',');
    return want === have ? Promise.resolve() : A.api('PUT', 'patients/' + p.sid, { medical_condition_ids: condIds(names) });
  }
  function rabiesBody(f, p, submit) {
    const bid = brgyId(f.brgy), aid = animalId(f.animal), today = serverToday();
    const regimen = f.reg === 'Booster' ? 'booster' : f.reg === 'PEP' ? (f.route === 'Intramuscular' ? 'pep_im' : 'pep_id') : 'none';
    return {
      patient_id: p.sid, consultation_date: today, submit,
      incident_date: f.date, incident_barangay_id: bid, incident_purok_id: purokId(bid, f.purok), incident_place: f.place || null,
      incident_description: [f.desc, f.notes].filter(Boolean).join('\n') || null,
      exposure_types: f.types || [], skin_broken: YN[f.skinBroken] || null, bled_spontaneously: YN[f.bleed] || null, wound_sites: f.regions || [],
      multiple_wounds: f.multi === 'Yes', wound_washed: boolOf(f.wash),
      override_category: f.catOverride || null, override_reason: f.catOverride ? f.overrideWhy : null,
      animal_id: aid, animal_other: f.animal === 'Other' ? f.animalOther : (aid ? null : f.animal || null),
      animal_ownership: OWN[f.own] || 'unknown', animal_vaccinated_12m: AVAX[f.avax] || 'unknown', animal_status: ASTAT[f.astat] || 'unknown',
      animal_observable_14d: YN[f.observe] || 'unknown', animal_behaving_normally: YN[f.behave] || 'unknown',
      prior_vaccination: PRIOR[f.prior] || 'none', drug_allergy: f.allergy || null,
      regimen, vaccine_name: regimen === 'none' ? null : f.vax, vaccine_route: f.route === 'Intramuscular' ? 'IM' : 'ID',
      rig_type: RIG[f.rig] || 'not_indicated', tetanus_given: TET[f.tet] || null, antibiotics_given: f.abx === 'Yes',
      day0_date: f.day0 || today, day0_given: regimen !== 'none' && (f.day0 || today) <= today
    };
  }
  function commonBody(a, p, submit) {
    const today = serverToday(), seen = a.seenDate && a.seenDate <= today ? a.seenDate : today;
    const b = { patient_id: p.sid, consultation_date: seen, onset_date: a.onset || null, submit };
    if (a.outcome === 'Died' || a.outcome === 'Alive') b.outcome = lc(a.outcome);
    return b;
  }
  const result = a => a.result && a.test && a.test !== 'Not done' ? lc(a.result) : null;
  function leptoBody(a, p, submit) {
    const bid = brgyId(a.expBrgy), exp = a.exp || [];
    return Object.assign(commonBody(a, p, submit), {
      fever: a.fever === 'Yes', common_findings: a.common || [], serious_findings: a.serious || [], linked_to_case: a.linked === 'Yes',
      exposure_barangay_id: bid, exposure_purok_id: purokId(bid, a.expPurok), flood_exposure: exp.length ? exp.indexOf('Waded in flood water') >= 0 : null,
      animal_contact: exp.indexOf('None known') >= 0 ? 'none' : null, occupation_risk: a.occ ? (OCC[a.occ] || 'other') : null,
      lab_test: LEPTO_TEST[a.test] || null, lab_result: result(a)
    });
  }
  function salmoBody(a, p, submit) {
    const food = (a.food || []).filter(x => x !== 'None').join(', ');
    return Object.assign(commonBody(a, p, submit), {
      fever: a.fever === 'Yes', fever_days: FEVER_DAYS[a.feverDays] || null,
      symptoms: (a.sx || []).concat((a.danger || []).filter(x => x !== 'None of these')),
      others_sick_at_home: boolOf(a.others), rapid_test_positive: (a.test === 'Typhidot' || a.test === 'Widal') && a.result === 'Positive',
      suspected_food_source: food ? food.slice(0, 150) : null, water_source: WATER[a.water] || null,
      lab_test: SALMO_TEST[a.test] || null, lab_result: result(a)
    });
  }

  A.liveStaff = {
    // Patients: register or edit. rec is the browser record from the form. Resolves to the patient no.
    savePatient(src, r) {
      const bid = brgyId(r.brgy), pid = purokId(bid, r.purok);
      if (!bid) return Promise.reject(new Error('The barangay "' + r.brgy + '" is not on the server list.'));
      const body = {
        first_name: r.first, middle_name: r.mid || null, last_name: r.last, sex: lc(r.sex), birthdate: r.dob, civil_status: r.civil ? lc(r.civil) : null,
        mobile_number: r.mobile || null, barangay_id: bid, purok_id: pid, house_no: r.houseNo || null,
        // a purok typed by hand is not in the server's list yet: keep it with the street
        street_address: [r.street, !pid && r.purok ? r.purok : ''].filter(Boolean).join(', ') || null,
        philhealth_no: r.philhealth || null, weight_kg: +r.weight, temperature_c: +r.temp, guardian: guardianBody(r.guardian)
      };
      const call = src && src.srv ? A.api('PUT', 'patients/' + src.sid, body) : A.api('POST', 'patients', body);
      return call.then(p => A.loadCenter().then(() => p.patient_code));
    },
    // New case: submit (true) or save as a draft (false)
    submitCase(s, submit) {
      const p = A.patient(s.pid);
      if (s.editId) { A.toast('Changing the answers of a saved case is not connected to the server yet. Open it under Cases to resubmit it.'); return; }
      if (!p || !p.srv) { A.toast('Choose a patient first.'); return; }
      if (!CASE_PATH[s.d]) { A.toast('Cases for diseases added by the CHO / CESU are not saved to the server yet.'); return; }
      if (s.busy) return;
      s.busy = true; A.toast(submit ? 'Saving the case…' : 'Saving the draft…');
      const body = s.d === 'rabies' ? rabiesBody(s.f, p, submit) : s.d === 'lepto' ? leptoBody(s.a, p, submit) : salmoBody(s.a, p, submit);
      (s.d === 'rabies' ? syncConditions(p, s.f.history) : Promise.resolve())
        .then(() => A.api('POST', CASE_PATH[s.d], body))
        .then(r => A.loadCenter().then(() => r))
        .then(r => {
          s.busy = false;
          const c = r.case || {}, id = c.case_code, dz = s.d, link = dz === 'rabies' ? '#/s/cases?id=' : '#/s/' + dz + '?id=';
          A.log('Create', id, (submit ? 'New ' : 'Draft ') + lc(A.DISEASES[dz]) + ' case (server)'); A.save();
          if (!submit) { A.toast('Draft saved as ' + id + '. Find it under Cases, Drafts.'); location.hash = '#/s/cases?id=' + id; return; }
          let msg;
          if (dz === 'rabies') {
            const a = r.assessment || {}, doses = c.vaccination_schedules || [], given = doses.filter(x => x.status === 'given').length;
            msg = 'Category ' + (a.exposure_category || '—') + '. ' + (doses.length ? doses.length + ' doses were scheduled' + (given ? ' and Day 0 was recorded as given' : '') + '. SMS reminders go out the day before each dose.' : 'No vaccine doses.');
          } else {
            const cl = r.classification || {};
            msg = 'Saved as ' + cap(cl.classification || c.case_classification) + '. ' + (cl.reason || '');
          }
          A.modal({
            render: () => '<div style="width:48px;height:48px;border-radius:50%;background:var(--green-bg);display:flex;align-items:center;justify-content:center;color:var(--green)">' + A.icon('M5 12l5 5 9-10', 26) + '</div><h2>Case ' + e(id) + ' submitted</h2>' +
              '<p style="margin:0;font-size:14px;line-height:1.5;color:var(--muted)">' + e(A.DISEASES[dz]) + ' case for ' + e(A.pname(p.id)) + ' is saved on the server and waiting for verification. ' + e(msg) + '</p>' +
              (r.disclaimer ? '<p class="small muted" style="margin:0">' + e(r.disclaimer) + '</p>' : '') +
              '<div class="foot"><button class="btn btn-ghost" data-act="__close">Start another case</button><a class="btn btn-primary" href="' + link + e(id) + '" data-act="__close" onclick="location.hash=this.getAttribute(\'href\')">View the case</a></div>'
          });
          const nc = A.routes['/s/newcase']; if (nc.enter) nc.enter();
          A.render();
        })
        .catch(err => { s.busy = false; fail(err); });
    }
  };

  /* ---------- patient portal account ---------- */
  const activation0 = A.sendActivation;
  A.sendActivation = function (p) {
    if (!A.live || !p || !p.srv) return activation0(p);
    if (p.account !== 'No account') { A.toast('This patient already has a portal account.'); return; }
    A.api('POST', 'patients/' + p.sid + '/portal-account', { username: lc(p.id) }).then(r => {
      A.modal({
        render: () => '<h2>Portal account created</h2><p class="sub">' + e(A.pname(p)) + ' · ' + e(p.id) + '</p>' +
          '<div class="kv-grid"><div class="kv"><span>Username</span><span><b>' + e(r.username) + '</b></span></div><div class="kv"><span>Temporary password</span><span><b>' + e(r.temporary_password) + '</b></span></div></div>' +
          '<p class="note" style="margin:0">No SMS gateway is set up in this prototype, so give these to the patient. They sign in at the same address and see their dose schedule.</p>' +
          '<div class="foot"><button class="btn btn-primary" data-act="__close">Done</button></div>'
      });
      return refresh();
    }).catch(fail);
  };

  /* ---------- doses (Vaccinations and the dashboard) ---------- */
  const ops = A.doseOps, op0 = Object.assign({}, ops);
  const doseOf = id => A.db.doses.find(x => x.id === id);
  function doseCall(d, path, body, msg) {
    return A.api('POST', 'vaccinations/' + d.sid + '/' + path, body || {}).then(r => { A.log('Update', d.patientId, d.label + ': ' + path + ' (server)'); A.save(); return refresh().then(() => { if (msg) A.toast(typeof msg === 'function' ? msg(r) : msg); }); });
  }
  const liveDose = (id, fn, orig) => { const d = doseOf(id); if (!A.live || !d || !d.srv) return orig(id); fn(d).catch(fail); };
  ops.give = id => liveDose(id, d => doseCall(d, 'given', {}, () => {
    const next = A.db.doses.filter(x => x.caseId === d.caseId && x.status !== 'Given').sort((a, b) => a.due < b.due ? -1 : 1)[0];
    return d.label + ' for ' + A.pname(d.patientId) + ' marked as given' + (next ? '. ' + next.label + ' is on ' + A.fmtDay(next.due) + '.' : '. Series complete.');
  }), op0.give);
  ops.miss = id => liveDose(id, d => doseCall(d, 'missed', {}, A.pname(d.patientId) + ' marked as missed. Use Remind to send a text message.'), op0.miss);
  ops.undo = id => liveDose(id, d => doseCall(d, 'undo', {}, d.label + ' for ' + A.pname(d.patientId) + ' is due again.'), op0.undo);
  ops.remind = id => liveDose(id, d => doseCall(d, 'remind', {}, 'Reminder sent to ' + A.pname(d.patientId) + '. In this prototype the text message is written to the server log, not sent to a phone.'), op0.remind);
  ops.reschedule = function (d) {
    if (!A.live || !d || !d.srv) return op0.reschedule(d);
    A.modal({
      state: { vals: { date: '', why: 'Patient asked', sms: true } },
      render: s => {
        const v = s.vals, past = v.date && v.date < A.today();
        return '<h2>Reschedule ' + e(d.label) + '</h2><p class="sub">' + e(A.pname(d.patientId)) + ' · was due ' + e(A.fmt(d.due)) + '</p>' +
          '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px">' +
          A.field('date', 'New date', v.date, { type: 'date', req: true, bad: s.tried && (!v.date || past) }) +
          A.field('why', 'Reason', v.why, { options: ['Patient asked', 'Patient is sick', 'Out of vaccine stock', 'Clinic closed'], placeholder: false }) +
          A.checkbox('sms', 'Send the new date to the patient by SMS', v.sms !== false) +
          '<p class="note" style="margin:0">Later doses in this series move by the same number of days.</p>' +
          (s.tried && (!v.date || past) ? '<p class="err-text" role="alert">' + (past ? 'Choose today or a later date.' : 'Choose the new date.') + '</p>' : '') + (s.err ? '<p class="err-text" role="alert">' + e(s.err) + '</p>' : '') +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary"' + (s.busy ? ' disabled' : '') + '>' + (s.busy ? 'Saving…' : 'Save new date') + '</button></div></form>';
      },
      actions: {
        save: v => {
          const m = A.modalState; m.state.vals = v;
          if (!v.date || v.date < A.today()) { m.state.tried = true; A.renderModal(); return; }
          const shift = A.diffDays(v.date, d.due);
          const move = A.db.doses.filter(x => x.caseId === d.caseId && x.status !== 'Given' && x.due >= d.due).sort((a, b) => a.due < b.due ? -1 : 1);
          m.state.busy = true; A.renderModal();
          move.reduce((p, x) => p.then(() => A.api('POST', 'vaccinations/' + x.sid + '/reschedule', { scheduled_date: A.addDays(x.due, shift), remarks: v.why })), Promise.resolve())
            .then(() => v.sms ? A.api('POST', 'vaccinations/' + d.sid + '/remind', {}).then(() => true, () => false) : false)
            .then(sent => {
              A.log('Update', d.patientId, d.label + ' moved to ' + v.date + ' (' + v.why + ', server)'); A.save();
              A.closeModal(); A.toast(A.pname(d.patientId) + ' moved to ' + A.fmtShort(v.date) + (move.length > 1 ? ', with the ' + (move.length - 1) + ' later dose' + (move.length > 2 ? 's' : '') : '') + (sent ? '. Text message written to the server log.' : '.'));
              return refresh();
            })
            .catch(err => { m.state.busy = false; m.state.err = err.message; A.renderModal(); refresh(); });
        }
      }
    });
  };

  /* ---------- Cases and verification ---------- */
  A.liveCaseActs = function (c, mine, admin) {
    if (admin && c.status === 'Submitted') return '<button class="btn btn-primary" data-act="verify">Verify</button><button class="btn btn-danger-outline" data-act="ret">Return to nurse</button>';
    if ((c.status === 'Returned' || c.status === 'Draft') && (mine || admin))
      return '<button class="btn btn-primary" data-act="resubmit">' + (c.status === 'Draft' ? 'Submit for verification' : 'Resubmit for verification') + '</button><span class="small muted" style="align-self:center">Changing the answers of a saved case is not connected to the server yet.</span>';
    return '';
  };
  const cases = A.routes['/s/cases'], ca = cases.actions, verify0 = ca.verify, ret0 = ca.ret;
  const selCase = () => A.caseById(A.ui.cases && A.ui.cases.sel);
  ca.verify = () => {
    const c = selCase(); if (!A.live || !c || !c.srv) return verify0();
    A.modal({
      state: { vals: { classification: c.classification || 'Suspect', outcome: c.outcome || 'Ongoing treatment', ok: false } },
      render: s => {
        const v = s.vals;
        return '<h2>Verify ' + e(c.id) + '</h2><p class="sub">' + e(A.DISEASES[c.disease]) + ' · ' + e(A.pname(c.patientId)) + (c.category ? ' · Category ' + e(c.category) : '') + '</p>' +
          '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px"><div class="form-grid">' +
          A.field('classification', 'Case classification', v.classification, { options: ['Suspect', 'Probable', 'Confirmed'], placeholder: false, req: true }) +
          A.field('outcome', 'Outcome', v.outcome, { options: ['Ongoing treatment', 'Completed treatment', 'Recovered', 'Referred', 'Died', 'Lost to follow-up'], placeholder: false }) + '</div>' +
          A.checkbox('ok', 'I checked the form against the patient record and it is complete.', v.ok) +
          (s.tried && !v.ok ? '<p class="err-text" role="alert">Tick the box to confirm you checked the form.</p>' : '') +
          '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary">Verify case</button></div></form>';
      },
      actions: {
        save: v => {
          const m = A.modalState; m.state.vals = v;
          if (!v.ok) { m.state.tried = true; A.renderModal(); return; }
          A.api('POST', 'cases/' + c.sid + '/verify', { case_classification: lc(v.classification), outcome: OUTCOME[v.outcome] || 'alive' }).then(() => {
            A.log('Verify', c.id, 'Verified as ' + v.classification + ' (server)'); A.save();
            A.closeModal(); A.toast(c.id + ' verified. It now counts in the reports.'); return refresh();
          }).catch(err => { A.closeModal(); fail(err); });
        }
      }
    });
  };
  ca.ret = () => {
    const c = selCase(); if (!A.live || !c || !c.srv) return ret0();
    A.modal({
      state: { vals: { note: '' } },
      render: s => '<h2>Return ' + e(c.id) + ' to ' + e(A.uname(c.createdBy)) + '</h2><p class="sub">Say what needs fixing. The nurse sees this note.</p>' +
        '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:14px">' +
        A.field('note', 'What needs fixing', s.vals.note, { type: 'textarea', rows: 3, req: true, bad: s.tried && !s.vals.note, ph: 'e.g. The animal status is missing.' }) +
        (s.tried && !s.vals.note ? '<p class="err-text" role="alert">Write a note so the nurse knows what to fix.</p>' : '') +
        '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-danger">Return case</button></div></form>',
      actions: {
        save: v => {
          const m = A.modalState; m.state.vals = v;
          if (!v.note) { m.state.tried = true; A.renderModal(); return; }
          A.api('POST', 'cases/' + c.sid + '/return', { return_reason: v.note }).then(() => {
            A.log('Update', c.id, 'Returned (server): ' + v.note); A.save();
            A.closeModal(); A.toast(c.id + ' returned to ' + A.uname(c.createdBy)); return refresh();
          }).catch(err => { A.closeModal(); fail(err); });
        }
      }
    });
  };
  ca.resubmit = () => {
    const c = selCase(); if (!c || !c.srv) return;
    A.api('POST', 'cases/' + c.sid + '/submit', {}).then(() => {
      A.log('Update', c.id, 'Submitted for verification (server)'); A.save();
      A.toast(c.id + ' sent for verification.'); A.ui.cases.tab = A.user.role === 'coadmin' ? 'Submitted' : 'All'; return refresh();
    }).catch(fail);
  };

  /* ---------- which screens load the center's data ---------- */
  const load = function () { const first = this._loading; return A.loadCenter().then(() => { if (first && this.reenter && this.enter) this.enter(); }); };
  const PAGES = {
    '/s/dashboard': ['partial', 'Doses and cases come from the server. Transfers, the monthly report, vaccine stock and notices are still sample data.'],
    '/s/patients': [true], '/s/cases': [true], '/s/newcase': [true, '', true],
    '/s/vaccinations': ['partial', 'Doses come from the server. Vaccine stock is still sample data kept in this browser.'],
    '/s/lepto': ['partial', 'The cases come from the server. Lab results, follow-ups and referrals added on this screen are not saved to the server yet.'],
    '/s/salmo': ['partial', 'The cases come from the server. Lab results, follow-ups and referrals added on this screen are not saved to the server yet.']
  };
  Object.keys(PAGES).forEach(path => {
    const r = A.routes[path]; if (!r) return;
    Object.assign(r, { load, connected: PAGES[path][0], reenter: !!PAGES[path][2] });
    if (PAGES[path][1]) r.connectedNote = PAGES[path][1];
  });
})(window.App);
