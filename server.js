// Sport on TV: small Node server (no dependencies).
// Serves public/ and a JSON API built from TheSportsDB TV listings.
// Env: TSDB_KEY (premium key; without it the site runs on the bundled sample day), PORT.
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;
const KEY = process.env.TSDB_KEY || '';
const BASE = process.env.TSDB_BASE || 'https://www.thesportsdb.com/api/v1/json';
const TTL_MS = 60 * 60 * 1000; // refresh each day's listings at most hourly
const SAMPLE_DATE = '2024-06-22';
const PUBLIC = path.join(__dirname, 'public');

const cache = new Map(); // date -> {at, data} or {pending}

async function tsdb(endpoint, params) {
  const url = `${BASE}/${KEY}/${endpoint}?${new URLSearchParams(params)}`;
  const res = await fetch(url, { headers: { 'User-Agent': 'sport-on-tv/1.0' } });
  if (!res.ok) throw new Error(`TheSportsDB ${endpoint} ${res.status}`);
  const text = await res.text();
  return text.trim() ? JSON.parse(text) : {};
}

// Turn TheSportsDB TV rows (+ optional event details) into our compact shape.
function shape(tvRows, details) {
  const events = new Map();
  for (const r of tvRows || []) {
    if (!r || !r.idEvent) continue;
    let e = events.get(r.idEvent);
    if (!e) {
      const d = details.get(r.idEvent) || {};
      e = {
        id: r.idEvent,
        sport: r.strSport || d.strSport || '',
        name: r.strEvent || d.strEvent || '',
        league: d.strLeague || '',
        home: d.strHomeTeam || '',
        away: d.strAwayTeam || '',
        ts: (d.strTimestamp || r.strTimeStamp || '').replace(' ', 'T').replace(/(\+00:00|Z)?$/, 'Z'),
        chans: [],
      };
      events.set(r.idEvent, e);
    }
    if (!e.chans.some(c => c.ch === r.strChannel && c.country === r.strCountry)) {
      e.chans.push({ ch: r.strChannel, country: r.strCountry });
    }
  }
  return [...events.values()].sort((a, b) => a.ts.localeCompare(b.ts) || a.name.localeCompare(b.name));
}

async function loadDay(date) {
  if (!KEY) {
    const rows = JSON.parse(fs.readFileSync(path.join(__dirname, 'data', `sample-${SAMPLE_DATE}.json`), 'utf8'));
    return { date: SAMPLE_DATE, sample: true, events: shape(rows, new Map()) };
  }
  const tv = await tsdb('eventstv.php', { d: date });
  const rows = tv.tvevents || [];
  // Competition and team names are not on TV rows: fetch the day's events per sport and join by id.
  const details = new Map();
  const sports = [...new Set(rows.map(r => r.strSport).filter(Boolean))];
  await Promise.all(sports.map(async s => {
    try {
      const d = await tsdb('eventsday.php', { d: date, s });
      for (const e of d.events || []) details.set(e.idEvent, e);
    } catch (err) { console.warn(err.message); }
  }));
  return { date, sample: false, events: shape(rows, details) };
}

async function getDay(date) {
  const hit = cache.get(date);
  if (hit && hit.data && Date.now() - hit.at < TTL_MS) return hit.data;
  if (hit && hit.pending) return hit.pending;
  const pending = loadDay(date)
    .then(data => { cache.set(date, { at: Date.now(), data }); return data; })
    .catch(err => { if (hit && hit.data) { cache.set(date, hit); return hit.data; } cache.delete(date); throw err; });
  cache.set(date, { ...(hit || {}), pending });
  return pending;
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

function send(res, code, body, type, extra = {}) {
  res.writeHead(code, { 'Content-Type': type, ...extra });
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/day') {
    const d = url.searchParams.get('d') || '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) return send(res, 400, '{"error":"d must be YYYY-MM-DD"}', TYPES['.json']);
    try {
      const data = await getDay(d);
      return send(res, 200, JSON.stringify(data), TYPES['.json'], { 'Cache-Control': 'public, max-age=600' });
    } catch (err) {
      console.error(err);
      return send(res, 502, '{"error":"Listings are unavailable right now"}', TYPES['.json']);
    }
  }
  if (url.pathname === '/healthz') return send(res, 200, 'ok', 'text/plain');
  const file = path.normalize(path.join(PUBLIC, url.pathname === '/' ? 'index.html' : url.pathname));
  if (!file.startsWith(PUBLIC)) return send(res, 403, 'Forbidden', 'text/plain');
  fs.readFile(file, (err, buf) => {
    if (err) return send(res, 404, 'Not found', 'text/plain');
    send(res, 200, buf, TYPES[path.extname(file)] || 'application/octet-stream');
  });
});

if (require.main === module) {
  server.listen(PORT, () => console.log(`Sport on TV on :${PORT} (${KEY ? 'live data' : 'sample data, set TSDB_KEY for live'})`));
}
module.exports = { shape, server };
