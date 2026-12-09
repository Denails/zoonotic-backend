/* =========================================================
   patient.js — patient web portal (not a mobile app)
   One page: the dates of the patient's vaccine or treatment schedule
   (next date first, then upcoming dates, then the dates already done).
   Accounts are made by the center: the nurse sends an activation SMS,
   the patient sets a username and password at #/activate.
   ========================================================= */
(function (A) {
  'use strict';
  const e = A.esc;
  const PT = ['patient'];
  const me = () => A.user;
  const rec = () => me().patientId ? A.patient(me().patientId) : null;
  const myDoses = () => rec() ? A.db.doses.filter(d => d.patientId === rec().id).sort((a, b) => a.due < b.due ? -1 : 1) : [];
  const myCases = () => rec() ? A.db.cases.filter(c => c.patientId === rec().id && !c.history && c.status !== 'Draft') : [];
  const firstName = () => (rec() ? rec().first : me().name.split(' ')[0]);

  const doseTitle = d => { const c = A.caseById(d.caseId); return !c || c.disease === 'rabies' ? d.label + ' anti-rabies vaccine' : d.label + ' (' + (A.DISEASES[c.disease] || c.disease) + ')'; };
  // Every vaccine or treatment date: what is coming, and what is done.
  function dates() {
    const t = A.today();
    const list = myDoses().map(d => ({ date: d.status === 'Given' ? (d.givenAt || d.due) : d.due, title: doseTitle(d), sub: (d.vaccine || '') + (d.rig ? ' and ' + d.rig : ''), center: d.centerId, done: d.status === 'Given', missed: d.status !== 'Given' && (d.status === 'Missed' || d.due < t) }));
    myCases().filter(c => (c.care === 'Under treatment' || c.care === 'Referred') && c.data && c.data.nextVisit && c.data.nextVisit >= t)
      .forEach(c => list.push({ date: c.data.nextVisit, title: 'Treatment follow-up check-up', sub: A.DISEASES[c.disease], center: c.centerId, done: false, missed: false }));
    return list;
  }
  function shell(body) {
    const u = me(), p = rec();
    return '<div class="portal"><header class="portal-head"><div class="portal-brand">' + A.icon(A.ICONS.shield, 26) + '<div><b>Patient portal</b><span>City Health Office, General Santos City</span></div></div>' +
      '<div class="portal-user"><span><b>' + e(u.name) + '</b>' + (p ? e(p.id + ' · ' + A.center(p.centerId).name) : 'Not linked to a center yet') + '</span><button type="button" class="btn btn-ghost btn-sm" data-act="__logout">Sign out</button></div></header>' +
      '<main class="portal-main" id="main">' + body + '</main><footer class="portal-foot small muted">This portal shows only the dates of your vaccine and treatment schedule. For questions, call your center. Reminders are also sent to ' + e(p ? p.mobile : u.mobile || 'your mobile') + ' by text message the day before.</footer></div>';
  }
  const centerLine = id => { const c = A.center(id); return e(c.name) + '<span class="sub2">' + e(A.addrText(c)) + ' · ' + e(c.hours || '') + ' · ' + e(c.phone || '') + '</span>'; };

  /* ---------- My schedule (the only page) ---------- */
  A.routes['/p/home'] = {
    roles: PT, title: 'My schedule',
    enter() { A.db.notifications.forEach(n => { if (n.username === me().username) n.read = true; }); A.save(); },
    render() {
      if (!rec()) return shell('<section class="card"><h1 class="p-h1">Hi, ' + e(firstName()) + '</h1><p class="muted" style="margin:0">Your account is not linked to a patient record yet. Ask the nurse at your animal bite center.</p></section>');
      const all = dates(), t = A.today();
      const up = all.filter(x => !x.done).sort((a, b) => (a.missed === b.missed ? 0 : a.missed ? -1 : 1) || (a.date < b.date ? -1 : 1)), done = all.filter(x => x.done).sort((a, b) => a.date < b.date ? 1 : -1), next = up[0];
      const days = next ? A.diffDays(next.date, t) : 0;
      const row = x => '<div class="sched-row' + (x.done ? ' past' : '') + '"><span class="d">' + e(A.fmtDay(x.date)) + '<span class="sub2">' + e(A.fmt(x.date).slice(-4)) + '</span></span><span>' + e(x.title) + '<span class="sub2">' + e(x.sub) + ' · ' + e(A.center(x.center).name) + '</span></span>' + (x.done ? A.badge('Done', 'green') : x.missed ? A.badge('Missed', 'danger') : x.date === t ? A.badge('Today', 'accent') : A.badge('Upcoming', 'navy')) + '</div>';
      return shell('<h1 class="p-h1">Hi, ' + e(firstName()) + '</h1>' +
        (next ? '<section class="card next-card' + (next.missed ? ' missed' : '') + '"><span class="small">' + (next.missed ? 'Missed. Please go to your center as soon as you can.' : days === 0 ? 'Your next schedule is today' : 'Your next schedule, in ' + days + ' day' + (days === 1 ? '' : 's')) + '</span>' +
          '<div class="next-date">' + e(A.fmtDay(next.date)) + ', ' + e(A.fmt(next.date).slice(-4)) + '</div><div><b>' + e(next.title) + '</b><span class="sub2">' + e(next.sub) + '</span></div><div class="small">' + centerLine(next.center) + '</div></section>'
          : '<section class="card"><p style="margin:0">You have no upcoming vaccine or treatment dates.</p></section>') +
        '<section class="card"><h2>Upcoming dates</h2>' + (up.length ? '<div class="sched-list">' + up.map(row).join('') + '</div>' : '<p class="muted" style="margin:0">Nothing scheduled.</p>') + '</section>' +
        (done.length ? '<section class="card"><details><summary><b>Dates already done (' + done.length + ')</b></summary><div class="sched-list" style="margin-top:8px">' + done.map(row).join('') + '</div></details></section>' : ''));
    }
  };
  // old links go to the schedule
  ['/p/history', '/p/reminders', '/p/schedule'].forEach(r => { A.routes[r] = { roles: PT, title: 'My schedule', enter() { setTimeout(() => { location.hash = '#/p/home'; }, 0); }, render: () => '' }; });

  /* ---------- Account activation (public) ---------- */
  A.routes['/activate'] = {
    public: true, title: 'Activate your account',
    enter() { A.ui.act = { step: 1, v: {}, err: '' }; },
    render() {
      const s = A.ui.act || (A.ui.act = { step: 1, v: {}, err: '' }), v = s.v;
      const body = s.step === 1
        ? '<form class="auth-form" data-submit="check" novalidate><h2>Activate your account</h2><p class="muted" style="margin:0">Your center sent you an SMS with a code. Enter your mobile number and the code.</p>' +
          A.field('mobile', 'Mobile number', v.mobile, { req: true, type: 'tel', ph: '09XX XXX XXXX' }) + A.field('code', 'Code from the SMS', v.code, { req: true, inputmode: 'numeric', hint: 'Demo code: 123456' }) +
          (s.err ? '<p class="warn" role="alert">' + e(s.err) + '</p>' : '') + '<button class="btn btn-primary btn-block">Next</button><p style="margin:0;text-align:center"><a href="#/login">Back to sign in</a></p></form>'
        : '<form class="auth-form" data-submit="make" novalidate><h2>Choose your sign in</h2><p class="muted" style="margin:0">Record found: ' + e(A.pname(s.pid)) + '.</p>' +
          A.field('username', 'Username', v.username, { req: true, hint: 'Lowercase letters, numbers and dots.' }) + A.field('password', 'Password', '', { req: true, type: 'password', hint: 'At least 4 characters.' }) +
          (s.err ? '<p class="warn" role="alert">' + e(s.err) + '</p>' : '') + '<button class="btn btn-primary btn-block">Activate and sign in</button></form>';
      return '<div class="auth"><section class="auth-side"><div class="logo">' + A.icon(A.ICONS.shield, 32).replace('currentColor', '#11168A') + '</div><div style="display:flex;flex-direction:column;gap:14px"><h1>Patient portal</h1><p>See your upcoming vaccine appointments, your vaccine history and the reminder texts from your center.</p></div><p class="small" style="color:#C9CCF5">Prototype with sample data.</p></section>' + body + '</div>';
    },
    actions: {
      check: x => {
        const s = A.ui.act, m = String(x.mobile || '').replace(/\D/g, ''); s.v = x;
        const p = A.db.patients.find(q => !q.archivedHistory && q.mobile === m && q.account === 'Link sent');
        if (!A.validMobile(m)) s.err = 'Mobile number must have 11 digits and start with 09.';
        else if (x.code !== '123456') s.err = 'That code is not right. Check the SMS from your center.';
        else if (!p) s.err = 'No activation was sent to this number. Ask the nurse at your center to send one.';
        else { s.err = ''; s.step = 2; s.pid = p.id; s.v = { username: (p.first + '.' + p.last).toLowerCase().replace(/[^a-z.]/g, '') }; }
        A.render();
      },
      make: x => {
        const s = A.ui.act, un = String(x.username || '').trim().toLowerCase(), p = A.patient(s.pid); s.v = x;
        if (!/^[a-z0-9.]{3,}$/.test(un)) s.err = 'Use at least 3 lowercase letters, numbers or dots.';
        else if (A.userBy(un)) s.err = 'That username is taken.';
        else if (String(x.password || '').length < 4) s.err = 'The password needs at least 4 characters.';
        else {
          A.db.users.push({ username: un, password: x.password, role: 'patient', name: p.first + ' ' + p.last, patientId: p.id, centerId: null, sex: p.sex, dob: p.dob, address: { brgy: p.brgy, purok: p.purok, street: p.street }, email: '', mobile: p.mobile, active: true, last: A.today() });
          p.account = 'Web account';
          A.log('Create', p.id, 'Patient portal account activated');
          A.login(un, x.password); A.ui = {}; A.go('#/p/home'); A.toast('Your account is ready.');
          return;
        }
        A.render();
      }
    }
  };
})(window.App);
