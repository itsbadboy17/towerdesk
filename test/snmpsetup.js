// SNMP check and setup against fake MikroTik / airOS sessions: never touches the network.
process.env.TOWERDESK_DATA_DIR = require('path').join(require('os').tmpdir(), 'towerdesk-test-snmpsetup-' + process.pid);
const assert = require('assert');
const devices = require('../src/devices');
const credentials = require('../src/credentials');
const provision = require('../src/provision');
const S = require('../src/snmpsetup');

let fails = 0;
async function check(name, fn) { try { await fn(); console.log('pass  ' + name); } catch (e) { fails++; console.log('FAIL  ' + name + '\n      ' + e.message); } }

function fakeRouter(o) {
  o = o || {};
  const st = { snmp: { enabled: o.enabled ? 'true' : 'false' }, comms: (o.comms || []).slice(), log: [], logins: [] };
  S._use({
    openApi: async (x) => {
      st.logins.push(x.username + '/' + x.password);
      if (o.password && x.password !== o.password) throw new Error('invalid user name or password');
      return {
        run: async (w) => {
          st.log.push(w.join(' '));
          if (w[0] === '/snmp/print') return [st.snmp];
          if (w[0] === '/snmp/community/print') return st.comms;
          if (w[0] === '/snmp/community/add') { if (o.readOnlyLogin) throw new Error('not enough permissions (9)'); st.comms.push({ name: w[1].slice(6), 'read-access': 'true', disabled: 'false' }); return []; }
          if (w[0] === '/snmp/set') { st.snmp.enabled = 'true'; return []; }
          return [];
        },
        close() {}
      };
    },
    snmpTest: async (x) => ({ ok: st.snmp.enabled === 'true' && st.comms.some((c) => c.name === x.community) && !o.firewall, details: { name: 'Core' } }),
    newCommunity: () => 'tdSECRET123'
  });
  return st;
}

(async () => {
  const mt = devices.add({ name: 'Core', type: 'mikrotik', ip: '10.0.0.1', method: 'mikrotik', username: 'admin', password: 'rightpw' }, { ok: true });
  const ping = devices.add({ name: 'Old MT', type: 'mikrotik', ip: '10.0.0.2', method: 'snmp', community: 'wrong' }, { ok: false });
  const other = devices.add({ name: 'Switch', type: 'cisco', ip: '10.0.0.3', method: 'snmp' }, { ok: false });

  await check('MikroTik with SNMP off: the check says so and offers setup', async () => {
    fakeRouter({ enabled: false, password: 'rightpw' });
    const r = await S.check(mt.id);
    assert.strictEqual(r.kind, 'mikrotik'); assert.strictEqual(r.enabled, false); assert.strictEqual(r.canSetUp, true); assert.ok(/switched off/.test(r.note));
  });
  await check('MikroTik with SNMP on: the check counts the usable communities but never names them', async () => {
    fakeRouter({ enabled: true, comms: [{ name: 'public', 'read-access': 'true', disabled: 'false' }, { name: 'old', disabled: 'true' }], password: 'rightpw' });
    const r = await S.check(mt.id);
    assert.strictEqual(r.enabled, true); assert.strictEqual(r.communities, 1); assert.ok(!JSON.stringify(r).includes('public'));
  });
  await check('a device reached by SNMP is checked with a saved login', async () => {
    credentials.addLogin({ label: 'Main', username: 'admin', password: 'rightpw' });
    const st = fakeRouter({ enabled: false, password: 'rightpw' });
    const r = await S.check(ping.id);
    assert.strictEqual(r.enabled, false); assert.ok(st.logins.includes('admin/rightpw'));
  });
  await check('a device already read over SNMP with a working community needs nothing set up', async () => {
    const good = devices.add({ name: 'Read MT', type: 'mikrotik', ip: '10.0.0.4', method: 'snmp', community: 'tdgood' }, { ok: true });
    const st = fakeRouter({ enabled: true, comms: [{ name: 'tdgood', 'read-access': 'true', disabled: 'false' }], password: 'nobody-knows' });
    const r = await S.check(good.id);
    assert.strictEqual(r.working, true); assert.strictEqual(r.enabled, true); assert.strictEqual(r.canSetUp, false); assert.strictEqual(st.logins.length, 0);
    assert.ok(!JSON.stringify(r).includes('tdgood'));
    devices.remove && devices.remove(good.id);
  });
  await check('no login works: the check says it could not look, no guess', async () => {
    fakeRouter({ enabled: false, password: 'other' });
    const r = await S.check(mt.id);
    assert.strictEqual(r.enabled, null); assert.strictEqual(r.canSetUp, false); assert.ok(/could not log in/.test(r.note));
  });
  await check('another brand: says it cannot look inside', async () => {
    const r = await S.check(other.id); assert.strictEqual(r.kind, 'unknown'); assert.strictEqual(r.enabled, null);
  });
  await check('the preview masks the community', () => {
    const p = S.plan(mt.id); assert.ok(p.ok); assert.ok(p.commands.some((c) => c.includes('name=••••••••'))); assert.ok(p.commands.some((c) => c.includes('enabled=yes')));
    assert.strictEqual(S.plan(other.id).ok, false);
  });
  await check('setup is refused while writing is switched off, nothing is typed', async () => {
    const st = fakeRouter({ enabled: false, password: 'rightpw' }); provision.setAllowWrite(false);
    await assert.rejects(() => S.setup(mt.id, {}), /switched off/); assert.ok(!st.log.some((l) => /add|set/.test(l)));
  });
  provision.setAllowWrite(true);
  await check('setup adds a read-only TowerDesk community, switches SNMP on, verifies, and moves the device to SNMP', async () => {
    const st = fakeRouter({ enabled: false, password: 'rightpw' });
    const r = await S.setup(mt.id, { saveAsDefault: true, label: 'Tower SNMP' });
    assert.ok(r.ok && r.verified && r.switched && r.savedAsDefault);
    assert.ok(st.log.some((l) => l.startsWith('/snmp/community/add') && l.includes('=read-access=yes') && l.includes('=write-access=no')));
    const d = devices.get(mt.id); assert.strictEqual(d.method, 'snmp');
    assert.strictEqual(devices.connectionOptions(d).community, 'tdSECRET123');
    assert.ok(credentials.list().communities.some((c) => c.label === 'Tower SNMP'));
    assert.ok(!JSON.stringify(r).includes('tdSECRET123'), 'the community is never returned');
  });
  await check('SNMP on but blocked by a firewall: the device is NOT switched', async () => {
    const d2 = devices.add({ name: 'Edge', type: 'mikrotik', ip: '10.0.0.4', method: 'mikrotik', username: 'admin', password: 'rightpw' }, { ok: true });
    fakeRouter({ enabled: false, password: 'rightpw', firewall: true });
    const r = await S.setup(d2.id, {}); assert.strictEqual(r.ok, false); assert.ok(/firewall/.test(r.error));
    assert.strictEqual(devices.get(d2.id).method, 'mikrotik');
  });
  await check('a login that may not write gets a plain error without the community in it', async () => {
    const d3 = devices.add({ name: 'RO', type: 'mikrotik', ip: '10.0.0.5', method: 'mikrotik', username: 'admin', password: 'rightpw' }, { ok: true });
    fakeRouter({ enabled: false, password: 'rightpw', readOnlyLogin: true });
    await assert.rejects(() => S.setup(d3.id, {}), (e) => /refused/.test(e.message) && !e.message.includes('tdSECRET123'));
  });

  if (fails) { console.log('\n' + fails + ' SNMP setup test(s) failed'); process.exit(1); }
  console.log('SNMP setup tests passed.');
})();
