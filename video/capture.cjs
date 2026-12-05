// Captures Compass screens in Google Chrome for the walkthrough video.
// Usage: node capture.cjs   (app must be running at http://localhost:3000)
const path = require('path');
const fs = require('fs');
const npmRoot = require('child_process').execSync('npm root -g').toString().trim();
const puppeteer = require(path.join(npmRoot, 'hyperframes', 'node_modules', 'puppeteer-core'));

const BASE = 'http://localhost:3000/';
const OUT = path.join(__dirname, 'assets', 'shots');
fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const boxes = {};

(async () => {
  const browser = await puppeteer.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: 'new',
    args: ['--hide-scrollbars', '--force-color-profile=srgb'],
  });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.5 });

  async function as(uid, hash) {
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    await page.evaluate((u) => { if (u) localStorage.setItem('compass-uid', u); else localStorage.removeItem('compass-uid'); }, uid);
    await page.goto(BASE + (hash || ''), { waitUntil: 'networkidle0' });
    await page.reload({ waitUntil: 'networkidle0' });
    await sleep(400);
  }
  async function go(hash) { await page.evaluate((h) => { location.hash = h; }, hash); await sleep(350); }
  // record element boxes (in CSS px of the full page) for highlight overlays
  async function rects(name, sels) {
    boxes[name] = boxes[name] || {};
    for (const [key, sel] of Object.entries(sels)) {
      const r = await page.evaluate((s) => {
        const el = typeof s === 'string' ? document.querySelector(s) : null;
        if (!el) return null;
        const b = el.getBoundingClientRect();
        return { x: b.left + scrollX, y: b.top + scrollY, w: b.width, h: b.height };
      }, sel);
      boxes[name][key] = r;
    }
  }
  async function shot(name, full, sels) {
    await page.evaluate(() => scrollTo(0, 0));
    await sleep(150);
    if (sels) await rects(name, sels);
    const dims = await page.evaluate(() => ({ w: document.documentElement.scrollWidth, h: document.documentElement.scrollHeight }));
    boxes[name] = Object.assign(boxes[name] || {}, { _page: { w: 1600, h: full ? dims.h : 900 } });
    // grow the viewport to the page height so the sticky sidebar spans the whole capture
    if (full) { await page.setViewport({ width: 1600, height: dims.h, deviceScaleFactor: 1.5 }); await sleep(200); }
    await page.screenshot({ path: path.join(OUT, name + '.png') });
    if (full) await page.setViewport({ width: 1600, height: 900, deviceScaleFactor: 1.5 });
    console.log('shot', name, full ? dims.h : 900);
  }
  const nth = (sel, i) => `${sel}:nth-of-type(${i})`;
  void nth;

  // 1 login
  await as(null, '');
  await shot('login', false, { student: '.login-grid .card:nth-child(1)', mentor: '.login-grid .card:nth-child(2)', coord: '.login-grid .card:nth-child(3)' });

  // 2 student home (Dildora, s1)
  await as('s1', '#/home');
  await shot('s_home', true, { strip: '.strip', phase: '.phase-card', checkin: '.grid.g3 .card:nth-child(1)', crew: '.grid.g3 .card:nth-child(2)', warn: '.warn' });

  await go('#/journey');
  await shot('s_journey', true, { now: '.phase.now', strip: '.strip' });

  await go('#/checkin');
  await page.evaluate(() => {
    [['mood', 3], ['belonging', 2], ['stress', 4], ['keepingUp', 3]].forEach(([k, v]) => { document.querySelector(`input[name=${k}][value="${v}"]`).checked = true; });
    document.querySelector('input[name=wantsTalk]').checked = true;
    document.activeElement && document.activeElement.blur();
  });
  console.log('checked', await page.evaluate(() => document.querySelectorAll('form.checkin input:checked').length));
  await shot('s_checkin', true, { form: 'form.checkin', talk: 'form.checkin .check', who: '.g-main .stack .card:nth-child(1)', chart: '.chart' });

  // planner for overloaded student (Madina Z., s3)
  await as('s3', '#/planner');
  await shot('s_planner', true, { warn: '.warn', chart: '.chart', groups: '.g2 .stack .card:nth-child(2)' });

  // info hub search + question
  await as('s1', '#/hub');
  await page.type('#hub-q', 'deadline', { delay: 20 });
  await sleep(200);
  await page.type('textarea[name=text]', 'Can I get an extension if I miss a deadline?', { delay: 5 });
  await sleep(300);
  await shot('s_hub', false, { search: '.search', results: '#hub-results', ask: '.g-main > .stack:nth-child(2) .card:nth-child(1)', similar: '#similar' });

  await go('#/professors');
  await shot('s_prof', true, { steps: '.steps', email: '#email-body', plan: 'form[data-form=planVisit]' });

  await go('#/crew');
  await shot('s_crew', true, { mentor: '.g2 .card:nth-child(1)', members: '.members', events: '.events' });

  // mentor (Sabina, m1)
  await as('m1', '#/home');
  await shot('m_home', true, { kpis: '.kpis', action: '.g2 > .stack:nth-child(1) .card:nth-child(1)', roster: '.roster' });
  const sid = await page.evaluate(() => { const a = document.querySelector('.alert-card'); return a ? a.getAttribute('data-href') : '#/student/s10'; });
  await go(sid);
  await shot('m_profile', true, { reasons: '.reasons', alert: '.card.l-amber, .card.l-red', contact: 'form[data-form=logContact]', chart: '.chart', att: '.attrow' });

  await go('#/questions');
  await shot('m_questions', true, { q: '.qbox', hub: '.qbox .check' });

  // coordinator
  await as('coord', '#/home');
  await shot('c_home', true, { kpis: '.kpis', sla: '.kpis .kpi:nth-child(5)', trend: '.grid.g2 .card:nth-child(1)', red: '.grid.g2 ~ .grid.g2 .card:nth-child(1)', crews: '.crew-risk', miles: '.milestones' });

  await go('#/alerts');
  await shot('c_alerts', false, { kpis: '.kpis', chips: '.chips', table: '.table' });

  await go('#/crews');
  await page.type('form[data-form=addStudent] input[name=name]', 'Aziza K.', { delay: 10 });
  await page.select('form[data-form=addStudent] select[name=faculty]', 'law');
  await page.evaluate(() => { ['Music', 'Debate'].forEach((i) => document.querySelector(`form[data-form=addStudent] input[value=${i}]`).click()); document.querySelector('form[data-form=addStudent] input[name=name]').dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(200);
  await shot('c_crews', true, { table: '.table', preview: '#match-preview', rules: '.rules' });

  await go('#/settings');
  await shot('c_settings', false, { week: '.weekctl', rules: '.rules-t', levels: '.levels' });

  fs.writeFileSync(path.join(OUT, 'boxes.json'), JSON.stringify(boxes, null, 1));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
