// Daily backup: once a day TowerDesk saves the same file as Settings > Backup (src/backup.js) into a folder, by
// default data/backups, or a USB stick the owner picks. Keeps the newest 14 and removes older ones, but only files it
// named itself (towerdesk-backup-YYYY-MM-DD.json), never anything else in that folder.
// The file holds the key to the saved passwords, like a manual backup: the folder must be private.
const fs = require('fs');
const path = require('path');
const backup = require('./backup');
const { dataDir, writeJson } = require('./paths');

const FILE = path.join(dataDir(), 'autobackup.json');
const KEEP = 14;
const NAME_RE = /^towerdesk-backup-(\d{4}-\d{2}-\d{2})\.json$/;
let drivers = { now: () => Date.now(), version: () => { try { return require('./updater').currentVersion(); } catch (e) { return ''; } } };

function defaultFolder() { return path.join(dataDir(), 'backups'); }
function load() { try { const v = JSON.parse(fs.readFileSync(FILE, 'utf8')); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function day(t) { const d = new Date(t); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }

function settings() {
  const v = load();
  return { on: v.on !== false, folder: v.folder || defaultFolder(), usingDefault: !v.folder, keep: KEEP, last: v.last || null };
}
function setSettings(input) {
  input = input || {};
  const v = load();
  if (input.on !== undefined) v.on = !!input.on;
  if (input.folder !== undefined) {
    const f = String(input.folder || '').trim();
    if (f) {
      if (!path.isAbsolute(f) || /[\0<>"|?*]/.test(f.slice(2))) return { error: 'Use a full folder path, for example E:\\TowerDesk backups.' };
      try { fs.mkdirSync(f, { recursive: true }); fs.accessSync(f, fs.constants.W_OK); } catch (e) { return { error: 'TowerDesk cannot write to that folder. Is the USB stick plugged in?' }; }
    }
    v.folder = f; // empty = back to data/backups
  }
  writeJson(FILE, v);
  return { ok: true, settings: settings() };
}

// Make today's backup if it is not there yet. Returns what happened (also kept as "last" for the Settings page).
function runIfDue(force) {
  const s = settings();
  if (!s.on && !force) return null;
  const today = day(drivers.now());
  const name = 'towerdesk-backup-' + today + '.json';
  const target = path.join(s.folder, name);
  if (!force && fs.existsSync(target)) return null;
  let last;
  try {
    writeJson(target, backup.create(drivers.version()));
    const old = fs.readdirSync(s.folder).filter((n) => NAME_RE.test(n)).sort().reverse().slice(KEEP);
    old.forEach((n) => { try { fs.unlinkSync(path.join(s.folder, n)); } catch (e) { /* keep going */ } });
    last = { at: new Date(drivers.now()).toISOString(), ok: true, file: target };
  } catch (e) {
    last = { at: new Date(drivers.now()).toISOString(), ok: false, error: 'The backup could not be saved to ' + s.folder + ' (' + String(e.code || e.message).slice(0, 40) + ').' };
  }
  const v = load(); v.last = last; writeJson(FILE, v);
  return last;
}

let timer = null;
function start(everyMs) {
  if (timer) return;
  const tick = () => { try { runIfDue(); } catch (e) { /* a backup problem never stops TowerDesk */ } };
  setTimeout(tick, 60000).unref(); // a minute after start, then every half hour
  timer = setInterval(tick, everyMs || 30 * 60000);
  timer.unref();
}

module.exports = { settings, setSettings, runIfDue, start, KEEP, _use: (d) => { drivers = Object.assign({}, drivers, d); } };
