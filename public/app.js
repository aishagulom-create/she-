/* Compass — browser app (student, mentor and coordinator views). */
(function () {
  'use strict';
  const C = window.CompassCore;
  const $app = document.getElementById('app');
  const S = { mode: null, uid: null, view: null, users: null, ui: { hubQ: '', hubCat: '', alertTab: 'active', stuFilter: 'all', stuQ: '', stuCrew: '' } };

  // ------------------------------------------------------------ storage helpers
  const mem = {};
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return mem[k] || null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { mem[k] = v; } },
    del(k) { try { localStorage.removeItem(k); } catch (e) { delete mem[k]; } },
  };

  // ------------------------------------------------------------ data layer (server or in-browser)
  const store = {
    db: null,
    async init() {
      if (location.protocol.indexOf('http') === 0) {
        try {
          const r = await fetch('api/ping', { cache: 'no-store' });
          if (r.ok && (await r.json()).mode === 'server') { S.mode = 'server'; return; }
        } catch (e) { /* fall back */ }
      }
      S.mode = 'local';
      try { const raw = ls.get('compass-db'); this.db = raw ? JSON.parse(raw) : null; } catch (e) { this.db = null; }
      if (!this.db) { this.db = C.seed(); this.save(); }
    },
    save() { ls.set('compass-db', JSON.stringify(this.db)); },
    async users() {
      if (S.mode === 'server') return (await fetch('api/users', { cache: 'no-store' })).json();
      const db = this.db;
      return {
        students: db.students.map((s) => ({ id: s.id, name: s.name, program: s.program, level: C.computeRisk(db, s.id).level })),
        mentors: db.mentors.map((m) => ({ id: m.id, name: m.name, program: m.program })),
        staff: db.staff.filter((s) => s.role === 'coordinator'),
      };
    },
    async state(uid) {
      if (S.mode === 'server') {
        const r = await fetch('api/state?uid=' + encodeURIComponent(uid), { cache: 'no-store' });
        return r.ok ? r.json() : null;
      }
      const v = C.viewFor(this.db, uid, Date.now());
      return v ? JSON.parse(JSON.stringify(v)) : null;
    },
    async action(name, payload) {
      if (S.mode === 'server') {
        const r = await fetch('api/action', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ uid: S.uid, name: name, payload: payload }) });
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Something went wrong');
        return j;
      }
      if (name === 'resetDemo') { this.db = C.seed({ week: 7 }); this.save(); return { message: 'Demo data has been reset.' }; }
      const res = C.applyAction(this.db, S.uid, name, payload, Date.now());
      this.save();
      return res;
    },
  };

  // ------------------------------------------------------------ small helpers
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const pct = (x) => Math.round(x * 100) + '%';
  const nameOf = (id) => (S.view && S.view.names[id]) || (id === 'system' ? 'Compass' : id);
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  function fmtDur(ms) {
    const a = Math.abs(ms), h = a / C.HOUR;
    if (h < 1) return Math.max(1, Math.round(a / 60000)) + 'm';
    if (h < 48) return Math.round(h) + 'h';
    return Math.round(h / 24) + 'd';
  }
  const ago = (t) => { const d = Date.now() - t; return d >= 0 ? fmtDur(d) + ' ago' : 'in ' + fmtDur(d); };
  function toast(msg, bad) {
    if (!msg) return;
    const t = document.getElementById('toast');
    t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toast.tm); toast.tm = setTimeout(() => { t.className = ''; }, 3800);
  }
  function hue(str) { let h = 0; for (let i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) % 360; return h; }
  function avatar(name, size) {
    const ini = String(name).split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase();
    return '<span class="avatar' + (size ? ' ' + size : '') + '" style="background:hsl(' + hue(name) + ' 70% 92%);color:hsl(' + hue(name) + ' 55% 32%)">' + esc(ini) + '</span>';
  }

  const ICONS = {
    compass: '<circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76"/>',
    home: '<path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/>',
    map: '<polygon points="1 6 1 22 8 18 16 22 23 18 23 2 16 6 8 2 1 6"/><line x1="8" y1="2" x2="8" y2="18"/><line x1="16" y1="6" x2="16" y2="22"/>',
    pulse: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
    calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
    mail: '<path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    check: '<polyline points="9 11 12 14 22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    chat: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
    usercheck: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/>',
    grid: '<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>',
    star: '<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/>',
    alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
    arrow: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
    back: '<line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/>',
    clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
    search: '<circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/>',
  };
  const icon = (n, cls) => '<svg class="ic' + (cls ? ' ' + cls : '') + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';

  const LEVEL_LABEL = { green: 'Fine', amber: 'Watch', red: 'Urgent' };
  const levelBadge = (l) => '<span class="badge b-' + l + '"><i class="dot dot-' + l + '"></i>' + LEVEL_LABEL[l] + '</span>';
  const SOURCE_LABEL = { checkin: 'Check-in', trend: 'Trend', mentor: 'Mentor note', attendance: 'Attendance', deadlines: 'Deadlines' };
  const STATE_LABEL = { open: 'Awaiting contact', overdue: 'Overdue', monitoring: 'Monitoring', 'followup-due': '14-day review due', closed: 'Closed' };
  const STATE_TONE = { open: 'blue', overdue: 'red', monitoring: 'gray', 'followup-due': 'amber', closed: 'green' };
  const stateBadge = (a) => { const s = C.alertState(a, Date.now()); return '<span class="badge b-' + STATE_TONE[s] + '">' + STATE_LABEL[s] + '</span>'; };
  function dueText(a) {
    const s = C.alertState(a, Date.now()), now = Date.now();
    if (s === 'open') return '<span class="due">' + icon('clock') + 'respond in ' + fmtDur(a.dueAt - now) + '</span>';
    if (s === 'overdue') return '<span class="due bad">' + icon('alert') + 'overdue by ' + fmtDur(now - a.dueAt) + '</span>';
    if (s === 'monitoring') return '<span class="due muted">review ' + ago(a.followUpAt) + '</span>';
    if (s === 'followup-due') return '<span class="due warnc">review due ' + ago(a.followUpAt) + '</span>';
    return '<span class="due muted">closed ' + ago(a.closedAt || a.createdAt) + '</span>';
  }

  const card = (title, body, opts) => {
    opts = opts || {};
    return '<section class="card' + (opts.cls ? ' ' + opts.cls : '') + '">' + (title ? '<div class="card-h"><h3>' + title + '</h3>' + (opts.extra || '') + '</div>' : '') + body + '</section>';
  };
  const kpi = (label, value, sub, tone) => '<div class="kpi' + (tone ? ' k-' + tone : '') + '"><div class="kpi-l">' + label + '</div><div class="kpi-v">' + value + '</div>' + (sub ? '<div class="kpi-s">' + sub + '</div>' : '') + '</div>';
  const empty = (t) => '<div class="empty">' + t + '</div>';
  const pageHead = (title, sub, extra) => '<div class="page-head"><div><h1>' + title + '</h1>' + (sub ? '<p>' + sub + '</p>' : '') + '</div>' + (extra || '') + '</div>';
  const doBtn = (action, payload, label, cls) => '<button class="btn ' + (cls || '') + '" data-do="' + action + '" data-p="' + esc(JSON.stringify(payload || {})) + '">' + label + '</button>';
  const weekOptions = (sel, from, to) => { let o = ''; for (let w = from; w <= to; w++) o += '<option value="' + w + '"' + (w === sel ? ' selected' : '') + '>Week ' + w + '</option>'; return o; };

  // ------------------------------------------------------------ charts (inline SVG)
  function lineChart(o) {
    const W = 640, H = o.h || 220, P = { l: 34, r: 14, t: 14, b: 26 };
    const sx = (x) => P.l + ((x - o.xMin) / Math.max(1, o.xMax - o.xMin)) * (W - P.l - P.r);
    const sy = (y) => H - P.b - ((y - o.yMin) / (o.yMax - o.yMin)) * (H - P.t - P.b);
    let g = '';
    (o.yTicks || []).forEach((t) => { g += '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + sy(t) + '" y2="' + sy(t) + '" class="gl"/><text x="' + (P.l - 6) + '" y="' + (sy(t) + 4) + '" class="axis" text-anchor="end">' + (o.yFmt ? o.yFmt(t) : t) + '</text>'; });
    for (let x = o.xMin; x <= o.xMax; x++) g += '<text x="' + sx(x) + '" y="' + (H - 8) + '" class="axis" text-anchor="middle">' + (o.xFmt ? o.xFmt(x) : x) + '</text>';
    if (o.marker != null) g += '<line x1="' + sx(o.marker) + '" x2="' + sx(o.marker) + '" y1="' + P.t + '" y2="' + (H - P.b) + '" class="marker"/>';
    o.series.forEach((s) => {
      const pts = s.points.filter((p) => p[1] != null);
      if (!pts.length) return;
      g += '<polyline fill="none" stroke="' + s.color + '" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" points="' + pts.map((p) => sx(p[0]) + ',' + sy(p[1])).join(' ') + '"/>';
      pts.forEach((p) => { g += '<circle cx="' + sx(p[0]) + '" cy="' + sy(p[1]) + '" r="3.5" fill="#fff" stroke="' + s.color + '" stroke-width="2"><title>' + esc(s.name) + ' · week ' + p[0] + ': ' + (o.yFmt ? o.yFmt(p[1]) : p[1].toFixed ? p[1].toFixed(1) : p[1]) + '</title></circle>'; });
    });
    const legend = '<div class="legend">' + o.series.map((s) => '<span><i style="background:' + s.color + '"></i>' + esc(s.name) + '</span>').join('') + '</div>';
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img">' + g + '</svg>' + legend;
  }
  function loadChart(load, week) {
    const W = 900, H = 210, P = { l: 30, r: 10, t: 18, b: 26 };
    const max = Math.max(C.HEAVY_HOURS + 6, ...load.map((s) => s.hours));
    const bw = (W - P.l - P.r) / load.length;
    const sy = (v) => H - P.b - (v / max) * (H - P.t - P.b);
    let g = '<line x1="' + P.l + '" x2="' + (W - P.r) + '" y1="' + sy(C.HEAVY_HOURS) + '" y2="' + sy(C.HEAVY_HOURS) + '" class="thresh"/><text x="' + (P.l - 4) + '" y="' + (sy(C.HEAVY_HOURS) + 4) + '" class="axis thr" text-anchor="end">' + C.HEAVY_HOURS + 'h</text><text x="' + (P.l + 2) + '" y="' + (sy(C.HEAVY_HOURS) - 5) + '" class="axis thr" text-anchor="start">heavy week ≥ ' + C.HEAVY_HOURS + 'h</text>';
    load.forEach((s, i) => {
      const x = P.l + i * bw + 3, h = Math.max(0, H - P.b - sy(s.hours));
      const cls = s.week < week ? 'bar past' : s.heavy ? (s.week - week <= 2 ? 'bar heavy soon' : 'bar heavy') : 'bar';
      g += '<rect x="' + x + '" y="' + sy(s.hours) + '" width="' + (bw - 6) + '" height="' + h + '" rx="4" class="' + cls + '"><title>Week ' + s.week + ': ' + s.count + ' deadlines, ~' + s.hours + 'h\n' + s.items.map((d) => d.course + ' — ' + d.title).join('\n') + '</title></rect>';
      if (s.hours) g += '<text x="' + (x + (bw - 6) / 2) + '" y="' + (sy(s.hours) - 4) + '" class="axis" text-anchor="middle">' + s.hours + '</text>';
      g += '<text x="' + (x + (bw - 6) / 2) + '" y="' + (H - 8) + '" class="axis' + (s.week === week ? ' now' : '') + '" text-anchor="middle">' + s.week + '</text>';
    });
    const cx = P.l + (week - 1) * bw;
    if (week >= 1) g = '<rect x="' + cx + '" y="' + (P.t - 8) + '" width="' + bw + '" height="' + (H - P.b - P.t + 8) + '" class="nowband"/>' + g;
    return '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img">' + g + '</svg>';
  }
  function segBar(counts) {
    const total = counts.green + counts.amber + counts.red || 1;
    return '<div class="segbar">' + ['green', 'amber', 'red'].map((l) => counts[l] ? '<span class="seg seg-' + l + '" style="width:' + (counts[l] / total * 100) + '%" title="' + LEVEL_LABEL[l] + ': ' + counts[l] + '">' + counts[l] + '</span>' : '').join('') + '</div>';
  }

  // ------------------------------------------------------------ routing
  function route() {
    const h = location.hash.replace(/^#\/?/, '');
    const [pathPart, query] = h.split('?');
    const parts = pathPart.split('/').filter(Boolean);
    const q = {};
    (query || '').split('&').filter(Boolean).forEach((kv) => { const [k, v] = kv.split('='); q[decodeURIComponent(k)] = decodeURIComponent(v || ''); });
    return { page: parts[0] || 'home', param: parts[1] || null, q: q };
  }
  const NAV = {
    student: [['home', 'Home', 'home'], ['journey', 'My journey', 'map'], ['checkin', 'Weekly check-in', 'pulse'], ['planner', 'Planner', 'calendar'], ['hub', 'Info hub', 'book'], ['professors', 'Meet a professor', 'mail'], ['crew', 'My crew', 'users']],
    mentor: [['home', 'Dashboard', 'grid'], ['students', 'My students', 'users'], ['attendance', 'Crew attendance', 'check'], ['questions', 'Questions', 'chat'], ['onetoones', 'Week-12 one-to-ones', 'usercheck'], ['hub', 'Info hub', 'book']],
    coordinator: [['home', 'Overview', 'grid'], ['alerts', 'Alerts', 'bell'], ['students', 'Students', 'users'], ['crews', 'Crews & matching', 'star'], ['questions', 'Questions', 'chat'], ['events', 'Events', 'calendar'], ['hub', 'Info hub', 'book'], ['settings', 'Settings & rules', 'sliders']],
  };

  // ------------------------------------------------------------ main render
  async function refresh() {
    if (!S.uid) { S.users = await store.users(); return render(); }
    const v = await store.state(S.uid);
    if (!v) { S.uid = null; ls.del('compass-uid'); S.users = await store.users(); return render(); }
    S.view = v;
    render();
  }
  function render() {
    if (!S.uid || !S.view) { $app.innerHTML = renderLogin(); return; }
    const r = route();
    const v = S.view, role = v.user.role;
    const pages = PAGES[role];
    const fn = pages[r.page] || pages.home;
    let content;
    try { content = fn(r); } catch (e) { console.error(e); content = card('Something went wrong', '<p>' + esc(e.message) + '</p>'); }
    const week = v.settings.week, ph = C.phaseOfWeek(week);
    const badgeCount = navBadges();
    $app.innerHTML =
      '<div class="layout">' +
      '<aside class="sidebar"><a class="brand" href="#/home">' + icon('compass', 'logo') + '<span>Compass</span></a>' +
      '<nav class="nav">' + NAV[role].map((n) => '<a href="#/' + n[0] + '" class="' + (r.page === n[0] || (n[0] === 'students' && r.page === 'student') ? 'active' : '') + '">' + icon(n[2]) + '<span>' + n[1] + '</span>' + (badgeCount[n[0]] ? '<em>' + badgeCount[n[0]] + '</em>' : '') + '</a>').join('') + '</nav>' +
      '<div class="side-foot"><div class="mode">' + (S.mode === 'server' ? 'Server mode · data saved on server' : 'Demo mode · data saved in this browser') + '</div></div></aside>' +
      '<div class="main"><header class="topbar"><div class="weekpill" style="--ph:' + ph.color + '"><b>Week ' + week + '</b> of 16 · ' + esc(ph.name) + '</div>' +
      '<div class="who">' + avatar(v.user.name, 'sm') + '<div><b>' + esc(v.user.name) + '</b><small>' + esc(roleLabel(v.user)) + '</small></div>' +
      '<button class="btn btn-ghost btn-sm" data-ui="logout" title="Switch account">' + icon('logout') + '<span>Switch</span></button></div></header>' +
      '<main class="content">' + content + '</main></div></div>';
    afterRender(r);
  }
  function roleLabel(u) {
    if (u.role === 'student') return 'First-year · ' + u.program;
    if (u.role === 'mentor') return 'Senior mentor · ' + u.program;
    return u.title || 'Coordinator';
  }
  function navBadges() {
    const v = S.view, b = {}, now = Date.now();
    if (v.user.role === 'student') {
      if (!v.checkins.some((c) => c.week === v.settings.week) && v.settings.week >= 1) b.checkin = '!';
    } else {
      const mine = v.alerts.filter((a) => a.ownerId === v.user.id && ['open', 'overdue', 'followup-due'].indexOf(C.alertState(a, now)) >= 0).length;
      if (v.user.role === 'mentor' && mine) b.home = mine;
      if (v.user.role === 'coordinator') { const act = v.alerts.filter((a) => ['open', 'overdue', 'followup-due'].indexOf(C.alertState(a, now)) >= 0).length; if (act) b.alerts = act; }
      const pq = v.questions.filter((q) => q.status === 'pending').length;
      if (pq) b.questions = pq;
    }
    return b;
  }
  function afterRender(r) {
    if (r.page === 'hub') { const inp = document.getElementById('hub-q'); if (inp && S.ui.focusHub) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); S.ui.focusHub = false; } }
  }

  // ------------------------------------------------------------ login
  function renderLogin() {
    const u = S.users || { students: [], mentors: [], staff: [] };
    const featured = ['s1', 's2', 's3'].map((id) => u.students.find((s) => s.id === id)).filter(Boolean);
    const blurbs = { s1: 'Doing fine — see the normal journey', s2: 'Feeling lonely — flagged by the system', s3: 'Overloaded by deadlines' };
    return '<div class="login"><div class="login-hero">' + icon('compass', 'logo xl') +
      '<h1>Compass</h1><p class="lead">A guided 16-week journey that helps every first-year student <b>belong</b>, <b>keep up</b> and <b>stay motivated</b> — and lets the university see who is struggling early enough to help.</p>' +
      '<div class="pillars">' + [['Belong', 'Crews of 8–10 with a trained senior mentor'], ['Keep up', 'Planner with heavy-week warnings 2 weeks ahead'], ['Notice early', '30-second weekly check-in → green / amber / red'], ['Act on time', 'Every warning has an owner and a deadline']].map((p) => '<div><b>' + p[0] + '</b><span>' + p[1] + '</span></div>').join('') + '</div></div>' +
      '<div class="login-grid">' +
      '<div class="card"><h3>' + icon('users') + ' Sign in as a student</h3>' + featured.map((s) => '<button class="acct" data-ui="login" data-id="' + s.id + '">' + avatar(s.name) + '<div><b>' + esc(s.name) + '</b><small>' + esc(s.program) + ' · ' + blurbs[s.id] + '</small></div>' + icon('arrow') + '</button>').join('') +
      '<label class="lbl">Or any student</label><select id="pick-student">' + u.students.map((s) => '<option value="' + s.id + '">' + esc(s.name) + ' — ' + esc(s.program) + '</option>').join('') + '</select><button class="btn btn-primary full" data-ui="loginPick">Open student view</button></div>' +
      '<div class="card"><h3>' + icon('usercheck') + ' Sign in as a mentor</h3><p class="muted small">Senior students who lead a crew and respond to amber alerts within 48h.</p>' + u.mentors.map((m) => '<button class="acct" data-ui="login" data-id="' + m.id + '">' + avatar(m.name) + '<div><b>' + esc(m.name) + '</b><small>' + esc(m.program) + '</small></div>' + icon('arrow') + '</button>').join('') + '</div>' +
      '<div class="card"><h3>' + icon('grid') + ' Sign in as coordinator</h3><p class="muted small">Sees every student, owns red alerts (24h), runs crew matching and the semester calendar.</p>' + u.staff.map((m) => '<button class="acct" data-ui="login" data-id="' + m.id + '">' + avatar(m.name) + '<div><b>' + esc(m.name) + '</b><small>' + esc(m.title) + '</small></div>' + icon('arrow') + '</button>').join('') +
      '<div class="note small">' + (S.mode === 'server' ? 'Running on the Compass server: changes are saved for everyone.' : 'Running in demo mode: all data lives in this browser. Start <code>node server.js</code> for shared data.') + '</div></div>' +
      '</div></div>';
  }

  // ============================================================ STUDENT PAGES
  // Note: students never see their own risk label (avoids stigma); only staff views show it.
  function studentHome() {
    const v = S.view, me = v.user, week = v.settings.week, ph = C.phaseOfWeek(week);
    const crew = C.crewOf(v, me.id), mentor = crew ? v.mentors.find((m) => m.id === crew.mentorId) : null;
    const checked = v.checkins.some((c) => c.week === week);
    const tasks = C.TASKS.map((t) => ({ t: t, s: C.taskStatus(v, me.id, t) }));
    const now = tasks.filter((x) => x.s === 'current');
    const missed = tasks.filter((x) => x.s === 'missed' && !x.t.auto).slice(0, 3);
    const warns = C.heavyWarnings(v, me.id);
    const upcoming = C.deadlinesFor(v, me.id).filter((d) => d.week >= week && d.week <= week + 2);
    const overdue = C.missedDeadlines(v, me.id);
    const story = v.stories[(week + me.id.length) % v.stories.length];
    const done = tasks.filter((x) => x.s === 'done').length;

    let html = pageHead('Hi, ' + esc(me.name.split(' ')[0]) + ' 👋', 'Here is what matters for you this week.');
    html += journeyStrip(week);
    html += '<div class="phase-card" style="--ph:' + ph.color + '"><div><div class="eyebrow">Phase · weeks ' + (ph.from === ph.to ? ph.from : ph.from + '–' + ph.to) + '</div><h2>' + esc(ph.name) + '</h2><p>Many first-years now face <b>' + esc(ph.challenge.toLowerCase()) + '</b>. Goal: ' + esc(ph.goal.toLowerCase()) + '.</p></div><ul>' + ph.support.map((s) => '<li>' + esc(s) + '</li>').join('') + '</ul></div>';

    html += '<div class="grid g3">';
    html += card('Weekly check-in', checked
      ? '<div class="okbox">' + icon('check') + '<div><b>Done for week ' + week + '</b><p class="muted small">Thanks! See you next week.</p></div></div><a class="link" href="#/checkin">Update my answers</a>'
      : '<p>How is week ' + week + ' going? Four quick questions, 30 seconds.</p><a class="btn btn-primary full" href="#/checkin">Start check-in</a>', { cls: checked ? '' : 'accent' });
    html += card('My crew', crew ? '<div class="crewmini"><b>' + esc(crew.name) + '</b><span>' + crew.studentIds.length + ' students</span></div><p class="small">' + icon('clock') + ' Every <b>' + crew.meetingDay + '</b> at ' + crew.meetingTime + ', ' + esc(crew.place) + '</p>' + (mentor ? '<div class="person">' + avatar(mentor.name) + '<div><b>' + esc(mentor.name) + '</b><small>Your mentor · ' + mentor.year + 'th-year ' + esc(mentor.program) + '</small></div></div>' : '') + '<a class="link" href="#/crew">Open crew page</a>' : empty('You will be matched to a crew soon.'));
    html += card('Journey progress', '<div class="bigstat">' + done + '<span>/' + C.TASKS.length + '</span></div><div class="progress"><i style="width:' + (done / C.TASKS.length * 100) + '%"></i></div><p class="muted small">steps completed this semester</p><a class="link" href="#/journey">See the full journey</a>');
    html += '</div>';

    if (warns.length || overdue.length) {
      html += '<div class="stack">';
      warns.forEach((w) => { html += '<div class="warn">' + icon('alert') + '<div><b>' + (w.inWeeks === 0 ? 'This week is heavy' : 'Heavy week ahead: week ' + w.week + ' (in ' + plural(w.inWeeks, 'week') + ')') + '</b> — ' + plural(w.count, 'deadline') + ', about ' + w.hours + ' hours of work. ' + (w.inWeeks > 0 ? 'Start early: split the work across the next ' + plural(w.inWeeks, 'week') + '.' : 'Ask your study group or mentor if you need help.') + ' <a href="#/planner">Open planner</a></div></div>'; });
      if (overdue.length) html += '<div class="warn red">' + icon('alert') + '<div><b>' + plural(overdue.length, 'deadline') + ' not marked as done.</b> If you are stuck, the Info hub explains late submissions, and your mentor can help. <a href="#/planner">Review</a></div></div>';
      html += '</div>';
    }

    html += '<div class="grid g2">';
    html += card('This week’s steps', (now.length ? now.map((x) => taskRow(x.t, x.s)).join('') : empty('No new steps this week — keep going!')) + (missed.length ? '<div class="sub-h">Catch up</div>' + missed.map((x) => taskRow(x.t, x.s)).join('') : ''));
    html += card('Coming up (next 2 weeks)', upcoming.length ? '<ul class="list">' + upcoming.map((d) => deadlineRow(d)).join('') + '</ul>' : empty('No deadlines in the next two weeks.'), { extra: '<a class="link" href="#/planner">Planner</a>' });
    html += '</div>';
    if (week >= 9) html += card('From a senior student', '<blockquote class="story"><b>' + esc(story.title) + '</b><p>' + esc(story.text) + '</p><cite>— ' + esc(story.author) + '</cite></blockquote>');
    return html;
  }

  function journeyStrip(week) {
    return '<div class="strip">' + C.PHASES.map((p) => {
      const span = p.to - p.from + 1;
      const state = week > p.to ? 'past' : week >= p.from ? 'now' : 'next';
      return '<div class="strip-ph ' + state + '" style="flex:' + span + ';--ph:' + p.color + '"><span>' + esc(p.name) + '</span><small>' + (p.from === p.to ? 'Wk ' + p.from : 'Wk ' + p.from + '–' + p.to) + '</small>' + (state === 'now' ? '<i style="left:' + ((week - p.from + 0.5) / span * 100) + '%"></i>' : '') + '</div>';
    }).join('') + '</div>';
  }

  function taskRow(t, s) {
    const ico = s === 'done' ? '✓' : s === 'missed' ? '!' : s === 'current' ? '•' : '';
    const toggle = !t.auto && S.view.user.role === 'student' && s !== 'upcoming';
    return '<div class="task t-' + s + '">' + (toggle ? '<button class="tick" data-do="toggleTask" data-p="' + esc(JSON.stringify({ taskId: t.id })) + '" title="Mark as ' + (s === 'done' ? 'not done' : 'done') + '">' + ico + '</button>' : '<span class="tick">' + ico + '</span>') +
      '<div><b>' + esc(t.title) + '</b><small>Week ' + t.week + (t.weekTo ? '–' + t.weekTo : '') + ' · ' + esc(t.desc) + (t.auto ? ' <em class="auto">auto-tracked</em>' : '') + '</small></div>' + (t.link && s !== 'done' ? '<a class="link" href="' + t.link + '">Go</a>' : '') + '</div>';
  }

  function deadlineRow(d, withToggle) {
    const v = S.view, me = v.user, done = C.isDone(v, me.id, d.id), late = !done && d.week < v.settings.week;
    return '<li class="dl' + (done ? ' done' : '') + (late ? ' late' : '') + '">' + (withToggle ? '<button class="tick" data-do="toggleDeadline" data-p="' + esc(JSON.stringify({ deadlineId: d.id })) + '">' + (done ? '✓' : '') + '</button>' : '') +
      '<div><b>' + esc(d.title) + '</b><small>' + esc(d.course) + ' · week ' + d.week + ' · ~' + d.hours + 'h' + (d.kind === 'personal' ? ' · personal' : '') + '</small></div>' +
      (late ? '<span class="badge b-red">missed</span>' : d.kind === 'exam' ? '<span class="badge b-blue">exam</span>' : '') +
      (withToggle && d.kind === 'personal' ? '<button class="x" title="Remove" data-do="removeDeadline" data-p="' + esc(JSON.stringify({ deadlineId: d.id })) + '">×</button>' : '') + '</li>';
  }

  function studentJourney() {
    const v = S.view, me = v.user, week = v.settings.week;
    let html = pageHead('My 16-week journey', 'Orientation is not one week. Support is planned for the moment each challenge usually appears.');
    html += journeyStrip(week);
    html += '<div class="phases">' + C.PHASES.map((p) => {
      const state = week > p.to ? 'past' : week >= p.from ? 'now' : 'next';
      const tasks = C.TASKS.filter((t) => t.phase === p.id);
      return '<section class="phase ' + state + '" style="--ph:' + p.color + '"><header><div class="eyebrow">Weeks ' + (p.from === p.to ? p.from : p.from + '–' + p.to) + (state === 'now' ? ' · you are here' : '') + '</div><h3>' + esc(p.name) + '</h3><p class="small"><b>Typical challenge:</b> ' + esc(p.challenge) + '</p></header>' +
        '<div class="ph-support">' + p.support.map((s) => '<span>' + esc(s) + '</span>').join('') + '</div>' +
        tasks.map((t) => taskRow(t, C.taskStatus(v, me.id, t))).join('') + '</section>';
    }).join('') + '</div>';
    return html;
  }

  const SCALES = {
    mood: { q: 'How are you feeling this week?', opts: ['😞', '🙁', '😐', '🙂', '😄'], lo: 'Very bad', hi: 'Great' },
    belonging: { q: 'I feel I belong at this university', opts: ['1', '2', '3', '4', '5'], lo: 'Strongly disagree', hi: 'Strongly agree' },
    stress: { q: 'How stressed do you feel?', opts: ['1', '2', '3', '4', '5'], lo: 'Not at all', hi: 'Extremely' },
    keepingUp: { q: 'I am keeping up with my studies', opts: ['1', '2', '3', '4', '5'], lo: 'Falling behind', hi: 'On top of it' },
  };
  function studentCheckin() {
    const v = S.view, week = v.settings.week;
    const mine = v.checkins.slice().sort((a, b) => a.week - b.week);
    const cur = mine.find((c) => c.week === week) || {};
    let html = pageHead('Weekly check-in · week ' + week, '30 seconds. It helps your mentor notice early if something is off — before it becomes a big problem.');
    if (week < 1) return html + card('', empty('Check-ins start in week 1.'));
    html += '<div class="grid g-main">';
    html += card(cur.id ? 'You already checked in — update your answers' : 'Four quick questions',
      '<form data-form="checkin" class="checkin">' + Object.keys(SCALES).map((k) => {
        const s = SCALES[k];
        return '<fieldset><legend>' + s.q + '</legend><div class="scale' + (k === 'mood' ? ' emoji' : '') + '">' + s.opts.map((o, i) => '<label><input type="radio" name="' + k + '" value="' + (i + 1) + '"' + (cur[k] === i + 1 ? ' checked' : '') + ' required><span>' + o + '</span></label>').join('') + '</div><div class="scale-l"><small>' + s.lo + '</small><small>' + s.hi + '</small></div></fieldset>';
      }).join('') +
      '<label class="check"><input type="checkbox" name="wantsTalk"' + (cur.wantsTalk ? ' checked' : '') + '> I would like my mentor to reach out to me</label>' +
      '<label class="check"><input type="checkbox" name="doubt"' + (cur.doubt ? ' checked' : '') + '> I have been doubting whether to continue my studies</label>' +
      '<label class="lbl">Anything else? <span class="muted">(optional)</span></label><textarea name="comment" rows="2" placeholder="Only your mentor and the first-year coordinator can see this.">' + esc(cur.comment || '') + '</textarea>' +
      '<button class="btn btn-primary">' + (cur.id ? 'Update check-in' : 'Submit check-in') + '</button></form>');
    html += '<div class="stack">' + card('Who sees this?', '<p class="small">Only <b>your mentor</b> and the <b>first-year coordinator</b>. Answers are used to offer help early — never for grades.</p>') +
      card('Need to talk now?', '<p class="small">University counsellor: <b>A-310</b>, free and confidential.<br>National helpline: <b>1050</b> (24/7).</p>', { cls: 'soft' }) + '</div>';
    html += '</div>';
    if (mine.length) {
      html += card('My weeks so far', lineChart({ xMin: 1, xMax: Math.max(week, 2), yMin: 1, yMax: 5, yTicks: [1, 2, 3, 4, 5], series: [
        { name: 'Mood', color: '#6366f1', points: mine.map((c) => [c.week, c.mood]) },
        { name: 'Belonging', color: '#10b981', points: mine.map((c) => [c.week, c.belonging]) },
        { name: 'Keeping up', color: '#f59e0b', points: mine.map((c) => [c.week, c.keepingUp]) },
      ] }));
    }
    return html;
  }

  function studentPlanner() {
    const v = S.view, me = v.user, week = v.settings.week;
    const load = C.weekLoad(v, me.id), warns = C.heavyWarnings(v, me.id);
    const all = C.deadlinesFor(v, me.id);
    const overdue = C.missedDeadlines(v, me.id);
    let html = pageHead('Planner', 'Every deadline in one place. Heavy weeks are flagged two weeks early — so you still have time to prepare.');
    warns.forEach((w) => { html += '<div class="warn">' + icon('alert') + '<div><b>Week ' + w.week + (w.inWeeks === 0 ? ' (this week)' : ' (in ' + plural(w.inWeeks, 'week') + ')') + ' is heavy:</b> ' + w.items.map((d) => esc(d.course) + ' — ' + esc(d.title)).join(', ') + '. About ' + w.hours + 'h in total.</div></div>'; });
    html += card('Workload by week (hours of work due)', loadChart(load, week) + '<p class="muted small">Grey = past weeks. Orange = heavy week. Red = heavy week within the next two weeks.</p>');
    html += '<div class="grid g2">';
    const byWeek = {};
    all.filter((d) => d.week >= week).forEach((d) => { (byWeek[d.week] = byWeek[d.week] || []).push(d); });
    let list = '';
    if (overdue.length) list += '<div class="sub-h red">Not marked as done</div><ul class="list">' + overdue.map((d) => deadlineRow(d, true)).join('') + '</ul>';
    Object.keys(byWeek).sort((a, b) => a - b).forEach((w) => { list += '<div class="sub-h">Week ' + w + (Number(w) === week ? ' · this week' : '') + (load[w - 1].heavy ? ' <span class="badge b-amber">heavy</span>' : '') + '</div><ul class="list">' + byWeek[w].map((d) => deadlineRow(d, true)).join('') + '</ul>'; });
    html += card('Deadlines', list || empty('Nothing left. Well done!'));
    html += '<div class="stack">';
    html += card('Add a personal deadline', '<form data-form="addDeadline" class="form"><input name="title" placeholder="e.g. Read chapter 4" required><div class="row"><input name="course" placeholder="Course (optional)"><select name="week">' + weekOptions(Math.max(1, week), 1, 16) + '</select><input name="hours" type="number" min="0" max="60" value="2" title="Hours"></div><button class="btn btn-primary">Add</button></form>');
    const groups = v.groups;
    html += card('Peer study groups', (groups.length ? groups.map((g) => {
      const mem = g.members.indexOf(me.id) >= 0;
      return '<div class="group"><div><b>' + esc(g.name) + '</b><small>' + esc(g.day) + ' · ' + esc(g.place) + ' · ' + g.members.length + '/' + g.max + '</small><div class="faces">' + g.members.map((id) => avatar(nameOf(id), 'xs')).join('') + '</div></div>' + doBtn('joinGroup', { groupId: g.id }, mem ? 'Leave' : 'Join', mem ? 'btn-ghost btn-sm' : 'btn-sm') + '</div>';
    }).join('') : empty('No groups yet.')) +
      '<details class="more"><summary>Start a new group</summary><form data-form="createGroup" class="form"><select name="course">' + C.FACULTIES.find((f) => f.id === me.faculty).courses.map((c) => '<option>' + esc(c) + '</option>').join('') + '</select><div class="row"><input name="day" placeholder="When? e.g. Thu 17:00"><input name="place" placeholder="Where?"></div><button class="btn">Create group</button></form></details>');
    html += '</div></div>';
    return html;
  }

  // ---------------- Info hub (all roles)
  function hubResults() {
    const v = S.view, res = C.searchFaq(v.faq, S.ui.hubQ, S.ui.hubCat);
    if (!res.length) return empty('Nothing found. ' + (v.user.role === 'student' ? 'Ask your mentor below — the answer will be added here for everyone.' : ''));
    return res.slice(0, 40).map((f) => {
      const fresh = Date.now() - f.createdAt < 14 * C.DAY;
      return '<details class="faq"><summary><span>' + esc(f.q) + '</span>' + (fresh ? '<span class="badge b-green">new</span>' : '') + '</summary><div class="faq-a"><p>' + esc(f.a) + '</p><div class="faq-meta"><span class="badge b-gray">' + esc(f.category) + '</span>' + (f.source === 'student question' ? '<span class="muted small">Added from a student question</span>' : '') + '<span class="muted small">' + (f.helpful || 0) + ' found this helpful</span>' + doBtn('faqHelpful', { faqId: f.id }, '👍 Helpful', 'btn-ghost btn-sm') + '</div></div></details>';
    }).join('');
  }
  function hubPage(r) {
    const v = S.view;
    if (r.q.q != null && S.ui.lastHubLink !== r.q.q) { S.ui.hubQ = r.q.q; S.ui.lastHubLink = r.q.q; }
    let html = pageHead('Info hub', 'Rules, schedules and services in one trusted place. Every answered question is added here, so it keeps learning.');
    html += '<div class="grid g-main"><div class="stack">';
    html += '<div class="search">' + icon('search') + '<input id="hub-q" data-live="hub" placeholder="Search: deadline, scholarship, room, printing…" value="' + esc(S.ui.hubQ) + '"></div>';
    html += '<div class="chips"><button class="chip' + (!S.ui.hubCat ? ' on' : '') + '" data-ui="hubCat" data-id="">All</button>' + C.FAQ_CATEGORIES.map((c) => '<button class="chip' + (S.ui.hubCat === c ? ' on' : '') + '" data-ui="hubCat" data-id="' + esc(c) + '">' + esc(c) + '</button>').join('') + '</div>';
    html += '<div id="hub-results" class="faqs">' + hubResults() + '</div></div><div class="stack">';
    if (v.user.role === 'student') {
      html += card('Didn’t find it? Ask your mentor', '<form data-form="askQuestion" class="form"><textarea name="text" rows="3" data-live="similar" placeholder="Type your question…" required></textarea><div id="similar"></div><button class="btn btn-primary">Send question</button></form><p class="muted small">Answered questions are added to the hub so the next student finds the answer instantly.</p>');
      html += card('My questions', v.questions.length ? v.questions.slice().reverse().map((q) => '<div class="qa"><b>' + esc(q.text) + '</b>' + (q.status === 'answered' ? '<p>' + esc(q.answer) + '</p><small class="muted">Answered by ' + esc(nameOf(q.answeredBy)) + '</small>' : '<p class="muted small">Waiting for your mentor · asked ' + ago(q.at) + '</p>') + '</div>').join('') : empty('No questions yet.'));
    } else if (v.user.role === 'coordinator') {
      html += card('Add an article', '<form data-form="addFaq" class="form"><input name="q" placeholder="Question" required><textarea name="a" rows="4" placeholder="Answer" required></textarea><select name="category">' + C.FAQ_CATEGORIES.map((c) => '<option>' + c + '</option>').join('') + '</select><input name="tags" placeholder="Search tags (optional)"><button class="btn btn-primary">Publish</button></form>');
      html += card('Hub stats', '<div class="kpis k2">' + kpi('Articles', v.faq.length) + kpi('From student questions', v.faq.filter((f) => f.source === 'student question').length) + '</div>');
    } else {
      html += card('Answer questions', '<p class="small">Questions from your crew arrive in <a href="#/questions">Questions</a>. Tick “add to Info hub” so the answer helps everyone.</p>');
    }
    html += '</div></div>';
    return html;
  }

  // ---------------- professors
  function studentProfessors() {
    const v = S.view, me = v.user, week = v.settings.week, visit = v.visits[me.id];
    const crew = C.crewOf(v, me.id), mentor = crew ? v.mentors.find((m) => m.id === crew.mentorId) : null;
    if (!S.ui.prof) S.ui.prof = visit ? visit.professorId : (v.professors[0] || {}).id;
    const prof = v.professors.find((p) => p.id === S.ui.prof) || v.professors[0];
    let html = pageHead('Meet a professor', 'In weeks 3–5 every first-year visits one professor in office hours. The fear is strongest before the first contact — after that it feels normal.');
    html += '<div class="steps"><div class="' + (visit ? 'done' : 'on') + '"><b>1</b>Choose a professor</div><div class="' + (visit ? 'done' : '') + '"><b>2</b>Send the email</div><div class="' + (visit && visit.status === 'done' ? 'done' : visit ? 'on' : '') + '"><b>3</b>Visit & reflect</div></div>';
    if (visit) {
      const vp = v.professors.find((p) => p.id === visit.professorId) || {};
      html += visit.status === 'done'
        ? '<div class="okbox big">' + icon('check') + '<div><b>You visited ' + esc(vp.title + ' ' + vp.name) + '.</b><p>Great job! Contacting professors will be easier from now on.' + (visit.reflection ? ' Your note: “' + esc(visit.reflection) + '”' : '') + '</p></div></div>'
        : card('Your planned visit', '<p><b>' + esc(vp.title + ' ' + vp.name) + '</b> · ' + esc(vp.course) + ' · office hours ' + esc(vp.officeHours) + ', ' + esc(vp.room) + '<br>Week ' + visit.week + (visit.withMentor ? ' · your mentor ' + esc(mentor ? mentor.name : '') + ' will come with you' : '') + '</p><form data-form="completeVisit" class="form"><input name="reflection" placeholder="How did it go? (one sentence, optional)"><button class="btn btn-primary">I went — mark as done</button></form>', { cls: 'accent' });
    }
    html += '<div class="grid g2"><div class="stack">' + card('Your professors', v.professors.map((p) => '<button class="prof' + (prof && p.id === prof.id ? ' on' : '') + '" data-ui="prof" data-id="' + p.id + '">' + avatar(p.name) + '<div><b>' + esc(p.title + ' ' + p.name) + '</b><small>' + esc(p.course) + ' · ' + esc(p.officeHours) + ' · ' + esc(p.room) + '</small></div></button>').join('')) + '</div>';
    if (prof) {
      const topic = S.ui.topic || 'how to prepare well for the first assignment';
      const body = 'Dear ' + prof.title + ' ' + prof.name.split(' ').slice(-1)[0] + ',\n\nMy name is ' + me.name.replace(/ \w\.$/, '') + ', and I am a first-year ' + me.program + ' student in your ' + prof.course + ' course.\n\nI would like to come to your office hours (' + prof.officeHours + ') to ask about ' + topic + '. Would that be convenient for you?\n\nThank you for your time.\n\nKind regards,\n' + me.name;
      const subject = 'First-year student — question about ' + prof.course;
      html += '<div class="stack">' + card('Email template', '<label class="lbl">What would you like to ask about?</label><input id="topic" data-live="topic" value="' + esc(topic) + '"><label class="lbl">Subject</label><input readonly value="' + esc(subject) + '"><textarea id="email-body" rows="11" readonly>' + esc(body) + '</textarea><div class="row"><button class="btn" data-ui="copyEmail">Copy text</button><a class="btn btn-ghost" href="mailto:' + esc(prof.email) + '?subject=' + encodeURIComponent(subject) + '&body=' + encodeURIComponent(body) + '">Open in mail app</a></div>');
      if (!visit || visit.status !== 'done') {
        html += card(visit ? 'Change the plan' : 'Plan your visit', '<form data-form="planVisit" class="form"><input type="hidden" name="professorId" value="' + prof.id + '"><input type="hidden" name="topic" value="' + esc(topic) + '"><label class="lbl">When?</label><select name="week">' + weekOptions(Math.min(Math.max(week, 3), 16), Math.max(1, week), 16) + '</select><label class="check"><input type="checkbox" name="withMentor"> I would like my mentor' + (mentor ? ' (' + esc(mentor.name) + ')' : '') + ' to come with me</label><button class="btn btn-primary">Plan visit with ' + esc(prof.title + ' ' + prof.name.split(' ').slice(-1)[0]) + '</button></form>');
      }
      html += '</div>';
    }
    html += '</div>';
    return html;
  }

  // ---------------- crew
  function studentCrew() {
    const v = S.view, me = v.user, week = v.settings.week, crew = C.crewOf(v, me.id);
    if (!crew) return pageHead('My crew') + empty('You will be matched to a crew before classes start.');
    const mentor = v.mentors.find((m) => m.id === crew.mentorId);
    const mates = v.students.filter((s) => crew.studentIds.indexOf(s.id) >= 0);
    let html = pageHead('Crew ' + esc(crew.name), 'Your ready-made group: ' + mates.length + ' first-years and a trained senior mentor. Nobody has to rely on luck to find friends.');
    html += '<div class="grid g2">';
    html += card('Your mentor', mentor ? '<div class="person lg">' + avatar(mentor.name, 'lg') + '<div><b>' + esc(mentor.name) + '</b><small>' + mentor.year + 'th-year ' + esc(mentor.program) + ' · trained peer mentor</small><p class="small">Your single human contact for anything: studies, rules, or just a bad week.</p></div></div><p class="small">' + icon('clock') + ' Crew meets every <b>' + crew.meetingDay + ' ' + crew.meetingTime + '</b> in ' + esc(crew.place) + '</p>' : '');
    const meets = v.meetings;
    html += card('My meetings', meets.length ? meets.map((m) => '<div class="qa"><b>' + (m.type === 'adviser' ? 'Academic adviser' : 'One-to-one with ' + esc(nameOf(m.withId))) + ' · week ' + m.week + '</b><p class="small muted">' + (m.status === 'done' ? 'Done' : 'Scheduled') + '</p></div>').join('') : empty(week < 10 ? 'Your week-12 one-to-one with your mentor will appear here.' : 'Your mentor will schedule your week-12 one-to-one soon.'));
    html += '</div>';
    html += card('Crewmates', '<div class="members">' + mates.map((s) => '<div class="member">' + avatar(s.name, 'lg') + '<b>' + esc(s.name) + (s.id === me.id ? ' (you)' : '') + '</b><small>' + (s.interests || []).map(esc).join(' · ') + '</small></div>').join('') + '</div>');
    html += card('Events', '<div class="events">' + v.events.slice().sort((a, b) => a.week - b.week).map((e) => {
      const going = e.rsvps.indexOf(me.id) >= 0, past = e.week < week;
      return '<div class="event' + (past ? ' past' : '') + '"><div class="ev-w">W' + e.week + '</div><div><b>' + esc(e.title) + '</b><small>' + esc(e.desc) + '</small></div>' + (past ? '<span class="badge ' + (going ? 'b-green">attended' : 'b-gray">missed') + '</span>' : doBtn('rsvp', { eventId: e.id }, going ? '✓ Going' : 'I’ll come', going ? 'btn-sm btn-ghost' : 'btn-sm')) + '</div>';
    }).join('') + '</div>');
    html += card('Stories from senior students', '<div class="grid g2">' + v.stories.map((s) => '<blockquote class="story"><b>' + esc(s.title) + '</b><p>' + esc(s.text) + '</p><cite>— ' + esc(s.author) + '</cite></blockquote>').join('') + '</div>');
    return html;
  }

  // ============================================================ STAFF PAGES
  function studentRows(list) {
    const v = S.view, week = v.settings.week;
    const order = { red: 0, amber: 1, green: 2 };
    list = list.slice().sort((a, b) => order[v.risk[a.id].level] - order[v.risk[b.id].level] || v.risk[b.id].score - v.risk[a.id].score);
    if (!list.length) return empty('No students match.');
    return '<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Status</th><th>Latest check-in</th><th>Attendance</th><th>Missed</th><th>Why</th></tr></thead><tbody>' + list.map((s) => {
      const r = v.risk[s.id], ck = r.latest, att = v.attendance[s.id] || {};
      const crew = C.crewOf(v, s.id);
      const dots = []; for (let w = Math.max(1, week - 4); w < week; w++) dots.push('<i class="adot ' + (att[w] === true ? 'p' : att[w] === false ? 'a' : 'u') + '" title="Week ' + w + '"></i>');
      return '<tr data-href="#/student/' + s.id + '"><td><div class="person sm">' + avatar(s.name, 'sm') + '<div><b>' + esc(s.name) + '</b><small>' + esc(s.program) + (crew ? ' · ' + esc(crew.name) : '') + (s.commuter ? ' · commuter' : '') + '</small></div></div></td><td>' + levelBadge(r.level) + '</td><td>' + (ck ? '<span class="mini">' + ['😞', '🙁', '😐', '🙂', '😄'][ck.mood - 1] + ' belong ' + ck.belonging + '/5 · wk ' + ck.week + '</span>' : '<span class="muted small">none recently</span>') + (r.checkedInThisWeek ? '' : ' <span class="badge b-gray" title="Not yet checked in this week">…</span>') + '</td><td>' + dots.join('') + '</td><td>' + (C.missedDeadlines(v, s.id).length || '<span class="muted">0</span>') + '</td><td class="small">' + (r.reasons.slice(0, 2).map((x) => esc(x.text)).join('; ') || '<span class="muted">—</span>') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }

  function alertCard(a, compact) {
    const v = S.view, s = v.students.find((x) => x.id === a.studentId);
    return '<div class="alert-card l-' + a.level + '" data-href="#/student/' + a.studentId + '"><div class="ac-top">' + levelBadge(a.level) + '<b>' + esc(s ? s.name : nameOf(a.studentId)) + '</b>' + stateBadge(a) + dueText(a) + '</div>' + (compact ? '' : '<div class="small muted">' + esc((a.reasons || []).slice(0, 3).join(' · ')) + '</div>') + '<div class="small muted">Owner: ' + esc(nameOf(a.ownerId)) + ' · flagged ' + ago(a.createdAt) + '</div></div>';
  }

  function mentorHome() {
    const v = S.view, me = v.user, week = v.settings.week, now = Date.now();
    const studs = v.students, crews = v.crews.filter((c) => c.mentorId === me.id);
    const counts = { green: 0, amber: 0, red: 0 };
    studs.forEach((s) => counts[v.risk[s.id].level]++);
    const checked = studs.filter((s) => v.risk[s.id].checkedInThisWeek).length;
    const mine = v.alerts.filter((a) => a.ownerId === me.id && a.status !== 'closed');
    const act = mine.filter((a) => ['open', 'overdue'].indexOf(C.alertState(a, now)) >= 0).sort((a, b) => a.dueAt - b.dueAt);
    const fu = mine.filter((a) => C.alertState(a, now) === 'followup-due');
    const escalated = v.alerts.filter((a) => a.ownerId !== me.id && a.status !== 'closed');
    const pq = v.questions.filter((q) => q.status === 'pending');
    let html = pageHead('Hi, ' + esc(me.name.split(' ')[0]), 'Crew ' + crews.map((c) => esc(c.name)).join(', ') + ' · ' + studs.length + ' students. Amber students: contact within 48 hours.');
    html += '<div class="kpis">' + kpi('Checked in this week', checked + '/' + studs.length, pct(checked / (studs.length || 1)), checked / studs.length < 0.5 ? 'amber' : '') + kpi('Fine', counts.green, 'green', 'green') + kpi('Watch', counts.amber, 'amber', 'amber') + kpi('Urgent', counts.red, 'with coordinator', 'red') + kpi('Need your action', act.length + fu.length, act.filter((a) => C.alertState(a, now) === 'overdue').length + ' overdue', act.length ? 'amber' : '') + kpi('Questions waiting', pq.length, '', pq.length ? 'blue' : '') + '</div>';
    html += '<div class="grid g2"><div class="stack">';
    html += card('Action needed', act.length ? act.map((a) => alertCard(a)).join('') : empty('No open alerts. 🎉'));
    html += card('14-day follow-up reviews due', fu.length ? fu.map((a) => alertCard(a, true)).join('') : empty('Nothing due.'));
    if (escalated.length) html += card('Escalated to coordinator', escalated.map((a) => alertCard(a, true)).join(''));
    html += '</div><div class="stack">';
    html += card('My crew', '<div class="roster">' + studs.slice().sort((a, b) => ({ red: 0, amber: 1, green: 2 })[v.risk[a.id].level] - ({ red: 0, amber: 1, green: 2 })[v.risk[b.id].level]).map((s) => '<a class="roster-i" href="#/student/' + s.id + '">' + avatar(s.name, 'sm') + '<span>' + esc(s.name) + '</span><i class="dot dot-' + v.risk[s.id].level + '"></i></a>').join('') + '</div>');
    html += card('This week', '<ul class="list plain"><li>' + icon('check') + ' Take attendance at the crew meeting — <a href="#/attendance">open</a></li><li>' + icon('chat') + ' ' + plural(pq.length, 'question') + ' waiting — <a href="#/questions">answer</a></li>' + (week >= 10 && week <= 13 ? '<li>' + icon('usercheck') + ' Week-12 one-to-ones — <a href="#/onetoones">schedule</a></li>' : '') + '<li>' + icon('map') + ' Phase: <b>' + esc(C.phaseOfWeek(week).name) + '</b> — ' + esc(C.phaseOfWeek(week).challenge.toLowerCase()) + '</li></ul>');
    html += '</div></div>';
    return html;
  }

  function staffStudents() {
    const v = S.view, isCoord = v.user.role === 'coordinator';
    let list = v.students;
    const f = S.ui;
    if (f.stuFilter !== 'all') list = list.filter((s) => v.risk[s.id].level === f.stuFilter);
    if (f.stuCrew) list = list.filter((s) => { const c = C.crewOf(v, s.id); return c && c.id === f.stuCrew; });
    if (f.stuQ) list = list.filter((s) => s.name.toLowerCase().indexOf(f.stuQ.toLowerCase()) >= 0);
    const counts = { green: 0, amber: 0, red: 0 };
    v.students.forEach((s) => counts[v.risk[s.id].level]++);
    let html = pageHead(isCoord ? 'All first-year students' : 'My students', 'Green = fine, amber = watch (mentor, 48h), red = urgent (coordinator, 24h). Click a student to open their profile.');
    html += '<div class="toolbar"><div class="chips">' + [['all', 'All (' + v.students.length + ')'], ['red', 'Urgent (' + counts.red + ')'], ['amber', 'Watch (' + counts.amber + ')'], ['green', 'Fine (' + counts.green + ')']].map((x) => '<button class="chip' + (f.stuFilter === x[0] ? ' on' : '') + '" data-ui="stuFilter" data-id="' + x[0] + '">' + x[1] + '</button>').join('') + '</div>' +
      (isCoord ? '<select data-ui-change="stuCrew"><option value="">All crews</option>' + v.crews.map((c) => '<option value="' + c.id + '"' + (f.stuCrew === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select>' : '') +
      '<input class="grow" placeholder="Search by name" data-ui-change="stuQ" value="' + esc(f.stuQ) + '"></div>';
    html += card('', studentRows(list));
    return html;
  }

  function studentProfile(r) {
    const v = S.view, s = v.students.find((x) => x.id === r.param), week = v.settings.week, isCoord = v.user.role === 'coordinator';
    if (!s) return pageHead('Student not found') + '<a href="#/students">Back</a>';
    const risk = v.risk[s.id], crew = C.crewOf(v, s.id), mentor = crew ? v.mentors.find((m) => m.id === crew.mentorId) : null;
    const cks = v.checkins.filter((c) => c.studentId === s.id).sort((a, b) => a.week - b.week);
    const notes = v.notes.filter((n) => n.studentId === s.id).sort((a, b) => b.at - a.at);
    const alerts = v.alerts.filter((a) => a.studentId === s.id).sort((a, b) => b.createdAt - a.createdAt);
    const active = alerts.find((a) => a.status !== 'closed');
    const att = v.attendance[s.id] || {};
    const missed = C.missedDeadlines(v, s.id);
    const visit = v.visits[s.id];
    const tasksDone = C.TASKS.filter((t) => C.taskStatus(v, s.id, t) === 'done').length;
    const meets = v.meetings.filter((m) => m.studentId === s.id);
    const canAct = active && (isCoord || active.ownerId === v.user.id);

    let html = '<a class="back" href="#/students">' + icon('back') + ' Students</a>';
    html += '<div class="profile-head">' + avatar(s.name, 'xl') + '<div><h1>' + esc(s.name) + ' ' + levelBadge(risk.level) + '</h1><p>' + esc(s.program) + (crew ? ' · crew ' + esc(crew.name) : '') + (mentor ? ' · mentor ' + esc(mentor.name) : '') + (s.commuter ? ' · commuter' : '') + ' · interests: ' + s.interests.map(esc).join(', ') + '</p></div></div>';

    html += '<div class="grid g-main"><div class="stack">';
    html += card('Why this status? <span class="muted small">(risk score ' + risk.score + ' · amber ≥ ' + C.AMBER_AT + ', red ≥ ' + C.RED_AT + ')</span>', risk.reasons.length ? '<ul class="reasons">' + risk.reasons.map((x) => '<li><span class="src">' + SOURCE_LABEL[x.source] + '</span>' + esc(x.text) + '<b>+' + x.pts + '</b></li>').join('') + '</ul>' : empty('No warning signs right now.'));

    if (active) {
      let body = '<div class="ac-top">' + levelBadge(active.level) + stateBadge(active) + dueText(active) + '</div><p class="small">Owner: <b>' + esc(nameOf(active.ownerId)) + '</b> (' + active.ownerRole + ') · flagged ' + ago(active.createdAt) + ' · SLA ' + C.SLA_HOURS[active.level] + 'h' + (active.contactedAt ? ' · contacted ' + ago(active.contactedAt) + (active.contactedAt <= active.dueAt ? ' <span class="badge b-green">on time</span>' : ' <span class="badge b-red">late</span>') : '') + '</p>';
      body += '<ol class="log">' + active.log.map((l) => '<li><small>' + new Date(l.at).toLocaleString() + ' · ' + esc(nameOf(l.by)) + '</small>' + esc(l.text) + '</li>').join('') + '</ol>';
      if (canAct) {
        const st = C.alertState(active, Date.now());
        if (st === 'open' || st === 'overdue') {
          body += '<form data-form="logContact" class="form boxed"><input type="hidden" name="alertId" value="' + active.id + '"><b>Log your contact</b><select name="method"><option>in person</option><option>phone call</option><option>chat message</option><option>email</option></select><textarea name="summary" rows="2" placeholder="What did you talk about? How are they?" required></textarea><input name="nextStep" placeholder="Next step (e.g. joined study group, booked counsellor)"><button class="btn btn-primary">Save contact · start 14-day follow-up</button></form>';
        } else {
          body += '<form data-form="reviewFollowUp" class="form boxed"><input type="hidden" name="alertId" value="' + active.id + '"><b>14-day follow-up review' + (st === 'monitoring' ? ' (due ' + ago(active.followUpAt) + ')' : '') + '</b><textarea name="text" rows="2" placeholder="How are things now?"></textarea><div class="row"><button class="btn btn-primary" name="outcome" value="resolved">Resolved — close</button><button class="btn" name="outcome" value="continue">Keep monitoring 14 more days</button></div></form>';
        }
        if (active.ownerRole === 'mentor') body += '<form data-form="escalate" class="form inline"><input type="hidden" name="alertId" value="' + active.id + '"><input name="text" placeholder="Reason for escalation"><button class="btn btn-danger">Escalate to coordinator</button></form>';
      } else body += '<p class="muted small">This alert is owned by ' + esc(nameOf(active.ownerId)) + '.</p>';
      html += card('Active alert', body, { cls: 'l-' + active.level });
    }

    html += card('Weekly check-ins', cks.length ? lineChart({ xMin: 1, xMax: Math.max(2, week), yMin: 1, yMax: 5, yTicks: [1, 2, 3, 4, 5], marker: week, series: [
      { name: 'Belonging', color: '#10b981', points: cks.map((c) => [c.week, c.belonging]) },
      { name: 'Mood', color: '#6366f1', points: cks.map((c) => [c.week, c.mood]) },
      { name: 'Keeping up', color: '#f59e0b', points: cks.map((c) => [c.week, c.keepingUp]) },
      { name: 'Stress', color: '#ef4444', points: cks.map((c) => [c.week, c.stress]) },
    ] }) + (cks.some((c) => c.comment || c.wantsTalk || c.doubt) ? '<ul class="list comments">' + cks.filter((c) => c.comment || c.wantsTalk || c.doubt).reverse().map((c) => '<li><b>Week ' + c.week + '</b> ' + (c.wantsTalk ? '<span class="badge b-amber">wants to talk</span> ' : '') + (c.doubt ? '<span class="badge b-red">doubting</span> ' : '') + esc(c.comment || '') + '</li>').join('') + '</ul>' : '') : empty('No check-ins yet.'));

    html += card('Mentor notes', '<form data-form="addNote" class="form boxed"><input type="hidden" name="studentId" value="' + s.id + '"><textarea name="text" rows="2" placeholder="What did you notice this week?" required></textarea><div class="row"><select name="concern"><option value="0">No concern</option><option value="1">Some concern</option><option value="2">Serious concern</option></select><button class="btn btn-primary">Add note</button></div></form>' +
      (notes.length ? '<ul class="list notes">' + notes.map((n) => '<li><span class="badge ' + ['b-green">fine', 'b-amber">concern', 'b-red">serious'][n.concern] + '</span> <b>Week ' + n.week + '</b> · ' + esc(nameOf(n.by)) + '<p>' + esc(n.text) + '</p></li>').join('') + '</ul>' : ''));

    html += '</div><div class="stack">';
    let attHtml = '<div class="attrow">';
    for (let w = 1; w < Math.max(week, 2); w++) attHtml += '<span class="att ' + (att[w] === true ? 'p' : att[w] === false ? 'a' : 'u') + '">' + w + '</span>';
    html += card('Crew attendance', attHtml + '</div><p class="muted small">green = present, red = absent, grey = not recorded</p>');
    html += card('Studies', '<div class="kpis k2">' + kpi('Missed deadlines', missed.length, '', missed.length ? 'red' : '') + kpi('Journey steps', tasksDone + '/' + C.TASKS.length) + '</div>' + (missed.length ? '<ul class="list">' + missed.map((d) => '<li class="dl late"><div><b>' + esc(d.title) + '</b><small>' + esc(d.course) + ' · week ' + d.week + '</small></div></li>').join('') + '</ul>' : '') + '<p class="small">Professor visit: ' + (visit ? (visit.status === 'done' ? '<span class="badge b-green">done</span>' : '<span class="badge b-blue">planned wk ' + visit.week + '</span>') + (visit.withMentor ? ' <span class="badge b-amber">wants mentor to join</span>' : '') : '<span class="badge b-gray">not yet</span>') + '</p>');
    html += card('Meetings', (meets.length ? meets.map((m) => '<div class="qa"><b>' + (m.type === 'adviser' ? 'Academic adviser' : 'One-to-one') + ' · week ' + m.week + '</b> ' + (m.status === 'done' ? '<span class="badge b-green">done</span><p class="small">' + esc(m.notes) + '</p>' : '<span class="badge b-blue">scheduled</span><form data-form="completeMeeting" class="form inline"><input type="hidden" name="meetingId" value="' + m.id + '"><input name="notes" placeholder="Short notes"><button class="btn btn-sm">Mark done</button></form>') + '</div>').join('') : '') +
      '<form data-form="scheduleMeeting" class="form inline"><input type="hidden" name="studentId" value="' + s.id + '"><input type="hidden" name="type" value="one-to-one"><select name="week">' + weekOptions(Math.max(week, 12) > 16 ? 16 : Math.max(week, Math.min(12, 16)), Math.max(1, week), 16) + '</select><button class="btn btn-sm">Schedule one-to-one</button></form>' +
      (isCoord ? '<form data-form="scheduleMeeting" class="form inline"><input type="hidden" name="studentId" value="' + s.id + '"><input type="hidden" name="type" value="adviser"><select name="week">' + weekOptions(Math.min(16, week + 1), Math.max(1, week), 16) + '</select><button class="btn btn-sm">Refer to academic adviser</button></form>' : ''));
    const closed = alerts.filter((a) => a.status === 'closed');
    if (closed.length) html += card('Alert history', closed.map((a) => '<div class="qa">' + levelBadge(a.level) + ' <b>Week ' + a.week + '</b> · contacted ' + (a.contactedAt && a.contactedAt <= a.dueAt ? 'on time' : 'late') + '<p class="small">' + esc(a.resolution || '') + '</p></div>').join(''));
    html += '</div></div>';
    return html;
  }

  function mentorAttendance() {
    const v = S.view, week = v.settings.week;
    const w = S.ui.attWeek || Math.max(1, week);
    let html = pageHead('Crew attendance', 'Mark who came to the weekly crew meeting. Two missed meetings in a row raise a warning.', '<select data-ui-change="attWeek">' + weekOptions(w, 1, Math.max(1, week)) + '</select>');
    html += card('Week ' + w, '<div class="att-list">' + v.students.map((s) => {
      const val = (v.attendance[s.id] || {})[w];
      return '<div class="att-i"><div class="person sm">' + avatar(s.name, 'sm') + '<b>' + esc(s.name) + '</b></div><div class="seg-btns">' + doBtn('markAttendance', { studentId: s.id, week: w, present: true }, 'Present', val === true ? 'on-green btn-sm' : 'btn-sm btn-ghost') + doBtn('markAttendance', { studentId: s.id, week: w, present: false }, 'Absent', val === false ? 'on-red btn-sm' : 'btn-sm btn-ghost') + '</div></div>';
    }).join('') + '</div>');
    return html;
  }

  function staffQuestions() {
    const v = S.view;
    const pending = v.questions.filter((q) => q.status === 'pending').sort((a, b) => a.at - b.at);
    const answered = v.questions.filter((q) => q.status === 'answered').sort((a, b) => b.answeredAt - a.answeredAt || b.at - a.at);
    let html = pageHead('Questions from students', 'Answer once — add it to the Info hub — and nobody has to ask again.');
    html += card('Waiting (' + pending.length + ')', pending.length ? pending.map((q) => '<div class="qbox"><div class="person sm">' + avatar(nameOf(q.studentId), 'sm') + '<div><b>' + esc(nameOf(q.studentId)) + '</b><small>asked ' + ago(q.at) + '</small></div></div><p class="qtext">“' + esc(q.text) + '”</p>' +
      '<form data-form="answerQuestion" class="form"><input type="hidden" name="questionId" value="' + q.id + '"><textarea name="answer" rows="3" placeholder="Your answer" required></textarea><label class="check"><input type="checkbox" name="addToHub" checked> Add to the Info hub as:</label><input name="hubQuestion" value="' + esc(q.text) + '"><div class="row"><select name="category">' + C.FAQ_CATEGORIES.map((c) => '<option>' + c + '</option>').join('') + '</select><input name="tags" placeholder="tags (optional)"></div><button class="btn btn-primary">Send answer</button></form></div>').join('') : empty('All questions answered. 🎉'));
    if (answered.length) html += card('Answered', answered.map((q) => '<div class="qa"><b>' + esc(q.text) + '</b><p>' + esc(q.answer) + '</p><small class="muted">' + esc(nameOf(q.studentId)) + ' · answered by ' + esc(nameOf(q.answeredBy)) + (q.faqId ? ' · <span class="badge b-green">in Info hub</span>' : '') + '</small></div>').join(''));
    return html;
  }

  function mentorOneToOnes() {
    const v = S.view, week = v.settings.week;
    let html = pageHead('Week-12 one-to-ones', 'Around weeks 10–13 the excitement is gone and doubt grows. A 20-minute personal conversation with every crew member, focused on connection — not only grades.');
    const rows = v.students.map((s) => {
      const m = v.meetings.find((x) => x.studentId === s.id && x.type === 'one-to-one');
      const r = v.risk[s.id];
      let right;
      if (!m) right = '<form data-form="scheduleMeeting" class="form inline"><input type="hidden" name="studentId" value="' + s.id + '"><input type="hidden" name="type" value="one-to-one"><select name="week">' + weekOptions(Math.max(week, 12) > 16 ? 16 : Math.max(week, 12), Math.max(1, week), 16) + '</select><button class="btn btn-sm">Schedule</button></form>';
      else if (m.status !== 'done') right = '<form data-form="completeMeeting" class="form inline"><input type="hidden" name="meetingId" value="' + m.id + '"><input name="notes" placeholder="Notes: how is it going?"><button class="btn btn-sm btn-primary">Done</button></form>';
      else right = '<span class="badge b-green">done</span> <span class="small muted">' + esc(m.notes) + '</span>';
      return '<div class="att-i"><a class="person sm" href="#/student/' + s.id + '">' + avatar(s.name, 'sm') + '<b>' + esc(s.name) + '</b> <i class="dot dot-' + r.level + '"></i></a><div>' + (m && m.status !== 'done' ? '<span class="badge b-blue">week ' + m.week + '</span> ' : '') + right + '</div></div>';
    });
    const done = v.meetings.filter((m) => m.type === 'one-to-one' && m.status === 'done').length;
    html += '<div class="kpis">' + kpi('Done', done + '/' + v.students.length) + kpi('Scheduled', v.meetings.filter((m) => m.type === 'one-to-one' && m.status !== 'done').length) + kpi('Red-flag students', v.students.filter((s) => v.risk[s.id].level === 'red').length, 'also get an academic adviser', 'red') + '</div>';
    html += card('Crew', '<div class="att-list">' + rows.join('') + '</div>');
    return html;
  }

  // ---------------- coordinator
  function coordHome() {
    const v = S.view, week = v.settings.week, now = Date.now(), studs = v.students;
    const counts = { green: 0, amber: 0, red: 0 };
    studs.forEach((s) => counts[v.risk[s.id].level]++);
    const checked = studs.filter((s) => v.risk[s.id].checkedInThisWeek).length;
    const sla = C.slaStats(v, now);
    const active = v.alerts.filter((a) => a.status !== 'closed');
    const overdue = active.filter((a) => C.alertState(a, now) === 'overdue');
    const mineRed = active.filter((a) => a.ownerId === 'coord' && ['open', 'overdue', 'followup-due'].indexOf(C.alertState(a, now)) >= 0).sort((a, b) => a.dueAt - b.dueAt);

    let html = pageHead('First-year overview', v.settings.semester + ' · ' + studs.length + ' students in ' + v.crews.length + ' crews · phase “' + esc(C.phaseOfWeek(week).name) + '”: ' + esc(C.phaseOfWeek(week).challenge.toLowerCase()));
    html += '<div class="kpis">' + kpi('Checked in this week', pct(checked / studs.length), checked + ' of ' + studs.length) + kpi('Fine', counts.green, pct(counts.green / studs.length), 'green') + kpi('Watch', counts.amber, 'mentor · 48h', 'amber') + kpi('Urgent', counts.red, 'coordinator · 24h', 'red') + kpi('Responded on time', pct(sla.compliance), sla.onTime + ' on time · ' + (sla.late + sla.overdue) + ' late/overdue', sla.compliance < 0.8 ? 'amber' : 'green') + kpi('Overdue alerts', overdue.length, overdue.length ? 'need action now' : 'nobody missed', overdue.length ? 'red' : 'green') + '</div>';

    html += '<div class="grid g2">';
    const wk = [];
    for (let w = 1; w <= Math.max(week, 1); w++) {
      const cs = v.checkins.filter((c) => c.week === w);
      wk.push({ w: w, bel: cs.length ? C.mean(cs.map((c) => c.belonging)) : null, mood: cs.length ? C.mean(cs.map((c) => c.mood)) : null, keep: cs.length ? C.mean(cs.map((c) => c.keepingUp)) : null, rate: cs.length / studs.length });
    }
    html += card('Average belonging, mood & keeping-up by week', lineChart({ xMin: 1, xMax: Math.max(week, 2), yMin: 1, yMax: 5, yTicks: [1, 2, 3, 4, 5], series: [
      { name: 'Belonging', color: '#10b981', points: wk.map((x) => [x.w, x.bel]) }, { name: 'Mood', color: '#6366f1', points: wk.map((x) => [x.w, x.mood]) }, { name: 'Keeping up', color: '#f59e0b', points: wk.map((x) => [x.w, x.keep]) }] }) + '<p class="muted small">Belonging is measured every week — a single October survey does not predict who stays; later, repeated measurements do.</p>');
    html += card('Check-in response rate', lineChart({ xMin: 1, xMax: Math.max(week, 2), yMin: 0, yMax: 1, yTicks: [0, 0.25, 0.5, 0.75, 1], yFmt: (x) => Math.round(x * 100) + '%', series: [{ name: 'Students who checked in', color: '#0ea5e9', points: wk.map((x) => [x.w, x.rate]) }] }) + '<p class="muted small">The current week is still in progress.</p>');
    html += '</div>';

    html += '<div class="grid g2">';
    html += card('Needs your action (red alerts, 24h)', mineRed.length ? mineRed.map((a) => alertCard(a)).join('') : empty('No red alerts waiting. 🎉'), { extra: '<a class="link" href="#/alerts">All alerts</a>' });
    html += card('Risk by crew', '<div class="crew-risk">' + v.crews.map((c) => {
      const cc = { green: 0, amber: 0, red: 0 };
      c.studentIds.forEach((id) => { if (v.risk[id]) cc[v.risk[id].level]++; });
      const late = v.alerts.filter((a) => a.ownerId === c.mentorId && C.alertState(a, now) === 'overdue').length;
      return '<div class="cr"><div><b>' + esc(c.name) + '</b><small>' + esc(nameOf(c.mentorId)) + (late ? ' · <span class="bad">' + late + ' overdue</span>' : '') + '</small></div>' + segBar(cc) + '</div>';
    }).join('') + '</div>');
    html += '</div>';

    const pv = studs.filter((s) => v.visits[s.id] && v.visits[s.id].status === 'done').length;
    const sg = studs.filter((s) => v.groups.some((g) => g.members.indexOf(s.id) >= 0)).length;
    const lastW = week - 1;
    const attended = lastW >= 1 ? studs.filter((s) => (v.attendance[s.id] || {})[lastW] === true).length : 0;
    const o2o = v.meetings.filter((m) => m.type === 'one-to-one' && m.status === 'done').length;
    const hubQ = v.faq.filter((f) => f.source === 'student question').length;
    html += card('Journey milestones', '<div class="milestones">' + [
      ['Crew meeting attendance (last week)', attended / studs.length],
      ['Visited a professor (weeks 3–5)', pv / studs.length],
      ['In a peer study group', sg / studs.length],
      ['Week-12 one-to-one done', o2o / studs.length],
    ].map((m) => '<div><div class="ms-h"><span>' + m[0] + '</span><b>' + pct(m[1]) + '</b></div><div class="progress"><i style="width:' + (m[1] * 100) + '%"></i></div></div>').join('') + '</div><p class="muted small">Info hub: ' + v.faq.length + ' articles, ' + hubQ + ' added from real student questions.</p>');
    return html;
  }

  function coordAlerts() {
    const v = S.view, now = Date.now(), tab = S.ui.alertTab;
    const all = v.alerts.slice().sort((a, b) => (a.status === 'closed') - (b.status === 'closed') || a.dueAt - b.dueAt);
    const st = (a) => C.alertState(a, now);
    const tabs = [['active', 'All active', (a) => a.status !== 'closed'], ['overdue', 'Overdue', (a) => st(a) === 'overdue'], ['open', 'Awaiting contact', (a) => st(a) === 'open'], ['followup-due', '14-day review due', (a) => st(a) === 'followup-due'], ['monitoring', 'Monitoring', (a) => st(a) === 'monitoring'], ['closed', 'Closed', (a) => a.status === 'closed']];
    const cur = tabs.find((t) => t[0] === tab) || tabs[0];
    const list = all.filter(cur[2]);
    const sla = C.slaStats(v, now);
    let html = pageHead('Alerts', 'Every warning has an owner and a deadline: mentor contacts amber students within 48h, coordinator contacts red students within 24h, everything is reviewed again after 14 days.');
    html += '<div class="kpis">' + kpi('Responded on time', pct(sla.compliance), 'SLA compliance', sla.compliance < 0.8 ? 'amber' : 'green') + kpi('On time', sla.onTime, '', 'green') + kpi('Late', sla.late, '', sla.late ? 'amber' : '') + kpi('Overdue now', sla.overdue, '', sla.overdue ? 'red' : '') + kpi('Pending (in time)', sla.pending) + '</div>';
    html += '<div class="chips">' + tabs.map((t) => '<button class="chip' + (t[0] === cur[0] ? ' on' : '') + '" data-ui="alertTab" data-id="' + t[0] + '">' + t[1] + ' (' + all.filter(t[2]).length + ')</button>').join('') + '</div>';
    html += card('', list.length ? '<div class="table-wrap"><table class="table"><thead><tr><th>Student</th><th>Level</th><th>Owner</th><th>Status</th><th>Deadline</th><th>Reasons</th></tr></thead><tbody>' + list.map((a) => '<tr data-href="#/student/' + a.studentId + '"><td><b>' + esc(nameOf(a.studentId)) + '</b><br><small class="muted">flagged ' + ago(a.createdAt) + '</small></td><td>' + levelBadge(a.level) + '</td><td>' + esc(nameOf(a.ownerId)) + '<br><small class="muted">' + a.ownerRole + '</small></td><td>' + stateBadge(a) + '</td><td>' + dueText(a) + '</td><td class="small">' + esc((a.reasons || []).slice(0, 2).join('; ')) + '</td></tr>').join('') + '</tbody></table></div>' : empty('Nothing here.'));
    return html;
  }

  function coordCrews() {
    const v = S.view, now = Date.now();
    let html = pageHead('Crews & matching', 'Every first-year is matched to a crew of ' + C.CREW_MIN + '–' + C.CREW_MAX + ' before classes start: same faculty, shared interests, commuters spread fairly, each led by a trained senior mentor.');
    html += card('Crews', '<div class="table-wrap"><table class="table"><thead><tr><th>Crew</th><th>Mentor</th><th>Size</th><th>Commuters</th><th>Shared interests</th><th>Meets</th><th>Risk</th><th>Mentor SLA</th></tr></thead><tbody>' + v.crews.map((c) => {
      const mem = v.students.filter((s) => c.studentIds.indexOf(s.id) >= 0);
      let pairs = 0, ov = 0;
      for (let i = 0; i < mem.length; i++) for (let j = i + 1; j < mem.length; j++) { pairs++; ov += C.interestOverlap(mem[i], mem[j]) > 0 ? 1 : 0; }
      const cc = { green: 0, amber: 0, red: 0 };
      mem.forEach((s) => cc[v.risk[s.id].level]++);
      const sla = C.slaStats(v, now, (a) => a.ownerId === c.mentorId || (a.history || []).some((h) => h.ownerId === c.mentorId));
      const sizeOk = mem.length >= C.CREW_MIN && mem.length <= C.CREW_MAX;
      return '<tr><td><b>' + esc(c.name) + '</b><br><small class="muted">' + esc((C.FACULTIES.find((f) => f.id === c.faculty) || {}).name || '') + '</small></td><td>' + esc(nameOf(c.mentorId)) + '</td><td>' + (sizeOk ? mem.length : '<span class="badge b-amber">' + mem.length + '</span>') + '</td><td>' + mem.filter((s) => s.commuter).length + '</td><td>' + (pairs ? pct(ov / pairs) + ' of pairs' : '—') + '</td><td class="small">' + c.meetingDay + ' ' + c.meetingTime + '</td><td style="min-width:140px">' + segBar(cc) + '</td><td>' + pct(sla.compliance) + '</td></tr>';
    }).join('') + '</tbody></table></div>');
    html += '<div class="grid g2">';
    html += card('Add a late-arriving student', '<form data-form="addStudent" class="form" data-live-form="match"><input name="name" placeholder="Full name, e.g. Aziza K." required><select name="faculty">' + C.FACULTIES.map((f) => '<option value="' + f.id + '">' + f.name + '</option>').join('') + '</select><label class="check"><input type="checkbox" name="commuter"> Commutes from far away</label><label class="lbl">Interests</label><div class="chips">' + C.INTERESTS.map((i) => '<label class="chip check-chip"><input type="checkbox" name="interests" value="' + i + '">' + i + '</label>').join('') + '</div><div id="match-preview" class="note small">Fill in the form to preview the best crew.</div><button class="btn btn-primary">Add & assign to crew</button></form>');
    html += card('How matching works', '<ol class="small rules"><li>Students are grouped by <b>faculty</b> so crewmates share classes.</li><li>Each faculty is split into crews of ' + C.CREW_MIN + '–' + C.CREW_MAX + '. <b>Commuters are spread</b> across crews so nobody is the only one.</li><li>Within a faculty, students with <b>shared interests</b> are placed together.</li><li>Late arrivals join the crew with the best fit and free space.</li><li>Each crew gets a <b>trained senior mentor</b> from the same faculty and a fixed weekly meeting slot.</li></ol>');
    html += '</div>';
    return html;
  }

  function coordEvents() {
    const v = S.view, week = v.settings.week;
    let html = pageHead('Events', 'Small group events planned for the moments motivation usually drops.');
    html += '<div class="grid g-main">' + card('Semester events', '<div class="events">' + v.events.slice().sort((a, b) => a.week - b.week).map((e) => '<div class="event' + (e.week < week ? ' past' : '') + '"><div class="ev-w">W' + e.week + '</div><div><b>' + esc(e.title) + '</b><small>' + esc(e.desc) + '</small></div><span class="badge b-gray">' + e.rsvps.length + ' ' + (e.week < week ? 'attended' : 'going') + '</span></div>').join('') + '</div>');
    html += card('Create an event', '<form data-form="createEvent" class="form"><input name="title" placeholder="Title" required><textarea name="desc" rows="2" placeholder="Description"></textarea><div class="row"><select name="week">' + weekOptions(Math.max(1, week), 1, 16) + '</select><select name="type"><option value="social">Social</option><option value="meetup">Meetup</option><option value="story">Senior stories</option><option value="study">Study</option></select></div><button class="btn btn-primary">Create</button></form>') + '</div>';
    return html;
  }

  function coordSettings() {
    const v = S.view, week = v.settings.week;
    let html = pageHead('Settings & rules', 'The semester clock and the rules behind the warning system.');
    html += '<div class="grid g2">';
    html += card('Semester week (demo clock)', '<div class="weekctl">' + doBtn('setWeek', { week: week - 1 }, '−', 'btn-ghost') + '<b>Week ' + week + '</b>' + doBtn('setWeek', { week: week + 1 }, '+', 'btn-ghost') + '</div><input type="range" min="0" max="16" value="' + week + '" data-ui-change="setWeek" class="full">' + journeyStrip(week) + '<p class="muted small">Moving the clock changes which phase students see, which deadlines count as missed and which check-ins are expected.</p><hr>' + '<button class="btn btn-danger" data-ui="reset">Reset demo data</button>');
    html += card('Warning rules', '<table class="table rules-t"><thead><tr><th>Signal</th><th>Points</th></tr></thead><tbody>' + [
      ['Missed weekly check-in (per week, last 2)', '+1'], ['Low belonging (≤2/5)', '+2'], ['Low mood (≤2/5)', '+2'], ['High stress (4 / 5)', '+1 / +2'], ['Falling behind in studies (≤2/5)', '+2'],
      ['Asked mentor to reach out', '+2 (at least amber)'], ['Doubting whether to continue', '+3 (red if belonging ≤2)'], ['Belonging dropped ≥1.5 vs previous weeks', '+1'],
      ['Mentor note: concern / serious concern', '+2 / +4'], ['Missed crew meeting (per meeting, last 2)', '+1'], ['Missed deadlines (last 4 weeks)', '+1 each, max 3'],
    ].map((r) => '<tr><td>' + r[0] + '</td><td><b>' + r[1] + '</b></td></tr>').join('') + '</tbody></table><div class="levels"><div>' + levelBadge('green') + ' 0–' + (C.AMBER_AT - 1) + ' points</div><div>' + levelBadge('amber') + ' ' + C.AMBER_AT + '–' + (C.RED_AT - 1) + ' → mentor contacts within <b>48h</b></div><div>' + levelBadge('red') + ' ' + C.RED_AT + '+ → coordinator contacts within <b>24h</b></div><div>After contact → <b>14-day</b> follow-up review</div></div>');
    html += '</div>';
    return html;
  }

  const PAGES = {
    student: { home: studentHome, journey: studentJourney, checkin: studentCheckin, planner: studentPlanner, hub: hubPage, professors: studentProfessors, crew: studentCrew },
    mentor: { home: mentorHome, students: staffStudents, student: studentProfile, attendance: mentorAttendance, questions: staffQuestions, onetoones: mentorOneToOnes, hub: hubPage },
    coordinator: { home: coordHome, alerts: coordAlerts, students: staffStudents, student: studentProfile, crews: coordCrews, questions: staffQuestions, events: coordEvents, hub: hubPage, settings: coordSettings },
  };

  // ------------------------------------------------------------ events
  async function run(name, payload) {
    try {
      const res = await store.action(name, payload);
      if (res && res.message) toast(res.message);
      await refresh();
      return true;
    } catch (e) { toast(e.message, true); return false; }
  }
  function formObj(form, submitter) {
    const o = {};
    Array.prototype.forEach.call(form.elements, (el) => {
      if (!el.name || el.tagName === 'BUTTON') return;
      if (el.type === 'checkbox') {
        if (form.querySelectorAll('[name="' + el.name + '"]').length > 1) { o[el.name] = o[el.name] || []; if (el.checked) o[el.name].push(el.value); }
        else o[el.name] = el.checked;
      } else if (el.type === 'radio') { if (el.checked) o[el.name] = el.value; }
      else o[el.name] = el.value;
    });
    if (submitter && submitter.name) o[submitter.name] = submitter.value;
    return o;
  }

  document.addEventListener('submit', async (e) => {
    const form = e.target.closest('form[data-form]');
    if (!form) return;
    e.preventDefault();
    const name = form.getAttribute('data-form');
    const ok = await run(name, formObj(form, e.submitter));
    if (ok && name === 'checkin') location.hash = '#/home';
  });

  document.addEventListener('click', async (e) => {
    const d = e.target.closest('[data-do]');
    if (d) { e.preventDefault(); let p = {}; try { p = JSON.parse(d.getAttribute('data-p') || '{}'); } catch (x) { /* ignore */ } return run(d.getAttribute('data-do'), p); }
    const u = e.target.closest('[data-ui]');
    if (u) {
      const k = u.getAttribute('data-ui'), id = u.getAttribute('data-id');
      if (k === 'login') return login(id);
      if (k === 'loginPick') return login(document.getElementById('pick-student').value);
      if (k === 'logout') { S.uid = null; S.view = null; ls.del('compass-uid'); location.hash = ''; return refresh(); }
      if (k === 'hubCat') { S.ui.hubCat = id; return render(); }
      if (k === 'stuFilter') { S.ui.stuFilter = id; return render(); }
      if (k === 'alertTab') { S.ui.alertTab = id; return render(); }
      if (k === 'prof') { S.ui.prof = id; return render(); }
      if (k === 'copyEmail') { const t = document.getElementById('email-body'); t.select(); try { await navigator.clipboard.writeText(t.value); } catch (x) { document.execCommand('copy'); } return toast('Email copied — paste it into your mail app.'); }
      if (k === 'reset') {
        // two-click confirmation (window.confirm is blocked in sandboxed frames)
        if (u.dataset.armed) { await run('resetDemo', {}); return; }
        u.dataset.armed = '1'; u.textContent = 'Click again to confirm reset';
        setTimeout(() => { if (u.isConnected) { delete u.dataset.armed; u.textContent = 'Reset demo data'; } }, 4000);
        return;
      }
    }
    const row = e.target.closest('[data-href]');
    if (row && !e.target.closest('a,button,input,select,textarea,form')) location.hash = row.getAttribute('data-href');
  });

  document.addEventListener('change', (e) => {
    const el = e.target.closest('[data-ui-change]');
    if (el) {
      const k = el.getAttribute('data-ui-change');
      if (k === 'setWeek') return run('setWeek', { week: Number(el.value) });
      if (k === 'attWeek') { S.ui.attWeek = Number(el.value); return render(); }
      if (k === 'stuCrew') { S.ui.stuCrew = el.value; return render(); }
      if (k === 'stuQ') { S.ui.stuQ = el.value; return render(); }
    }
    const lf = e.target.closest('form[data-live-form="match"]');
    if (lf) matchPreview(lf);
  });

  document.addEventListener('input', (e) => {
    const el = e.target;
    const k = el.getAttribute && el.getAttribute('data-live');
    if (k === 'hub') { S.ui.hubQ = el.value; document.getElementById('hub-results').innerHTML = hubResults(); }
    else if (k === 'similar') {
      const box = document.getElementById('similar');
      const res = el.value.trim().length > 6 ? C.searchFaq(S.view.faq, el.value).slice(0, 3) : [];
      box.innerHTML = res.length ? '<div class="note small"><b>Maybe already answered:</b><ul>' + res.map((f) => '<li><a href="#/hub?q=' + encodeURIComponent(f.q) + '">' + esc(f.q) + '</a></li>').join('') + '</ul></div>' : '';
    } else if (k === 'topic') { S.ui.topic = el.value; clearTimeout(S.ui.tt); S.ui.tt = setTimeout(() => { render(); const t = document.getElementById('topic'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }, 500); }
    const lf = el.closest && el.closest('form[data-live-form="match"]');
    if (lf) matchPreview(lf);
  });

  function matchPreview(form) {
    const o = formObj(form);
    const box = document.getElementById('match-preview');
    if (!o.name) { box.innerHTML = 'Fill in the form to preview the best crew.'; return; }
    const fake = { id: '_new', name: o.name, faculty: o.faculty, commuter: !!o.commuter, interests: o.interests && o.interests.length ? o.interests : ['Reading'] };
    const best = C.bestCrew(S.view, fake);
    box.innerHTML = best ? '<b>Best fit: crew ' + esc(best.crew.name) + '</b> (' + best.size + '/' + C.CREW_MAX + ' members) — ' + esc(best.why.join(', ') || 'has space') : 'All crews are full.';
  }

  async function login(id) { S.uid = id; ls.set('compass-uid', id); location.hash = '#/home'; await refresh(); window.scrollTo(0, 0); }

  window.addEventListener('hashchange', () => { if (S.view) { render(); window.scrollTo(0, 0); } });

  (async function boot() {
    await store.init();
    S.uid = ls.get('compass-uid');
    await refresh();
  })();
})();
