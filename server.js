// Compass server — zero dependencies. Run: node server.js  (then open http://localhost:3000)
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const Core = require('./public/core.js');

const PORT = Number(process.env.PORT) || 3000;
const PUBLIC = path.join(__dirname, 'public');
const DATA_DIR = path.join(__dirname, 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');

let db;
function load() {
  try { db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
  catch (e) { db = Core.seed(); save(); console.log('Created demo database at', DB_FILE); }
}
function save() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => { data += c; if (data.length > 1e6) { reject(new Error('Body too large')); req.destroy(); } });
    req.on('end', () => { try { resolve(data ? JSON.parse(data) : {}); } catch (e) { reject(e); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (url.pathname === '/api/ping') return send(res, 200, { ok: true, mode: 'server' });

    if (url.pathname === '/api/users' && req.method === 'GET') {
      return send(res, 200, {
        students: db.students.map((s) => ({ id: s.id, name: s.name, program: s.program, level: Core.computeRisk(db, s.id).level })),
        mentors: db.mentors.map((m) => ({ id: m.id, name: m.name, program: m.program })),
        staff: db.staff.filter((s) => s.role === 'coordinator'),
      });
    }

    if (url.pathname === '/api/state' && req.method === 'GET') {
      const view = Core.viewFor(db, url.searchParams.get('uid'), Date.now());
      return view ? send(res, 200, view) : send(res, 404, { error: 'Unknown user' });
    }

    if (url.pathname === '/api/action' && req.method === 'POST') {
      const body = await readBody(req);
      if (body.name === 'resetDemo') {
        const u = Core.findUser(db, body.uid);
        if (!u || u.role !== 'coordinator') return send(res, 403, { error: 'Only the coordinator can reset the demo.' });
        db = Core.seed({ week: Number(body.payload && body.payload.week) || 7 });
        save();
        return send(res, 200, { message: 'Demo data has been reset.' });
      }
      try {
        const result = Core.applyAction(db, body.uid, body.name, body.payload, Date.now());
        save();
        return send(res, 200, result);
      } catch (e) {
        if (e.userFacing) return send(res, 400, { error: e.message });
        throw e;
      }
    }

    // static files
    let file = path.normalize(path.join(PUBLIC, decodeURIComponent(url.pathname)));
    if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden', 'text/plain');
    if (url.pathname === '/' || !path.extname(file)) file = path.join(PUBLIC, 'index.html');
    fs.readFile(file, (err, data) => {
      if (err) return send(res, 404, 'Not found', 'text/plain');
      send(res, 200, data, TYPES[path.extname(file)] || 'application/octet-stream');
    });
  } catch (e) {
    console.error(e);
    send(res, 500, { error: 'Server error' });
  }
});

load();
server.listen(PORT, () => console.log('Compass is running at http://localhost:' + PORT));
