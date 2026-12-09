/* =========================================================
   rag.js — Health Advisories (RAG): knowledge base of official health
   documents, a vector index, grounded answers with sources, advisory
   drafts from early warnings, and "Ask a health question" for patients.
   The engine is js/rag-engine.js; the starting documents are js/kb.js.
   ========================================================= */
(function (A) {
  'use strict';
  const e = A.esc, R = A.RAG;
  const DZL = { rabies: 'Rabies', lepto: 'Leptospirosis', salmo: 'Salmonellosis', other: 'General' };
  const DZN = { rabies: 'rabies (animal bites)', lepto: 'leptospirosis', salmo: 'salmonellosis' };

  /* ---------- storage ---------- */
  function rag() {
    if (!A.db.rag) {
      A.db.rag = { docs: (A.KB_SEED || []).map(d => Object.assign({ active: true, addedAt: A.today(), addedBy: 'System' }, d)), store: null, questions: [], drafts: [], seq: 10 };
      reindex(true);
      seedQuestions();
    }
    return A.db.rag;
  }
  A.ragDb = rag;
  function reindex(quiet) {
    const g = A.db.rag;
    g.store = R.index(g.docs);
    g.docs.forEach(d => { d.passages = d.active === false ? 0 : g.store.passages.filter(p => p.doc === d.id).length; d.indexedAt = A.today(); d.changed = false; });
    if (!quiet) A.log('Update', 'Knowledge base', 'Re-indexed ' + g.store.N + ' passages from ' + g.docs.filter(d => d.active !== false).length + ' documents');
    return g.store;
  }
  const docById = id => rag().docs.find(d => d.id === id);

  /* ---------- asking ---------- */
  function ask(q, who) {
    const g = rag(), a = R.answer(q, g.store, g.docs);
    const rec = { id: 'Q' + (++g.seq), q, at: A.today(), time: A.now(), who: who || (A.user ? A.user.name : 'Guest'), role: A.user ? A.user.role : 'guest', status: a.status, referral: a.referral ? a.referral.id : '', top: a.top, sources: a.hits.map(h => h.p.id) };
    g.questions.unshift(rec); if (g.questions.length > 300) g.questions.length = 300;
    return a;
  }
  A.ragAsk = ask;
  function seedQuestions() {
    [['Nakagat ako ng aso, ano dapat gawin?', 'Juan Dela Cruz'], ['How often should my dog be vaccinated?', 'Liza Ramos'], ['I have fever after wading in flood water', 'Ronnie Diaz'], ['How do I make drinking water safe?', 'Rosa Lim'], ['Gipaak ko sa iro', 'Juan Dela Cruz'], ['What is the best phone to buy?', 'Guest']]
      .forEach(x => { const a = R.answer(x[0], A.db.rag.store, A.db.rag.docs); A.db.rag.questions.push({ id: 'Q' + (++A.db.rag.seq), q: x[0], at: A.today(), time: '9:0' + A.db.rag.seq % 10 + ' AM', who: x[1], role: 'patient', status: a.status, referral: a.referral ? a.referral.id : '', top: a.top, sources: a.hits.map(h => h.p.id), sample: true }); });
  }

  // nearest places for a referral: accredited, active centers (the patient's own center first)
  function referralCenters(ref) {
    const mine = A.user && A.user.patientId && A.patient(A.user.patientId) ? A.patient(A.user.patientId).centerId : null;
    let cs = A.db.centers.filter(c => c.clinic && c.active && c.accredited);
    if (ref.centers === 'abtc') cs = cs.sort((a, b) => (b.id === mine) - (a.id === mine) || (b.rig === true) - (a.rig === true));
    return cs.slice(0, 3);
  }

  // The answer card, shared by the Admin test panel and the patient portal
  function answerCard(q, a, opts) {
    opts = opts || {};
    const ref = a.referral;
    const refBox = ref ? '<div class="ref-box ' + (ref.level === 'now' ? 'now' : '') + '" role="alert"><b>' + (ref.level === 'now' ? 'Go now' : ref.level === 'today' ? 'Go to a center today' : 'See a doctor') + '</b><span>' + e(ref.text) + '</span>' +
      (ref.centers !== 'hospital' ? '<ul class="ref-centers">' + referralCenters(ref).map(c => '<li><b>' + e(c.name) + '</b> · ' + e(A.addrText ? A.addrText(c) : c.brgy) + ' · ' + e(c.hours || '') + ' · ' + e(c.phone || '') + (c.rig ? ' · has RIG (Rabies Immune Globulin)' : '') + '</li>').join('') + '</ul>' : '') +
      '<span class="small muted">Safety rule, always shown for this kind of question.</span></div>' : '';
    let body;
    if (a.status === 'not_found') body = '<p style="margin:0">I could not find this in the official health documents of the City Health Office, so I will not guess. Please ask a health worker at your center' + (ref ? '' : ' or call the City Health Office') + '.</p>';
    else if (a.status === 'passage') body = '<p style="margin:0" class="small muted">From the document:</p><blockquote class="quote">' + e(a.hits[0].p.text) + ' <sup>[1]</sup></blockquote>';
    else body = '<ul class="ans">' + a.sentences.map(s => '<li>' + e(s.text) + ' <sup>[' + s.cite + ']</sup></li>').join('') + '</ul>';
    const srcs = a.status === 'not_found' ? '' : '<div class="srcs"><span class="small muted">Sources</span><ol>' + a.hits.map((h, i) => {
      const d = h.doc || docById(h.p.doc) || {};
      return '<li><b>[' + (i + 1) + ']</b> ' + e(d.title || h.p.doc) + ' · ' + e(d.source || '') + ', passage ' + h.p.n + (opts.debug ? ' · similarity ' + h.score.toFixed(3) : '') + (opts.debug ? '<details><summary class="small">Show passage</summary><p class="small passage">' + e(h.p.text) + '</p></details>' : '') + '</li>';
    }).join('') + '</ol></div>';
    return '<div class="answer"><p class="small muted" style="margin:0">You asked: <b>' + e(q) + '</b></p>' + refBox + body + srcs +
      '<p class="small muted" style="margin:0">' + (a.status === 'not_found' ? '' : 'Every sentence above is copied from the documents listed, with its source number. ') + 'This is health information, not a diagnosis.</p></div>';
  }
  A.ragAnswerCard = answerCard;

  /* ---------- advisory drafts from early warnings ---------- */
  function syncDrafts() {
    const g = rag(), M = A.mlDb ? A.mlDb() : null; if (!M) return;
    M.alerts.filter(al => al.status !== 'Dismissed').forEach(al => {
      if (g.drafts.some(d => d.alertId === al.id)) return;
      const dr = R.draft(al.dz, g.store, g.docs), month = A.ML.monthName(al.target);
      const body = 'The City Health Office expects more ' + DZN[al.dz] + ' cases than usual in Barangay ' + al.brgy + ' in ' + month + '.' +
        (al.factors && al.factors.length ? ' Main reasons from the risk model: ' + al.factors.map(f => f.toLowerCase()).join(', ') + '.' : '') +
        '\n\nWhat to do:\n' + dr.sentences.map(s => '- ' + s.text + ' [' + s.cite + ']').join('\n') +
        '\n\nFor questions, go to the nearest health center or animal bite center.';
      g.drafts.unshift({ id: 'AD' + (++g.seq), alertId: al.id, dz: al.dz, brgy: al.brgy, target: al.target, pHigh: al.pHigh, title: 'Health advisory: ' + DZL[al.dz] + ' in ' + al.brgy + ', ' + month, body, sources: dr.hits.map(h => h.p.id), status: 'Draft', at: A.today() });
    });
  }
  function draftModal(id) {
    const g = rag(), d = g.drafts.find(x => x.id === id);
    A.modal({
      wide: true, state: {},
      render: () => '<h2>Review advisory</h2><p class="sub">Written from the knowledge base for the early warning in ' + e(d.brgy) + ' (P(High) ' + Math.round(d.pHigh * 100) + '%). Edit it if needed, then approve it to send it to the barangay health workers.</p>' +
        '<form data-submit="approve" novalidate style="display:flex;flex-direction:column;gap:12px">' + A.field('title', 'Title', d.title, { full: true }) + A.field('body', 'Advisory', d.body, { type: 'textarea', rows: 12, full: true }) +
        '<div class="srcs"><span class="small muted">Sources used</span><ol>' + d.sources.map((pid, i) => { const p = g.store.passages.find(x => x.id === pid), doc = p && docById(p.doc); return '<li><b>[' + (i + 1) + ']</b> ' + e(doc ? doc.title : pid) + (p ? ', passage ' + p.n : '') + '</li>'; }).join('') + '</ol></div>' +
        '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Close</button>' + (d.status === 'Draft' ? '<button type="button" class="btn btn-ghost" data-act="discard">Discard</button><button class="btn btn-primary">Approve and send</button>' : '') + '</div></form>',
      actions: {
        approve: v => {
          if (!v.title || !v.body) return;
          Object.assign(d, { title: v.title, body: v.body, status: 'Sent', approvedBy: A.user.name, approvedAt: A.today() });
          A.db.notifications.unshift({ id: 'N' + Date.now(), username: '*', brgy: d.brgy, type: 'advisory', title: d.title, body: d.body, date: A.today(), time: A.now(), read: false });
          const al = A.mlDb().alerts.find(a => a.id === d.alertId); if (al && al.status === 'Open') { al.status = 'Sent'; al.sentAt = A.today(); al.sentBy = A.user.name; }
          A.log('Create', 'Health advisory', 'Approved and sent: ' + d.title);
          A.closeModal(); A.save(); A.render(); A.toast('Advisory sent to ' + d.brgy);
        },
        discard: () => { d.status = 'Discarded'; A.log('Delete', 'Health advisory', 'Discarded draft for ' + d.brgy); A.closeModal(); A.save(); A.render(); }
      }
    });
  }

  /* ---------- upload / replace / view ---------- */
  function loadPdfJs() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    const add = src => new Promise((ok, bad) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => bad(new Error('Could not load ' + src)); document.head.appendChild(s); });
    // the worker script is loaded on the page too, so PDFs also open when index.html is opened from a folder
    return add('vendor/pdfjs/pdf.min.js').then(() => add('vendor/pdfjs/pdf.worker.min.js')).then(() => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdfjs/pdf.worker.min.js'; return window.pdfjsLib; });
  }
  function readFile(f) {
    if (/\.pdf$/i.test(f.name)) {
      return loadPdfJs().then(lib => f.arrayBuffer().then(buf => lib.getDocument({ data: buf }).promise)).then(pdf => {
        const pages = []; let ch = Promise.resolve();
        for (let i = 1; i <= pdf.numPages; i++) ch = ch.then(() => pdf.getPage(i)).then(pg => pg.getTextContent()).then(tc => {
          let out = '', lastY = null;
          tc.items.forEach(it => { const y = it.transform ? Math.round(it.transform[5]) : null; if (lastY !== null && y !== lastY) out += '\n'; out += it.str; if (it.hasEOL) out += '\n'; lastY = y; });
          pages.push(out);
        });
        return ch.then(() => pages.join('\n\n'));
      });
    }
    if (/\.(txt|md|csv)$/i.test(f.name)) return f.text();
    return Promise.reject(new Error('Use a PDF, TXT or MD file. For Word files, save as PDF first.'));
  }
  function docModal(existing) {
    A.modal({
      state: { err: '', busy: false },
      render: s => '<h2>' + (existing ? 'Replace document' : 'Upload document') + '</h2><p class="sub">' + (existing ? 'The new file replaces the text of "' + e(existing.title) + '". Its passages are rebuilt.' : 'Add an official health document. It is split into passages, embedded and added to the vector database.') + '</p>' +
        '<form data-submit="save" novalidate style="display:flex;flex-direction:column;gap:12px"><div class="form-grid">' +
        A.field('title', 'Title', (s.vals || {}).title || (existing ? existing.title : ''), { req: true, full: true }) +
        A.field('source', 'Source', (s.vals || {}).source || (existing ? existing.source : ''), { req: true, ph: 'DOH, WHO, CHO, PSMID' }) +
        A.field('disease', 'Disease', (s.vals || {}).disease || (existing ? existing.disease : ''), { req: true, options: [['rabies', 'Rabies'], ['lepto', 'Leptospirosis'], ['salmo', 'Salmonellosis'], ['other', 'General']] }) +
        A.field('year', 'Year', (s.vals || {}).year || (existing ? existing.year : ''), { type: 'number', attrs: 'min="1990" max="2100"' }) +
        '<label class="field full" for="docfile"><span>File (PDF, TXT or MD) *</span><input class="inp" id="docfile" name="file" type="file" accept=".pdf,.txt,.md,application/pdf,text/plain"></label>' +
        A.field('paste', 'Or paste the text', (s.vals || {}).paste || '', { type: 'textarea', rows: 4, full: true }) + '</div>' +
        (s.err ? '<p class="err-text" role="alert">' + e(s.err) + '</p>' : '') +
        '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Cancel</button><button class="btn btn-primary"' + (s.busy ? ' disabled' : '') + '>' + (s.busy ? 'Reading and indexing…' : existing ? 'Replace and re-index' : 'Upload and index') + '</button></div></form>',
      actions: {
        save: (v, form) => {
          const m = A.modalState, f = form.querySelector('#docfile').files[0];
          const miss = A.missing(v, ['title', 'source', 'disease']);
          if (miss.length) { m.state.err = 'Fill in the title, source and disease.'; A.renderModal(); return; }
          if (!f && !v.paste) { m.state.err = 'Choose a file or paste the text.'; A.renderModal(); return; }
          m.state.busy = true; m.state.err = ''; A.renderModal();
          (f ? readFile(f) : Promise.resolve(v.paste)).then(text => {
            if (String(text).split(/\s+/).length < 30) throw new Error('Too little text was found. If the PDF is a scanned image, it needs OCR (text recognition) first.');
            const g = rag();
            let d = existing;
            if (!d) { d = { id: 'D' + (++g.seq), active: true, kind: 'official', addedAt: A.today(), addedBy: A.user.name }; g.docs.push(d); }
            Object.assign(d, { title: v.title, source: v.source, disease: v.disease, year: v.year, text: String(text), file: f ? f.name : 'Pasted text', kind: 'official', note: '', replacedAt: existing ? A.today() : undefined });
            const st = reindex(true);
            A.log(existing ? 'Update' : 'Create', 'Knowledge base', (existing ? 'Replaced ' : 'Uploaded ') + d.title + ': ' + d.passages + ' passages');
            A.closeModal(); A.save(); A.render(); A.toast(d.passages + ' passages from "' + d.title + '" indexed (' + st.N + ' in total, ' + st.ms + ' ms)');
          }).catch(err => { m.state.busy = false; m.state.err = err.message || String(err); A.renderModal(); });
        }
      }
    });
  }
  function viewModal(d) {
    const ps = rag().store.passages.filter(p => p.doc === d.id);
    A.modal({ wide: true, render: () => '<h2>' + e(d.title) + '</h2><p class="sub">' + e(d.source) + (d.year ? ', ' + e(d.year) : '') + ' · ' + e(d.file || '') + ' · ' + ps.length + ' passages' + (d.note ? '. ' + e(d.note) : '') + '</p>' +
      '<div class="passages">' + ps.map(p => '<div class="passage-row"><span class="small muted">Passage ' + p.n + ' · ' + p.text.split(/\s+/).length + ' words · ' + Object.keys(p.vec).length + ' non-zero values of ' + R.DIM + '</span><p>' + e(p.text) + '</p></div>').join('') + '</div>' +
      '<div class="foot"><button type="button" class="btn btn-ghost" data-act="__close">Close</button></div>', actions: {} });
  }

  /* ---------- the Admin page ---------- */
  A.routes['/cho/advisories'] = {
    roles: ['admin'], layout: 'staff', nav: 'advisories', title: 'Health Advisories',
    enter() { syncDrafts(); },
    render() {
      const g = rag(), s = A.ui.adv || (A.ui.adv = { q: '' });
      const mon = A.month(), qm = g.questions.filter(q => (q.at || '').slice(0, 7) === mon), refd = qm.filter(q => q.referral).length;
      const drafts = g.drafts.filter(d => d.status === 'Draft'), active = g.docs.filter(d => d.active !== false);
      return A.pageHead('Health Advisories (RAG)', 'The knowledge base of official health documents. The system splits each document into passages, turns them into embeddings, and stores them in the vector database. Advisories are written only from these passages.',
        '<button class="btn btn-outline" data-act="reindex">Re-index all</button><button class="btn btn-primary" data-act="upload">Upload document</button>') +
        '<div class="metric-grid">' + [['Documents', active.length, active.length === g.docs.length ? 'All active' : (g.docs.length - active.length) + ' inactive'], ['Passages indexed', g.store.N, 'Vector database'], ['Questions this month', qm.length, refd + ' referred to a center'], ['Drafts to review', drafts.length, 'From early warnings']]
          .map((x, i) => '<div class="metric' + (i === 3 && x[1] ? ' hot' : '') + '"><span>' + x[0] + '</span><b>' + x[1] + '</b><em>' + x[2] + '</em></div>').join('') + '</div>' +
        '<section class="card"><div class="card-title"><h2>Knowledge base</h2><span class="small muted">Last indexed ' + e(A.fmt(g.store.at.slice(0, 10))) + ' · ' + g.store.N + ' passages · ' + g.store.ms + ' ms</span></div>' +
        '<div class="table-wrap"><table class="t"><thead><tr><th>Document</th><th>Source</th><th>Disease</th><th>Year</th><th class="num">Passages</th><th>Status</th><th class="num">Action</th></tr></thead><tbody>' +
        g.docs.map(d => '<tr><td style="font-weight:500;max-width:340px">' + e(d.title) + (d.kind === 'summary' ? '<span class="sub2">' + A.badge('Summary', 'orange') + ' Replace with the official file</span>' : '') + '</td><td>' + e(d.source) + '</td><td>' + e(DZL[d.disease] || d.disease) + '</td><td>' + e(d.year || '—') + '</td><td class="num">' + (d.passages || 0) + '</td><td>' + (d.active === false ? A.badge('Inactive', 'grey') : A.badge('Indexed', 'green')) + '</td>' +
          '<td><div class="row-actions" style="flex-direction:column;align-items:flex-end;gap:6px"><button class="btn btn-outline btn-sm" data-act="view" data-id="' + d.id + '">View</button><button class="btn btn-outline btn-sm" data-act="replace" data-id="' + d.id + '">Replace</button><button class="btn btn-ghost btn-sm" data-act="toggle" data-id="' + d.id + '">' + (d.active === false ? 'Turn on' : 'Turn off') + '</button></div></td></tr>').join('') +
        '</tbody></table></div></section>' +
        '<section class="card"><div class="card-title"><h2>Drafts to review</h2><span class="small muted">One draft for each early warning from the risk map</span></div>' +
        (g.drafts.length ? '<div class="table-wrap"><table class="t"><thead><tr><th>Advisory</th><th>Barangay</th><th>Month</th><th>P(High)</th><th>Status</th><th class="num">Action</th></tr></thead><tbody>' +
          g.drafts.slice(0, 12).map(d => '<tr><td style="font-weight:500">' + e(d.title) + '</td><td>' + e(d.brgy) + '</td><td>' + e(A.ML.monthName(d.target)) + '</td><td>' + Math.round(d.pHigh * 100) + '%</td><td>' + A.badge(d.status, d.status === 'Draft' ? 'orange' : d.status === 'Sent' ? 'green' : 'grey') + '</td><td class="num"><button class="btn ' + (d.status === 'Draft' ? 'btn-primary' : 'btn-ghost') + ' btn-sm" data-act="draft" data-id="' + d.id + '">' + (d.status === 'Draft' ? 'Review' : 'Open') + '</button></td></tr>').join('') + '</tbody></table></div>'
          : '<p class="muted" style="margin:0">No early warnings right now. Drafts appear here when the risk model raises one.</p>') + '</section>' +
        '<div class="split"><section class="card"><h2>Try a question</h2><p class="small muted" style="margin:0">Ask the way a patient would, in English, Filipino or Cebuano. You see the passages that were found and their similarity.</p>' +
        '<form data-submit="ask" novalidate class="ask-row"><label class="sr-only" for="f_q">Question</label><input class="inp" id="f_q" name="q" value="' + e(s.q) + '" placeholder="Nakagat ako ng aso, ano dapat gawin?"><button class="btn btn-primary">Ask</button></form>' +
        '<div class="chips">' + ['My child was bitten by a dog, what should I do?', 'Gipaak ko sa iro', 'I have fever after wading in flood water', 'How often should my dog be vaccinated?', 'How do I make drinking water safe?', 'What is the best phone to buy?'].map(x => '<button type="button" class="chip" data-act="try" data-q="' + e(x) + '">' + e(x) + '</button>').join('') + '</div>' +
        (s.a ? answerCard(s.q, s.a, { debug: true }) : '') + '</section>' +
        '<section class="card"><h2>How the answer is made</h2><ol class="xai-steps">' + [['Split', 'Each document is cut into passages of about ' + R.TARGET_WORDS + ' words. Repeated page headers are removed.'], ['Embed', 'Each passage becomes a vector of ' + R.DIM.toLocaleString() + ' numbers from the weights of its words (TF-IDF). Filipino and Cebuano words are matched to English first.'], ['Store', 'The vectors are the vector database (' + g.store.N + ' passages).'], ['Retrieve', 'The question becomes a vector the same way. The passages with the highest cosine similarity are taken.'], ['Answer', 'Only sentences from those passages are shown, each with its source. If the best similarity is below ' + R.MIN_SCORE + ' or most words of the question are not in the passages, it says it does not know.'], ['Safety', 'Bites, fever after a flood and danger signs always get the referral to a center, whatever the documents say.']].map(x => '<li><b>' + e(x[0]) + '</b><span>' + e(x[1]) + '</span></li>').join('') + '</ol>' +
        '<p class="note" style="margin:0">Runs in the browser with no internet. In the full system, the embedding can be a sentence-embedding model and the answer can be written by a language model that is only given the retrieved passages, so it still answers only from the official documents.</p></section></div>' +
        '<section class="card"><div class="card-title"><h2>Questions asked</h2><span class="small muted">' + g.questions.length + ' in total</span></div><div class="table-wrap"><table class="t"><thead><tr><th>Date</th><th>Asked by</th><th>Question</th><th>Result</th><th>Top source</th></tr></thead><tbody>' +
        g.questions.slice(0, 15).map(q => { const p = q.sources[0] && g.store.passages.find(x => x.id === q.sources[0]), d = p && docById(p.doc); return '<tr><td>' + e(A.fmtShort ? A.fmtShort(q.at) : q.at) + ' ' + e(q.time || '') + '</td><td>' + e(q.who) + '</td><td>' + e(q.q) + '</td><td>' + (q.status === 'not_found' ? A.badge('Not in documents', 'grey') : A.badge('Answered', 'green')) + (q.referral ? ' ' + A.badge('Referred', 'danger') : '') + '</td><td class="small">' + e(d && q.status !== 'not_found' ? d.title.slice(0, 48) + (d.title.length > 48 ? '…' : '') : '—') + '</td></tr>'; }).join('') +
        '</tbody></table></div></section>';
    },
    actions: {
      upload: () => docModal(null),
      replace: d => docModal(docById(d.id)),
      view: d => viewModal(docById(d.id)),
      toggle: d => { const doc = docById(d.id); doc.active = doc.active === false; reindex(true); A.log('Update', 'Knowledge base', (doc.active ? 'Turned on ' : 'Turned off ') + doc.title); A.save(); A.render(); },
      reindex: () => { const st = reindex(false); A.save(); A.render(); A.toast('Re-indexed ' + st.N + ' passages in ' + st.ms + ' ms'); },
      draft: d => draftModal(d.id),
      ask: v => { const s = A.ui.adv; s.q = v.q; if (!v.q) return; s.a = ask(v.q, A.user.name + ' (test)'); A.save(); A.render(); },
      try: d => { const s = A.ui.adv; s.q = d.q; s.a = ask(d.q, A.user.name + ' (test)'); A.save(); A.render(); }
    }
  };

  // Keep drafts in step when the Admin sends or raises alerts elsewhere
  const load1 = A.load;
  A.load = function () { load1(); try { rag(); syncDrafts(); A.save(); } catch (x) { if (window.console) console.error(x); } };

  /* ---------- patient portal: ask a health question ---------- */
  const home = A.routes['/p/home'];
  if (home) {
    const r0 = home.render;
    home.render = function () {
      const html = r0.call(this), s = A.ui.pask || (A.ui.pask = { q: '' });
      const card = '<section class="card ask-card"><h2>Ask a health question</h2><p class="small muted" style="margin:0">About animal bites, rabies, leptospirosis or food and water. Answers come only from the official documents of the City Health Office. You can ask in English, Filipino or Cebuano.</p>' +
        '<form data-submit="pask" novalidate class="ask-row"><label class="sr-only" for="f_pq">Your question</label><input class="inp" id="f_pq" name="q" value="' + e(s.q) + '" placeholder="Example: Nakagat ako ng aso, ano dapat gawin?"><button class="btn btn-primary">Ask</button></form>' +
        (s.a ? answerCard(s.q, s.a, {}) : '') + '</section>';
      return html.replace('</main><footer', card + '</main><footer').replace('This portal shows only the dates of your vaccine and treatment schedule. For questions, call your center.', 'This portal shows the dates of your vaccine and treatment schedule, and answers health questions from official documents. For anything urgent, go to your center.');
    };
    home.actions = Object.assign({}, home.actions || {}, { pask: v => { const s = A.ui.pask; s.q = v.q; if (!v.q) return; s.a = ask(v.q, A.user.name); A.save(); A.render(); } });
  }
})(window.App);
