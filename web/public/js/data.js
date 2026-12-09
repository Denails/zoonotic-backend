/* =========================================================
   data.js — sample data, the data store and shared business rules
   Everything is saved in the browser (localStorage).
   ========================================================= */
window.App = window.App || {};
(function (A) {
  'use strict';
  var KEY = 'zoonotic_demo_v4';

  /* ---------- dates ---------- */
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function pad(n) { return String(n).padStart(2, '0'); }
  function iso(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parse(s) { return new Date(s + 'T00:00:00'); }
  function day(off) { var d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + off); return iso(d); }
  function addDays(s, n) { var d = parse(s); d.setDate(d.getDate() + n); return iso(d); }
  function diffDays(a, b) { return Math.round((parse(a) - parse(b)) / 86400000); }
  A.iso = iso; A.day = day; A.addDays = addDays; A.diffDays = diffDays;
  A.today = function () { return day(0); };
  A.month = function (s) { return (s || A.today()).slice(0, 7); };
  A.fmt = function (s) { if (!s) return '—'; var d = parse(s); return MON[d.getMonth()] + ' ' + d.getDate() + ', ' + d.getFullYear(); };
  A.fmtShort = function (s) { if (!s) return '—'; var d = parse(s); return MON[d.getMonth()] + ' ' + d.getDate(); };
  A.fmtDay = function (s) { if (!s) return '—'; var d = parse(s); return DAYS[d.getDay()] + ', ' + MON[d.getMonth()] + ' ' + d.getDate(); };
  A.fmtMonth = function (m) { var p = m.split('-'); return ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][+p[1] - 1] + ' ' + p[0]; };
  A.now = function () { var d = new Date(); var h = d.getHours(), m = d.getMinutes(); return (h % 12 || 12) + ':' + pad(m) + ' ' + (h < 12 ? 'AM' : 'PM'); };
  A.age = function (dob) { if (!dob) return '—'; var d = parse(dob), t = new Date(); var a = t.getFullYear() - d.getFullYear(); if (t.getMonth() < d.getMonth() || (t.getMonth() === d.getMonth() && t.getDate() < d.getDate())) a--; return a; };

  /* ---------- lookups ---------- */
  // All 26 barangays of General Santos City (PSGC 3Q 2026). Bawing is not a barangay in the PSGC list.
  A.BARANGAYS = ['Apopong', 'Baluan', 'Batomelong', 'Buayan', 'Bula', 'Calumpang', 'City Heights', 'Conel', 'Dadiangas East', 'Dadiangas North', 'Dadiangas South', 'Dadiangas West', 'Fatima', 'Katangawan', 'Labangal', 'Lagao', 'Ligaya', 'Mabuhay', 'Olympog', 'San Isidro', 'San Jose', 'Siguel', 'Sinawal', 'Tambler', 'Tinagacan', 'Upper Labay'];
  A.DISEASES = { rabies: 'Rabies exposure', lepto: 'Leptospirosis', salmo: 'Salmonellosis' };
  A.centerStatus = function (c) {
    if (!c || c.active === false) return 'Deactivated';
    if (!c.accredited || !c.lto || !c.ltoValid) return 'Pending accreditation';
    if (c.ltoValid < A.today()) return 'Accreditation expired';
    return 'Accredited';
  };
  A.ROLE_NAMES = { admin: 'Admin (CHO/CESU)', coadmin: 'Co-Admin', nurse: 'Nurse', patient: 'Patient' };
  A.RELATIONS = ['Mother', 'Father', 'Grandparent', 'Sibling', 'Aunt or uncle', 'Spouse', 'Legal guardian', 'Other relative', 'Other'];

  A.brgyList = function () { return A.db.lookups.barangays.filter(function (b) { return !b.archived && b.address; }).map(function (b) { return b.name; }); };
  A.puroksOf = function (brgy) { return ((A.db.lookups.puroks || {})[brgy] || []).map(function (p) { return p.name; }); };
  A.addrText = function (o) { if (!o) return '—'; if (typeof o === 'string') return o; var t = [o.houseNo, o.street, o.purok, o.brgy].filter(Boolean).join(', '); return t ? t + ', General Santos City' : '—'; };
  // A purok typed by hand ("Other") is added to that barangay's list so the next person can pick it.
  A.addPurok = function (brgy, name) {
    name = String(name || '').trim(); if (!brgy || !name) return name;
    var pk = A.db.lookups.puroks || (A.db.lookups.puroks = {}), l = pk[brgy] || (pk[brgy] = []);
    var hit = l.filter(function (p) { return p.name.toLowerCase() === name.toLowerCase(); })[0];
    if (hit) return hit.name;
    l.push({ name: name, sample: false, added: A.today ? A.today() : '' }); return name;
  };
  // Turn the purok select value "__other" into the typed name. Changes v in place.
  A.resolvePurok = function (v, bk, pk) { bk = bk || 'brgy'; pk = pk || 'purok'; if (v[pk] === '__other') v[pk] = A.addPurok(v[bk], v[pk + 'Other']); delete v[pk + 'Other']; return v; };

  /* ---------- rabies rules (DOH Animal Bite and Rabies Management; WHO categories) ---------- */
  // Each way the virus can enter the body. cat is the exposure category, or a function of the answers.
  A.EXPOSURE_TYPES = [
    { id: 'bite', label: 'Bite', cat: function (f) { return f.skinBroken === 'No' ? 'II' : 'III'; }, why: function (f) { return f.skinBroken === 'No' ? 'bite that did not break the skin (like a nibble)' : 'bite that broke the skin (transdermal)'; } },
    { id: 'scratch', label: 'Scratch or abrasion', cat: function (f) { return f.bleed === 'Yes' ? 'III' : 'II'; }, why: function (f) { return f.bleed === 'Yes' ? 'scratch that bled on its own' : 'minor scratch without bleeding'; } },
    { id: 'nibble', label: 'Nibble on uncovered skin', cat: 'II', why: 'nibble with or without a bruise' },
    { id: 'lick_broken', label: 'Lick on broken skin or a wound', cat: 'III', why: 'lick on broken skin' },
    { id: 'mucosa', label: 'Saliva on eyes, nose, mouth or genitals', cat: 'III', why: 'saliva on a mucous membrane' },
    { id: 'lick_intact', label: 'Lick on intact skin', cat: 'I', why: 'lick on intact skin' },
    { id: 'touch', label: 'Touched or fed the animal', cat: 'I', why: 'touching or feeding the animal' },
    { id: 'bat', label: 'Any contact with a bat', cat: 'III', why: 'exposure to a bat' },
    { id: 'carcass', label: 'Handled or butchered an infected carcass', cat: 'III', why: 'unprotected handling of an infected carcass' },
    { id: 'raw_meat', label: 'Ate raw meat of an infected animal', cat: 'III', why: 'eating raw infected meat' },
    { id: 'patient_fluids', label: 'Bite, saliva splash or mouth-to-mouth from a rabies patient', cat: 'III', why: 'body fluids of a rabies patient on a wound or mucosa' },
    { id: 'patient_casual', label: 'Casual contact with a rabies patient or shared utensils', cat: 'I', why: 'casual contact with a rabies patient' },
    { id: 'transplant', label: 'Organ or tissue transplant from an infected donor', cat: 'III', why: 'transplant from an infected donor' },
    { id: 'aerosol', label: 'Breathed in the virus (laboratory or bat cave)', cat: 'III', why: 'inhaled virus aerosol' }
  ];
  // Body regions used by the 3D body model. zone: head (head and neck rule), hand / face / genital (antibiotic rule)
  A.BODY_REGIONS = [
    { id: 'head', label: 'Head (scalp)', zone: 'head' }, { id: 'face', label: 'Face', zone: 'head face' }, { id: 'neck', label: 'Neck', zone: 'head' },
    { id: 'chest', label: 'Chest' }, { id: 'abdomen', label: 'Abdomen' }, { id: 'upperback', label: 'Upper back' }, { id: 'lowerback', label: 'Lower back' },
    { id: 'genital', label: 'Genital area', zone: 'genital' }, { id: 'buttocks', label: 'Buttocks' },
    { id: 'shoulder_l', label: 'Left shoulder' }, { id: 'shoulder_r', label: 'Right shoulder' },
    { id: 'upperarm_l', label: 'Left upper arm' }, { id: 'upperarm_r', label: 'Right upper arm' },
    { id: 'forearm_l', label: 'Left forearm' }, { id: 'forearm_r', label: 'Right forearm' },
    { id: 'hand_l', label: 'Left hand and fingers', zone: 'hand' }, { id: 'hand_r', label: 'Right hand and fingers', zone: 'hand' },
    { id: 'thigh_l', label: 'Left thigh' }, { id: 'thigh_r', label: 'Right thigh' },
    { id: 'knee_l', label: 'Left knee' }, { id: 'knee_r', label: 'Right knee' },
    { id: 'leg_l', label: 'Left lower leg' }, { id: 'leg_r', label: 'Right lower leg' },
    { id: 'foot_l', label: 'Left foot and toes' }, { id: 'foot_r', label: 'Right foot and toes' }
  ];
  A.region = function (id) { return A.BODY_REGIONS.filter(function (r) { return r.id === id; })[0] || { id: id, label: id }; };
  A.regionLabels = function (ids) { return (ids || []).map(function (i) { return A.region(i).label; }); };
  var inZone = function (ids, z) { return (ids || []).some(function (i) { return (A.region(i).zone || '').indexOf(z) >= 0; }); };
  A.MED_HISTORY = ['HIV/AIDS', 'Immunosuppressant agent', 'Long-term steroid', 'Chloroquine', 'Treatment for malignancy', 'Congenital immunodeficiency'];
  var RANK = { '': 0, I: 1, II: 2, III: 3 };

  // Returns { cat, auto, reasons } from the exposure answers. Category II on the head or neck is managed as III.
  A.rabiesAssess = function (f) {
    var best = '', reasons = [];
    (f.types || []).forEach(function (id) {
      var t = A.EXPOSURE_TYPES.filter(function (x) { return x.id === id; })[0]; if (!t) return;
      var c = typeof t.cat === 'function' ? t.cat(f) : t.cat, w = typeof t.why === 'function' ? t.why(f) : t.why;
      reasons.push('Category ' + c + ': ' + w);
      if (RANK[c] > RANK[best]) best = c;
    });
    if (best === 'II' && inZone(f.regions, 'head')) { best = 'III'; reasons.push('Category II on the head or neck is managed as Category III'); }
    var auto = best;
    if (f.catOverride) { best = f.catOverride; reasons.push('Changed by the nurse to Category ' + best + (f.overrideWhy ? ': ' + f.overrideWhy : '')); }
    return { cat: best, auto: auto, reasons: reasons };
  };
  A.rabiesCategory = function (f) { return A.rabiesAssess(f).cat; };
  A.priorComplete = function (f) { return f.prior === 'Complete PrEP' || f.prior === 'PEP with at least Day 0, 3 and 7'; };
  A.immunocompromised = function (f) { return (f.history || []).length > 0; };

  // What the treatment can be for this category (drives the treatment fields).
  A.rabiesPlan = function (cat, f, p) {
    var plan = { cat: cat, regs: [], rigs: ['Not indicated'], routes: ['Intradermal (2-site)', 'Intramuscular'], notes: [], abx: false, abxWhy: '', rigDose: '' };
    var booster = A.priorComplete(f);
    if (!cat) { plan.regs = ['PEP']; plan.notes.push('Answer the exposure questions to get the category.'); return plan; }
    plan.notes.push('Wash the wound with soap and water for 10 to 15 minutes, then apply povidone-iodine or alcohol. Do not suture right away.');
    if (cat === 'I') { plan.regs = ['None, wash only', 'PrEP (high-risk person)']; plan.notes.push('Category I: no vaccine or RIG needed. PrEP may be given to high-risk persons.'); return plan; }
    if (booster) {
      plan.regs = ['Booster']; plan.notes.push('Previously immunized: booster on Day 0 and Day 3 only, no RIG.');
    } else {
      plan.regs = ['PEP'];
      if (cat === 'III') { plan.rigs = ['HRIG', 'ERIG', 'Not available yet']; plan.notes.push('Category III: start the vaccine and give RIG on Day 0. If RIG is not available today it can still be given up to Day 7.'); }
      else plan.notes.push('Category II: start the vaccine now. RIG is not indicated.');
      plan.notes.push('Day 28 may be omitted if the animal is alive and healthy after 14 days of observation.');
    }
    if (A.immunocompromised(f)) { plan.routes = ['Intramuscular', 'Intradermal (2-site)']; plan.notes.push('Immunocompromised or on chloroquine or steroids: use the standard IM regimen.'); }
    var w = parseFloat(p && p.weight);
    if (cat === 'III' && !booster) {
      if (w > 0) plan.rigDose = 'HRIG 20 IU/kg = ' + Math.round(w * 20) + ' IU (' + (w * 20 / 150).toFixed(1) + ' ml). ERIG 40 IU/kg = ' + Math.round(w * 40) + ' IU (' + (w * 40 / 200).toFixed(1) + ' ml), skin test first.';
      else plan.rigDose = 'Add the patient\'s weight in the patient record to compute the RIG dose.';
    }
    if (cat === 'III') {
      var why = [];
      if (f.animal === 'Cat' && (f.types || []).indexOf('bite') >= 0) why.push('cat bite'); if (inZone(f.regions, 'hand')) why.push('hand'); if (inZone(f.regions, 'face')) why.push('face'); if (inZone(f.regions, 'genital')) why.push('genital area'); if (f.multi === 'Yes') why.push('multiple wounds');
      if (why.length) { plan.abx = true; plan.abxWhy = 'Antibiotics are indicated: Category III ' + why.join(', ') + '.'; }
    }
    if (cat === 'II' && (f.animal === 'Dog' || f.animal === 'Cat') && f.avax === 'Yes, within 12 months' && f.observe === 'Yes' && f.astat === 'Alive' && f.behave === 'Yes')
      plan.notes.push('Vaccinated, healthy dog or cat that can be watched for 14 days: PEP may be delayed. Start right away if the animal gets sick or dies.');
    plan.notes.push('Animal bites are tetanus-prone. Check the tetanus history.');
    return plan;
  };
  A.doseDays = function (f) {
    var r = A.regimens();
    if (f.reg === 'Booster') return r.booster.slice();
    if (f.reg === 'PrEP (high-risk person)' || f.reg === 'PrEP') return r.prep.slice();
    if (f.reg === 'None, wash only') return [];
    return (f.route === 'Intramuscular' ? r.pepIm : r.pepId).slice();
  };

  /* ---------- lepto / salmonella case definitions ---------- */
  A.classifyLepto = function (a) {
    var c = (a.common || []).length, sv = (a.serious || []).length, pos = a.result === 'Positive';
    if (!(a.fever === 'Yes' && (c >= 2 || sv >= 1))) return ['Not a case yet', 'Needs fever in the past 2 weeks with 2 common findings or 1 serious finding.'];
    if (pos && ['MAT', 'PCR', 'Culture'].indexOf(a.test) >= 0) return ['Confirmed', 'Suspect case with a positive ' + a.test + '.'];
    if (pos && a.test === 'RDT') return ['Probable', 'Suspect case with a positive rapid test. MAT or PCR is needed to confirm.'];
    if (a.linked === 'Yes') return ['Probable', 'Suspect case linked to a known case or the same exposure event.'];
    return ['Suspect', 'Fever with ' + (sv ? sv + ' serious finding' + (sv > 1 ? 's' : '') : c + ' common findings') + '.'];
  };
  A.classifySalmo = function (a) {
    var days = a.feverDays === '3 to 6 days' || a.feverDays === '7 days or more', n = (a.sx || []).length, pos = a.result === 'Positive';
    if (!(a.fever === 'Yes' && days && n >= 1)) return ['Not a case yet', 'Needs fever for 3 days or more with at least one symptom.'];
    if (pos && (a.test === 'Blood culture' || a.test === 'Stool culture')) return ['Confirmed', 'Suspect case with a positive ' + a.test.toLowerCase() + '.'];
    if (pos) return ['Probable', 'Suspect case with a positive ' + a.test + '. A culture is needed to confirm.'];
    if (a.others === 'Yes') return ['Probable', 'Suspect case with someone at home sick the same way.'];
    return ['Suspect', 'Fever for ' + a.feverDays + ' with ' + n + ' symptom' + (n > 1 ? 's' : '') + '.'];
  };

  // Class breaks on P(High), for comparison on the map: jenks (natural breaks) or quantile (thirds).
  A.jenks3 = function (vals) {
    var v = vals.slice().sort(function (a, b) { return a - b; }), n = v.length, best = null;
    function ssd(a, b) { var s = v.slice(a, b), m = s.reduce(function (x, y) { return x + y; }, 0) / s.length; return s.reduce(function (x, y) { return x + (y - m) * (y - m); }, 0); }
    for (var i = 1; i < n - 1; i++) for (var j = i + 1; j < n; j++) { var t = ssd(0, i) + ssd(i, j) + ssd(j, n); if (!best || t < best[0]) best = [t, v[i], v[j]]; }
    return best ? [best[1], best[2]] : [0.33, 0.66];
  };
  A.breaks = function (vals, method) {
    var st = (A.db && A.db.settings) || {};
    if (method === 'jenks') return A.jenks3(vals);
    if (method === 'quantile') { var v = vals.slice().sort(function (a, b) { return a - b; }); return [v[Math.floor(v.length / 3)], v[Math.floor(v.length * 2 / 3)]]; }
    return [+st.riskMid || 0.33, +st.riskHigh || 0.66];
  };
  A.METHODS = { fixed: 'Fixed probability cut-offs', jenks: 'Jenks natural breaks', quantile: 'Quantiles (equal thirds)' };
  // A.riskRows and A.riskFor come from the trained model (js/risk.js).

  /* ---------- zoonotic disease modules (animals and symptoms) ---------- */
  // Severity rules per disease, with the guideline each one is based on. Each symptom gets Mild, Moderate or Severe.
  var SEV = {
    rabies: { ref: 'WHO Expert Consultation on Rabies, 3rd report (2018); DOH Rabies Prevention and Control program', Mild: 'Early (prodromal) sign that is also seen in many other illnesses.', Moderate: 'Change in behaviour or sleep that can start before the classic signs.', Severe: 'Sign of clinical (furious or paralytic) rabies. Isolate and refer right away.' },
    lepto: { ref: 'Philippine Clinical Practice Guidelines on Leptospirosis (PSMID, PSN, PCCP, 2010); DOH', Mild: 'Mild leptospirosis: can be treated as an outpatient with doxycycline.', Moderate: 'Moderate: needs close follow-up and may need admission.', Severe: 'Severe leptospirosis (jaundice, kidney, lung or bleeding signs). Admit or refer to a hospital.' },
    salmo: { ref: 'DOH typhoid and enteric fever guidance; WHO typhoid fact sheet (2023)', Mild: 'Can usually be managed at home with fluids and follow-up.', Moderate: 'Typical enteric fever picture. Needs a doctor and possibly a culture.', Severe: 'Danger sign of a complication (bleeding, perforation, toxic state). Refer to a hospital.' }
  };
  A.SEV_LEVELS = ['Mild', 'Moderate', 'Severe'];
  function zooSeed() {
    var sx = function (dz, list) { return list.map(function (x) { return [x[0], x[1], x[2], SEV[dz].ref + '. ' + SEV[dz][x[2]]]; }); };
    return {
      diseases: [
        { id: 'rabies', name: 'Rabies', core: true, active: true, code: 'RABIES', icd: 'A82 (rabies), T14.1 / W54 (animal bite)', agent: 'Virus (Lyssavirus)', spread: 'Saliva of an infected animal through a bite, scratch or lick on broken skin or mucosa.', desc: 'Almost always fatal once symptoms start. Preventable with wound washing, vaccine and RIG.',
          regimens: { pepId: [0, 3, 7, 28], pepIm: [0, 3, 7, 14, 28], booster: [0, 3], prep: [0, 7, 21] },
          vaccines: [
            { name: 'PVRV', kind: 'Vaccine', route: 'ID 0.1 ml per site, 2 sites / IM 0.5 ml', days: '0, 3, 7, 28 (ID) or 0, 3, 7, 14, 28 (IM)', notes: 'Purified Vero cell rabies vaccine.' },
            { name: 'PCECV', kind: 'Vaccine', route: 'ID 0.1 ml per site, 2 sites / IM 1.0 ml', days: '0, 3, 7, 28 (ID) or 0, 3, 7, 14, 28 (IM)', notes: 'Purified chick embryo cell vaccine.' },
            { name: 'HRIG', kind: 'Immune globulin', route: 'Infiltrate the wound', days: '0 (up to Day 7)', notes: '20 IU/kg. Category III only.' },
            { name: 'ERIG', kind: 'Immune globulin', route: 'Infiltrate the wound', days: '0 (up to Day 7)', notes: '40 IU/kg. Skin test first. Category III only.' },
            { name: 'Td', kind: 'Vaccine', route: 'IM 0.5 ml', days: '0', notes: 'Tetanus-diphtheria. Animal bites are tetanus-prone.' }],
          fields: [] },
        { id: 'lepto', name: 'Leptospirosis', core: true, active: true, code: 'LEPTOSPIROSIS', icd: 'A27', agent: 'Bacteria (Leptospira)', spread: 'Urine of infected animals (mostly rats) in flood water, soil or mud entering cuts or mucosa.', desc: 'Peaks after floods and in the rainy season.',
          vaccines: [
            { name: 'Doxycycline (treatment)', kind: 'Medicine', route: 'By mouth, 100 mg twice a day', days: '0 to 6', notes: 'For mild cases, 7 days. Not for pregnant women or children under 8.' },
            { name: 'Doxycycline (prophylaxis)', kind: 'Medicine', route: 'By mouth, 200 mg', days: '0', notes: 'Single dose within 24 to 72 hours after wading in flood water (low-risk exposure).' }],
          fields: [] },
        { id: 'salmo', name: 'Salmonellosis', core: true, active: true, code: 'SALMONELLOSIS', icd: 'A01 (typhoid), A02 (other salmonella)', agent: 'Bacteria (Salmonella)', spread: 'Food or water contaminated with feces; contact with poultry, pigs or reptiles.', desc: 'Includes typhoid fever and Salmonella gastroenteritis.',
          vaccines: [
            { name: 'Oral rehydration solution', kind: 'Medicine', route: 'By mouth', days: '0 onward', notes: 'For diarrhea and vomiting.' },
            { name: 'Antibiotic as prescribed', kind: 'Medicine', route: 'By mouth', days: '0 to 6', notes: 'Azithromycin or another antibiotic chosen by the doctor.' },
            { name: 'Typhoid conjugate vaccine', kind: 'Vaccine', route: 'IM 0.5 ml', days: '0', notes: 'Prevention for people at risk. Not a treatment.' }],
          fields: [] }],
      animals: ['Dog', 'Cat', 'Bat', 'Monkey', 'Cattle', 'Carabao', 'Goat', 'Pig', 'Horse', 'Rat', 'Mouse', 'Chicken', 'Duck', 'Turtle', 'Lizard', 'Snake', 'Frog'].map(function (n) { return { name: n, custom: false }; }),
      links: {
        rabies: ['Dog', 'Cat', 'Bat', 'Monkey', 'Cattle', 'Carabao', 'Goat', 'Pig', 'Horse'],
        lepto: ['Rat', 'Mouse', 'Dog', 'Pig', 'Cattle', 'Carabao', 'Goat'],
        salmo: ['Chicken', 'Duck', 'Pig', 'Cattle', 'Turtle', 'Lizard', 'Snake', 'Frog']
      },
      sev: JSON.parse(JSON.stringify(SEV)),
      // [name, key sign (1/0), severity, basis]
      symptoms: {
        rabies: sx('rabies', [['Pain or tingling at the bite site', 1, 'Mild'], ['Fear of water (hydrophobia)', 1, 'Severe'], ['Fear of air drafts (aerophobia)', 1, 'Severe'], ['Excess saliva', 1, 'Severe'], ['Fever', 0, 'Mild'], ['Headache', 0, 'Mild'], ['Agitation or anxiety', 0, 'Moderate'], ['Confusion or hallucinations', 0, 'Severe'], ['Difficulty swallowing', 0, 'Severe'], ['Muscle spasms', 0, 'Severe'], ['Paralysis', 0, 'Severe'], ['Trouble sleeping', 0, 'Moderate'], ['Nausea or vomiting', 0, 'Mild']]),
        lepto: sx('lepto', [['Calf muscle pain', 1, 'Mild'], ['Red eyes without discharge', 1, 'Moderate'], ['Jaundice (yellow eyes or skin)', 1, 'Severe'], ['Little or no urine', 1, 'Severe'], ['Fever', 0, 'Mild'], ['Headache', 0, 'Mild'], ['Chills', 0, 'Mild'], ['Nausea or vomiting', 0, 'Moderate'], ['Diarrhea', 0, 'Moderate'], ['Abdominal pain', 0, 'Moderate'], ['Rash', 0, 'Mild'], ['Cough or coughing blood', 0, 'Severe'], ['Bleeding', 0, 'Severe']]),
        salmo: sx('salmo', [['Fever for 3 days or more', 1, 'Moderate'], ['Abdominal pain', 1, 'Moderate'], ['Diarrhea', 1, 'Mild'], ['Rose spots on the trunk', 1, 'Moderate'], ['Fever', 0, 'Mild'], ['Constipation', 0, 'Mild'], ['Nausea or vomiting', 0, 'Mild'], ['Headache', 0, 'Mild'], ['Loss of appetite', 0, 'Mild'], ['Weakness', 0, 'Moderate'], ['Chills', 0, 'Mild'], ['Blood in stool', 0, 'Severe']])
      }
    };
  }
  A.SEV_DEFAULT = SEV;
  A.zooSeed = zooSeed;
  A.allSymptoms = function () { var s = {}; Object.keys(A.db.zoo.symptoms).forEach(function (d) { A.db.zoo.symptoms[d].forEach(function (x) { s[x[0]] = 1; }); }); (A.db.zoo.extraSymptoms || []).forEach(function (x) { s[x] = 1; }); return Object.keys(s).sort(); };
  // Rank diseases for a set of symptoms. Key signs count double.
  A.matchDiseases = function (picked) {
    // match = balance of two things: how much of the disease's picture is seen (key signs weigh 2),
    // and how many of the symptoms seen the disease explains. A short symptom list cannot win on one shared sign.
    return A.db.zoo.diseases.filter(function (d) { return d.active !== false; }).map(function (d) {
      var list = A.db.zoo.symptoms[d.id] || [], total = list.reduce(function (n, x) { return n + (x[1] ? 2 : 1); }, 0);
      var hit = list.filter(function (x) { return picked.indexOf(x[0]) >= 0; }), w = hit.reduce(function (n, x) { return n + (x[1] ? 2 : 1); }, 0);
      var cover = total ? w / total : 0, expl = picked.length ? hit.length / picked.length : 0;
      return { d: d, hit: hit, key: hit.filter(function (x) { return x[1]; }).length, cover: cover, expl: expl, fit: cover + expl ? 2 * cover * expl / (cover + expl) : 0, n: list.length };
    }).sort(function (a, b) { return b.fit - a.fit || b.key - a.key; });
  };
  A.animalsFor = function (dz) { return ((A.db.zoo || {}).links || {})[dz] || []; };
  A.diseaseCfg = function (id) { return ((A.db && A.db.zoo && A.db.zoo.diseases) || []).filter(function (d) { return d.id === id; })[0]; };
  A.customDiseases = function () { return ((A.db && A.db.zoo && A.db.zoo.diseases) || []).filter(function (d) { return !d.core && d.active !== false; }); };
  // Keep A.DISEASES (id -> name) in step with the diseases the CHO added.
  A.syncDiseases = function () {
    Object.keys(A.DISEASES).forEach(function (k) { if (['rabies', 'lepto', 'salmo'].indexOf(k) < 0) delete A.DISEASES[k]; });
    ((A.db && A.db.zoo && A.db.zoo.diseases) || []).forEach(function (d) { if (!d.core) A.DISEASES[d.id] = d.name; });
  };
  // Highest severity among the picked symptoms of one disease.
  A.severityOf = function (dz, picked) {
    var list = ((A.db.zoo.symptoms || {})[dz] || []).filter(function (x) { return picked.indexOf(x[0]) >= 0; }), best = null;
    list.forEach(function (x) { if (!best || A.SEV_LEVELS.indexOf(x[2] || 'Mild') > A.SEV_LEVELS.indexOf(best[2] || 'Mild')) best = x; });
    return best ? { level: best[2] || 'Mild', symptom: best[0], basis: best[3] || '' } : null;
  };
  A.regimens = function () { var r = (A.diseaseCfg('rabies') || {}).regimens; return r || { pepId: [0, 3, 7, 28], pepIm: [0, 3, 7, 14, 28], booster: [0, 3], prep: [0, 7, 21] }; };
  // Days list "0, 3, 7" -> [0, 3, 7]
  A.parseDays = function (t) { return String(t || '').split(/[^0-9]+/).filter(function (x) { return x !== ''; }).map(Number).filter(function (n, i, a) { return n <= 365 && a.indexOf(n) === i; }).sort(function (a, b) { return a - b; }); };

  /* ---------- seed ---------- */
  function seed() {
    var C = A.GEO_CENTROIDS || {};
    var loc = function (b, dx, dy) { var c = C[b] || [6.116, 125.172]; return { lat: +(c[0] + (dy || 0)).toFixed(5), lng: +(c[1] + (dx || 0)).toFixed(5) }; };
    var puroks = {};
    A.BARANGAYS.forEach(function (b) { puroks[b] = [1, 2, 3, 4, 5, 6].map(function (n) { return { name: 'Purok ' + n, sample: true }; }); });
    var db = {
      version: 2, seq: { case: 500, patient: 1200, transfer: 120, dose: 1, note: 1, draft: 33, center: 10 },
      centers: [
        Object.assign({ id: 'A', name: 'Center A', type: 'Private animal bite center', brgy: 'Labangal', purok: 'Purok 2', street: 'National Highway', phone: '(083) 000 0001', hours: 'Mon to Sat, 8 AM to 5 PM', owner: 'Ramon Aquino', ownerMobile: '09170000001', ownerUser: 'coadmin', accredited: true, lto: 'ABTC-XII-2026-0001', ltoValid: '2027-12-31', permit: 'BP-2026-1001', rig: true, clinic: true, active: true }, loc('Labangal', 0.002, 0.001)),
        Object.assign({ id: 'B', name: 'Center B', type: 'Private animal bite center', brgy: 'Lagao', purok: 'Purok 1', street: 'Lagao Road', phone: '(083) 000 0003', hours: 'Mon to Fri, 8 AM to 5 PM', owner: 'Grace Lim', ownerMobile: '09170000002', ownerUser: 'coadminb', accredited: true, lto: 'ABTC-XII-2026-0002', ltoValid: '2027-12-31', permit: 'BP-2026-1002', rig: false, clinic: true, active: true }, loc('Lagao')),
        Object.assign({ id: 'C', name: 'Center C', type: 'Private animal bite center', brgy: 'Bula', purok: 'Purok 3', street: 'Bula Road', phone: '(083) 000 0004', hours: 'Mon to Fri, 8 AM to 12 NN', owner: 'Victor Tan', ownerMobile: '09170000003', ownerUser: 'coadminc', accredited: true, lto: 'ABTC-XII-2026-0003', ltoValid: '2027-06-30', permit: 'BP-2026-1003', rig: false, clinic: true, active: true }, loc('Bula')),
        Object.assign({ id: 'D', name: 'Center D', type: 'Private animal bite center', brgy: 'Apopong', purok: 'Purok 4', street: 'Apopong Road', phone: '(083) 000 0005', hours: 'Mon to Sat, 8 AM to 5 PM', owner: 'Elena Cruz', ownerMobile: '09170000004', ownerUser: 'coadmind', accredited: true, lto: 'ABTC-XII-2026-0004', ltoValid: '2027-12-31', permit: 'BP-2026-1004', rig: true, clinic: true, active: true }, loc('Apopong')),
        Object.assign({ id: 'CHO', name: 'City Health Office ABTC', type: 'Government animal bite center', brgy: 'City Heights', purok: 'Purok 1', street: 'City Hall Compound', phone: '(083) 000 0002', hours: 'Every day, 8 AM to 5 PM', owner: 'Dr. Lourdes Abad (City Government)', ownerMobile: '09170000005', ownerUser: 'coadmincho', accredited: true, lto: 'ABTC-XII-2026-0000', ltoValid: '2027-12-31', permit: 'Government', rig: true, clinic: true, active: true }, loc('City Heights')),
        Object.assign({ id: 'E', name: 'Center E', type: 'Private animal bite center', brgy: 'Calumpang', purok: 'Purok 5', houseNo: 'Lot 7 Blk 2', street: 'Calumpang Highway', phone: '(083) 000 0007', hours: 'Mon to Sat, 8 AM to 5 PM', owner: 'Teresa Gomez', ownerMobile: '09170000007', ownerEmail: 'teresa.gomez@example.ph', ownerSex: 'Female', ownerDob: '1983-05-14', ownerUser: '', accredited: false, lto: '', ltoValid: '', permit: 'BP-2026-1007', rig: false, clinic: true, active: true }, loc('Calumpang', -0.004, 0.002))
      ],
      users: [], patients: [], cases: [], doses: [], transfers: [], notifications: [], alerts: [], audit: [], reports: [],
      lookups: { barangays: A.BARANGAYS.map(function (b) { return { name: b, risk: true, address: true, archived: false }; }), puroks: puroks },
      zoo: zooSeed(),
      stock: { A: { 'PVRV vials': 38, 'PCECV vials': 21, 'ERIG vials': 4, 'Td ampules': 30 } },
      settings: { sms: true, reminderTime: '08:00', reminderDays: 1, timeout: 30, twoFA: true, lockAfter: 5, backup: 'Daily at 2:00 AM', lastBackup: day(-1), riskMethod: 'fixed', riskMid: 0.33, riskHigh: 0.66 },
      model: { trained: day(-8), version: 'v3' }
    };
    function U(username, role, name, cid, sex, dob, brgy, mobile, extra) {
      db.users.push(Object.assign({ username: username, password: '1234', role: role, name: name, centerId: cid, sex: sex, dob: dob, address: { brgy: brgy, purok: 'Purok 1', street: '' }, email: role === 'patient' ? '' : username + '@example.ph', mobile: mobile, active: true, last: day(0) }, extra || {}));
    }
    U('admin', 'admin', 'Maria Santos', 'CHO', 'Female', '1978-04-12', 'City Heights', '09171001000');
    U('coadmin', 'coadmin', 'Ramon Aquino', 'A', 'Male', '1976-09-03', 'Labangal', '09170000001', { prc: '0587001', mid: 'Diaz' });
    U('nurse', 'nurse', 'Bea Santos', 'A', 'Female', '1996-02-20', 'Lagao', '09171002001', { prc: '0612345' });
    U('ken', 'nurse', 'Ken Rivera', 'A', 'Male', '1994-11-11', 'Fatima', '09181002002', { prc: '0623456' });
    U('joy', 'nurse', 'Joy Navarro', 'A', 'Female', '1998-06-30', 'Bula', '09191002003', { prc: '0634567', last: day(-3) });
    U('mae', 'nurse', 'Mae Ocampo', 'A', 'Female', '1991-01-15', 'Calumpang', '09201002004', { prc: '0645678', active: false, last: day(-40) });
    U('coadminb', 'coadmin', 'Grace Lim', 'B', 'Female', '1982-03-08', 'Lagao', '09170000002', { prc: '0587002', last: day(-1) });
    U('coadminc', 'coadmin', 'Victor Tan', 'C', 'Male', '1980-07-21', 'Bula', '09170000003', { prc: '', last: day(-2) });
    U('coadmind', 'coadmin', 'Elena Cruz', 'D', 'Female', '1987-12-02', 'Apopong', '09170000004', { prc: '0587004', last: day(-1) });
    U('coadmincho', 'coadmin', 'Dr. Lourdes Abad', 'CHO', 'Female', '1979-05-19', 'City Heights', '09170000005', { prc: '0587005', position: 'ABTC head for the City Government' });
    U('cesu', 'admin', 'Paolo Reyes', 'CESU', 'Male', '1985-10-10', 'City Heights', '09171007000', { prc: '0587006', position: 'CESU surveillance officer' });
    U('patient', 'patient', 'Juan Dela Cruz', null, 'Male', '1990-03-02', 'Labangal', '09171234567', { patientId: 'P-1182' });
    U('ronnie', 'patient', 'Ronnie Uy', null, 'Male', '2007-07-07', 'Labangal', '09189998888', { patientId: 'P-1190', last: day(-1) });
    U('liza', 'patient', 'Liza Ramos', null, 'Female', '1997-02-14', 'Apopong', '09267778888', { patientId: 'P-1160', last: day(-1) });
    U('rosa', 'patient', 'Rosa Bautista', null, 'Female', '1974-08-21', 'Lagao', '09205556666', { patientId: 'P-1171', last: day(-2) });

    function P(id, last, first, dob, sex, brgy, mobile, cid, account, extra) {
      db.patients.push(Object.assign({ id: id, last: last, first: first, mid: '', dob: dob, sex: sex, civil: 'Single', brgy: brgy, purok: 'Purok ' + (1 + (id.charCodeAt(id.length - 1) % 6)), street: '', mobile: mobile, centerId: cid, account: account, philhealth: '', guardian: null, allergies: 'None known', weight: '', temp: '', created: day(-30) }, extra || {}));
    }
    var G = function (name, rel, mobile, sex) { return { name: name, rel: rel, mobile: mobile, sex: sex, dob: '', address: '' }; };
    P('P-1182', 'Dela Cruz', 'Juan', '1990-03-02', 'Male', 'Labangal', '09171234567', 'A', 'Web account', { philhealth: '12-345678901-2', civil: 'Married', weight: '68', temp: '36.8' });
    P('P-1175', 'Villanueva', 'Mark', '2011-04-10', 'Male', 'City Heights', '09181112222', 'A', 'Web account', { guardian: G('Rita Villanueva', 'Mother', '09181112223', 'Female'), weight: '42', temp: '36.6' });
    P('P-1171', 'Bautista', 'Rosa', '1974-08-21', 'Female', 'Lagao', '09205556666', 'A', 'Web account', { civil: 'Widowed', weight: '61', temp: '36.7' });
    P('P-1168', 'Mendoza', 'Carlo', '2018-01-15', 'Male', 'Lagao', '09173334444', 'A', 'No account', { guardian: G('Ana Mendoza', 'Mother', '09173334444', 'Female'), weight: '22', temp: '37.0' });
    P('P-1160', 'Ramos', 'Liza', '1997-02-14', 'Female', 'Apopong', '09267778888', 'A', 'Web account', { weight: '54', temp: '38.4' });
    P('P-1149', 'Garcia', 'Pedro', '1965-06-30', 'Male', 'Lagao', '09159990000', 'A', 'No account', { civil: 'Married', weight: '74', temp: '36.5' });
    P('P-1140', 'Torres', 'Ana', '1985-09-12', 'Female', 'Fatima', '09184445555', 'A', 'No account', { weight: '58', temp: '36.6' });
    P('P-1133', 'Santos', 'Joel', '2003-05-09', 'Male', 'San Isidro', '09221231234', 'A', 'No account', { weight: '63', temp: '38.9' });
    P('P-1188', 'Flores', 'Nina', '1999-12-01', 'Female', 'Fatima', '09176667777', 'A', 'No account', { weight: '50', temp: '36.9' });
    P('P-1190', 'Uy', 'Ronnie', '2007-07-07', 'Male', 'Labangal', '09189998888', 'A', 'Web account', { guardian: G('Lorna Uy', 'Mother', '09189998880', 'Female'), weight: '57', temp: '38.6' });
    P('P-1187', 'Ramos', 'Marco', '2018-03-03', 'Male', 'Apopong', '09267778888', 'A', 'No account', { guardian: G('Liza Ramos', 'Mother', '09267778888', 'Female'), weight: '20', temp: '38.8' });
    P('P-1191', 'Cruz', 'Ella', '1992-10-10', 'Female', 'Apopong', '09173332211', 'A', 'No account', { weight: '52', temp: '38.2' });
    P('P-1185', 'Gomez', 'Arturo', '1979-02-02', 'Male', 'Bula', '09201112233', 'A', 'No account', { civil: 'Married', weight: '70', temp: '38.5' });
    P('P-1178', 'Pascual', 'Lea', '1995-05-05', 'Female', 'San Isidro', '09204445566', 'A', 'No account', { weight: '49', temp: '38.1' });
    P('P-1170', 'Torres', 'Ben', '1985-01-20', 'Male', 'Lagao', '09157778899', 'A', 'No account', { weight: '72', temp: '38.0' });
    P('P-1192', 'Lim', 'Rafael', '1988-08-08', 'Male', 'Bula', '09190001122', 'A', 'No account', { weight: '66', temp: '36.7' });
    P('P-1012', 'Ramirez', 'Lito', '1980-04-04', 'Male', 'Labangal', '09170009999', 'B', 'No account');
    P('P-0954', 'Lim', 'Sofia', '2001-11-11', 'Female', 'Labangal', '09170008888', 'B', 'No account');
    P('P-0931', 'Tan', 'Noel', '1970-07-17', 'Male', 'Calumpang', '09170007777', 'C', 'No account');
    P('P-0998', 'Ramirez', 'Joy', '1993-03-13', 'Female', 'Apopong', '09170006666', 'D', 'No account');

    function addCase(c) {
      var base = { centerId: 'A', status: 'Submitted', classification: 'Suspect', outcome: 'Ongoing treatment', care: 'Under treatment', createdBy: 'nurse', createdAt: day(0), verifiedBy: '', verifiedAt: '', returnNote: '', data: {}, timeline: [] };
      c = Object.assign(base, c);
      db.cases.push(c);
      return c;
    }
    function rabies(id, pid, off, types, regions, animal, own, status, extra) {
      var p = db.patients.filter(function (x) { return x.id === pid; })[0] || {};
      var f = Object.assign({ date: day(off), brgy: p.brgy, purok: p.purok, place: '', types: types, skinBroken: 'Yes', bleed: types.indexOf('scratch') >= 0 ? 'No' : 'Yes', multi: 'No', regions: regions, wash: 'Yes', desc: '', prior: 'None', history: [], allergy: '', animal: animal, own: own, avax: 'Unknown', observe: 'Yes', behave: 'Yes', astat: 'Alive', reg: 'PEP', vax: 'PVRV', route: 'Intradermal (2-site)', rig: 'Not indicated', tet: 'Td given', abx: 'No', day0: day(off), catOverride: '', overrideWhy: '', notes: '' }, (extra && extra.f) || {});
      var cat = A.rabiesCategory(f);
      if (cat === 'III' && f.rig === 'Not indicated' && !A.priorComplete(f)) f.rig = 'ERIG';
      if (cat === 'I') f.reg = 'None, wash only';
      var c = addCase(Object.assign({ id: id, patientId: pid, disease: 'rabies', status: status, createdAt: day(off), category: cat, data: f, classification: status === 'Verified' ? 'Probable' : 'Suspect' }, (extra && extra.c) || {}));
      if (status === 'Verified') { c.verifiedBy = 'coadmin'; c.verifiedAt = day(Math.min(off + 1, 0)); }
      A.doseDays(f).forEach(function (n) {
        var due = addDays(f.day0, n), st = due < day(0) ? 'Given' : due === day(0) ? (n === 0 ? 'Given' : 'Due') : 'Due';
        if (extra && extra.missed === n) st = 'Missed';
        db.doses.push({ id: 'D' + (db.seq.dose++), caseId: id, patientId: pid, label: (f.reg === 'Booster' ? 'Booster ' : 'Day ') + n, day: n, due: due, status: st, vaccine: f.vax + (f.route === 'Intramuscular' ? ' intramuscular' : ' intradermal'), rig: n === 0 && f.rig !== 'Not indicated' && f.rig !== 'Not available yet' ? f.rig : '', givenBy: st === 'Given' ? 'Bea Santos' : '', givenAt: st === 'Given' ? due : '', reminded: false, centerId: 'A' });
      });
      return c;
    }
    rabies('C-2026-0492', 'P-1182', 0, ['scratch'], ['face'], 'Dog', 'Stray', 'Submitted', { c: { createdBy: 'nurse' }, f: { desc: 'Stray dog scratched his cheek while he was walking home.' } });
    rabies('C-2026-0491', 'P-1168', -1, ['bite'], ['hand_r'], 'Cat', 'Domestic, mixed with strays', 'Returned', { c: { returnNote: 'The animal status is missing. Please add whether the cat is alive.' }, f: { astat: '' } });
    rabies('C-2026-0488', 'P-1175', -3, ['scratch'], ['forearm_l'], 'Dog', 'Domestic, fully caged', 'Verified');
    rabies('C-2026-0486', 'P-1140', -3, ['scratch'], ['hand_l'], 'Dog', 'Domestic, fully caged', 'Verified', { f: { reg: 'Booster', prior: 'Complete PrEP' }, c: { createdBy: 'coadmin' } });
    rabies('C-2026-0483', 'P-1171', -7, ['scratch'], ['hand_r'], 'Cat', 'Stray', 'Verified', { f: { astat: 'Unknown', observe: 'No' } });
    rabies('C-2026-0479', 'P-1149', -28, ['bite'], ['leg_l', 'foot_l'], 'Dog', 'Stray', 'Verified', { f: { route: 'Intramuscular', vax: 'PCECV', multi: 'Yes', history: ['Long-term steroid'] }, c: { createdBy: 'ken' } });
    rabies('C-2026-0480', 'P-1188', -10, ['nibble'], ['leg_r'], 'Dog', 'Domestic, fully caged', 'Verified', { missed: 7 });
    // An older, finished series for Juan so the web portal shows a vaccine history
    rabies('C-2025-0311', 'P-1182', -400, ['bite'], ['thigh_r'], 'Dog', 'Domestic, mixed with strays', 'Verified', { c: { care: 'Recovered', outcome: 'Completed treatment' } });
    addCase({ id: 'DRAFT-0032', patientId: 'P-1192', disease: 'rabies', status: 'Draft', createdBy: 'ken', createdAt: day(0), category: '', data: { date: day(0), brgy: 'Bula', purok: '', types: [], regions: [], animal: '' } });

    function dz(id, pid, disease, off, data, status, care, lab, tl, extra) {
      var c = addCase(Object.assign({ id: id, patientId: pid, disease: disease, status: status, care: care, createdAt: day(off), data: data, timeline: tl }, extra || {}));
      var cl = disease === 'lepto' ? A.classifyLepto(data) : A.classifySalmo(data);
      c.classification = cl[0] === 'Not a case yet' ? 'Suspect' : cl[0];
      if (status === 'Verified') { c.verifiedBy = 'coadmin'; c.verifiedAt = day(off + 1); }
      if (care === 'Recovered') c.outcome = 'Recovered';
      return c;
    }
    function T(off, t) { return { date: day(off), text: t }; }
    dz('C-2026-0490', 'P-1133', 'lepto', -5, { onset: day(-6), fever: 'Yes', common: ['Muscle pain (myalgia)', 'Headache', 'Red eyes, no discharge'], serious: ['Little or no urine'], exp: ['Waded in flood water'], expDate: day(-13), expBrgy: 'San Isidro', expPurok: 'Purok 3', expPlace: 'Rice field', occ: 'Farmer', linked: 'Yes', test: 'RDT', result: 'Positive', specDate: day(-5), treatment: 'Doxycycline' }, 'Submitted', 'Referred', null,
      [T(-5, 'Consult. RDT collected.'), T(-5, 'Doxycycline started'), T(-4, 'RDT positive'), T(-4, 'Referred to Hospital 1: little or no urine')]);
    dz('C-2026-0493', 'P-1190', 'lepto', -1, { onset: day(-2), fever: 'Yes', common: ['Headache', 'Muscle pain (myalgia)'], serious: [], exp: ['Drainage or canal'], expDate: day(-9), expBrgy: 'Labangal', expPurok: 'Purok 5', expPlace: 'Canal', occ: 'Construction', linked: 'No', test: 'RDT', result: 'Pending', specDate: day(-1), treatment: 'Doxycycline', nextVisit: day(3) }, 'Submitted', 'Under treatment', null,
      [T(-1, 'Consult. RDT collected.'), T(-1, 'Doxycycline started')], { createdBy: 'ken' });
    dz('C-2026-0485', 'P-1185', 'lepto', -7, { onset: day(-8), fever: 'Yes', common: ['Headache', 'Muscle pain (myalgia)'], serious: [], exp: ['Waded in flood water'], expDate: day(-12), expBrgy: 'Bula', expPurok: 'Purok 2', expPlace: '', occ: 'Fisher', linked: 'No', test: 'MAT', result: 'Pending', specDate: day(-7), treatment: 'Doxycycline' }, 'Verified', 'Under treatment', null,
      [T(-7, 'Consult. Blood sent for MAT.'), T(-7, 'Doxycycline started'), T(-4, 'Follow-up: getting better, 37.6 °C')]);
    dz('C-2026-0478', 'P-1178', 'lepto', -12, { onset: day(-12), fever: 'Yes', common: ['Headache', 'Muscle pain (myalgia)'], serious: [], exp: ['Waded in flood water'], expDate: day(-18), expBrgy: 'San Isidro', expPurok: 'Purok 1', expPlace: '', occ: 'Other', linked: 'No', test: 'PCR', result: 'Negative', specDate: day(-12), treatment: 'Supportive care' }, 'Verified', 'Recovered', null,
      [T(-12, 'Consult. Blood sent for PCR.'), T(-9, 'PCR negative'), T(-5, 'Recovered')]);
    dz('C-2026-0489', 'P-1160', 'salmo', -4, { onset: day(-7), fever: 'Yes', feverDays: '3 to 6 days', sx: ['Abdominal pain', 'Headache', 'Loss of appetite'], danger: ['None of these'], water: 'Refilling station', waterName: 'Refilling station R-12', food: ['Street food'], others: 'Yes', test: 'Typhidot', result: 'Pending', specDate: day(-4), treatment: 'Antibiotic as prescribed', nextVisit: day(2) }, 'Submitted', 'Under treatment', null,
      [T(-4, 'Consult. Typhidot collected.'), T(-4, 'Antibiotic started')], { createdBy: 'ken' });
    dz('C-2026-0487', 'P-1187', 'salmo', -4, { onset: day(-6), fever: 'Yes', feverDays: '3 to 6 days', sx: ['Abdominal pain', 'Vomiting'], danger: ['Cannot keep fluids down'], water: 'Refilling station', waterName: 'Refilling station R-12', food: ['None'], others: 'Yes', test: 'Blood culture', result: 'Positive', org: 'Salmonella Typhi', specDate: day(-4), treatment: 'Antibiotic as prescribed' }, 'Verified', 'Referred', null,
      [T(-4, 'Consult. Blood culture sent.'), T(-3, 'Getting worse, cannot keep fluids down'), T(-3, 'Referred to Hospital 2'), T(-2, 'Blood culture: Salmonella Typhi')]);
    dz('C-2026-0494', 'P-1191', 'salmo', -2, { onset: day(-3), fever: 'Yes', feverDays: '3 to 6 days', sx: ['Constipation', 'Loss of appetite'], danger: ['None of these'], water: 'Refilling station', waterName: 'Refilling station R-12', food: ['Street food'], others: 'No', test: 'Typhidot', result: 'Positive', specDate: day(-2), treatment: 'Antibiotic as prescribed' }, 'Submitted', 'Under treatment', null,
      [T(-2, 'Consult. Typhidot collected.'), T(-2, 'Typhidot positive'), T(-2, 'Antibiotic started')]);
    dz('C-2026-0476', 'P-1170', 'salmo', -15, { onset: day(-16), fever: 'Yes', feverDays: '3 to 6 days', sx: ['Diarrhea', 'Abdominal pain'], danger: ['None of these'], water: 'Piped (Level III)', food: ['Street food'], others: 'No', test: 'Stool culture', result: 'Positive', org: 'Non-typhoidal Salmonella', specDate: day(-15), treatment: 'Oral rehydration' }, 'Verified', 'Recovered', null,
      [T(-15, 'Consult. Stool culture sent.'), T(-12, 'Non-typhoidal Salmonella'), T(-8, 'Recovered')]);

    // History: verified cases across centers over the last 6 months (for charts, reports and risk)
    var r = 7; function rnd() { r = (r * 9301 + 49297) % 233280; return r / 233280; }
    var cens = ['A', 'B', 'C', 'D', 'CHO'], brgys = A.BARANGAYS, n = 400;
    var regs = ['hand_r', 'hand_l', 'leg_l', 'leg_r', 'forearm_r', 'thigh_l', 'foot_r', 'face'];
    for (var i = 0; i < 260; i++) {
      var off = -Math.floor(rnd() * 175) - 1, cen = cens[Math.floor(rnd() * cens.length)];
      var dzr = rnd(), disease = dzr < 0.86 ? 'rabies' : dzr < 0.95 ? 'lepto' : 'salmo';
      var cat = disease === 'rabies' ? (rnd() < 0.05 ? 'I' : rnd() < 0.62 ? 'II' : 'III') : '';
      var sex = rnd() < 0.55 ? 'Male' : 'Female', agey = Math.floor(rnd() * 70) + 2;
      var hid = 'H-' + (n++);
      db.patients.push({ id: hid, last: 'Record', first: hid, mid: '', dob: (new Date().getFullYear() - agey) + '-06-15', sex: sex, civil: 'Single', brgy: brgys[Math.floor(rnd() * brgys.length)], mobile: '', centerId: cen, account: 'No account', archivedHistory: true, created: day(off) });
      addCase({ id: 'C-' + (2025 + (off < -300 ? 0 : 1)) + '-H' + i, patientId: hid, disease: disease, centerId: cen, status: 'Verified', classification: disease === 'rabies' ? (rnd() < 0.7 ? 'Probable' : 'Confirmed') : (rnd() < 0.5 ? 'Suspect' : 'Confirmed'), outcome: 'Completed treatment', care: 'Recovered', createdAt: day(off), verifiedAt: day(off + 1), verifiedBy: 'coadmin', category: cat, data: disease === 'rabies' ? { animal: rnd() < 0.78 ? 'Dog' : rnd() < 0.9 ? 'Cat' : 'Other', rig: cat === 'III' ? 'ERIG' : 'Not indicated', types: [cat === 'III' ? 'bite' : 'scratch'], regions: [regs[Math.floor(rnd() * regs.length)]] } : {}, history: true });
    }

    // Transfers are between centers only (the receiving center asks, the center that has the record approves).
    db.transfers = [
      { id: 'T-0118', patientId: 'P-1175', from: 'A', to: 'C', reason: 'Moved to Bula', status: 'Pending', date: day(-1), note: '' },
      { id: 'T-0115', patientId: 'P-0954', from: 'B', to: 'A', reason: 'Moved near Center A', status: 'Pending', date: day(-2), note: '' },
      { id: 'T-0109', patientId: 'P-0998', from: 'D', to: 'A', reason: 'Works near Center A', status: 'Approved', date: day(-5), note: '' },
      { id: 'T-0102', patientId: 'P-0931', from: 'C', to: 'B', reason: 'Patient asked', status: 'Declined', date: day(-20), note: 'Patient is mid-series here' }
    ];
    db.patients.forEach(function (p) { if (p.id === 'P-0998') p.centerId = 'A'; });

    db.notifications = [
      { id: 'N2', username: 'patient', type: 'ok', title: 'Day 0 dose recorded', body: 'Your Day 0 dose was recorded by Nurse Bea at Center A.', date: day(0), time: '9:31 AM', read: true },
      { id: 'N3', username: 'patient', type: 'link', title: 'Your web account is linked', body: 'Center A linked your account to case C-2026-0492. Your schedule is now on the patient portal.', date: day(0), time: '9:20 AM', read: true }
    ];
    var m0 = A.month(), m1 = A.month(day(-31)), m2 = A.month(day(-62));
    db.reports = [
      { centerId: 'A', month: m1, status: 'Submitted', at: day(-6), by: 'Ramon Aquino' }, { centerId: 'A', month: m2, status: 'Submitted', at: day(-37), by: 'Ramon Aquino' },
      { centerId: 'B', month: m1, status: 'Submitted', at: day(-7), by: 'Grace Lim' }, { centerId: 'C', month: m1, status: 'Draft' }, { centerId: 'D', month: m1, status: 'Submitted', at: day(-5), by: 'Elena Cruz' },
      { centerId: 'CHO', month: m1, status: 'Submitted', at: day(-8), by: 'Dr. Lourdes Abad' }, { centerId: 'A', month: m0, status: 'Draft' }
    ];
    var au = [
      ['9:42 AM', 'Ramon Aquino', 'Co-Admin', 'Transfer', 'T-0118', 'Request from Center C opened', 'A'],
      ['9:31 AM', 'Bea Santos', 'Nurse', 'Update', 'P-1182', 'Day 0 dose marked given', 'A'],
      ['9:18 AM', 'Bea Santos', 'Nurse', 'Create', 'C-2026-0492', 'New rabies case, Category III', 'A'],
      ['9:10 AM', 'Ramon Aquino', 'Co-Admin', 'Login', '—', 'Signed in', 'A'],
      ['8:55 AM', 'Dr. Lourdes Abad', 'Co-Admin', 'Update', 'C-2026-0471', 'Classification: Probable to Confirmed', 'CHO'],
      ['8:41 AM', 'Maria Santos', 'Admin (CHO/CESU)', 'Create', 'Account', 'Co-Admin account for the owner of Center D', 'CHO'],
      ['8:20 AM', 'CESU Nurse', 'Admin', 'Export', 'Report', 'Last month disease summary, PDF', 'CESU'],
      ['8:02 AM', 'Maria Santos', 'Admin (CHO/CESU)', 'Login', '—', 'Signed in', 'CHO'],
      ['7:31 AM', 'Ken Rivera', 'Nurse', 'Update', 'P-1012', 'Day 7 dose marked given', 'B'],
      ['6:12 AM', 'Juan Dela Cruz', 'Patient', 'Login', '—', 'Signed in, patient portal', 'A'],
      ['12:03 AM', 'System', 'System', 'Delete', 'Sessions', 'Expired sessions cleared', '—']
    ];
    db.audit = au.map(function (a) { return { date: day(0), time: a[0], user: a[1], role: a[2], action: a[3], record: a[4], details: a[5], centerId: a[6] }; });
    return db;
  }

  /* ---------- store ---------- */
  A.load = function () {
    try { var s = localStorage.getItem(KEY); if (s) { A.db = JSON.parse(s); A.syncDiseases(); return; } } catch (e) { /* storage blocked */ }
    A.db = seed(); A.save(); A.syncDiseases();
  };
  A.save = function () { try { localStorage.setItem(KEY, JSON.stringify(A.persistable ? A.persistable(A.db) : A.db)); } catch (e) { /* storage blocked: data lives until refresh */ } };
  A.resetData = function () { A.db = seed(); A.save(); A.syncDiseases(); };

  /* ---------- queries ---------- */
  A.patient = function (id) { return A.db.patients.filter(function (p) { return p.id === id; })[0]; };
  A.pname = function (p) { if (typeof p === 'string') p = A.patient(p); return p ? p.first + ' ' + p.last : '—'; };
  A.caseById = function (id) { return A.db.cases.filter(function (c) { return c.id === id; })[0]; };
  A.center = function (id) { return A.db.centers.filter(function (f) { return f.id === id; })[0] || { name: id || '—' }; };
  A.userBy = function (u) { return A.db.users.filter(function (x) { return x.username === u; })[0]; };
  A.uname = function (u) { var x = A.userBy(u); return x ? x.name : u; };
  A.nextId = function (kind) {
    var s = ++A.db.seq[kind];
    if (kind === 'case') return 'C-' + new Date().getFullYear() + '-' + String(s).padStart(4, '0');
    if (kind === 'patient') return 'P-' + s;
    if (kind === 'transfer') return 'T-0' + s;
    if (kind === 'draft') return 'DRAFT-' + String(s).padStart(4, '0');
    if (kind === 'center') return 'C' + s;
    return kind.toUpperCase() + '-' + s;
  };
  A.log = function (action, record, details) {
    var u = A.user || { name: 'System', role: 'system', centerId: '—' };
    A.db.audit.unshift({ date: A.today(), time: A.now(), user: u.name, role: A.ROLE_NAMES[u.role] || 'System', action: action, record: record || '—', details: details || '', centerId: u.centerId || (u.patientId ? (A.patient(u.patientId) || {}).centerId : '—') || '—' });
    if (A.db.audit.length > 500) A.db.audit.length = 500;
  };
  A.notify = function (username, type, title, body) {
    A.db.notifications.unshift({ id: 'N' + Date.now() + Math.floor(Math.random() * 1000), username: username, type: type, title: title, body: body, date: A.today(), time: A.now(), read: false });
  };
  A.alert = function (centerId, text, link) {
    A.db.alerts.unshift({ id: 'AL' + Date.now(), centerId: centerId, text: text, link: link || '', date: A.today(), time: A.now(), read: false });
  };
  A.patientUser = function (pid) { return A.db.users.filter(function (u) { return u.patientId === pid; })[0]; };
})(window.App);
