// Daily summary: each morning (08:00 by default, Settings > Messages) TowerDesk writes yesterday in one message:
// outages and how long, other warnings, the speed by hour, and how many devices are online now. It is sent by
// Telegram when that is switched on, and kept for the Overview, where the owner can send it by WhatsApp himself.
// Once per day: the last day sent is remembered in data/daily-summary.json, so a restart does not send it twice.
const fs = require('fs');
const path = require('path');
const msg = require('../public/messages-model.js');
const { dataDir, writeJson } = require('./paths');

const FILE = path.join(dataDir(), 'daily-summary.json');
let drivers = {
  now: () => Date.now(),
  alerts: () => require('./alerts').all(),
  runs: (date) => require('./speedcheck').day(date).runs,
  snapshot: () => require('./monitor').snapshot(),
  config: () => require('./notify').config(),
  send: (text) => require('./notify').telegramSend(text)
};

function load() { try { const v = JSON.parse(fs.readFileSync(FILE, 'utf8')); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function localDay(t) { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function yesterdayStart(now) { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - 1); return d.getTime(); }

function build(dayStart) {
  const now = drivers.now();
  const devices = ((drivers.snapshot() || {}).devices || []).filter((x) => x.online === true || x.online === false);
  return msg.dailySummary({ dayStart, now, alerts: drivers.alerts(), runs: drivers.runs(localDay(dayStart)), up: devices.filter((x) => x.online).length, total: devices.length });
}

// Build yesterday's summary and send it (Telegram when switched on). force: send now, whatever the hour.
async function run(force) {
  const now = drivers.now(), c = drivers.config();
  const start = yesterdayStart(now), key = localDay(start);
  if (!force && (new Date(now).getHours() < c.daily.hour || load().day === key)) return null;
  const entry = { day: key, at: new Date(now).toISOString(), text: build(start), telegram: null };
  if (c.telegram.enabled && c.telegram.events.daily) {
    const r = await drivers.send(entry.text).catch((e) => ({ ok: false, error: String(e.message || e) }));
    entry.telegram = { ok: !!r.ok, error: r.ok ? '' : String(r.error || 'Not sent').slice(0, 160) };
  }
  writeJson(FILE, entry);
  return entry;
}
function latest() { const v = load(); return v.day ? v : null; }

let timer = null, busy = false;
function start(everyMs) {
  if (timer) return;
  timer = setInterval(() => {
    if (busy) return;
    busy = true;
    run(false).catch(() => {}).then(() => { busy = false; });
  }, everyMs || 60000);
  timer.unref();
}

module.exports = { run, latest, build, start, _use: (d) => { drivers = Object.assign({}, drivers, d); } };
