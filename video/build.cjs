// Builds index.html + compositions/*.html for the Compass walkthrough from a scene list.
// Run: node build.cjs   (re-run after changing timings, labels or shots)
const fs = require('fs');
const path = require('path');
const boxes = require('./assets/shots/boxes.json');
const lines = Object.fromEntries(require('./narration.json'));

const W = 1920, H = 1080;
const FRAME = { x: 222, y: 40, w: 1476, h: 846, bar: 56 };
const VIEW_H = FRAME.h - FRAME.bar; // 790
const PAGE_W = 1600;
const BASE = FRAME.w / PAGE_W; // screen px per page px at zoom 1
const VO_LEAD = 0.35;
const VO = { '01': 4.075, '02': 9.152, '03': 8.128, '04': 6.336, '05': 8.875, '06': 7.744, '07': 9.045, '08': 7.147, '09': 5.205, '10': 8.235, '11': 10.56, '12': 8.981, '13': 7.851, '14': 1.813 };
const INDIGO = '#4f46e5';

// cam: [t, cx, cy, zoom]  (centre of view in page px)  ·  marks: [t, boxKey, label]
const SCENES = [
  { id: 'title', vo: '01', dur: 5.0, voAt: 0.7 },
  { id: 'roles', vo: '02', shot: 'login', url: 'localhost:3000', who: 'Sign in', cam: [[0, 800, 431, 1], [9.9, 800, 470, 1.07]],
    marks: [[5.5, 'student', 'Students'], [6.6, 'mentor', 'Mentors'], [7.7, 'coord', 'Coordinator']] },
  { id: 'home', vo: '03', shot: 's_home', url: 'localhost:3000/#/home', who: 'Student · Home', cam: [[0, 800, 431, 1], [2.2, 800, 431, 1], [4.2, 880, 380, 1.22], [8.9, 880, 420, 1.25]],
    marks: [[1.4, 'strip', '16 weeks · 6 phases'], [3.6, 'phase', 'Current phase'], [5.3, 'checkin', "This week's steps"], [7.0, 'crew', 'Your crew']] },
  { id: 'journey', vo: '04', shot: 's_journey', url: 'localhost:3000/#/journey', who: 'Student · My journey', cam: [[0, 880, 500, 1], [1.4, 880, 500, 1], [3.4, 760, 850, 1.3], [7.1, 760, 880, 1.32]],
    marks: [[3.6, 'now', 'You are here: deadlines pile up']] },
  { id: 'checkin', vo: '05', shot: 's_checkin', url: 'localhost:3000/#/checkin', who: 'Student · Weekly check-in', cam: [[0, 800, 431, 1], [1.2, 800, 431, 1], [3.2, 700, 470, 1.32], [9.6, 700, 520, 1.36]],
    marks: [[1.4, 'form', '4 questions · 30 seconds'], [6.4, 'talk', 'Ask your mentor to reach out']] },
  { id: 'planner', vo: '06', shot: 's_planner', url: 'localhost:3000/#/planner', who: 'Student · Planner', cam: [[0, 800, 431, 1], [4.6, 800, 470, 1.05], [6.2, 1000, 1000, 1.25], [8.5, 1000, 1030, 1.27]],
    marks: [[1.3, 'warn', 'Heavy week: 2 weeks’ notice'], [3.6, 'chart', 'Workload by week'], [6.4, 'groups', 'Peer study groups']] },
  { id: 'hub', vo: '07', shot: 's_hub', url: 'localhost:3000/#/hub', who: 'Student · Info hub', cam: [[0, 800, 431, 1], [1.2, 800, 431, 1], [3.6, 880, 370, 1.25], [9.8, 900, 380, 1.28]],
    marks: [[1.3, 'search', 'One trusted place'], [4.6, 'ask', 'New question → mentor'], [6.6, 'similar', 'Answers are reused']] },
  { id: 'prof', vo: '08', shot: 's_prof', url: 'localhost:3000/#/professors', who: 'Student · Meet a professor', cam: [[0, 800, 431, 1], [1.8, 800, 431, 1], [3.8, 1000, 640, 1.3], [7.9, 1000, 680, 1.32]],
    marks: [[1.0, 'steps', 'Weeks 3–5'], [4.0, 'email', 'Ready-made email'], [6.2, 'plan', 'Bring your mentor']] },
  { id: 'crew', vo: '09', shot: 's_crew', url: 'localhost:3000/#/crew', who: 'Student · My crew', cam: [[0, 800, 431, 1], [2.4, 800, 431, 1], [5.0, 860, 580, 1.12], [6.0, 860, 590, 1.13]],
    marks: [[1.5, 'members', 'Crew of 8–10'], [3.6, 'mentor', 'Trained senior mentor']] },
  { id: 'mentor', vo: '10', shot: 'm_home', url: 'localhost:3000/#/home', who: 'Mentor · Dashboard', cam: [[0, 800, 431, 1], [9.0, 820, 420, 1.1]],
    marks: [[1.0, 'roster', 'Crew at a glance'], [3.4, 'kpis', 'Check-ins, notes, attendance, deadlines'], [6.6, 'action', 'Green · amber · red']] },
  { id: 'alert', vo: '11', shot: 'm_profile', url: 'localhost:3000/#/student', who: 'Mentor · Student profile', cam: [[0, 700, 470, 1.12], [1.8, 700, 470, 1.12], [3.8, 660, 720, 1.25], [11.3, 660, 760, 1.27]],
    marks: [[1.0, 'reasons', 'Every signal explained'], [4.0, 'alert', 'Owner + 48-hour deadline'], [7.6, 'contact', 'Log contact → 14-day review']] },
  { id: 'coord', vo: '12', shot: 'c_home', url: 'localhost:3000/#/home', who: 'Coordinator · Overview', cam: [[0, 800, 431, 1], [5.0, 800, 460, 1.04], [6.8, 900, 860, 1.15], [9.7, 900, 880, 1.16]],
    marks: [[1.0, 'kpis', 'Red alerts → 24 hours'], [3.6, 'trend', 'Belonging, week by week'], [5.6, 'sla', 'Responded on time'], [7.2, 'crews', 'Every crew']] },
  { id: 'match', vo: '13', shot: 'c_crews', url: 'localhost:3000/#/crews', who: 'Coordinator · Crews & matching', cam: [[0, 800, 500, 1], [3.6, 800, 520, 1.02], [5.4, 820, 1000, 1.2], [8.6, 820, 1020, 1.22]],
    marks: [[1.0, 'table', 'Faculty · interests · commuters'], [5.8, 'preview', 'Best fit, automatically']] },
  { id: 'outro', vo: '14', dur: 4.2, voAt: 0.9 },
];

// durations and starts
let t = 0;
SCENES.forEach((s) => {
  s.dur = s.dur || Math.round((VO[s.vo] + VO_LEAD + 0.45) * 10) / 10;
  s.voAt = s.voAt == null ? VO_LEAD : s.voAt;
  s.start = Math.round(t * 100) / 100;
  t += s.dur;
});
const TOTAL = Math.round(t * 100) / 100;

const esc = (x) => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const r3 = (n) => Math.round(n * 1000) / 1000;

// camera → GSAP props for the page layer
function camProps(sh, [, cx, cy, z]) {
  const S = BASE * z;
  const pageH = boxes[sh]._page.h;
  const visW = FRAME.w / S, visH = VIEW_H / S;
  let x0 = Math.max(0, Math.min(PAGE_W - visW, cx - visW / 2));
  let y0 = Math.max(0, Math.min(pageH - visH, cy - visH / 2));
  return { x: r3(-x0 * S), y: r3(-y0 * S), scale: r3(S) };
}
function interpCam(cam, time) {
  for (let i = 0; i < cam.length - 1; i++) {
    const a = cam[i], b = cam[i + 1];
    if (time >= a[0] && time <= b[0]) { const k = (time - a[0]) / Math.max(0.001, b[0] - a[0]); return [1, 2, 3].map((j) => a[j] + (b[j] - a[j]) * k); }
  }
  const last = time < cam[0][0] ? cam[0] : cam[cam.length - 1];
  return [last[1], last[2], last[3]];
}
function zoomAt(cam, time) {
  let z = cam[0][3];
  for (let i = 0; i < cam.length - 1; i++) {
    const a = cam[i], b = cam[i + 1];
    if (time >= a[0] && time <= b[0]) { const k = (time - a[0]) / Math.max(0.001, b[0] - a[0]); return a[3] + (b[3] - a[3]) * k; }
    if (time > b[0]) z = b[3];
  }
  return z;
}

const LOGO = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polygon points="16.24 7.76 14.12 14.12 7.76 16.24 9.88 9.88 16.24 7.76" fill="currentColor"/></svg>';
const PHASES = [['Prepare', '#6366f1'], ['Arrive', '#0ea5e9'], ['Connect', '#10b981'], ['Keep up', '#f59e0b'], ['Stay the course', '#ec4899'], ['Finish strong', '#8b5cf6']];

function shotScene(s) {
  const id = s.id, sh = s.shot, B = boxes[sh], pageH = B._page.h;
  const cam = s.cam;
  const p0 = camProps(sh, cam[0]);
  let marksHtml = '', tl = '';
  tl += `tl.set('#${id}-page', { x: ${p0.x}, y: ${p0.y}, scale: ${p0.scale} }, 0);\ntl.fromTo('#${id}-view', { opacity: 0 }, { opacity: 1, duration: 0.4, ease: 'power2.out' }, 0);\n`;
  for (let i = 1; i < cam.length; i++) {
    const a = cam[i - 1], b = cam[i];
    const p = camProps(sh, b);
    if (b[0] - a[0] < 0.05) continue;
    tl += `tl.to('#${id}-page', { x: ${p.x}, y: ${p.y}, scale: ${p.scale}, duration: ${r3(b[0] - a[0])}, ease: '${b[0] - a[0] > 4 ? 'none' : 'power2.inOut'}' }, ${a[0]});\n`;
  }
  s.marks.forEach((m, i) => {
    const [mt, key, label] = m;
    const r = B[key];
    if (!r) throw new Error(`missing box ${sh}.${key}`);
    const S = BASE * zoomAt(cam, mt + 0.3);
    const pad = 8 / S, bw = 4 / S, fs = 30 / S;
    const bx = r.x - pad, by = r.y - pad, bwid = r.w + 2 * pad, bh = r.h + 2 * pad;
    // visible top of the view at this moment, so labels never sit above the frame
    const until = i < s.marks.length - 1 ? s.marks[i + 1][0] : s.dur;
    let visTop = 0, visBot = Infinity;
    for (let k = 0; k <= 8; k++) {
      const cp = camProps(sh, [0, ...interpCam(cam, mt + ((until - mt) * k) / 8)]);
      visTop = Math.max(visTop, -cp.y / cp.scale);
      visBot = Math.min(visBot, (-cp.y + VIEW_H) / cp.scale);
    }
    // label above the box; else below it; else inside its top-left corner
    let above = by - 64 / S > visTop + 6 / S;
    let lx = bx, ly;
    if (above) ly = by - 60 / S;
    else if (by + bh + 64 / S < visBot) ly = by + bh + 10 / S;
    else { above = true; lx = bx + 14 / S; ly = Math.max(by, visTop) + 14 / S; }
    const end = i < s.marks.length - 1 ? s.marks[i + 1][0] : s.dur;
    marksHtml += `
      <div id="${id}-m${i}" class="mark" style="left:${r3(bx)}px;top:${r3(by)}px;width:${r3(bwid)}px;height:${r3(bh)}px;border-width:${r3(bw)}px;border-radius:${r3(14 / S)}px;box-shadow:0 0 0 ${r3(9999)}px rgba(18,21,43,0)"></div>
      <div id="${id}-l${i}" class="label" style="left:${r3(lx)}px;top:${r3(ly)}px;font-size:${r3(fs)}px;padding:${r3(7 / S)}px ${r3(14 / S)}px;border-radius:${r3(10 / S)}px">${esc(label)}</div>`;
    tl += `tl.fromTo('#${id}-m${i}', { opacity: 0, scale: 1.06 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'power3.out' }, ${mt});\n`;
    tl += `tl.fromTo('#${id}-l${i}', { opacity: 0, y: ${r3((above ? 10 : -10) / S)} }, { opacity: 1, y: 0, duration: 0.3, ease: 'power3.out' }, ${r3(mt + 0.12)});\n`;
    if (i < s.marks.length - 1) {
      tl += `tl.to(['#${id}-m${i}', '#${id}-l${i}'], { opacity: 0, duration: 0.25, ease: 'power1.in' }, ${r3(end - 0.15)});\n`;
    }
    void end;
  });
  return `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: Inter, sans-serif; }
    #${id}-frame { position: absolute; left: ${FRAME.x}px; top: ${FRAME.y}px; width: ${FRAME.w}px; height: ${FRAME.h}px; border-radius: 18px; overflow: hidden; background: #f5f6fb; box-shadow: 0 30px 80px rgba(30, 34, 80, .18), 0 2px 6px rgba(30, 34, 80, .08); }
    #${id}-bar { position: absolute; left: 0; top: 0; right: 0; height: ${FRAME.bar}px; background: #fff; border-bottom: 1px solid #e6e8f0; display: flex; align-items: center; gap: 8px; padding: 0 16px; z-index: 2; }
    #${id}-bar i { width: 12px; height: 12px; border-radius: 50%; background: #e3e5ee; display: block; }
    #${id}-url { margin-left: 14px; background: #f0f1f8; color: #4a4f6e; font-size: 18px; padding: 4px 14px; border-radius: 99px; }
    #${id}-who { margin-left: auto; color: ${INDIGO}; background: #eef0ff; font-weight: 700; font-size: 28px; padding: 2px 18px; border-radius: 99px; }
    #${id}-view { position: absolute; left: 0; top: ${FRAME.bar}px; width: ${FRAME.w}px; height: ${VIEW_H}px; overflow: hidden; }
    #${id}-page { position: absolute; left: 0; top: 0; width: ${PAGE_W}px; height: ${pageH}px; transform-origin: 0 0; }
    #${id}-page img { position: absolute; left: 0; top: 0; width: ${PAGE_W}px; height: ${pageH}px; }
    #${id}-page .mark { position: absolute; border-style: solid; border-color: ${INDIGO}; background: rgba(79, 70, 229, .06); }
    #${id}-page .label { position: absolute; background: #12152b; color: #fff; font-weight: 700; white-space: nowrap; line-height: 1.2; }
  </style>
  <div id="root" data-composition-id="${id}" data-width="${W}" data-height="${H}">
    <div id="${id}-frame" data-layout-allow-overflow>
      <div id="${id}-bar"><i></i><i></i><i></i><span id="${id}-url" data-layout-ignore>${esc(s.url)}</span><span id="${id}-who">${esc(s.who)}</span></div>
      <div id="${id}-view" data-layout-allow-overflow data-layout-allow-overlap>
        <div id="${id}-page">
          <img id="${id}-img" src="assets/shots/${sh}.png" alt="">${marksHtml}
        </div>
      </div>
    </div>
  </div>
  <script>
    window.__timelines = window.__timelines || {};
    const tl = gsap.timeline({ paused: true });
${tl.replace(/^/gm, '    ')}
    window.__timelines["${id}"] = tl;
  </script>
</template>
`;
}

function titleScene(s) {
  return `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: Inter, sans-serif; color: #12152b; }
    #title-wrap { position: absolute; left: 0; right: 0; top: 300px; text-align: center; }
    #title-logo { width: 120px; height: 120px; color: ${INDIGO}; margin: 0 auto; }
    #title-h { font-size: 150px; font-weight: 900; letter-spacing: -5px; line-height: 1; margin-top: 26px; }
    #title-h b { color: ${INDIGO}; }
    #title-sub { font-size: 40px; color: #4a4f6e; margin-top: 22px; }
    #title-phases { position: absolute; left: 460px; right: 460px; top: 790px; display: flex; gap: 8px; }
    #title-phases div { flex: 1; height: 10px; border-radius: 6px; }
  </style>
  <div id="root" data-composition-id="title" data-width="${W}" data-height="${H}">
    <div id="title-wrap">
      <div id="title-logo">${LOGO}</div>
      <div id="title-h">Compass<b>.</b></div>
      <div id="title-sub">First-semester success, for every student.</div>
    </div>
    <div id="title-phases">${PHASES.map((p, i) => `<div id="title-ph${i}" style="background:${p[1]}"></div>`).join('')}</div>
  </div>
  <script>
    window.__timelines = window.__timelines || {};
    const tl = gsap.timeline({ paused: true });
    tl.fromTo('#title-logo', { opacity: 1, scale: 0.8, rotation: -60 }, { opacity: 1, scale: 1, rotation: 0, duration: 0.9, ease: 'back.out(1.6)' }, 0.1);
    tl.fromTo('#title-h', { opacity: 1, y: 24 }, { opacity: 1, y: 0, duration: 0.9, ease: 'power3.out' }, 0);
    tl.fromTo('#title-sub', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 0.9);
${PHASES.map((p, i) => `    tl.fromTo('#title-ph${i}', { scaleX: 0, transformOrigin: 'left center' }, { scaleX: 1, duration: 0.4, ease: 'power2.out' }, ${r3(1.4 + i * 0.12)});`).join('\n')}
    tl.to('#title-wrap, #title-phases', { opacity: 0, y: -20, duration: 0.35, ease: 'power2.in' }, ${r3(s.dur - 0.4)});
    window.__timelines["title"] = tl;
  </script>
</template>
`;
}

function outroScene(s) {
  return `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: Inter, sans-serif; color: #12152b; }
    #outro-wrap { position: absolute; left: 0; right: 0; top: 330px; text-align: center; }
    #outro-logo { width: 96px; height: 96px; color: ${INDIGO}; margin: 0 auto; }
    #outro-h { font-size: 120px; font-weight: 900; letter-spacing: -4px; line-height: 1; margin-top: 20px; }
    #outro-h b { color: ${INDIGO}; }
    #outro-sub { font-size: 44px; font-weight: 700; color: ${INDIGO}; margin-top: 26px; }
    #outro-pill { font-size: 30px; color: #4a4f6e; margin-top: 18px; }
  </style>
  <div id="root" data-composition-id="outro" data-width="${W}" data-height="${H}">
    <div id="outro-wrap">
      <div id="outro-logo">${LOGO}</div>
      <div id="outro-h">Compass<b>.</b></div>
      <div id="outro-sub">No student is missed.</div>
      <div id="outro-pill">Belong · Keep up · Stay motivated</div>
    </div>
  </div>
  <script>
    window.__timelines = window.__timelines || {};
    const tl = gsap.timeline({ paused: true });
    tl.fromTo('#outro-logo', { opacity: 0, scale: 0.7 }, { opacity: 1, scale: 1, duration: 0.6, ease: 'back.out(1.6)' }, 0);
    tl.fromTo('#outro-h', { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.6, ease: 'power3.out' }, 0.2);
    tl.fromTo('#outro-sub', { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: 0.5, ease: 'power3.out' }, 0.9);
    tl.fromTo('#outro-pill', { opacity: 0 }, { opacity: 1, duration: 0.5, ease: 'power1.out' }, 1.4);
    window.__timelines["outro"] = tl;
  </script>
</template>
`;
}

// captions: split each line into short phrases, timed by character count
function phrases(text) {
  const parts = text.split(/(?<=[,.:])\s+/);
  const out = [];
  parts.forEach((p) => {
    const words = p.split(' ');
    if (words.length <= 9) out.push(p);
    else { const h = Math.ceil(words.length / 2); out.push(words.slice(0, h).join(' '), words.slice(h).join(' ')); }
  });
  // merge very short fragments into the previous phrase
  const merged = [];
  out.forEach((p) => { if (merged.length && p.split(' ').length <= 2 && merged[merged.length - 1].split(' ').length <= 7) merged[merged.length - 1] += ' ' + p; else merged.push(p); });
  return merged;
}
let capHtml = '', capTl = '';
let ci = 0;
SCENES.forEach((s) => {
  if (s.id === 'title' || s.id === 'outro') return;
  const ph = phrases(lines[s.vo]);
  const total = ph.reduce((a, p) => a + p.length, 0);
  let at = s.start + s.voAt;
  const span = VO[s.vo];
  ph.forEach((p, k) => {
    const d = (p.length / total) * span;
    const st = r3(at), du = r3(k === ph.length - 1 ? d + 0.25 : d);
    capHtml += `\n    <div id="cap-${ci}" class="clip cap" data-start="${st}" data-duration="${du}" data-track-index="1"><span id="cap-${ci}-t">${esc(p.replace(/[,.]$/, ''))}</span></div>`;
    capTl += `    tl.fromTo('#cap-${ci}-t', { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.18, ease: 'power2.out' }, ${st});\n`;
    at += d; ci++;
  });
});
const captions = `<template>
  <style>
    #root { position: absolute; inset: 0; font-family: Inter, sans-serif; }
    .cap { position: absolute; left: 0; right: 0; top: 906px; text-align: center; }
    .cap span { display: inline-block; background: rgba(18, 21, 43, .92); color: #fff; font-size: 34px; font-weight: 700; padding: 10px 26px; border-radius: 14px; max-width: 1400px; }
  </style>
  <div id="root" data-composition-id="captions" data-width="${W}" data-height="${H}">${capHtml}
  </div>
  <script>
    window.__timelines = window.__timelines || {};
    const tl = gsap.timeline({ paused: true });
${capTl}    window.__timelines["captions"] = tl;
  </script>
</template>
`;

fs.mkdirSync(path.join(__dirname, 'compositions'), { recursive: true });
SCENES.forEach((s) => {
  const html = s.id === 'title' ? titleScene(s) : s.id === 'outro' ? outroScene(s) : shotScene(s);
  fs.writeFileSync(path.join(__dirname, 'compositions', s.id + '.html'), html);
});
fs.writeFileSync(path.join(__dirname, 'compositions', 'captions.html'), captions);

// root
const hosts = SCENES.map((s, i) => `    <div id="${s.id}" class="clip" data-composition-id="${s.id}" data-composition-src="compositions/${s.id}.html" data-start="${s.start}" data-duration="${s.dur}" data-track-index="1" data-track-kind="graphics" data-width="${W}" data-height="${H}" style="z-index:${i + 2}"></div>`).join('\n');
const voices = SCENES.map((s) => `    <audio id="vo-${s.vo}" class="clip" src="assets/voice/vo_${s.vo}.wav" data-start="${r3(s.start + s.voAt)}" data-duration="${VO[s.vo]}" data-track-index="10" data-volume="1"></audio>`).join('\n');
let clicks = '', ck = 0;
SCENES.forEach((s) => (s.marks || []).forEach((m) => { clicks += `\n    <audio id="sfx-${ck++}" class="clip" src="assets/sfx/click.mp3" data-start="${r3(s.start + m[0])}" data-duration="0.4" data-track-index="12" data-volume="0.35"></audio>`; }));
const index = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=1920, height=1080" />
    <title>Compass walkthrough</title>
    <script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js"></script>
    <style>
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { margin: 0; width: 1920px; height: 1080px; overflow: hidden; background: #eef0f7; }
      #root { position: relative; width: ${W}px; height: ${H}px; overflow: hidden; font-family: Inter, sans-serif; }
      #bg { position: absolute; inset: 0; background: radial-gradient(1200px 700px at 80% -10%, #e2e0ff 0%, rgba(226,224,255,0) 60%), radial-gradient(900px 600px at 0% 110%, #dff3ff 0%, rgba(223,243,255,0) 60%), #eef0f7; }
    </style>
  </head>
  <body>
    <div id="root" data-composition-id="main" data-start="0" data-duration="${TOTAL}" data-width="${W}" data-height="${H}">
    <div id="bg"></div>
${hosts}
    <div id="captions" class="clip" data-composition-id="captions" data-composition-src="compositions/captions.html" data-start="0" data-duration="${TOTAL}" data-track-index="2" data-track-kind="captions" data-width="${W}" data-height="${H}" style="z-index:50"></div>
${voices}
    <audio id="music" class="clip" src="assets/music/pad.wav" data-start="0" data-duration="${TOTAL}" data-track-index="11" data-volume="0.22" data-fade-in="1.5" data-fade-out="2.5"></audio>${clicks}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines["main"] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`;
fs.writeFileSync(path.join(__dirname, 'index.html'), index);
console.log('built', SCENES.length, 'scenes, total', TOTAL, 's,', ci, 'captions');
