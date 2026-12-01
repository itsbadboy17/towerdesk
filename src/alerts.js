// Alerts raised by the live monitor: device offline (critical) and sustained high latency
// (warning). Alerts close automatically when the condition clears. Stored in data/alerts.json.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { dataDir, writeJson } = require('./paths');

const FILE = path.join(dataDir(), 'alerts.json');
const KEEP_RESOLVED = 200;
const LATENCY_WARN_MS = Number(process.env.TOWERDESK_LATENCY_WARN_MS) || 200;
const OFFLINE_CONFIRM = 3; // failed checks in a row (30 s at the default interval)

let alerts = null;

function load() {
  if (alerts) return alerts;
  try {
    alerts = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch (e) {
    alerts = [];
  }
  return alerts;
}

function save() {
  const list = load();
  // Keep every open alert plus the most recent resolved ones.
  const open = list.filter((a) => !a.resolvedAt);
  const resolved = list.filter((a) => a.resolvedAt).slice(0, KEEP_RESOLVED);
  alerts = open.concat(resolved).sort((a, b) => (a.openedAt < b.openedAt ? 1 : -1));
  writeJson(FILE, alerts);
}

function findOpen(deviceId, kind) {
  return load().find((a) => a.deviceId === deviceId && a.kind === kind && !a.resolvedAt);
}

function open(device, kind, severity, message) {
  if (findOpen(device.id, kind)) return null;
  // Planned work on this device or its site: no alert, no message.
  try { if (require('./maintenance').isMuted(device)) return null; } catch (e) { /* maintenance is optional */ }
  const a = {
    id: 'alr-' + crypto.randomBytes(5).toString('hex'),
    deviceId: device.id,
    deviceName: device.name,
    ip: device.ip,
    kind,
    severity,
    message,
    openedAt: new Date().toISOString(),
    resolvedAt: null,
    acknowledgedAt: null
  };
  load().unshift(a);
  save();
  try { require('./notify').alertOpened(a); } catch (e) { /* messages never block monitoring */ }
  return a;
}

function resolve(deviceId, kind, note) {
  const a = findOpen(deviceId, kind);
  if (!a) return null;
  if (kind === 'offline') {
    // An offline alert that clears is dropped, not kept as history: a closed VPN or a brief drop
    // would otherwise fill the history with "down" entries that say nothing about the network.
    alerts = load().filter((x) => x !== a);
    save();
    try { require('./notify').alertResolved(a); } catch (e) { /* see above */ }
    return a;
  }
  a.resolvedAt = new Date().toISOString();
  if (note) a.resolution = note;
  save();
  return a;
}

// The whole tower network is unreachable (e.g. the VPN is closed): a per-device "offline" alert
// would be wrong, so close any that are open.
function networkUnreachable(deviceId) {
  resolve(deviceId, 'offline', 'Tower network unreachable — status unknown');
  resolve(deviceId, 'latency');
}

// Called by the monitor after each check of a device. An offline alert needs OFFLINE_CONFIRM
// failed checks in a row, so one dropped ping (or the moment a VPN reconnects) raises nothing.
function evaluate(device, { online, downStreak, recentLatencies }) {
  if (online === false) {
    if (downStreak === undefined || downStreak >= OFFLINE_CONFIRM) {
      open(device, 'offline', 'critical', `${device.name} (${device.ip}) is not responding`);
    }
    resolve(device.id, 'latency'); // latency is meaningless while down
    return;
  }
  if (online === true) {
    resolve(device.id, 'offline', 'Device responded again');
    const vals = (recentLatencies || []).filter((v) => v !== null);
    if (vals.length >= 3) {
      const avg = vals.reduce((x, y) => x + y, 0) / vals.length;
      if (avg >= LATENCY_WARN_MS) open(device, 'latency', 'warning', `${device.name} latency is high (${Math.round(avg)} ms average)`);
      else if (avg < LATENCY_WARN_MS * 0.75) resolve(device.id, 'latency', 'Latency back to normal');
    }
  }
}

// A condition another module judges (power supplies, temperature: src/health.js). Opens the alert,
// or changes its severity when it got worse or better; the message is only rewritten with a change
// of severity, so a temperature moving by a degree does not rewrite the file every minute.
function setCondition(device, kind, severity, message) {
  const a = findOpen(device.id, kind);
  if (!a) return open(device, kind, severity, message);
  if (a.severity === severity) return a;
  const worse = severity === 'critical';
  a.severity = severity;
  a.message = message;
  if (worse) a.acknowledgedAt = null; // it got worse: worth a fresh look
  save();
  if (worse) { try { require('./notify').alertOpened(a); } catch (e) { /* messages never block monitoring */ } }
  return a;
}
function clearCondition(deviceId, kind, note) { return resolve(deviceId, kind, note); }

// Device removed from TowerDesk: close its alerts.
function forgetDevice(deviceId) {
  let changed = false;
  for (const a of load()) {
    if (a.deviceId === deviceId && !a.resolvedAt) {
      a.resolvedAt = new Date().toISOString();
      a.resolution = 'Device removed';
      changed = true;
    }
  }
  if (changed) { alerts = load().filter((a) => !(a.deviceId === deviceId && a.kind === 'offline' && a.resolvedAt)); save(); }
}

function acknowledge(id) {
  const a = load().find((x) => x.id === id);
  if (!a) return null;
  if (!a.acknowledgedAt) {
    a.acknowledgedAt = new Date().toISOString();
    save();
  }
  return a;
}

// Old offline entries saved before this rule are hidden too.
function visible() { return load().filter((a) => !(a.kind === 'offline' && a.resolvedAt)); }

// Every alert kept, open and closed (the daily summary counts yesterday's outages from them).
function all() { return load().slice(); }

function list() {
  return visible().slice(0, 100);
}

function summary() {
  const openList = load().filter((a) => !a.resolvedAt);
  const dayAgo = Date.now() - 24 * 3600 * 1000;
  return {
    active: openList.length,
    unacknowledged: openList.filter((a) => !a.acknowledgedAt).length,
    critical: openList.filter((a) => a.severity === 'critical').length,
    warning: openList.filter((a) => a.severity === 'warning').length,
    resolved24h: visible().filter((a) => a.resolvedAt && new Date(a.resolvedAt).getTime() > dayAgo).length,
    latest: openList[0] ? { id: openList[0].id, severity: openList[0].severity, message: openList[0].message, openedAt: openList[0].openedAt } : null
  };
}

module.exports = { all, evaluate, networkUnreachable, setCondition, clearCondition, OFFLINE_CONFIRM, forgetDevice, acknowledge, list, summary, LATENCY_WARN_MS };
