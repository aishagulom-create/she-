/*
 * Compass — core domain logic.
 * Shared by the Node server (server.js) and the browser (offline/demo mode),
 * so the risk engine, alert rules and actions behave identically everywhere.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CompassCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const HOUR = 3600e3;
  const DAY = 24 * HOUR;
  const TOTAL_WEEKS = 16;
  const SLA_HOURS = { amber: 48, red: 24 };
  const FOLLOW_UP_DAYS = 14;
  const HEAVY_HOURS = 16;
  const HEAVY_COUNT = 3;
  const CREW_MIN = 8;
  const CREW_MAX = 10;
  const AMBER_AT = 3; // risk points
  const RED_AT = 8;

  // ---------------------------------------------------------------- journey
  const PHASES = [
    { id: 'prepare', name: 'Prepare', from: 0, to: 0, color: '#6366f1',
      challenge: 'Uncertainty before day one',
      goal: 'Arrive already knowing your crew and your mentor',
      support: ['Crew matched before classes start', 'Welcome message from your mentor', 'First-week guide in the Info hub'] },
    { id: 'arrive', name: 'Arrive', from: 1, to: 2, color: '#0ea5e9',
      challenge: 'Information overload',
      goal: 'Know where things are and who to ask',
      support: ['Weekly crew meetings begin', 'Info hub + ask-your-mentor', 'All deadlines loaded into your planner'] },
    { id: 'connect', name: 'Connect', from: 3, to: 5, color: '#10b981',
      challenge: 'Loneliness',
      goal: 'Make friends and break the ice with professors',
      support: ['Guided office-hours visit (with your mentor if you want)', 'Crew social', 'Planning meetup in week 5'] },
    { id: 'keepup', name: 'Keep up', from: 6, to: 9, color: '#f59e0b',
      challenge: 'Deadlines pile up',
      goal: 'Stay on top of the midterm workload',
      support: ['Heavy-week warnings two weeks ahead', 'Peer study groups', 'Mentor follow-up on missed deadlines'] },
    { id: 'persist', name: 'Stay the course', from: 10, to: 13, color: '#ec4899',
      challenge: 'Doubt and low motivation',
      goal: 'Remember why you started',
      support: ['Week-12 one-to-one with your mentor', 'Academic adviser for red-flag students', 'Senior student stories and small events'] },
    { id: 'finish', name: 'Finish strong', from: 14, to: 16, color: '#8b5cf6',
      challenge: 'Exam stress',
      goal: 'Prepare for exams and reflect on the semester',
      support: ['Exam revision planning', 'Study groups', 'Semester reflection with your crew'] },
  ];

  const TASKS = [
    { id: 't-hello', phase: 'prepare', week: 0, title: 'Say hello to your crew', desc: 'Open your crew page and meet your mentor and crewmates before classes start.', link: '#/crew' },
    { id: 't-guide', phase: 'prepare', week: 0, title: 'Read the first-week guide', desc: 'Everything you need for day one, in one place.', link: '#/hub?q=first week' },
    { id: 't-crew1', phase: 'arrive', week: 1, title: 'Attend your first crew meeting', desc: 'Your mentor marks attendance.', auto: 'crewMeeting', link: '#/crew' },
    { id: 't-checkin', phase: 'arrive', week: 1, title: 'Do your first weekly check-in', desc: '30 seconds, every week.', auto: 'checkin', link: '#/checkin' },
    { id: 't-map', phase: 'arrive', week: 1, title: 'Find your classrooms and the library', desc: 'Room codes are explained in the Info hub.', link: '#/hub?q=room' },
    { id: 't-plan', phase: 'arrive', week: 2, title: 'Check all your deadlines in the planner', desc: 'Every course deadline is already there. Add your own.', link: '#/planner' },
    { id: 't-prof', phase: 'connect', week: 3, weekTo: 5, title: 'Visit one professor in office hours', desc: 'Use the email template. Bring your mentor if you like.', auto: 'profVisit', link: '#/professors' },
    { id: 't-social', phase: 'connect', week: 3, title: 'Join the crew social', desc: 'RSVP on your crew page.', auto: 'rsvp:ev-social', link: '#/crew' },
    { id: 't-meetup', phase: 'connect', week: 5, title: 'Planning meetup: map out weeks 6–9', desc: 'Bring your planner; leave with a plan for midterms.', auto: 'rsvp:ev-meetup', link: '#/crew' },
    { id: 't-group', phase: 'keepup', week: 6, title: 'Join a peer study group', desc: 'Study with classmates before midterms.', auto: 'studyGroup', link: '#/planner' },
    { id: 't-heavy', phase: 'keepup', week: 6, title: 'Prepare for your heaviest week', desc: 'The planner shows it two weeks early.', link: '#/planner' },
    { id: 't-mid', phase: 'keepup', week: 9, title: 'Submit all midterm work', desc: 'Tick each deadline in the planner.', link: '#/planner' },
    { id: 't-story', phase: 'persist', week: 11, title: 'Senior stories evening', desc: 'Hear how senior students got through their first year.', auto: 'rsvp:ev-stories', link: '#/crew' },
    { id: 't-121', phase: 'persist', week: 12, title: 'One-to-one with your mentor', desc: '20 minutes: how is it really going?', auto: 'oneToOne', link: '#/crew' },
    { id: 't-goals', phase: 'persist', week: 13, title: 'Set your goals for the exams', desc: 'Write down 3 goals and share them with your mentor.' },
    { id: 't-rev', phase: 'finish', week: 14, title: 'Make an exam revision plan', desc: 'Use the planner to spread revision across weeks 14–16.', link: '#/planner' },
    { id: 't-reflect', phase: 'finish', week: 16, title: 'Semester reflection with your crew', desc: 'Celebrate and plan the next semester.', auto: 'rsvp:ev-close', link: '#/crew' },
  ];

  const FACULTIES = [
    { id: 'cs', name: 'Computer Science', courses: ['Programming I', 'Calculus I', 'Discrete Mathematics', 'Academic English'] },
    { id: 'eco', name: 'Economics', courses: ['Microeconomics', 'Mathematics for Economists', 'Statistics I', 'Academic English'] },
    { id: 'med', name: 'Medicine', courses: ['Anatomy I', 'Biochemistry', 'Medical Latin', 'Academic English'] },
    { id: 'law', name: 'Law', courses: ['Theory of State and Law', 'Constitutional Law', 'Roman Law', 'Academic English'] },
    { id: 'eng', name: 'Engineering', courses: ['Engineering Mathematics', 'Physics I', 'Technical Drawing', 'Academic English'] },
    { id: 'lang', name: 'Languages', courses: ['Introduction to Linguistics', 'Grammar Practice', 'Phonetics', 'Academic Writing'] },
  ];

  const INTERESTS = ['Sport', 'Music', 'Gaming', 'Art', 'Volunteering', 'Tech', 'Reading', 'Travel', 'Film', 'Debate'];
  const CREW_NAMES = ['Polaris', 'Orion', 'Vega', 'Lyra', 'Atlas', 'Nova', 'Sirius', 'Altair', 'Draco', 'Cygnus', 'Rigel', 'Antares'];
  const FAQ_CATEGORIES = ['Academic rules', 'Schedule & rooms', 'Services', 'Money & scholarships', 'Campus life', 'Wellbeing'];

  // ---------------------------------------------------------------- helpers
  function rng(seed) {
    return function () {
      seed |= 0; seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mean = (arr) => (arr.length ? arr.reduce((s, x) => s + x, 0) / arr.length : 0);
  function newId(db, prefix) { db.meta.seq = (db.meta.seq || 1000) + 1; return prefix + db.meta.seq.toString(36); }
  function fail(msg) { const e = new Error(msg); e.userFacing = true; throw e; }
  function need(user, roles) { if (!user || roles.indexOf(user.role) < 0) fail('You do not have permission for this action.'); }
  function text(v, max) { v = String(v == null ? '' : v).trim(); return max ? v.slice(0, max) : v; }

  function phaseOfWeek(week) {
    return PHASES.find((p) => week >= p.from && week <= p.to) || PHASES[PHASES.length - 1];
  }
  function findUser(db, id) {
    return db.students.find((u) => u.id === id) || db.mentors.find((u) => u.id === id) || db.staff.find((u) => u.id === id) || null;
  }
  function crewOf(db, sid) { return db.crews.find((c) => c.studentIds.indexOf(sid) >= 0) || null; }
  function mentorOfStudent(db, sid) { const c = crewOf(db, sid); return c ? db.mentors.find((m) => m.id === c.mentorId) : null; }
  function studentsOfMentor(db, mid) {
    const ids = [];
    db.crews.filter((c) => c.mentorId === mid).forEach((c) => ids.push.apply(ids, c.studentIds));
    return db.students.filter((s) => ids.indexOf(s.id) >= 0);
  }

  // ---------------------------------------------------------------- workload
  function deadlinesFor(db, sid) {
    const s = db.students.find((x) => x.id === sid);
    if (!s) return [];
    return db.deadlines
      .filter((d) => (d.studentId ? d.studentId === sid : d.faculty === s.faculty))
      .sort((a, b) => a.week - b.week || a.course.localeCompare(b.course));
  }
  function isDone(db, sid, did) { return !!(db.submissions[sid] && db.submissions[sid][did]); }
  function missedDeadlines(db, sid) {
    const week = db.settings.week;
    return deadlinesFor(db, sid).filter((d) => d.week < week && !isDone(db, sid, d.id));
  }
  function weekLoad(db, sid) {
    const out = [];
    for (let w = 1; w <= TOTAL_WEEKS; w++) out.push({ week: w, hours: 0, count: 0, heavy: false, items: [] });
    deadlinesFor(db, sid).forEach((d) => {
      const slot = out[d.week - 1];
      if (!slot) return;
      slot.hours += d.hours || 0; slot.count += 1; slot.items.push(d);
    });
    out.forEach((s) => { s.heavy = s.hours >= HEAVY_HOURS || s.count >= HEAVY_COUNT; });
    return out;
  }
  /** Heavy weeks that start within the next two weeks (warn early, not the night before). */
  function heavyWarnings(db, sid) {
    const week = db.settings.week;
    return weekLoad(db, sid).filter((s) => s.heavy && s.week >= week && s.week <= week + 2)
      .map((s) => Object.assign({}, s, { inWeeks: s.week - week }));
  }

  // ---------------------------------------------------------------- risk engine
  /**
   * Combines four signal sources into green / amber / red:
   *  weekly check-in, mentor notes, crew-meeting attendance and missed deadlines.
   */
  function computeRisk(db, sid) {
    const week = db.settings.week;
    const cks = db.checkins.filter((c) => c.studentId === sid).sort((a, b) => a.week - b.week);
    const reasons = [];
    let score = 0, forceRed = false, floorAmber = false;
    const add = (pts, txt, source) => { score += pts; reasons.push({ pts: pts, text: txt, source: source }); };

    let missing = 0;
    for (let w = Math.max(1, week - 2); w <= week - 1; w++) if (!cks.some((c) => c.week === w)) missing++;
    if (missing) add(missing, missing === 2 ? 'No check-in for 2 weeks' : "Missed last week's check-in", 'checkin');

    const recent = cks.filter((c) => c.week >= week - 1);
    const latest = recent.length ? recent[recent.length - 1] : null;
    if (latest) {
      if (latest.belonging <= 2) add(2, 'Low sense of belonging (' + latest.belonging + '/5)', 'checkin');
      if (latest.mood <= 2) add(2, 'Low mood (' + latest.mood + '/5)', 'checkin');
      if (latest.stress >= 4) add(latest.stress - 3, 'High stress (' + latest.stress + '/5)', 'checkin');
      if (latest.keepingUp <= 2) add(2, 'Falling behind in studies (' + latest.keepingUp + '/5)', 'checkin');
      if (latest.wantsTalk) { add(2, 'Asked for their mentor to reach out', 'checkin'); floorAmber = true; }
      if (latest.doubt) { add(3, 'Doubting whether to continue', 'checkin'); if (latest.belonging <= 2) forceRed = true; }
      const earlier = cks.filter((c) => c.week < latest.week && c.week >= latest.week - 4);
      if (earlier.length >= 2) {
        const avg = mean(earlier.map((c) => c.belonging));
        if (avg - latest.belonging >= 1.5) add(1, 'Belonging dropping (' + avg.toFixed(1) + ' → ' + latest.belonging + ')', 'trend');
      }
    }

    const notes = db.notes.filter((n) => n.studentId === sid && n.week >= week - 2).sort((a, b) => a.at - b.at);
    const note = notes[notes.length - 1];
    if (note && note.concern > 0) {
      add(note.concern === 2 ? 4 : 2, 'Mentor ' + (note.concern === 2 ? 'serious concern' : 'concern') + ': “' + note.text.slice(0, 60) + (note.text.length > 60 ? '…' : '') + '”', 'mentor');
    }

    const att = db.attendance[sid] || {};
    let absent = 0;
    for (let w = Math.max(1, week - 2); w <= week - 1; w++) if (att[w] === false) absent++;
    if (absent) add(absent, absent === 2 ? 'Missed the last 2 crew meetings' : 'Missed the last crew meeting', 'attendance');

    const missed = missedDeadlines(db, sid).filter((d) => d.week >= week - 4);
    if (missed.length) add(Math.min(3, missed.length), missed.length + ' missed deadline' + (missed.length > 1 ? 's' : '') + ' in the last 4 weeks', 'deadlines');

    const level = forceRed || score >= RED_AT ? 'red' : score >= AMBER_AT || floorAmber ? 'amber' : 'green';
    return { level: level, score: score, reasons: reasons, latest: latest, checkedInThisWeek: cks.some((c) => c.week === week) };
  }

  // ---------------------------------------------------------------- alerts
  function ownerFor(db, sid, level) {
    if (level === 'red') return { role: 'coordinator', id: 'coord' };
    const m = mentorOfStudent(db, sid);
    return m ? { role: 'mentor', id: m.id } : { role: 'coordinator', id: 'coord' };
  }
  function activeAlert(db, sid) { return db.alerts.find((a) => a.studentId === sid && a.status !== 'closed') || null; }

  function syncAlerts(db, now) {
    const created = [];
    db.students.forEach((s) => {
      const risk = computeRisk(db, s.id);
      if (risk.level === 'green') return;
      const a = activeAlert(db, s.id);
      if (!a) {
        // a case resolved this week is not reopened by the same week's signals
        const justClosed = db.alerts.some((x) => x.studentId === s.id && x.status === 'closed' && x.closedWeek === db.settings.week && (x.level === risk.level || x.level === 'red'));
        if (justClosed) return;
        const owner = ownerFor(db, s.id, risk.level);
        const alert = {
          id: newId(db, 'al'), studentId: s.id, level: risk.level, score: risk.score,
          reasons: risk.reasons.map((r) => r.text), ownerRole: owner.role, ownerId: owner.id,
          createdAt: now, dueAt: now + SLA_HOURS[risk.level] * HOUR, status: 'open',
          contactedAt: null, followUpAt: null, week: db.settings.week,
          log: [{ at: now, by: 'system', text: 'Flagged ' + risk.level.toUpperCase() + ': ' + risk.reasons.map((r) => r.text).join('; ') }],
        };
        db.alerts.push(alert); created.push(alert);
      } else if (risk.level === 'red' && a.level === 'amber') {
        escalateAlert(db, a, now, 'system', 'Risk rose to RED: ' + risk.reasons.map((r) => r.text).join('; '));
      }
    });
    return created;
  }
  function escalateAlert(db, a, now, by, why) {
    a.history = a.history || [];
    a.history.push({ level: a.level, ownerId: a.ownerId, createdAt: a.createdAt, dueAt: a.dueAt, contactedAt: a.contactedAt });
    a.level = 'red'; a.ownerRole = 'coordinator'; a.ownerId = 'coord';
    a.createdAt = now; a.dueAt = now + SLA_HOURS.red * HOUR; a.status = 'open'; a.contactedAt = null; a.followUpAt = null;
    a.log.push({ at: now, by: by, text: 'Escalated to coordinator (24h). ' + (why || '') });
  }
  function alertState(a, now) {
    if (a.status === 'closed') return 'closed';
    if (a.status === 'monitoring') return a.followUpAt <= now ? 'followup-due' : 'monitoring';
    return now > a.dueAt ? 'overdue' : 'open';
  }
  function slaStats(db, now, filter) {
    let onTime = 0, late = 0, overdue = 0, pending = 0;
    const consider = (s) => {
      if (s.contactedAt) { if (s.contactedAt <= s.dueAt) onTime++; else late++; }
      else if (now > s.dueAt) overdue++; else pending++;
    };
    db.alerts.filter(filter || (() => true)).forEach((a) => {
      (a.history || []).forEach(consider);
      consider(a);
    });
    const judged = onTime + late + overdue;
    return { onTime: onTime, late: late, overdue: overdue, pending: pending, compliance: judged ? onTime / judged : 1 };
  }

  // ---------------------------------------------------------------- tasks
  function taskStatus(db, sid, task) {
    const week = db.settings.week;
    let done = !!(db.tasksDone[sid] && db.tasksDone[sid][task.id]);
    if (task.auto === 'checkin') done = db.checkins.some((c) => c.studentId === sid);
    else if (task.auto === 'crewMeeting') done = Object.values(db.attendance[sid] || {}).some(Boolean);
    else if (task.auto === 'profVisit') done = !!(db.visits[sid] && db.visits[sid].status === 'done');
    else if (task.auto === 'studyGroup') done = db.groups.some((g) => g.members.indexOf(sid) >= 0);
    else if (task.auto === 'oneToOne') done = db.meetings.some((m) => m.studentId === sid && m.type === 'one-to-one' && m.status === 'done');
    else if (task.auto && task.auto.indexOf('rsvp:') === 0) {
      const ev = db.events.find((e) => e.id === task.auto.slice(5));
      done = !!(ev && ev.rsvps.indexOf(sid) >= 0);
    }
    const end = task.weekTo || task.week;
    if (done) return 'done';
    if (week > end) return 'missed';
    if (week >= task.week) return 'current';
    return 'upcoming';
  }

  // ---------------------------------------------------------------- info hub search
  function tokens(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9Ѐ-ӿ\s']/g, ' ').split(/\s+/).filter((t) => t.length > 2); }
  function searchFaq(faq, query, category) {
    const q = tokens(query);
    return faq
      .filter((f) => !category || f.category === category)
      .map((f) => {
        if (!q.length) return { f: f, score: 1 + (f.views || 0) / 1000 };
        const tq = tokens(f.q), ta = tokens(f.a), tt = (f.tags || []).map((t) => t.toLowerCase());
        let score = 0;
        q.forEach((t) => {
          if (tq.some((x) => x.indexOf(t) === 0 || t.indexOf(x) === 0)) score += 3;
          if (tt.some((x) => x.indexOf(t) === 0)) score += 2;
          if (ta.some((x) => x.indexOf(t) === 0)) score += 1;
        });
        return { f: f, score: score };
      })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((x) => x.f);
  }

  // ---------------------------------------------------------------- crew matching
  function interestOverlap(a, b) { return a.interests.filter((i) => b.interests.indexOf(i) >= 0).length; }

  /** Splits each faculty into crews of 8–10, spreading commuters and grouping shared interests. */
  function matchCrews(students) {
    const byFac = {};
    students.forEach((s) => { (byFac[s.faculty] = byFac[s.faculty] || []).push(s); });
    const result = [];
    Object.keys(byFac).forEach((fac) => {
      const list = byFac[fac].slice().sort((a, b) => (b.commuter - a.commuter) || a.interests[0].localeCompare(b.interests[0]));
      const k = Math.max(1, Math.ceil(list.length / CREW_MAX));
      const buckets = Array.from({ length: k }, () => []);
      // commuters first, snake order so each crew gets a fair share
      list.forEach((s, i) => { const r = Math.floor(i / k), c = i % k; buckets[r % 2 ? k - 1 - c : c].push(s); });
      buckets.forEach((b) => result.push({ faculty: fac, members: b }));
    });
    return result;
  }
  function crewFit(db, crew, student) {
    const members = db.students.filter((s) => crew.studentIds.indexOf(s.id) >= 0);
    const why = [];
    let score = 0;
    if (crew.faculty === student.faculty) { score += 10; why.push('same faculty'); }
    else why.push('other faculty — no free place in a same-faculty crew');
    const overlap = members.reduce((s, m) => s + interestOverlap(m, student), 0);
    if (overlap) { score += Math.min(6, overlap); why.push(overlap + ' shared interest' + (overlap > 1 ? 's' : '') + ' with members'); }
    const commuters = members.filter((m) => m.commuter).length;
    if (student.commuter && commuters < 3) { score += 2; why.push('keeps commuters together but not isolated'); }
    score += (CREW_MAX - members.length) * 0.5;
    if (members.length < CREW_MIN) why.push('crew needs members (' + members.length + '/' + CREW_MIN + ')');
    return { crew: crew, score: score, why: why, size: members.length };
  }
  function bestCrew(db, student) {
    const options = db.crews.filter((c) => c.studentIds.length < CREW_MAX).map((c) => crewFit(db, c, student)).sort((a, b) => b.score - a.score);
    return options[0] || null;
  }

  // ---------------------------------------------------------------- views
  function riskMap(db, students) { const m = {}; students.forEach((s) => { m[s.id] = computeRisk(db, s.id); }); return m; }

  /** Returns only the data a user is allowed to see, in the same shape as the database. */
  function viewFor(db, uid, now) {
    const user = findUser(db, uid);
    if (!user) return null;
    const names = {};
    db.students.forEach((s) => { names[s.id] = s.name; });
    db.mentors.forEach((m) => { names[m.id] = m.name; });
    db.staff.forEach((m) => { names[m.id] = m.name; });
    const base = { meta: db.meta, settings: db.settings, user: user, names: names, now: now,
      faq: db.faq, events: db.events, stories: db.stories, professors: db.professors, crews: db.crews, mentors: db.mentors, staff: db.staff };

    if (user.role === 'coordinator') {
      return Object.assign({}, db, base, { risk: riskMap(db, db.students) });
    }
    if (user.role === 'mentor') {
      const mine = studentsOfMentor(db, user.id);
      const ids = mine.map((s) => s.id);
      const has = (sid) => ids.indexOf(sid) >= 0;
      const pick = (obj) => { const o = {}; ids.forEach((id) => { if (obj[id]) o[id] = obj[id]; }); return o; };
      return Object.assign({}, base, {
        students: mine, checkins: db.checkins.filter((c) => has(c.studentId)), notes: db.notes.filter((n) => has(n.studentId)),
        attendance: pick(db.attendance), submissions: pick(db.submissions), visits: pick(db.visits), tasksDone: pick(db.tasksDone),
        alerts: db.alerts.filter((a) => has(a.studentId) || a.ownerId === user.id),
        deadlines: db.deadlines.filter((d) => !d.studentId || has(d.studentId)),
        questions: db.questions.filter((q) => has(q.studentId)), groups: db.groups,
        meetings: db.meetings.filter((m) => has(m.studentId)), risk: riskMap(db, mine),
      });
    }
    // student
    const crew = crewOf(db, uid);
    const mates = crew ? db.students.filter((s) => crew.studentIds.indexOf(s.id) >= 0).map((s) => (s.id === uid ? s : { id: s.id, name: s.name, program: s.program, interests: s.interests, faculty: s.faculty })) : [user];
    const one = (obj) => { const o = {}; if (obj[uid]) o[uid] = obj[uid]; return o; };
    return Object.assign({}, base, {
      students: mates, checkins: db.checkins.filter((c) => c.studentId === uid), notes: [],
      attendance: one(db.attendance), submissions: one(db.submissions), visits: one(db.visits), tasksDone: one(db.tasksDone),
      alerts: [], deadlines: db.deadlines.filter((d) => (d.studentId ? d.studentId === uid : d.faculty === user.faculty)),
      questions: db.questions.filter((q) => q.studentId === uid), groups: db.groups.filter((g) => g.faculty === user.faculty),
      meetings: db.meetings.filter((m) => m.studentId === uid),
      professors: db.professors.filter((p) => p.faculty === user.faculty),
    });
  }

  // ---------------------------------------------------------------- actions
  function staffCanSee(db, user, sid) {
    if (user.role === 'coordinator') return true;
    if (user.role === 'mentor') return studentsOfMentor(db, user.id).some((s) => s.id === sid);
    return false;
  }
  function getAlert(db, user, id) {
    const a = db.alerts.find((x) => x.id === id);
    if (!a) fail('Alert not found.');
    if (user.role !== 'coordinator' && a.ownerId !== user.id) fail('Only the alert owner or the coordinator can do this.');
    return a;
  }
  function scale(v, name) { v = Number(v); if (!(v >= 1 && v <= 5)) fail('Please answer “' + name + '”.'); return Math.round(v); }

  const actions = {
    checkin(db, user, p, now) {
      need(user, ['student']);
      const week = db.settings.week;
      const entry = {
        id: newId(db, 'ck'), studentId: user.id, week: week, at: now,
        mood: scale(p.mood, 'How are you feeling'), belonging: scale(p.belonging, 'I feel I belong here'),
        stress: scale(p.stress, 'Stress'), keepingUp: scale(p.keepingUp, 'Keeping up with studies'),
        wantsTalk: !!p.wantsTalk, doubt: !!p.doubt, comment: text(p.comment, 500),
      };
      db.checkins = db.checkins.filter((c) => !(c.studentId === user.id && c.week === week));
      db.checkins.push(entry);
      return { message: 'Thanks! Your check-in for week ' + week + ' is saved.' + (entry.wantsTalk ? ' Your mentor will reach out within 48 hours.' : '') };
    },
    toggleTask(db, user, p) {
      need(user, ['student']);
      const t = TASKS.find((x) => x.id === p.taskId);
      if (!t || t.auto) fail('This step is completed automatically.');
      const m = (db.tasksDone[user.id] = db.tasksDone[user.id] || {});
      if (m[t.id]) delete m[t.id]; else m[t.id] = db.settings.week;
      return {};
    },
    askQuestion(db, user, p, now) {
      need(user, ['student']);
      const q = text(p.text, 600);
      if (q.length < 8) fail('Please write your question in a bit more detail.');
      db.questions.push({ id: newId(db, 'q'), studentId: user.id, text: q, at: now, status: 'pending', answer: null, answeredBy: null, faqId: null });
      return { message: 'Sent to your mentor. Once answered, it is added to the Info hub so others can find it too.' };
    },
    answerQuestion(db, user, p, now) {
      need(user, ['mentor', 'coordinator']);
      const q = db.questions.find((x) => x.id === p.questionId);
      if (!q || !staffCanSee(db, user, q.studentId)) fail('Question not found.');
      const ans = text(p.answer, 2000);
      if (ans.length < 3) fail('Please write an answer.');
      q.answer = ans; q.answeredBy = user.id; q.answeredAt = now; q.status = 'answered';
      if (p.addToHub) {
        const f = { id: newId(db, 'f'), q: text(p.hubQuestion, 300) || q.text, a: ans, category: FAQ_CATEGORIES.indexOf(p.category) >= 0 ? p.category : 'Campus life', tags: tokens(p.tags || '').slice(0, 6), views: 0, helpful: 0, createdAt: now, source: 'student question' };
        db.faq.unshift(f); q.faqId = f.id;
      }
      return { message: p.addToHub ? 'Answered and added to the Info hub.' : 'Answered.' };
    },
    addFaq(db, user, p, now) {
      need(user, ['coordinator']);
      if (text(p.q).length < 5 || text(p.a).length < 3) fail('Question and answer are required.');
      db.faq.unshift({ id: newId(db, 'f'), q: text(p.q, 300), a: text(p.a, 2000), category: FAQ_CATEGORIES.indexOf(p.category) >= 0 ? p.category : 'Campus life', tags: tokens(p.tags || '').slice(0, 6), views: 0, helpful: 0, createdAt: now, source: 'staff' });
      return { message: 'Added to the Info hub.' };
    },
    faqHelpful(db, user, p) {
      const f = db.faq.find((x) => x.id === p.faqId);
      if (f) { f.helpful = (f.helpful || 0) + 1; f.views = (f.views || 0) + 1; }
      return { message: 'Thanks for the feedback!' };
    },
    planVisit(db, user, p) {
      need(user, ['student']);
      const prof = db.professors.find((x) => x.id === p.professorId && x.faculty === user.faculty);
      if (!prof) fail('Choose a professor.');
      const w = clamp(Number(p.week) || db.settings.week, 1, TOTAL_WEEKS);
      db.visits[user.id] = { professorId: prof.id, week: w, topic: text(p.topic, 200), withMentor: !!p.withMentor, status: 'planned', reflection: '' };
      return { message: 'Visit planned for week ' + w + '.' + (p.withMentor ? ' Your mentor has been notified that you would like company.' : '') };
    },
    completeVisit(db, user, p) {
      need(user, ['student']);
      const v = db.visits[user.id];
      if (!v) fail('Plan your visit first.');
      v.status = 'done'; v.doneWeek = db.settings.week; v.reflection = text(p.reflection, 500);
      return { message: 'Well done! The first contact is always the hardest.' };
    },
    toggleDeadline(db, user, p) {
      need(user, ['student']);
      const d = deadlinesFor(db, user.id).find((x) => x.id === p.deadlineId);
      if (!d) fail('Deadline not found.');
      const m = (db.submissions[user.id] = db.submissions[user.id] || {});
      if (m[d.id]) delete m[d.id]; else m[d.id] = db.settings.week;
      return {};
    },
    addDeadline(db, user, p) {
      need(user, ['student']);
      const title = text(p.title, 120);
      if (!title) fail('Give the deadline a title.');
      db.deadlines.push({ id: newId(db, 'd'), studentId: user.id, course: text(p.course, 80) || 'Personal', title: title, week: clamp(Number(p.week) || db.settings.week, 1, TOTAL_WEEKS), hours: clamp(Number(p.hours) || 2, 0, 60), kind: 'personal' });
      return { message: 'Added to your planner.' };
    },
    removeDeadline(db, user, p) {
      need(user, ['student']);
      db.deadlines = db.deadlines.filter((d) => !(d.id === p.deadlineId && d.studentId === user.id));
      return {};
    },
    joinGroup(db, user, p) {
      need(user, ['student']);
      const g = db.groups.find((x) => x.id === p.groupId);
      if (!g) fail('Group not found.');
      const i = g.members.indexOf(user.id);
      if (i >= 0) { g.members.splice(i, 1); return { message: 'You left ' + g.name + '.' }; }
      if (g.members.length >= g.max) fail('This group is full. Start a new one!');
      g.members.push(user.id);
      return { message: 'You joined ' + g.name + '.' };
    },
    createGroup(db, user, p) {
      need(user, ['student']);
      const course = text(p.course, 80);
      if (!course) fail('Choose a course.');
      db.groups.push({ id: newId(db, 'g'), name: text(p.name, 60) || course + ' study group', course: course, faculty: user.faculty, day: text(p.day, 40) || 'To be agreed', place: text(p.place, 60) || 'Library', members: [user.id], max: 6, createdBy: user.id });
      return { message: 'Study group created. Classmates can now join.' };
    },
    rsvp(db, user, p) {
      need(user, ['student']);
      const ev = db.events.find((e) => e.id === p.eventId);
      if (!ev) fail('Event not found.');
      const i = ev.rsvps.indexOf(user.id);
      if (i >= 0) ev.rsvps.splice(i, 1); else ev.rsvps.push(user.id);
      return {};
    },
    markAttendance(db, user, p) {
      need(user, ['mentor', 'coordinator']);
      if (!staffCanSee(db, user, p.studentId)) fail('Not your student.');
      const w = clamp(Number(p.week), 1, TOTAL_WEEKS);
      const m = (db.attendance[p.studentId] = db.attendance[p.studentId] || {});
      if (p.present === null || p.present === undefined) delete m[w]; else m[w] = !!p.present;
      return {};
    },
    addNote(db, user, p, now) {
      need(user, ['mentor', 'coordinator']);
      if (!staffCanSee(db, user, p.studentId)) fail('Not your student.');
      const t = text(p.text, 1000);
      if (!t) fail('Write a short note.');
      db.notes.push({ id: newId(db, 'n'), studentId: p.studentId, by: user.id, week: db.settings.week, concern: clamp(Number(p.concern) || 0, 0, 2), text: t, at: now });
      return { message: 'Note saved.' };
    },
    logContact(db, user, p, now) {
      need(user, ['mentor', 'coordinator']);
      const a = getAlert(db, user, p.alertId);
      const summary = text(p.summary, 1000);
      if (!summary) fail('Describe the contact briefly.');
      if (!a.contactedAt) a.contactedAt = now;
      a.contactedBy = user.id; a.status = 'monitoring'; a.followUpAt = now + FOLLOW_UP_DAYS * DAY;
      a.log.push({ at: now, by: user.id, text: 'Contacted via ' + (text(p.method, 40) || 'message') + ': ' + summary + (p.nextStep ? ' · Next step: ' + text(p.nextStep, 300) : '') });
      return { message: 'Contact logged. A 14-day follow-up review is scheduled.' };
    },
    reviewFollowUp(db, user, p, now) {
      need(user, ['mentor', 'coordinator']);
      const a = getAlert(db, user, p.alertId);
      const t = text(p.text, 600);
      if (p.outcome === 'resolved') {
        a.status = 'closed'; a.closedAt = now; a.closedWeek = db.settings.week; a.resolution = t || 'Resolved';
        a.log.push({ at: now, by: user.id, text: 'Follow-up review: resolved. ' + t });
      } else {
        a.followUpAt = now + FOLLOW_UP_DAYS * DAY;
        a.log.push({ at: now, by: user.id, text: 'Follow-up review: keep monitoring for 14 more days. ' + t });
      }
      return { message: 'Follow-up recorded.' };
    },
    escalate(db, user, p, now) {
      need(user, ['mentor', 'coordinator']);
      const a = getAlert(db, user, p.alertId);
      if (a.level === 'red' && a.ownerRole === 'coordinator') fail('Already with the coordinator.');
      escalateAlert(db, a, now, user.id, text(p.text, 500));
      return { message: 'Escalated to the coordinator, who must respond within 24 hours.' };
    },
    scheduleMeeting(db, user, p, now) {
      need(user, ['mentor', 'coordinator']);
      if (!staffCanSee(db, user, p.studentId)) fail('Not your student.');
      const type = p.type === 'adviser' ? 'adviser' : 'one-to-one';
      if (type === 'adviser' && user.role !== 'coordinator') fail('Only the coordinator refers students to an academic adviser.');
      const withId = type === 'adviser' ? 'adv' : (mentorOfStudent(db, p.studentId) || {}).id;
      const m = { id: newId(db, 'mt'), studentId: p.studentId, withId: withId, type: type, week: clamp(Number(p.week) || db.settings.week, 1, TOTAL_WEEKS), status: 'scheduled', notes: '', createdAt: now };
      db.meetings.push(m);
      const a = activeAlert(db, p.studentId);
      if (a) a.log.push({ at: now, by: user.id, text: (type === 'adviser' ? 'Referred to academic adviser' : 'One-to-one scheduled') + ' for week ' + m.week + '.' });
      return { message: type === 'adviser' ? 'Adviser meeting booked.' : 'One-to-one scheduled for week ' + m.week + '.' };
    },
    completeMeeting(db, user, p, now) {
      need(user, ['mentor', 'coordinator']);
      const m = db.meetings.find((x) => x.id === p.meetingId);
      if (!m || !staffCanSee(db, user, m.studentId)) fail('Meeting not found.');
      m.status = 'done'; m.notes = text(p.notes, 1000); m.doneAt = now;
      return { message: 'Meeting marked as done.' };
    },
    setWeek(db, user, p) {
      need(user, ['coordinator']);
      db.settings.week = clamp(Math.round(Number(p.week)), 0, TOTAL_WEEKS);
      return { message: 'Semester week set to ' + db.settings.week + '.' };
    },
    addStudent(db, user, p) {
      need(user, ['coordinator']);
      const name = text(p.name, 60);
      if (!name) fail('Name is required.');
      const fac = FACULTIES.find((f) => f.id === p.faculty);
      if (!fac) fail('Choose a faculty.');
      const interests = (Array.isArray(p.interests) ? p.interests : []).filter((i) => INTERESTS.indexOf(i) >= 0).slice(0, 4);
      const s = { id: newId(db, 's'), name: name, role: 'student', faculty: fac.id, program: fac.name, commuter: !!p.commuter, interests: interests.length ? interests : ['Reading'], joinedWeek: db.settings.week };
      db.students.push(s);
      const best = bestCrew(db, s);
      if (best) { best.crew.studentIds.push(s.id); return { message: name + ' → crew ' + best.crew.name + ' (' + (best.why.join(', ') || 'has space') + ').' }; }
      return { message: name + ' added, but every crew is full — create a new crew and mentor.' };
    },
    createEvent(db, user, p) {
      need(user, ['coordinator']);
      const title = text(p.title, 100);
      if (!title) fail('Title is required.');
      db.events.push({ id: newId(db, 'ev'), title: title, week: clamp(Number(p.week) || db.settings.week, 1, TOTAL_WEEKS), type: ['social', 'meetup', 'story', 'study'].indexOf(p.type) >= 0 ? p.type : 'social', desc: text(p.desc, 400), rsvps: [] });
      return { message: 'Event created.' };
    },
  };

  function applyAction(db, uid, name, payload, now) {
    const user = findUser(db, uid);
    if (!user) fail('Unknown user.');
    const fn = actions[name];
    if (!fn) fail('Unknown action: ' + name);
    const res = fn(db, user, payload || {}, now) || {};
    res.newAlerts = syncAlerts(db, now).length;
    return res;
  }

  // ---------------------------------------------------------------- demo data
  const FIRST = ['Aziz', 'Madina', 'Jasur', 'Nilufar', 'Sardor', 'Dilnoza', 'Bekzod', 'Malika', 'Timur', 'Kamola', 'Otabek', 'Zarina', 'Rustam', 'Shahnoza', 'Farrux', 'Gulnora', 'Islom', 'Sevara', 'Javohir', 'Mohira', 'Akmal', 'Nodira', 'Doniyor', 'Laylo', 'Ulugbek', 'Feruza', 'Sherzod', 'Asal', 'Bobur', 'Yulduz', 'Anvar', 'Diyora', 'Eldor', 'Munisa', 'Sanjar', 'Robiya', 'Temur', 'Oydin', 'Shoxrux', 'Komila', 'Alisher', 'Nigora', 'Jamshid', 'Zilola', 'Behruz', 'Sabina', 'Davron', 'Charos', 'Ilyos', 'Lola', 'Abror', 'Marjona', 'Sirojiddin', 'Xurshida', 'Muhammad', 'Ziyoda', 'Elyor', 'Mavluda', 'Nodir', 'Shirin', 'Umid', 'Hilola', 'Kamron', 'Dildora', 'Amir', 'Nasiba'];
  const INITIALS = 'ABDEGHIKMNORSTUXYZ';
  const PERSONAS = { thriving: 18, steady: 26, lonely: 7, overloaded: 6, disengaging: 3, recovered: 4 };
  const FAC_SIZES = { cs: 18, eco: 10, med: 9, law: 8, eng: 10, lang: 9 };

  function genCheckin(persona, w, r) {
    const j = () => Math.round((r() - 0.5) * 1.4);
    let mood = 4, bel = 4, stress = 2, keep = 4, wantsTalk = false, doubt = false;
    switch (persona) {
      case 'thriving': mood = 4 + (r() < 0.5); bel = 4 + (r() < 0.6); stress = 2 + j(); keep = 4 + (r() < 0.5); break;
      case 'steady': mood = 3 + (r() < 0.6); bel = 3 + (r() < 0.6) + (w > 4 && r() < 0.3); stress = 2 + (r() < 0.6) + (w >= 6 && r() < 0.3); keep = 3 + (r() < 0.6); break;
      case 'lonely': bel = w <= 2 ? 3 : w <= 4 ? 2 + (r() < 0.4) : 1 + (r() < 0.4); mood = w <= 3 ? 3 : 2 + (r() < 0.4); stress = 3; keep = 3; wantsTalk = w >= 6 && r() < 0.4; break;
      case 'overloaded': keep = w < 5 ? 3 : 2 - (r() < 0.3); stress = w < 5 ? 3 : 4 + (r() < 0.5); mood = w < 5 ? 3 : 2 + (r() < 0.4); bel = 3 + (r() < 0.3); break;
      case 'disengaging': bel = w < 3 ? 3 : 2 - (r() < 0.5); mood = w < 3 ? 3 : 2 - (r() < 0.4); stress = 4; keep = w < 3 ? 3 : 1 + (r() < 0.4); doubt = w >= 5; break;
      case 'recovered': { const dip = w >= 3 && w <= 5; bel = dip ? 2 : 4; mood = dip ? 2 : 3 + (r() < 0.6); stress = dip ? 4 : 2 + (r() < 0.5); keep = dip ? 2 : 4; break; }
    }
    return { mood: clamp(mood, 1, 5), belonging: clamp(bel, 1, 5), stress: clamp(stress, 1, 5), keepingUp: clamp(keep, 1, 5), wantsTalk: wantsTalk, doubt: doubt };
  }

  const COMMENTS = {
    lonely: ['I mostly eat lunch alone.', 'Hard to talk to people in my group.', 'Everyone already has friends.'],
    overloaded: ['Too many assignments at once.', 'I can’t keep up with Calculus.', 'Working evenings, no time to study.'],
    disengaging: ['Not sure this programme is for me.', 'I stopped going to some lectures.'],
    recovered: ['Better after the study group!', 'Feeling more settled now.'],
    thriving: ['Great week!', 'Loved the crew social.'],
    steady: ['OK week.', 'Busy but fine.', ''],
  };

  function seed(opts) {
    opts = opts || {};
    const now = opts.now || Date.now();
    const week = opts.week == null ? 7 : opts.week;
    const r = rng(opts.seed || 2026);
    const pick = (a) => a[Math.floor(r() * a.length)];
    const ri = (a, b) => a + Math.floor(r() * (b - a + 1));
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = a[i]; a[i] = a[j]; a[j] = t; } return a; };

    const db = {
      meta: { version: 1, seq: 1000, seededAt: now },
      settings: { week: week, semester: 'Fall 2026', university: 'Compass University (demo)' },
      students: [], mentors: [], staff: [], crews: [], checkins: [], attendance: {}, notes: [], alerts: [],
      deadlines: [], submissions: {}, faq: [], questions: [], professors: [], visits: {}, groups: [], events: [], stories: [], meetings: [], tasksDone: {},
    };
    db.staff.push({ id: 'coord', name: 'Dilfuza Aminova', role: 'coordinator', title: 'First-year experience coordinator' });
    db.staff.push({ id: 'adv', name: 'Dr. Kamol Yusupov', role: 'adviser', title: 'Academic adviser' });

    // students
    const bag = [];
    Object.keys(PERSONAS).forEach((k) => { for (let i = 0; i < PERSONAS[k]; i++) bag.push(k); });
    shuffle(bag);
    const persona = {};
    const used = {};
    let n = 0;
    FACULTIES.forEach((f) => {
      for (let i = 0; i < FAC_SIZES[f.id]; i++) {
        let name;
        do { name = pick(FIRST) + ' ' + INITIALS[Math.floor(r() * INITIALS.length)] + '.'; } while (used[name]);
        used[name] = 1;
        const ints = shuffle(INTERESTS.slice()).slice(0, ri(2, 3));
        const s = { id: 's' + (++n), name: name, role: 'student', faculty: f.id, program: f.name, commuter: r() < 0.3, interests: ints, joinedWeek: 0 };
        persona[s.id] = bag[n - 1] || 'steady';
        db.students.push(s);
      }
    });
    // make the first student of CS a clear "demo" persona for presentations
    persona.s1 = 'steady'; persona.s2 = 'lonely'; persona.s3 = 'overloaded';

    // crews + mentors
    const mentorNames = ['Sabina Rakhimova', 'Jahongir Tursunov', 'Nargiza Usmonova', 'Botir Ergashev', 'Kamila Nazarova', 'Shohruh Qodirov', 'Mohinur Aliyeva', 'Rustam Sobirov'];
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
    matchCrews(db.students).forEach((g, i) => {
      const mentor = { id: 'm' + (i + 1), name: mentorNames[i % mentorNames.length], role: 'mentor', year: ri(3, 4), program: FACULTIES.find((f) => f.id === g.faculty).name, trained: true };
      db.mentors.push(mentor);
      db.crews.push({ id: 'c' + (i + 1), name: CREW_NAMES[i], faculty: g.faculty, mentorId: mentor.id, meetingDay: days[i % 5], meetingTime: ['13:00', '15:00', '16:30'][i % 3], place: 'Room ' + ri(1, 4) + '0' + ri(1, 9), studentIds: g.members.map((s) => s.id) });
    });

    // professors
    const profs = [['Lola Saidova', 'Dr.'], ['Anvar Tursunov', 'Prof.'], ['Gulchehra Mirzayeva', 'Dr.'], ['Baxtiyor Hamidov', 'Prof.'], ['Elena Kim', 'Dr.'], ['Farhod Ismoilov', 'Dr.'], ['Dilbar Yuldasheva', 'Prof.'], ['Sanjar Abdullayev', 'Dr.'], ['Malika Rasulova', 'Dr.'], ['Nodir Karimov', 'Prof.'], ['Zuhra Ahmedova', 'Dr.'], ['Ravshan Olimov', 'Dr.'], ['Iroda Salimova', 'Dr.'], ['Akbar Normatov', 'Prof.'], ['Shaxlo Valiyeva', 'Dr.'], ['Timur Hasanov', 'Dr.'], ['Ozoda Rahimova', 'Prof.'], ['Jamol Qosimov', 'Dr.']];
    let pi = 0;
    FACULTIES.forEach((f) => {
      for (let i = 0; i < 3; i++) {
        const pr = profs[pi++ % profs.length];
        db.professors.push({ id: 'p' + pi, faculty: f.id, name: pr[0], title: pr[1], course: f.courses[i], email: pr[0].toLowerCase().split(' ')[1] + '@compass.edu', officeHours: days[(pi + i) % 5] + ' ' + ['10:00–11:30', '14:00–15:30', '12:00–13:00'][i], room: 'Room ' + ri(2, 5) + ri(10, 40) });
      }
    });

    // deadlines
    FACULTIES.forEach((f, fi) => {
      f.courses.forEach((c, ci) => {
        const add = (title, w, hours, kind) => db.deadlines.push({ id: 'd-' + f.id + '-' + ci + '-' + w, faculty: f.id, course: c, title: title, week: clamp(w, 1, 16), hours: hours, kind: kind });
        add('Assignment 1', 3 + (ci % 2), 4, 'assignment');
        add('Assignment 2', 6 + ((ci + fi) % 2), 5, 'assignment');
        add(ci === 3 ? 'Essay draft' : 'Midterm exam', 8 + ((ci + fi) % 2), ci === 3 ? 6 : 10, ci === 3 ? 'assignment' : 'exam');
        add('Assignment 3', 11 + (ci % 2), 5, 'assignment');
        add('Project / coursework', 13, 8, 'project');
        add('Final exam', 15 + (ci % 2), 12, 'exam');
      });
    });

    const missP = (p, w) => ({ thriving: 0.02, steady: 0.06, lonely: 0.12, overloaded: w >= 5 ? 0.5 : 0.1, disengaging: w >= 4 ? 0.75 : 0.2, recovered: w >= 3 && w <= 5 ? 0.3 : 0.05 })[p];
    const skipP = (p, w) => ({ thriving: 0.03, steady: 0.1, lonely: 0.15, overloaded: 0.15, disengaging: w >= 4 ? 0.7 : 0.2, recovered: 0.1 })[p];
    const presentP = (p, w) => ({ thriving: 0.95, steady: 0.9, lonely: w >= 4 ? 0.6 : 0.85, overloaded: 0.8, disengaging: w >= 4 ? 0.15 : 0.7, recovered: w >= 3 && w <= 5 ? 0.6 : 0.9 })[p];

    db.students.forEach((s) => {
      const p = persona[s.id];
      // submissions
      const sub = (db.submissions[s.id] = {});
      deadlinesFor(db, s.id).forEach((d) => { if (d.week < week && r() > missP(p, d.week)) sub[d.id] = d.week; });
      // check-ins (current week only partially done)
      for (let w = 1; w <= week; w++) {
        if (w === week && r() > 0.45) continue;
        if (r() < skipP(p, w)) continue;
        const v = genCheckin(p, w, r);
        const cm = COMMENTS[p];
        db.checkins.push(Object.assign({ id: 'ck' + s.id + 'w' + w, studentId: s.id, week: w, at: now - (week - w) * 7 * DAY - ri(0, 3) * DAY, comment: r() < 0.35 ? pick(cm) : '' }, v));
      }
      // attendance
      const att = (db.attendance[s.id] = {});
      for (let w = 1; w < week; w++) att[w] = r() < presentP(p, w);
      // professor visit
      if (week >= 3) {
        const pv = { thriving: 0.9, steady: 0.7, lonely: 0.3, overloaded: 0.5, disengaging: 0.05, recovered: 0.6 }[p];
        const fp = db.professors.filter((x) => x.faculty === s.faculty);
        if (r() < pv) db.visits[s.id] = { professorId: pick(fp).id, week: ri(3, Math.min(5, week)), topic: pick(['How to prepare for the midterm', 'Feedback on my first assignment', 'Recommended reading', 'Research opportunities']), withMentor: r() < 0.4, status: week > 5 || r() < 0.6 ? 'done' : 'planned', reflection: '' };
      }
      // manual tasks
      const td = (db.tasksDone[s.id] = {});
      const doP = { thriving: 0.95, steady: 0.8, lonely: 0.6, overloaded: 0.6, disengaging: 0.3, recovered: 0.75 }[p];
      TASKS.forEach((t) => { if (!t.auto && t.week < week && r() < doP) td[t.id] = t.week; });
    });

    // mentor notes
    db.students.forEach((s) => {
      const p = persona[s.id];
      const m = mentorOfStudent(db, s.id);
      if (!m) return;
      if (p === 'lonely' && r() < 0.7) db.notes.push({ id: 'n' + s.id, studentId: s.id, by: m.id, week: week - 1, concern: 1, text: pick(['Very quiet in meetings, sits apart from the group.', 'Said they have not made friends yet.', 'Left the crew social early.']), at: now - 6 * DAY });
      if (p === 'disengaging') db.notes.push({ id: 'n' + s.id, studentId: s.id, by: m.id, week: week - 1, concern: 2, text: 'Missed the last meetings and is not replying to messages. Mentioned working night shifts.', at: now - 5 * DAY });
      if (p === 'recovered') {
        db.notes.push({ id: 'n1' + s.id, studentId: s.id, by: m.id, week: 4, concern: 1, text: 'Struggling with the first assignments, feels behind.', at: now - (week - 4) * 7 * DAY });
        db.notes.push({ id: 'n2' + s.id, studentId: s.id, by: m.id, week: 6, concern: 0, text: 'Much better — joined a study group and caught up.', at: now - (week - 6) * 7 * DAY });
      }
      if (p === 'thriving' && r() < 0.2) db.notes.push({ id: 'n' + s.id, studentId: s.id, by: m.id, week: week - 1, concern: 0, text: 'Very active, helps others in the crew.', at: now - 4 * DAY });
    });

    // study groups
    FACULTIES.forEach((f) => {
      [0, 1].forEach((ci) => {
        const pool = shuffle(db.students.filter((s) => s.faculty === f.id && ['thriving', 'steady', 'recovered', 'overloaded'].indexOf(persona[s.id]) >= 0));
        db.groups.push({ id: 'g-' + f.id + ci, name: f.courses[ci] + ' study group', course: f.courses[ci], faculty: f.id, day: days[(ci * 2 + 1) % 5] + ' 17:00', place: ci ? 'Library, room L2' : 'Learning hub', members: pool.slice(0, ri(2, 5)).map((s) => s.id), max: 6, createdBy: pool[0] ? pool[0].id : null });
      });
    });
    db.students.filter((s) => persona[s.id] === 'recovered').forEach((s) => { const g = db.groups.find((x) => x.faculty === s.faculty && x.members.length < 6); if (g && g.members.indexOf(s.id) < 0) g.members.push(s.id); });

    // events
    const evs = [
      ['ev-kickoff', 'Crew kick-off', 1, 'social', 'Meet your crew and mentor. Campus tour included.'],
      ['ev-social', 'Crew social: board games & plov', 3, 'social', 'Relaxed evening with your crew. Bring a friend.'],
      ['ev-meetup', 'Planning meetup: weeks 6–9', 5, 'meetup', 'Bring your planner. Mentors help you map out midterms.'],
      ['ev-jam', 'Midterm study jam', 7, 'study', 'Quiet study rooms + seniors on hand for questions.'],
      ['ev-stories', 'Senior stories evening', 11, 'story', 'Four senior students on the moment they almost gave up — and why they didn’t.'],
      ['ev-dinner', 'Crew dinner', 13, 'social', 'A break before exam season.'],
      ['ev-close', 'Semester reflection & celebration', 16, 'social', 'Look back with your crew and plan the next semester.'],
    ];
    evs.forEach((e) => {
      const attP = { thriving: 0.9, steady: 0.7, lonely: 0.3, overloaded: 0.5, disengaging: 0.1, recovered: 0.7 };
      db.events.push({ id: e[0], title: e[1], week: e[2], type: e[3], desc: e[4], rsvps: e[2] <= week + 1 ? db.students.filter((s) => r() < attP[persona[s.id]]).map((s) => s.id) : [] });
    });

    // stories
    db.stories.push(
      { id: 'st1', author: 'Sabina, 3rd year Economics', title: 'I almost switched programmes in week 11', text: 'Statistics felt impossible and everyone seemed smarter. My mentor asked me one question: what did you enjoy last week? I realised it was the group project. I joined a study group the next day and passed with a B.' },
      { id: 'st2', author: 'Jahongir, 4th year Computer Science', title: 'Office hours changed everything', text: 'I was terrified to email a professor. When I finally went, she spent 20 minutes showing me how to debug my code. Two years later I am her teaching assistant.' },
      { id: 'st3', author: 'Nargiza, 3rd year Medicine', title: 'Commuting two hours a day', text: 'I had no time for social events, so I felt invisible. My crew moved our meetings to lunchtime. Small change — but it meant I finally had people to sit with.' },
      { id: 'st4', author: 'Botir, 4th year Law', title: 'Failing my first midterm', text: 'I got 38%. I wanted to hide. Instead I booked a meeting with an adviser and made a plan. The final exam went fine. One bad grade is information, not a verdict.' }
    );

    // info hub
    const faq = [
      ['Academic rules', 'What happens if I miss a deadline?', 'Contact the course teacher before the deadline if possible. Most courses accept late work within 48 hours with a 10% penalty. With a medical certificate you can request an extension through the dean’s office.', 'late deadline extension'],
      ['Academic rules', 'How many absences are allowed?', 'You may miss up to 25% of seminars in a course. Above that you may not be admitted to the final exam. Lectures are not counted, but attendance is strongly recommended.', 'attendance absence'],
      ['Academic rules', 'How is my final grade calculated?', 'Usually 40% coursework (assignments, midterm) and 60% final exam. Each course syllabus lists the exact weights — find it on the course page in the LMS.', 'grade gpa exam'],
      ['Academic rules', 'Can I retake an exam?', 'Yes. One free retake is offered in the retake week after the session. A second retake requires an application to the dean’s office.', 'retake exam fail'],
      ['Schedule & rooms', 'How do I read room codes like B-214?', 'The letter is the building (A = main, B = science, C = library). The first digit is the floor. B-214 = science building, 2nd floor, room 14.', 'room building map'],
      ['Schedule & rooms', 'Where do I find my timetable?', 'Log in to the student portal → Timetable. It updates automatically; changes are also pushed to the Compass planner.', 'timetable schedule'],
      ['Schedule & rooms', 'What should I do in my first week?', 'Collect your student ID at the dean’s office, log in to the portal and LMS, find your rooms, attend your crew kick-off and do your first Compass check-in.', 'first week guide start'],
      ['Services', 'How do I get my student ID card?', 'Bring your passport and one photo to the dean’s office (A-105) between 9:00 and 17:00. The card is ready in 3 working days.', 'id card'],
      ['Services', 'Where can I print documents?', 'Printers are in the library (C, ground floor) and in building B, 1st floor. Pay with your student ID card.', 'print library'],
      ['Services', 'How do I reset my portal password?', 'Use “Forgot password” on the portal login page, or visit IT support in A-010 with your ID.', 'password portal it'],
      ['Money & scholarships', 'When is the scholarship paid?', 'Monthly, by the 10th, to the bank card registered with the accounting office. First-years receive their first payment in October.', 'scholarship stipend money'],
      ['Money & scholarships', 'How do I pay the tuition fee?', 'Through the bank details on your contract or the payment section of the portal. Instalments are possible — ask the accounting office (A-120).', 'tuition fee contract payment'],
      ['Money & scholarships', 'Is there a discount for public transport?', 'Yes, students get a monthly transport card at a reduced price. Apply with your student ID at any metro ticket office.', 'transport commute metro'],
      ['Campus life', 'How can I join a club?', 'Clubs present themselves at the club fair in week 2. You can also message the student union or browse clubs in the portal.', 'club union activities'],
      ['Campus life', 'Where can I eat cheaply on campus?', 'The main canteen (A, ground floor) has a student lunch for a fixed low price from 12:00–15:00. Microwaves are in building B.', 'food canteen lunch'],
      ['Campus life', 'Where can I study quietly?', 'The library reading room (C, 2nd floor) is silent. Group rooms can be booked at the library desk for up to 2 hours.', 'study library quiet'],
      ['Wellbeing', 'I feel stressed or anxious. Who can I talk to?', 'Talk to your mentor, or book a free, confidential appointment with the university counsellor (A-310). In an emergency call the national helpline 1050.', 'stress anxiety counselling help'],
      ['Wellbeing', 'I am thinking about leaving my programme. What should I do?', 'You are not alone — many students feel this around weeks 10–13. Before deciding, talk to your mentor and an academic adviser. Options include changing programme, taking a break or extra support.', 'leave drop out change programme'],
    ];
    faq.forEach((f, i) => db.faq.push({ id: 'f' + (i + 1), category: f[0], q: f[1], a: f[2], tags: f[3].split(' '), views: ri(10, 240), helpful: ri(2, 60), createdAt: now - ri(20, 80) * DAY, source: 'staff' }));

    // questions
    const qs = [
      ['s4', 'Can I change my English group to a higher level?', null],
      ['s12', 'Is there a place to leave my bag between classes? I commute from far away.', null],
      ['s23', 'How do I book a group room in the library?', 'Ask at the library desk on the ground floor or book online in the portal (Library → Rooms). Max 2 hours.'],
      ['s30', 'Do we need to print assignments or submit online?', null],
      ['s41', 'Where is the sports hall and is it free for students?', 'Sports hall is behind building B. Free for students with ID, Mon–Sat 8:00–20:00.'],
      ['s2', 'How can I find people to practise speaking English with?', null],
    ];
    qs.forEach((q, i) => {
      const st = db.students.find((s) => s.id === q[0]);
      if (!st) return;
      const m = mentorOfStudent(db, st.id);
      const item = { id: 'q' + (i + 1), studentId: st.id, text: q[1], at: now - ri(1, 60) * HOUR, status: q[2] ? 'answered' : 'pending', answer: q[2], answeredBy: q[2] && m ? m.id : null, faqId: null };
      if (q[2]) { const f = { id: 'fq' + i, category: 'Campus life', q: q[1], a: q[2], tags: [], views: ri(5, 40), helpful: ri(1, 10), createdAt: item.at, source: 'student question' }; db.faq.push(f); item.faqId = f.id; }
      db.questions.push(item);
    });

    // alerts: history + current
    db.students.forEach((s) => {
      const p = persona[s.id];
      const m = mentorOfStudent(db, s.id);
      if (p === 'recovered' && m) {
        const c = now - (week - 4) * 7 * DAY;
        db.alerts.push({ id: 'alh' + s.id, studentId: s.id, level: 'amber', score: 4, reasons: ['Low sense of belonging (2/5)', 'Falling behind in studies (2/5)'], ownerRole: 'mentor', ownerId: m.id, createdAt: c, dueAt: c + 48 * HOUR, status: 'closed', contactedAt: c + ri(4, 30) * HOUR, contactedBy: m.id, followUpAt: c + 15 * DAY, closedAt: c + 15 * DAY, resolution: 'Joined a study group, caught up on assignments, mood back to normal.', week: 4,
          log: [{ at: c, by: 'system', text: 'Flagged AMBER: Low sense of belonging; Falling behind in studies' }, { at: c + 20 * HOUR, by: m.id, text: 'Contacted in person after crew meeting: overwhelmed by assignments. Next step: introduced to a study group.' }, { at: c + 15 * DAY, by: m.id, text: 'Follow-up review: resolved.' }] });
      }
    });
    syncAlerts(db, now);
    db.alerts.forEach((a) => {
      if (a.status !== 'open') return;
      const age = (r() < 0.2 ? ri(41, 70) : ri(2, 40)) * HOUR;
      a.createdAt = now - age; a.dueAt = a.createdAt + SLA_HOURS[a.level] * HOUR; a.log[0].at = a.createdAt;
      const p = persona[a.studentId];
      if (age > 20 * HOUR && r() < (p === 'lonely' ? 0.75 : 0.6)) {
        const contacted = a.createdAt + ri(3, Math.min(60, age / HOUR - 1)) * HOUR;
        a.contactedAt = contacted; a.contactedBy = a.ownerId; a.status = 'monitoring';
        a.followUpAt = p === 'lonely' && r() < 0.5 ? now - DAY : contacted + FOLLOW_UP_DAYS * DAY;
        if (a.followUpAt < now) { a.createdAt -= 14 * DAY; a.dueAt -= 14 * DAY; a.contactedAt -= 14 * DAY; a.log[0].at = a.createdAt; }
        a.log.push({ at: a.contactedAt, by: a.ownerId, text: 'Contacted via ' + pick(['phone call', 'chat message', 'in person']) + ': ' + pick(['Talked about how the week went; agreed to meet after the crew meeting.', 'Invited to the study jam and introduced to two crewmates.', 'Listened, shared Info hub links on extensions and counselling.']) });
      }
    });
    return db;
  }

  return {
    HOUR, DAY, TOTAL_WEEKS, SLA_HOURS, AMBER_AT, RED_AT, FOLLOW_UP_DAYS, HEAVY_HOURS, HEAVY_COUNT, CREW_MIN, CREW_MAX,
    PHASES, TASKS, FACULTIES, INTERESTS, FAQ_CATEGORIES,
    phaseOfWeek, findUser, crewOf, mentorOfStudent, studentsOfMentor,
    deadlinesFor, isDone, missedDeadlines, weekLoad, heavyWarnings,
    computeRisk, syncAlerts, alertState, slaStats, activeAlert, taskStatus,
    searchFaq, matchCrews, crewFit, bestCrew, interestOverlap,
    viewFor, applyAction, actions, seed, mean,
  };
});
