// Daily summary (text, once a day at the set hour, Telegram) and daily backup (one a day, 14 kept, nothing else touched).
process.env.TOWERDESK_DATA_DIR = require('path').join(require('os').tmpdir(), 'towerdesk-test-daily-' + process.pid);
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const M = require('../public/messages-model.js');
const D = require('../src/dailysummary');
const B = require('../src/autobackup');

let fails = 0;
async function check(name, fn) { try { await fn(); console.log('pass  ' + name); } catch (e) { fails++; console.log('FAIL  ' + name + '\n      ' + e.message); } }
const day = new Date(2026, 10, 30).getTime(), H = 3600000, iso = (t) => new Date(t).toISOString();

(async () => {
  await check('summary: an outage from the day before counts from midnight; repeats add up; worst first', () => {
    const t = M.dailySummary({ dayStart: day, now: day + 30 * H, up: 9, total: 11, alerts: [
      { deviceId: 'm', deviceName: 'Master', kind: 'offline', openedAt: iso(day - H), resolvedAt: iso(day + H / 2) },
      { deviceId: 'm', deviceName: 'Master', kind: 'offline', openedAt: iso(day + 10 * H), resolvedAt: iso(day + 10 * H + 10 * 60000) },
      { deviceId: 's', deviceName: 'Sector2', kind: 'offline', openedAt: iso(day + 20 * H), resolvedAt: null },
      { deviceId: 'x', deviceName: 'Old', kind: 'offline', openedAt: iso(day - 5 * H), resolvedAt: iso(day - 4 * H) },
      { deviceId: 's', deviceName: 'Sector2', kind: 'latency', openedAt: iso(day + H), resolvedAt: iso(day + 2 * H) }] });
    const lines = t.split('\n');
    assert.strictEqual(lines[0], 'TowerDesk, yesterday (Mon 30 Nov)');
    assert.ok(/^Outages: 2 devices went offline, 4 h 40 min in total\.$/.test(lines[1]), lines[1]);
    assert.strictEqual(lines[2], '• Sector2: 1 time, 4 h'); // still down at midnight: counted to the end of the day
    assert.strictEqual(lines[3], '• Master: 2 times, 40 min');
    assert.ok(!/Old/.test(t), 'an outage that ended the day before is not counted');
    assert.ok(t.includes('Other warnings: slow answers: 1.'));
    assert.ok(t.includes('Now: 9 of 11 devices online.'));
  });
  await check('summary: a quiet day says so; speed shows lowest–highest and the hour of the lowest', () => {
    const run = (h, g) => ({ at: iso(day + h * H), paths: [{ key: 'ggc', name: 'GGC' }, { key: 'fna', name: 'FNA' }], results: [{ key: 'ggc', ok: true, mbps: g }, { key: 'fna', ok: false }] });
    const t = M.dailySummary({ dayStart: day, alerts: [], runs: [run(9, 47), run(14, 28.4), { at: iso(day + 15 * H), failed: true }] });
    assert.ok(t.includes('No outages.'));
    assert.ok(t.includes('Speed (2 checks):'));
    assert.ok(t.includes('• GGC 28–47 Mb/s, lowest at 14:00'));
    assert.ok(!t.includes('FNA'), 'a path that never downloaded is left out');
  });

  // ---- once a day, at the set hour ----
  let sent = [], tg = { enabled: true, events: { daily: true } };
  let clock = new Date(2026, 11, 1, 7, 30).getTime();
  D._use({ now: () => clock, alerts: () => [], runs: () => [], snapshot: () => ({ devices: [{ online: true }, { online: false }] }), config: () => ({ telegram: tg, daily: { hour: 8 } }), send: async (t) => { sent.push(t); return { ok: true }; } });
  await check('summary: nothing before 08:00, sent once after, kept for the Overview', async () => {
    assert.strictEqual(await D.run(false), null);
    clock = new Date(2026, 11, 1, 8, 1).getTime();
    const e = await D.run(false);
    assert.ok(e && e.day === '2026-11-30' && e.telegram.ok);
    assert.strictEqual(sent.length, 1); assert.ok(sent[0].includes('Now: 1 of 2 devices online.'));
    assert.strictEqual(await D.run(false), null, 'not twice on the same morning');
    assert.strictEqual(D.latest().day, '2026-11-30');
  });
  await check('summary: Telegram off still makes it (for WhatsApp); "send now" works at any hour', async () => {
    tg = { enabled: false, events: { daily: true } };
    clock = new Date(2026, 11, 2, 3, 0).getTime();
    const e = await D.run(true);
    assert.ok(e && e.day === '2026-12-01' && e.telegram === null);
    assert.strictEqual(sent.length, 1);
  });

  // ---- daily backup ----
  const folder = path.join(process.env.TOWERDESK_DATA_DIR, 'usb');
  let now = new Date(2026, 11, 1, 9).getTime();
  B._use({ now: () => now, version: () => '0.1.7' });
  fs.mkdirSync(process.env.TOWERDESK_DATA_DIR, { recursive: true });
  fs.writeFileSync(path.join(process.env.TOWERDESK_DATA_DIR, 'devices.json'), '[]');
  await check('backup: a folder that is not a full path is refused', () => {
    assert.ok(B.setSettings({ folder: 'backups' }).error);
  });
  await check('backup: one file a day in the chosen folder, a real backup inside', () => {
    assert.ok(B.setSettings({ folder }).ok);
    const r = B.runIfDue();
    assert.ok(r.ok && fs.existsSync(path.join(folder, 'towerdesk-backup-2026-12-01.json')));
    const j = JSON.parse(fs.readFileSync(r.file, 'utf8'));
    assert.strictEqual(j.kind, 'backup'); assert.ok('devices.json' in j.files);
    assert.strictEqual(B.runIfDue(), null, 'not twice the same day');
  });
  await check('backup: keeps the newest 14 and never touches other files in the folder', () => {
    for (let i = 1; i <= 20; i++) fs.writeFileSync(path.join(folder, 'towerdesk-backup-2026-10-' + String(i).padStart(2, '0') + '.json'), '{}');
    fs.writeFileSync(path.join(folder, 'my-photo.json'), '{}');
    now = new Date(2026, 11, 2, 9).getTime();
    B.runIfDue();
    const ours = fs.readdirSync(folder).filter((n) => /^towerdesk-backup-/.test(n)).sort();
    assert.strictEqual(ours.length, 14);
    assert.strictEqual(ours[ours.length - 1], 'towerdesk-backup-2026-12-02.json');
    assert.ok(fs.existsSync(path.join(folder, 'my-photo.json')));
  });
  await check('backup: switched off means no backup (unless "back up now")', () => {
    B.setSettings({ on: false });
    now = new Date(2026, 11, 3, 9).getTime();
    assert.strictEqual(B.runIfDue(), null);
    assert.ok(B.runIfDue(true).ok);
  });

  fs.rmSync(process.env.TOWERDESK_DATA_DIR, { recursive: true, force: true });
  if (fails) { console.log('\n' + fails + ' daily test(s) failed'); process.exit(1); }
  console.log('Daily summary and backup tests passed.');
})();
