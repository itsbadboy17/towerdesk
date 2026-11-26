// Power supplies and temperature ("health") of the devices that report them: MikroTik (API
// /system/health, or its SNMP health OIDs), Cisco (CISCO-ENVMON-MIB), anything with ENTITY-SENSOR-MIB,
// and the airOS board temperature. Read about once a minute by src/metrics.js; judged here against
// the owner's limits; a PSU down or a device running hot opens an alert that closes by itself.
//
// Not flapping: a new level (warning, critical, back to fine) needs CONFIRM readings in a row, and a
// temperature has to drop HYST degrees below a limit before that limit counts as cleared.
// A device that reports nothing gets nothing (no "0 PSUs").
const fs = require('fs');
const path = require('path');
const { dataDir } = require('./paths');

const FILE = path.join(dataDir(), 'health.json');
// Why these limits: RouterBOARDs and airOS radios are rated for about -40..+70 °C around the box,
// and their CPU / board sensors read 40–65 °C on a hot Iraqi summer day in a cabinet or on a mast.
// 70 °C is above that normal range but leaves time to act; 85 °C is where boards start throttling or
// rebooting (it is also the top of the industrial range most of their parts are rated for).
const DEFAULTS = { tempWarn: 70, tempCrit: 85, psuAlerts: true };
const HYST = 3;           // °C below a limit before it counts as cleared
const CONFIRM = 2;        // readings in a row before the level changes
const READ_EVERY_MS = 60 * 1000;
const NONE_RETRY_MS = 10 * 60 * 1000; // a device that reported nothing is asked again this often

// ---------------- settings ----------------
// Cached for a short while (read for every device in every snapshot); a restored backup is picked up soon after.
let cache = null, cacheAt = 0;
function settings() {
  if (cache && Date.now() - cacheAt < 30000) return Object.assign({}, cache);
  cacheAt = Date.now();
  let s = {};
  try { s = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch (e) { s = {}; }
  cache = Object.assign({}, DEFAULTS, pick(s));
  if (!(cache.tempCrit > cache.tempWarn)) cache = Object.assign({}, DEFAULTS);
  return Object.assign({}, cache);
}
function pick(s) {
  const o = {};
  if (Number.isFinite(Number(s.tempWarn))) o.tempWarn = Math.round(Number(s.tempWarn));
  if (Number.isFinite(Number(s.tempCrit))) o.tempCrit = Math.round(Number(s.tempCrit));
  if (s.psuAlerts !== undefined) o.psuAlerts = !!s.psuAlerts;
  return o;
}
function setSettings(patch) {
  patch = patch || {};
  const next = Object.assign(settings(), pick(patch));
  if (patch.tempWarn !== undefined && !Number.isFinite(Number(patch.tempWarn))) return { error: 'The warning limit must be a number.' };
  if (patch.tempCrit !== undefined && !Number.isFinite(Number(patch.tempCrit))) return { error: 'The critical limit must be a number.' };
  if (next.tempWarn < 30 || next.tempWarn > 120 || next.tempCrit < 30 || next.tempCrit > 130) return { error: 'Use a temperature between 30 and 130 °C.' };
  if (next.tempCrit < next.tempWarn + 5) return { error: 'The critical limit must be at least 5 °C above the warning limit.' };
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(next, null, 2));
  fs.renameSync(tmp, FILE);
  cache = next; cacheAt = Date.now();
  return { ok: true, settings: settings() };
}
function resetCache() { cache = null; }

// ---------------- parsing ----------------
function numOf(v) {
  if (v === undefined || v === null || v === '') return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const m = /^\s*(-?\d+(?:\.\d+)?)/.exec(String(v));
  return m ? Number(m[1]) : null;
}
function plausible(c) { return c !== null && c > -40 && c < 150; }
function round1(n) { return Math.round(n * 10) / 10; }

// "cpu-temperature" -> "CPU", "board-temperature1" -> "Board 1", "temperature" -> "Board".
function tempLabel(key) {
  const k = String(key || '').toLowerCase();
  if (k === 'temperature') return 'Board';
  const m = /^(.*?)-?temperature(\d*)$/.exec(k);
  if (!m) return String(key);
  const base = { cpu: 'CPU', board: 'Board', switch: 'Switch', sfp: 'SFP', phy: 'PHY', sensor: 'Sensor', processor: 'CPU' }[m[1]] || (m[1] ? m[1].charAt(0).toUpperCase() + m[1].slice(1) : 'Board');
  return base + (m[2] ? ' ' + m[2] : '');
}
// "psu1-state" -> "PSU 1", "psu-state" -> "PSU".
function psuLabel(key) {
  const m = /^psu(\d*)-state$/i.exec(String(key || ''));
  return m ? 'PSU' + (m[1] ? ' ' + m[1] : '') : String(key);
}
function psuUp(v) {
  const s = String(v === undefined || v === null ? '' : v).trim().toLowerCase();
  if (s === 'ok' || s === 'true' || s === 'yes') return true;
  if (s === 'fail' || s === 'failed' || s === 'false' || s === 'no') return false;
  return null; // something we do not know: left out
}

function finish(temps, psus) {
  if (!temps.length && !psus.length) return null;
  return { temps, psus };
}

// /system/health/print over the API. RouterOS 7: one row per reading {name, value, type};
// RouterOS 6: one row with every reading as a key. Returns null when nothing useful is there
// (a CHR reports nothing at all).
function parseMikrotikHealth(rows) {
  const entries = [];
  (Array.isArray(rows) ? rows : []).forEach((r) => {
    if (!r || typeof r !== 'object') return;
    if (r.name !== undefined && r.value !== undefined) entries.push([r.name, r.value, r.type]);
    else Object.keys(r).forEach((k) => { if (k.charAt(0) !== '.') entries.push([k, r[k], undefined]); });
  });
  const temps = [], psus = [];
  entries.forEach(([name, value, type]) => {
    const key = String(name || '');
    if (/^psu\d*-state$/i.test(key)) {
      const up = psuUp(value);
      if (up !== null) psus.push({ name: psuLabel(key), up });
      return;
    }
    if (/temperature/i.test(key) && (type === undefined || /^c$|°c|celsius/i.test(String(type)))) {
      const c = numOf(value);
      if (plausible(c)) temps.push({ name: tempLabel(key), c: round1(c) });
    }
  });
  return finish(temps, psus);
}

// MIKROTIK-MIB health scalars (1.3.6.1.4.1.14988.1.1.3.<n>.0), RouterOS 6. Temperatures are in tenths.
const MTXR_TEMP_SCALARS = { 6: 'CPU', 7: 'Board', 10: 'Board', 11: 'CPU', 5: 'Sensor' };
// mtxrGaugeUnit: celsius(1), rpm(2), dV(3), dA(4), dW(5), status(6). A status gauge is 1 when fine.
// Cisco envmon state: normal(1), warning(2), critical(3), shutdown(4), notPresent(5), notFunctioning(6).
function parseSnmpHealth(raw) {
  raw = raw || {};
  const txt = (b) => (Buffer.isBuffer(b) ? b.toString('utf8') : (b === undefined || b === null ? '' : String(b))).replace(/[\u0000-\u001f]+/g, ' ').trim().slice(0, 60);
  let temps = [], psus = [];
  // 1. MikroTik gauges (RouterOS 6.4x+ and 7).
  const g = raw.mtxrGauges || {};
  Object.keys(g).sort((a, b) => a - b).forEach((idx) => {
    const r = g[idx] || {};
    const name = txt(r[2]), unit = Number(r[4]), v = numOf(r[3]);
    if (v === null) return;
    if (unit === 1 && plausible(v)) temps.push({ name: tempLabel(name), c: round1(v) });
    else if (unit === 6 && /^psu\d*-state$/i.test(name)) psus.push({ name: psuLabel(name), up: v === 1 });
  });
  // 2. MikroTik scalars, only when there were no gauges.
  if (!Object.keys(g).length) {
    const s = raw.mtxrScalars || {};
    const seen = new Set();
    [6, 7, 10, 11, 5].forEach((n) => {
      const v = numOf(s[n]);
      if (v === null || !plausible(v / 10)) return;
      const name = MTXR_TEMP_SCALARS[n];
      if (seen.has(name)) return; // 10/11 repeat 7/6 on some boards
      seen.add(name);
      temps.push({ name, c: round1(v / 10) });
    });
    if (numOf(s[15]) !== null) psus.push({ name: 'PSU 1', up: numOf(s[15]) === 1 });
    if (numOf(s[16]) !== null) psus.push({ name: 'PSU 2', up: numOf(s[16]) === 1 });
  }
  // 3. Cisco envmon.
  const ct = raw.ciscoTemps || {};
  if (!temps.length) {
    Object.keys(ct).sort((a, b) => a - b).forEach((idx) => {
      const r = ct[idx] || {};
      const v = numOf(r[3]);
      if (plausible(v)) temps.push({ name: txt(r[2]) || 'Sensor ' + idx, c: round1(v) });
    });
  }
  const cs = raw.ciscoSupplies || {};
  if (!psus.length) {
    Object.keys(cs).sort((a, b) => a - b).forEach((idx) => {
      const r = cs[idx] || {};
      const st = Number(r[3]);
      if (!st || st === 5) return; // not present: not counted
      psus.push({ name: txt(r[2]) || 'PSU ' + idx, up: st === 1 || st === 2 });
    });
  }
  // 4. ENTITY-SENSOR-MIB: celsius sensors that are working, only when nothing above gave a temperature.
  if (!temps.length) {
    const e = raw.entity || {}, names = raw.entityNames || {};
    Object.keys(e).sort((a, b) => a - b).forEach((idx) => {
      const r = e[idx] || {};
      if (Number(r[1]) !== 8 || Number(r[5]) !== 1) return; // celsius(8), ok(1)
      const v = numOf(r[4]);
      if (v === null) return;
      const scale = Number(r[2]) || 9, prec = Number(r[3]) || 0;
      const c = v * Math.pow(10, (scale - 9) * 3) / Math.pow(10, prec);
      if (plausible(c)) temps.push({ name: txt(names[idx]) || 'Sensor ' + idx, c: round1(c) });
    });
  }
  return finish(temps, psus);
}

// airOS status.cgi host.temperature (also in metrics as radio.temp). Radios without a sensor say 0.
function fromAirosTemp(t) {
  const c = numOf(t);
  if (c === null || c === 0 || !plausible(c)) return null;
  return { temps: [{ name: 'Board', c: round1(c) }], psus: [] };
}

// ---------------- summary + levels ----------------
function summarize(reading) {
  if (!reading) return null;
  const temps = reading.temps || [], psus = reading.psus || [];
  let hot = null;
  temps.forEach((t) => { if (!hot || t.c > hot.c) hot = t; });
  return {
    temp: hot ? Math.round(hot.c) : null,
    tempName: hot ? hot.name : null,
    psuTotal: psus.length,
    psuUp: psus.filter((p) => p.up).length,
    psuDown: psus.filter((p) => !p.up).map((p) => p.name)
  };
}

// Where a temperature belongs, given the level it is at now (hysteresis keeps it there a little).
function tempTarget(t, cur, L) {
  if (t === null || t === undefined) return cur;
  if (t >= L.tempCrit) return 'critical';
  if (cur === 'critical' && t > L.tempCrit - HYST) return 'critical';
  if (t >= L.tempWarn) return 'warning';
  if ((cur === 'warning' || cur === 'critical') && t > L.tempWarn - HYST) return 'warning';
  return 'ok';
}
function psuTarget(sum, cur, L) {
  if (!sum || !sum.psuTotal) return cur;
  if (L.psuAlerts === false) return 'ok';
  if (sum.psuUp === 0) return 'critical';
  if (sum.psuUp < sum.psuTotal) return 'warning';
  return 'ok';
}
// The raw level of one temperature (no history): for the colour on the card.
function tempTone(t, L) { return t === null || t === undefined ? null : t >= L.tempCrit ? 'critical' : t >= L.tempWarn ? 'warning' : 'ok'; }

function debounce(level, pending, target) {
  if (target === level) return { level, pending: null };
  const p = pending && pending.level === target ? { level: target, n: pending.n + 1 } : { level: target, n: 1 };
  return p.n >= CONFIRM ? { level: target, pending: null } : { level, pending: p };
}

// Pure: one new reading moves the state on. st = { temp: {level, pending}, psu: {level, pending} }.
function step(st, reading, limits) {
  const L = Object.assign({}, DEFAULTS, limits || {});
  st = st || { temp: { level: 'ok', pending: null }, psu: { level: 'ok', pending: null } };
  const sum = summarize(reading);
  if (!sum) return st;
  const out = { temp: st.temp, psu: st.psu };
  if (sum.temp !== null) out.temp = debounce(st.temp.level, st.temp.pending, tempTarget(sum.temp, st.temp.level, L));
  if (sum.psuTotal) out.psu = debounce(st.psu.level, st.psu.pending, psuTarget(sum, st.psu.level, L));
  return out;
}

// What the pages get for one device: null when it reports nothing.
function describe(reading, st, limits) {
  const sum = summarize(reading);
  if (!sum) return null;
  const L = Object.assign({}, DEFAULTS, limits || {});
  st = st || { temp: { level: 'ok' }, psu: { level: 'ok' } };
  return {
    temp: sum.temp,
    tempName: sum.tempName,
    temps: (reading.temps || []).map((t) => ({ name: t.name, c: Math.round(t.c) })),
    tempLevel: sum.temp === null ? null : st.temp.level,
    tempTone: tempTone(sum.temp, L),
    psuTotal: sum.psuTotal || null,
    psuUp: sum.psuTotal ? sum.psuUp : null,
    psuDown: sum.psuDown,
    psuLevel: sum.psuTotal ? (L.psuAlerts === false ? 'ok' : st.psu.level) : null,
    limits: { tempWarn: L.tempWarn, tempCrit: L.tempCrit },
    at: reading.at || null
  };
}

// ---------------- live state + alerts ----------------
const live = new Map(); // device id -> { st, at }

function alertText(device, kind, h) {
  if (kind === 'temperature') {
    const lim = h.tempLevel === 'critical' ? h.limits.tempCrit : h.limits.tempWarn;
    return `${device.name} is too hot: ${h.temp} °C (${h.tempName || 'board'}), over the ${lim} °C limit`;
  }
  if (h.psuUp === 0) return `${device.name}: no power supply is up (0 of ${h.psuTotal})`;
  return `${device.name}: ${h.psuDown.join(', ')} down (${h.psuUp} of ${h.psuTotal} up)`;
}

// Called by the monitor after each metrics poll. Acts once per new reading.
function evaluate(device, reading, alertsMod) {
  if (!device || !reading || !reading.at) return null;
  const cur = live.get(device.id) || { st: null, at: null };
  if (cur.at === reading.at) return cur.st;
  const L = settings();
  const st = step(cur.st, reading, L);
  live.set(device.id, { st, at: reading.at });
  const h = describe(reading, st, L);
  const alerts = alertsMod || require('./alerts');
  if (h && h.tempLevel) {
    if (h.tempLevel === 'ok') alerts.clearCondition(device.id, 'temperature', 'Temperature back to normal');
    else alerts.setCondition(device, 'temperature', h.tempLevel, alertText(device, 'temperature', h));
  }
  if (h && h.psuLevel) {
    if (h.psuLevel === 'ok') alerts.clearCondition(device.id, 'psu', 'Power supplies back up');
    else alerts.setCondition(device, 'psu', h.psuLevel, alertText(device, 'psu', h));
  }
  return st;
}

function view(deviceId, reading) {
  if (!reading) return null;
  const cur = live.get(deviceId);
  return describe(reading, cur ? cur.st : null, settings());
}

function forget(deviceId) { live.delete(deviceId); }

module.exports = {
  DEFAULTS, HYST, CONFIRM, READ_EVERY_MS, NONE_RETRY_MS,
  settings, setSettings, resetCache,
  parseMikrotikHealth, parseSnmpHealth, fromAirosTemp, summarize, step, describe, tempTone,
  evaluate, view, forget
};
