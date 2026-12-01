// Power supplies and temperature: parsing (RouterOS 6 and 7, SNMP tables), limits with hysteresis and
// "two readings in a row", alerts opened and closed, and nothing at all for devices that report nothing.
const path = require('path');
const os = require('os');
const fs = require('fs');
const tmp = path.join(os.tmpdir(), 'towerdesk-test-health-' + process.pid);
process.env.TOWERDESK_DATA_DIR = tmp;
const assert = require('assert');
const snmp = require('net-snmp');
const H = require('../src/health');
const alerts = require('../src/alerts');
const HM = require('../public/health-model.js');
const snmpT = require('../src/transports/snmp');

let fails = 0;
async function check(name, fn) { try { await fn(); console.log('pass  ' + name); } catch (e) { fails++; console.log('FAIL  ' + name + '\n      ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n      ') : e)); } }

const L = { tempWarn: 70, tempCrit: 85, psuAlerts: true };
const hot = (c) => ({ temps: [{ name: 'CPU', c }], psus: [] });
const psu = (...ups) => ({ temps: [], psus: ups.map((u, i) => ({ name: 'PSU ' + (i + 1), up: u })) });
function run(readings, limits) { let st = null; readings.forEach((r) => { st = H.step(st, r, limits || L); }); return st; }

// ---- A tiny SNMP agent standing in for a MikroTik / a Cisco switch ----
function agent(port, build) {
  const a = snmp.createAgent({ port, address: '127.0.0.1', accessControlModelType: snmp.AccessControlModelType.Simple }, () => {});
  a.getAuthorizer().addCommunity('public');
  const mib = a.getMib(), MA = snmp.MaxAccess, T = snmp.ObjectType;
  const col = (number, name, type) => ({ number, name, type, maxAccess: MA['read-only'] });
  const table = (name, oid, cols, rows) => {
    mib.registerProvider({ name, type: snmp.MibProviderType.Table, oid, maxAccess: MA['not-accessible'], tableColumns: cols, tableIndex: [{ columnName: cols[0].name }] });
    rows.forEach((r) => mib.addTableRow(name, r));
  };
  const scalar = (name, oid, type, value) => { mib.registerProvider({ name, type: snmp.MibProviderType.Scalar, oid, scalarType: type, maxAccess: MA['read-only'] }); mib.setScalarValue(name, value); };
  build({ table, scalar, col, T });
  return a;
}

(async () => {
  // ---------- parsing ----------
  await check('RouterOS 7 health rows: temperatures and PSU states', () => {
    const r = H.parseMikrotikHealth([
      { '.id': '*1', name: 'cpu-temperature', value: '54', type: 'C' },
      { '.id': '*2', name: 'board-temperature1', value: '41', type: 'C' },
      { '.id': '*3', name: 'psu1-state', value: 'ok', type: '' },
      { '.id': '*4', name: 'psu2-state', value: 'fail', type: '' },
      { '.id': '*5', name: 'psu1-voltage', value: '24.1', type: 'V' },
      { '.id': '*6', name: 'power-consumption', value: '18.2', type: 'W' },
      { '.id': '*7', name: 'fan1-speed', value: '5200', type: 'RPM' }
    ]);
    assert.deepStrictEqual(r.temps, [{ name: 'CPU', c: 54 }, { name: 'Board 1', c: 41 }]);
    assert.deepStrictEqual(r.psus, [{ name: 'PSU 1', up: true }, { name: 'PSU 2', up: false }]);
  });
  await check('RouterOS 6 health row: one row with every reading as a key', () => {
    const r = H.parseMikrotikHealth([{ voltage: '24.3', temperature: '37', 'cpu-temperature': '49', 'psu1-state': 'ok', 'psu2-state': 'ok', 'fan-mode': 'auto' }]);
    assert.deepStrictEqual(r.temps.map((t) => t.name).sort(), ['Board', 'CPU']);
    assert.strictEqual(H.summarize(r).temp, 49);
    assert.strictEqual(H.summarize(r).psuUp, 2);
  });
  await check('a CHR (RouterOS 6.49 in GNS3) reports nothing: no reading at all', () => {
    assert.strictEqual(H.parseMikrotikHealth([]), null);
    assert.strictEqual(H.parseMikrotikHealth([{}]), null);
    assert.strictEqual(H.parseMikrotikHealth(null), null);
    assert.strictEqual(H.parseMikrotikHealth([{ voltage: '12.1' }]), null, 'a voltage alone is not shown');
  });
  await check('SNMP MikroTik gauges (celsius and status units)', () => {
    const r = H.parseSnmpHealth({ mtxrGauges: {
      1: { 2: Buffer.from('cpu-temperature'), 3: 57, 4: 1 }, 2: { 2: Buffer.from('psu1-state'), 3: 1, 4: 6 },
      3: { 2: Buffer.from('psu2-state'), 3: 0, 4: 6 }, 4: { 2: Buffer.from('voltage'), 3: 241, 4: 3 } } });
    assert.deepStrictEqual(r, { temps: [{ name: 'CPU', c: 57 }], psus: [{ name: 'PSU 1', up: true }, { name: 'PSU 2', up: false }] });
  });
  await check('SNMP MikroTik scalars (RouterOS 6, tenths of a degree)', () => {
    const r = H.parseSnmpHealth({ mtxrGauges: {}, mtxrScalars: { 6: 512, 10: 380, 15: 1, 16: 0 } });
    assert.deepStrictEqual(r.temps, [{ name: 'CPU', c: 51.2 }, { name: 'Board', c: 38 }]);
    assert.deepStrictEqual(r.psus, [{ name: 'PSU 1', up: true }, { name: 'PSU 2', up: false }]);
  });
  await check('SNMP Cisco envmon: an empty PSU slot is not counted', () => {
    const r = H.parseSnmpHealth({ ciscoTemps: { 1006: { 2: Buffer.from('SW#1, Sensor#1, GREEN'), 3: 39, 6: 1 } },
      ciscoSupplies: { 1003: { 2: Buffer.from('Sw1, PS1 Normal, RPS NotExist'), 3: 1 }, 1004: { 2: Buffer.from('Sw1, RPS'), 3: 5 }, 1005: { 2: Buffer.from('Sw1, PS2'), 3: 3 } } });
    assert.deepStrictEqual(r.temps, [{ name: 'SW#1, Sensor#1, GREEN', c: 39 }]);
    assert.deepStrictEqual(r.psus.map((p) => p.up), [true, false]);
  });
  await check('SNMP ENTITY-SENSOR: celsius sensors scaled, broken ones skipped', () => {
    const r = H.parseSnmpHealth({ entity: { 10: { 1: 8, 2: 9, 3: 1, 4: 455, 5: 1 }, 11: { 1: 8, 2: 9, 3: 0, 4: 60, 5: 2 }, 12: { 1: 4, 2: 9, 3: 0, 4: 12, 5: 1 }, 13: { 1: 8, 2: 8, 3: 0, 4: 52000, 5: 1 } },
      entityNames: { 10: Buffer.from('CPU temp'), 13: 'Inlet' } });
    assert.deepStrictEqual(r.temps, [{ name: 'CPU temp', c: 45.5 }, { name: 'Inlet', c: 52 }]);
    assert.deepStrictEqual(r.psus, []);
  });
  await check('SNMP with no health tables at all: nothing', () => {
    assert.strictEqual(H.parseSnmpHealth({ mtxrGauges: {}, mtxrScalars: {}, ciscoTemps: {}, ciscoSupplies: {}, entity: {}, entityNames: {} }), null);
  });
  await check('airOS board temperature; 0 means the radio has no sensor', () => {
    assert.deepStrictEqual(H.fromAirosTemp(48), { temps: [{ name: 'Board', c: 48 }], psus: [] });
    assert.strictEqual(H.fromAirosTemp(0), null);
    assert.strictEqual(H.fromAirosTemp(undefined), null);
  });

  // ---------- limits, hysteresis, two in a row ----------
  await check('one hot reading raises nothing; two in a row raise a warning', () => {
    assert.strictEqual(run([hot(72)]).temp.level, 'ok');
    assert.strictEqual(run([hot(72), hot(73)]).temp.level, 'warning');
    assert.strictEqual(run([hot(72), hot(60), hot(72)]).temp.level, 'ok', 'not two in a row');
  });
  await check('critical at the critical limit, after two readings', () => {
    assert.strictEqual(run([hot(86), hot(90)]).temp.level, 'critical');
    assert.strictEqual(run([hot(72), hot(72), hot(88)]).temp.level, 'warning');
    assert.strictEqual(run([hot(72), hot(72), hot(88), hot(88)]).temp.level, 'critical');
  });
  await check('hysteresis: just under the limit keeps the warning; 3 °C under clears it (twice)', () => {
    const base = [hot(72), hot(72)];
    assert.strictEqual(run(base.concat([hot(68), hot(68), hot(68)])).temp.level, 'warning');
    assert.strictEqual(run(base.concat([hot(66)])).temp.level, 'warning');
    assert.strictEqual(run(base.concat([hot(66), hot(66)])).temp.level, 'ok');
    assert.strictEqual(run([hot(88), hot(88), hot(83), hot(83)]).temp.level, 'critical', 'inside the critical band');
    assert.strictEqual(run([hot(88), hot(88), hot(80), hot(80)]).temp.level, 'warning');
  });
  await check('a temperature bouncing around the limit does not flap', () => {
    const seq = [71, 69, 71, 69, 71, 69, 71, 69].map(hot);
    let st = null, changes = 0, prev = 'ok';
    seq.forEach((r) => { st = H.step(st, r, L); if (st.temp.level !== prev) { changes++; prev = st.temp.level; } });
    assert.ok(changes <= 1, 'changed ' + changes + ' times');
  });
  await check('PSU: one down is a warning, none up is critical, back up clears', () => {
    assert.strictEqual(run([psu(true, false)]).psu.level, 'ok');
    assert.strictEqual(run([psu(true, false), psu(true, false)]).psu.level, 'warning');
    assert.strictEqual(run([psu(false, false), psu(false, false)]).psu.level, 'critical');
    assert.strictEqual(run([psu(true, false), psu(true, false), psu(true, true), psu(true, true)]).psu.level, 'ok');
  });
  await check('PSU warnings can be switched off in Settings', () => {
    const off = Object.assign({}, L, { psuAlerts: false });
    assert.strictEqual(run([psu(true, false), psu(true, false)], off).psu.level, 'ok');
  });
  await check('the owner\'s own limits are used', () => {
    const low = { tempWarn: 60, tempCrit: 75, psuAlerts: true };
    assert.strictEqual(run([hot(62), hot(62)], low).temp.level, 'warning');
    assert.strictEqual(run([hot(62), hot(62)], L).temp.level, 'ok');
  });
  await check('settings: saved, checked, and reset', () => {
    assert.deepStrictEqual(H.settings(), H.DEFAULTS);
    assert.ok(H.setSettings({ tempWarn: 60, tempCrit: 62 }).error, 'critical must be 5 above warning');
    assert.ok(H.setSettings({ tempWarn: 'hot' }).error);
    assert.ok(H.setSettings({ tempWarn: 10 }).error);
    assert.ok(H.setSettings({ tempWarn: 60, tempCrit: 75 }).ok);
    H.resetCache();
    assert.strictEqual(H.settings().tempWarn, 60);
    assert.ok(H.setSettings(H.DEFAULTS).ok);
    assert.strictEqual(H.settings().tempWarn, 70);
  });

  // ---------- what the pages get ----------
  await check('nothing reported: no health, no tiles, no concerns', () => {
    assert.strictEqual(H.describe(null), null);
    assert.strictEqual(H.view('nope', null), null);
    assert.deepStrictEqual(HM.tiles(null), []);
    assert.deepStrictEqual(HM.concerns(null), []);
    const onlyTemp = H.describe(hot(50), null, L);
    assert.strictEqual(onlyTemp.psuTotal, null, 'no "0 PSUs"');
    assert.deepStrictEqual(HM.tiles(onlyTemp).map((t) => t.key), ['temperature']);
  });
  await check('device card readings: "2 of 2 up", "1 of 2 up" in warning colour, temperature colour', () => {
    const ok = HM.tiles(H.describe({ temps: [{ name: 'CPU', c: 54 }], psus: [{ name: 'PSU 1', up: true }, { name: 'PSU 2', up: true }] }, null, L));
    assert.strictEqual(ok[0].text, '2 of 2 up'); assert.strictEqual(ok[0].tone, 'ok');
    assert.strictEqual(ok[1].text, '54 °C'); assert.strictEqual(ok[1].tone, '');
    const r = { temps: [{ name: 'CPU', c: 72 }], psus: [{ name: 'PSU 1', up: true }, { name: 'PSU 2', up: false }] };
    const bad = HM.tiles(H.describe(r, null, L));
    assert.strictEqual(bad[0].text, '1 of 2 up'); assert.strictEqual(bad[0].tone, 'warn');
    assert.strictEqual(bad[1].tone, 'warn', 'over the limit is coloured at once');
    assert.ok(/<bdi dir="ltr">1<\/bdi>/.test(bad[0].html) && /<span>up<\/span>/.test(bad[0].html));
  });
  await check('main concerns only once confirmed, with the reason', () => {
    const r = { temps: [{ name: 'CPU', c: 72 }], psus: [{ name: 'PSU 1', up: true }, { name: 'PSU 2', up: false }] };
    assert.deepStrictEqual(HM.concerns(H.describe(r, H.step(null, r, L), L)), [], 'one reading: not yet');
    const c = HM.concerns(H.describe(r, run([r, r]), L));
    assert.deepStrictEqual(c.map((x) => x.text), ['PSU 2 down', '72 °C, over 70 °C limit']);
    assert.ok(c.every((x) => x.sev === 'warning'));
    const none = { temps: [], psus: [{ name: 'PSU 1', up: false }, { name: 'PSU 2', up: false }] };
    const c2 = HM.concerns(H.describe(none, run([none, none]), L));
    assert.strictEqual(c2[0].sev, 'critical'); assert.strictEqual(c2[0].text, 'No power supply is up (0 of 2)');
    Object.keys(HM.AR).forEach((k) => assert.ok(HM.AR[k], 'Arabic for ' + k));
  });

  // ---------- alerts ----------
  const dev = { id: 'dev-h1', name: 'Core router', ip: '10.0.0.1' };
  const openOf = (kind) => alerts.list().find((a) => a.deviceId === dev.id && a.kind === kind && !a.resolvedAt);
  let t = 1000;
  const feed = (r) => { t += 60000; return H.evaluate(dev, Object.assign({ at: t }, r)); };
  await check('a PSU down opens an alert after two readings, and it closes when the PSU is back', () => {
    feed(psu(true, false));
    assert.ok(!openOf('psu'), 'not after one reading');
    feed(psu(true, false));
    const a = openOf('psu');
    assert.ok(a, 'opened'); assert.strictEqual(a.severity, 'warning'); assert.ok(/PSU 2 down/.test(a.message), a.message);
    feed(psu(true, true));
    assert.ok(openOf('psu'), 'one good reading is not enough');
    feed(psu(true, true));
    assert.ok(!openOf('psu'), 'closed');
    const closed = alerts.list().find((x) => x.deviceId === dev.id && x.kind === 'psu');
    assert.ok(closed && closed.resolvedAt, 'kept in the history as resolved');
  });
  await check('the same reading twice is judged once (the monitor polls more often than health is read)', () => {
    const r = Object.assign({ at: 99 }, hot(90));
    H.evaluate(dev, r); H.evaluate(dev, r); H.evaluate(dev, r);
    assert.ok(!openOf('temperature'));
  });
  await check('too hot: warning, then critical in the same alert, then cleared', () => {
    feed(hot(74)); feed(hot(75));
    const a = openOf('temperature');
    assert.ok(a && a.severity === 'warning', 'warning');
    assert.ok(/75 °C/.test(a.message) && /70 °C limit/.test(a.message), a.message);
    feed(hot(88)); feed(hot(89));
    const b = openOf('temperature');
    assert.strictEqual(b.id, a.id, 'one alert, not two'); assert.strictEqual(b.severity, 'critical'); assert.ok(/85 °C limit/.test(b.message));
    assert.strictEqual(alerts.summary().critical, 1);
    feed(hot(50)); feed(hot(50));
    assert.ok(!openOf('temperature'));
  });
  await check('a device that reports nothing never gets a health alert', () => {
    const quiet = { id: 'dev-quiet', name: 'CHR', ip: '10.0.0.2' };
    H.evaluate(quiet, null); H.evaluate(quiet, { at: 5, temps: [], psus: [] });
    assert.ok(!alerts.list().some((a) => a.deviceId === 'dev-quiet'));
    assert.strictEqual(H.view('dev-quiet', null), null);
  });

  // ---------- the SNMP reader against a pretend agent ----------
  const MT = '1.3.6.1.4.1.14988.1.1.3';
  const mt = agent(21171, ({ table, col, T }) => {
    table('gauges', MT + '.100.1', [col(1, 'gIdx', T.Integer), col(2, 'gName', T.OctetString), col(3, 'gValue', T.Integer), col(4, 'gUnit', T.Integer)],
      [[1, 'cpu-temperature', 61, 1], [2, 'board-temperature1', 44, 1], [3, 'psu1-state', 1, 6], [4, 'psu2-state', 0, 6], [5, 'psu1-voltage', 240, 3]]);
  });
  const cs = agent(21172, ({ table, col, T }) => {
    table('ciscoTemp', '1.3.6.1.4.1.9.9.13.1.3.1', [col(1, 'tIdx', T.Integer), col(2, 'tDescr', T.OctetString), col(3, 'tValue', T.Gauge32), col(6, 'tState', T.Integer)], [[1006, 'SW#1, Sensor#1, GREEN', 38, 1]]);
    table('ciscoPsu', '1.3.6.1.4.1.9.9.13.1.5.1', [col(1, 'pIdx', T.Integer), col(2, 'pDescr', T.OctetString), col(3, 'pState', T.Integer)], [[1003, 'Sw1, PS1', 1], [1004, 'Sw1, RPS', 5]]);
  });
  const none = agent(21173, ({ scalar, T }) => { scalar('sysName', '1.3.6.1.2.1.1.5', T.OctetString, 'plain'); });
  try {
    await check('SNMP reader: a MikroTik with health gauges', async () => {
      const raw = await snmpT.readHealthTables({ host: '127.0.0.1', port: 21171, community: 'public', timeout: 2000 });
      const r = H.parseSnmpHealth(raw);
      assert.deepStrictEqual(r.temps, [{ name: 'CPU', c: 61 }, { name: 'Board 1', c: 44 }]);
      assert.deepStrictEqual(r.psus, [{ name: 'PSU 1', up: true }, { name: 'PSU 2', up: false }]);
    });
    await check('SNMP reader: a Cisco switch (envmon), only the sources asked for', async () => {
      const r = H.parseSnmpHealth(await snmpT.readHealthTables({ host: '127.0.0.1', port: 21172, community: 'public', timeout: 2000 }, ['cisco']));
      assert.deepStrictEqual(r, { temps: [{ name: 'SW#1, Sensor#1, GREEN', c: 38 }], psus: [{ name: 'Sw1, PS1', up: true }] });
    });
    await check('SNMP reader: a device without any health table gives nothing', async () => {
      assert.strictEqual(H.parseSnmpHealth(await snmpT.readHealthTables({ host: '127.0.0.1', port: 21173, community: 'public', timeout: 2000 })), null);
    });
  } finally { [mt, cs, none].forEach((a) => a.close()); }

  try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (e) { /* temp */ }
  console.log(fails ? fails + ' failed' : 'all health tests passed');
  process.exit(fails ? 1 : 0);
})();
