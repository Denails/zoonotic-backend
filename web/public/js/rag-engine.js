/* =========================================================
   rag-engine.js — Retrieval-Augmented Generation (RAG) for health advisories.
   Runs fully in the browser, with no internet and no API key.

   1. Clean     : remove repeated page headers and page numbers.
   2. Split     : cut each document into passages of about 110 words.
   3. Embed     : turn each passage into a vector (TF-IDF weights of words
                  and word pairs, hashed into 1,024 dimensions, length 1).
                  Filipino and Cebuano words are mapped to English first
                  (kagat / paak = bite, aso / iro = dog, baha = flood ...).
   4. Store     : the vectors are the vector database (kept in the browser).
   5. Retrieve  : the question gets a vector the same way; the passages with
                  the highest cosine similarity are retrieved.
   6. Generate  : the answer is made only of sentences taken from the
                  retrieved passages, each with its source number. If nothing
                  is similar enough, the system says it does not know.
   In the full system, step 3 can use a sentence-embedding model and step 6
   a language model told to answer only from the retrieved passages.
   ========================================================= */
(function (root) {
  'use strict';
  var R = {};
  R.DIM = 1024;
  R.MIN_SCORE = 0.12;       // below this, the question is not covered by the documents
  R.TARGET_WORDS = 110;

  var STOP = ('a an the and or but if of to in on at by for with from as is are was were be been being it its this that these those there here ' +
    'i me my we our you your he she they them their his her him what which who whom when where why how can could should would will shall may might must ' +
    'do does did done not no yes so than then too very just also about into over under after before during up down out off again more most such only own ' +
    'same other any all each both few some many much one two per via etc ng sa ang mga na ug og si ni kay ba po ko ka ano unsa paano unsaon dapat').split(' ');
  var STOPSET = {}; STOP.forEach(function (w) { STOPSET[w] = 1; });
  // Local words -> English, so a question in Filipino or Cebuano finds the English passage.
  R.SYN = {
    kagat: 'bite', kinagat: 'bite', nakagat: 'bite', paak: 'bite', gipaak: 'bite', napaak: 'bite', kalmot: 'scratch', kinalmot: 'scratch', kalmos: 'scratch', gikalmos: 'scratch',
    aso: 'dog', iro: 'dog', tuta: 'puppy', itoy: 'puppy', pusa: 'cat', iring: 'cat', paniki: 'bat', kabog: 'bat', daga: 'rat', ilaga: 'rat',
    lagnat: 'fever', hilanat: 'fever', sugat: 'wound', samad: 'wound', dugo: 'blood', bakuna: 'vaccine', bakuna_: 'vaccine', turok: 'vaccine', indyeksyon: 'vaccine',
    baha: 'flood', bunok: 'flood', tubig: 'water', ihi: 'urine', putik: 'mud', lapok: 'mud', pagtatae: 'diarrhea', kalibanga: 'diarrhea', tae: 'stool', suka: 'vomit',
    sabon: 'soap', hugas: 'wash', hugasan: 'wash', banlawan: 'wash', ospital: 'hospital', doktor: 'doctor', bata: 'child', anak: 'child', buntis: 'pregnant', mata: 'eye', dilaw: 'yellow',
    bitten: 'bite', biting: 'bite', bites: 'bite', scratched: 'scratch', scratches: 'scratch', dogs: 'dog', cats: 'cat', bats: 'bat', rats: 'rat', rodents: 'rat', rodent: 'rat',
    flooding: 'flood', floods: 'flood', flooded: 'flood', vaccinated: 'vaccine', vaccination: 'vaccine', vaccines: 'vaccine', vaccinate: 'vaccine', shots: 'vaccine', shot: 'vaccine', jab: 'vaccine', anti: 'vaccine',
    diarrhoea: 'diarrhea', feces: 'stool', faeces: 'stool', typhoid: 'typhoid', salmonella: 'salmonellosis', lepto: 'leptospirosis', immunoglobulin: 'rig', antirabies: 'rabies', pregnancy: 'pregnant', buntis_: 'pregnant', hrig: 'rig', erig: 'rig'
  };
  function stem(w) {
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ied$|ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$|us$|is$/.test(w)) return w.slice(0, -1);
    return w;
  }
  R.tokens = function (s) {
    var out = [];
    String(s || '').toLowerCase().replace(/ñ/g, 'n').split(/[^a-z0-9]+/).forEach(function (w) {
      if (!w || w.length < 2 || STOPSET[w]) return;
      if (R.SYN[w]) w = R.SYN[w];
      out.push(stem(w));
    });
    return out;
  };
  function hash(s, seed) { var h = 2166136261 ^ seed; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function features(text) {
    var t = R.tokens(text), f = {};
    t.forEach(function (w, i) { f[w] = (f[w] || 0) + 1; if (i) { var b = t[i - 1] + '_' + w; f[b] = (f[b] || 0) + 1; } });
    return f;
  }

  /* ---------- 1 and 2: clean and split ---------- */
  R.clean = function (text) {
    var lines = String(text || '').replace(/\r/g, '').replace(/\f/g, '\n').replace(/[•●▪–]/g, ' ').split('\n');
    var count = {};
    lines.forEach(function (l) { var k = l.trim(); if (k) count[k] = (count[k] || 0) + 1; });
    lines = lines.map(function (l) { var k = l.trim(); return (count[k] >= 3 && k.length < 120) || /^(page\s*)?\d{1,3}(\s*of\s*\d+)?$/i.test(k) ? '' : k; });
    var paras = [], cur = [];
    lines.forEach(function (l) { if (!l) { if (cur.length) { paras.push(cur.join(' ')); cur = []; } } else cur.push(l); });
    if (cur.length) paras.push(cur.join(' '));
    return paras.map(function (p) { return p.replace(/(\w)- (\w)/g, '$1$2').replace(/\s+/g, ' ').trim(); }).filter(Boolean);
  };
  R.sentences = function (p) { return p.split(/(?<=[.!?;])\s+(?=[A-Z0-9("])/).map(function (s) { return s.trim(); }).filter(Boolean); };
  R.split = function (text) {
    var units = [];
    R.clean(text).forEach(function (p) { R.sentences(p).forEach(function (s) { units.push(s); }); });
    var chunks = [], cur = [], n = 0, wc = function (s) { return s.split(/\s+/).length; };
    units.forEach(function (u) {
      cur.push(u); n += wc(u);
      if (n >= R.TARGET_WORDS) {
        chunks.push(cur.join(' '));
        var last = cur[cur.length - 1]; // overlap: carry a short last sentence into the next passage
        cur = wc(last) < 30 ? [last] : []; n = cur.length ? wc(last) : 0;
      }
    });
    if (cur.length && (n > 25 || !chunks.length)) chunks.push(cur.join(' '));
    else if (cur.length) chunks[chunks.length - 1] += ' ' + cur.slice(1).join(' ');
    return chunks.map(function (c) { return c.trim(); }).filter(function (c) { return c.split(/\s+/).length >= 8; });
  };

  /* ---------- 3 and 4: embed and store ---------- */
  // store = { passages: [{id, doc, n, text, vec:{i:v}}], idf: {feature: weight}, N }
  R.embedWith = function (f, idf) {
    var v = {}, norm = 0;
    Object.keys(f).forEach(function (k) {
      var w = (1 + Math.log(f[k])) * (idf[k] || idf.__unknown || 1);
      var h = hash(k, 7), i = h % R.DIM, sign = (hash(k, 13) & 1) ? 1 : -1;
      v[i] = (v[i] || 0) + sign * w;
    });
    Object.keys(v).forEach(function (i) { norm += v[i] * v[i]; });
    norm = Math.sqrt(norm) || 1;
    var out = {}; Object.keys(v).forEach(function (i) { var x = v[i] / norm; if (Math.abs(x) > 1e-4) out[i] = Math.round(x * 10000) / 10000; });
    return out;
  };
  // Builds the whole index from the documents. docs: [{id, title, text, active}]
  R.index = function (docs) {
    var t0 = Date.now(), raw = [];
    docs.filter(function (d) { return d.active !== false; }).forEach(function (d) {
      R.split(d.text).forEach(function (text, n) { raw.push({ id: d.id + '-' + (n + 1), doc: d.id, n: n + 1, text: text, f: features(text) }); });
    });
    var df = {}, N = raw.length;
    raw.forEach(function (p) { Object.keys(p.f).forEach(function (k) { df[k] = (df[k] || 0) + 1; }); });
    var idf = { __unknown: Math.log((N + 1) / 1) + 1 };
    Object.keys(df).forEach(function (k) { idf[k] = Math.round((Math.log((N + 1) / (df[k] + 1)) + 1) * 1000) / 1000; });
    var passages = raw.map(function (p) { return { id: p.id, doc: p.doc, n: p.n, text: p.text, vec: R.embedWith(p.f, idf) }; });
    return { passages: passages, idf: idf, N: N, dim: R.DIM, ms: Date.now() - t0, at: new Date().toISOString() };
  };
  R.embed = function (text, store) { return R.embedWith(features(text), store.idf); };
  function dot(a, b) { var s = 0; for (var k in a) if (b[k] !== undefined) s += a[k] * b[k]; return s; }
  R.cosine = dot; // both vectors already have length 1

  /* ---------- 5: retrieve ---------- */
  R.diseaseOf = function (q) {
    var t = ' ' + R.tokens(q).join(' ') + ' ';
    if (/ (rabies|bite|dog|cat|puppy|bat|scratch|rig|abtc|pep) /.test(t)) return 'rabies';
    if (/ (leptospirosis|flood|rat|urine|mud|doxycycline) /.test(t)) return 'lepto';
    if (/ (salmonellosis|typhoid|diarrhea|stool|food|ors) /.test(t)) return 'salmo';
    return '';
  };
  R.search = function (q, store, docs, k) {
    var qv = R.embed(q, store), dz = R.diseaseOf(q), byId = {};
    (docs || []).forEach(function (d) { byId[d.id] = d; });
    var hits = store.passages.map(function (p) {
      var s = dot(qv, p.vec), d = byId[p.doc];
      if (dz && d && d.disease === dz) s *= 1.15; // small boost for the disease the question is about
      return { p: p, score: s, doc: d };
    }).filter(function (h) { return h.score > 0; }).sort(function (a, b) { return b.score - a.score; });
    return hits.slice(0, k || 4);
  };

  /* ---------- 6: generate (grounded, extractive) ---------- */
  function goodSentence(s) { var w = s.split(/\s+/).length; return w >= 6 && w <= 60 && /^[A-Z"(]/.test(s) && /[.!?]$/.test(s); }
  function overlap(a, b) { var A = R.tokens(a), B = {}; R.tokens(b).forEach(function (w) { B[w] = 1; }); var n = A.filter(function (w) { return B[w]; }).length; return n / (A.length || 1); }
  // Text copied from PDF tables is often broken ("... OR ii) biting animal ..."). Such sentences rank lower.
  function messy(s) { var w = s.split(/\s+/), caps = w.filter(function (x) { return /^[A-Z]{2,}/.test(x); }).length; return / OR | AND |\b[ivx]+\)|^\d+\.|\*/.test(s) || caps / w.length > 0.2; }
  function coverage(qt, text) { if (!qt.length) return 0; var T = {}; R.tokens(text).forEach(function (w) { T[w] = 1; }); return qt.filter(function (w) { return T[w]; }).length / qt.length; }
  R.compose = function (q, hits, store, max) {
    var qv = R.embed(q, store), qt = R.tokens(q), cands = [];
    hits.slice(0, 3).forEach(function (h, hi) {
      R.sentences(h.p.text).filter(goodSentence).forEach(function (s) {
        var cov = coverage(qt, s); if (!cov) return;
        var sc = dot(qv, R.embed(s, store)) * 0.6 + cov * 0.25 + h.score * 0.15;
        if (messy(s)) sc *= 0.6;
        cands.push({ text: s, cite: hi + 1, score: sc });
      });
    });
    cands.sort(function (a, b) { return b.score - a.score; });
    var pick = [], best = cands.length ? cands[0].score : 0;
    cands.forEach(function (c) { if (pick.length < (max || 3) && c.score >= best * 0.55 && !pick.some(function (p) { return overlap(c.text, p.text) > 0.6; })) pick.push(c); });
    return pick;
  };
  // Safety rules that send the person to a center. They are fixed rules, not generated text.
  R.REFERRALS = [
    { id: 'bite', expand: 'wash wound soap water 15 minutes go animal bite center immediately', test: /\b(bit|bite|bitten|biting|kagat|kinagat|nakagat|paak|gipaak|napaak|scratch|scratched|kalmot|kinalmot|kalmos|gikalmos|lick|licked|dila|dinilaan)\b/i, level: 'today', text: 'Wash the wound with soap and running water for 15 minutes, then go to the nearest animal bite center today. Do not wait for symptoms.', centers: 'abtc' },
    { id: 'danger', test: /\b(hydrophobia|fear of water|takot sa tubig|jaundice|yellow (eyes|skin)|naninilaw|dilaw|blood in (the )?stool|bloody stool|coughing blood|cough(ing)? up blood|difficulty (of )?breathing|hirap huminga|no urine|little urine|seizure|kombulsyon|unconscious|nawalan ng malay)\b/i, level: 'now', text: 'This can be a danger sign. Go to the nearest hospital now.', centers: 'hospital' },
    { id: 'floodfever', expand: 'fever after wading flood water consult doctor leptospirosis', test: /\b(fever|lagnat|hilanat)\b[\s\S]*\b(flood|baha|wad|lusong|nilusong)|\b(flood|baha|wad|lusong)\w*\b[\s\S]*\b(fever|lagnat|hilanat)\b/i, level: 'today', text: 'Fever within 2 weeks after flood water can be leptospirosis. See a doctor or go to the health center today, and say you were in flood water.', centers: 'health' },
    { id: 'fever3', test: /\b(fever|lagnat|hilanat)\b[\s\S]*\b(3|three|tatlo|four|five|week|semana)\b/i, level: 'soon', text: 'Fever for 3 days or more needs a doctor. Go to the health center.', centers: 'health' }
  ];
  R.referral = function (q) { for (var i = 0; i < R.REFERRALS.length; i++) if (R.REFERRALS[i].test.test(q)) return R.REFERRALS[i]; return null; };
  // query: the question, plus (for a safety rule) the words of what to do, so the right passages are found
  R.answer = function (q, store, docs) {
    var ref = R.referral(q), query = ref && ref.expand ? q + ' ' + ref.expand : q;
    var hits = R.search(query, store, docs, 4), qt = R.tokens(q).filter(function (w, i, a) { return a.indexOf(w) === i; });
    var cov = hits.length ? coverage(qt, hits.slice(0, 3).map(function (h) { return h.p.text; }).join(' ')) : 0;
    var out = { hits: hits.slice(0, 3), referral: ref, sentences: [], top: hits[0] ? hits[0].score : 0, coverage: cov, query: query };
    // not covered: low similarity, or most words of the question are not in the passages
    if (!hits.length || hits[0].score < R.MIN_SCORE || cov < 0.5) { out.status = 'not_found'; return out; }
    out.sentences = R.compose(query, hits, store, 3);
    out.status = out.sentences.length ? 'answered' : 'passage';   // 'passage': quote the passage itself
    return out;
  };
  // Draft advisory for an early warning: retrieve what to do for that disease
  R.ADVICE_QUERY = {
    rabies: 'prevent dog bites vaccinate dogs every year wash wound soap water 15 minutes go to animal bite center immediately do not wait observe dog 14 days',
    lepto: 'avoid wading flood water wear boots fever after flood consult doctor immediately prevent leptospirosis rats',
    salmo: 'drink safe boiled water wash hands soap before eating diarrhea fever consult doctor oral rehydration'
  };
  R.draft = function (dz, store, docs) {
    var q = R.ADVICE_QUERY[dz] || dz, hits = R.search(q, store, docs, 8).filter(function (h) { return !h.doc || h.doc.disease === dz; });
    var pick = R.compose(q, hits, store, 4);
    return { hits: hits.slice(0, 3), sentences: pick };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = R;
  else { root.App = root.App || {}; root.App.RAG = R; }
})(typeof window !== 'undefined' ? window : this);
