// SNMP on a device: is it switched on, and if not (or if the owner wants a fresh community), set it up.
//   check  - READ-ONLY. MikroTik: logs in to the API (the device's own login, then the saved logins) and reads
//            /snmp and how many communities exist. Ubiquiti airOS: reads system.cfg over SSH. Other brands: says
//            it cannot look inside.
//   plan   - READ-ONLY preview of the exact commands.
//   setup  - only when an admin has switched writing on (Settings > Device setup). MikroTik only: adds a read-only
//            community just for TowerDesk (a random name), switches SNMP on, checks that it answers, then switches
//            the device to SNMP with that community. The community is stored encrypted with the device and never
//            shown; with saveAsDefault it is also added to the saved communities.
const crypto = require('crypto');
const devices = require('./devices');
const credentials = require('./credentials');
const provision = require('./provision');
const mikrotik = require('./transports/mikrotik');
const airosSsh = require('./transports/airos-ssh');
const snmpT = require('./transports/snmp');

const COMMENT = 'TowerDesk';
let drivers = {
  openApi: (o) => mikrotik.Session.open(o),
  openSsh: (o) => airosSsh.open(o),
  readCfg: (sh) => airosSsh.readCfg(sh),
  snmpTest: (o) => snmpT.test(o),
  newCommunity: () => 'td' + crypto.randomBytes(6).toString('hex')
};

function deviceOf(id) { const d = devices.get(String(id || '')); if (!d) { const e = new Error('Device not found'); e.status = 404; throw e; } return d; }
function isMikrotik(d) { return d.type === 'mikrotik' || /^mikrotik/.test(String(d.method || '')); }
function isAiros(d) { return d.type === 'ubnt' || d.method === 'airos'; }

// The device's own login first (when it is an API login), then every saved login.
async function mikrotikSession(d) {
  const o = devices.connectionOptions(d);
  const api = /^mikrotik/.test(String(d.method || ''));
  const tries = [];
  if (api && (o.username || o.password)) tries.push({ username: o.username, password: o.password });
  credentials.resolved().logins.forEach((l) => tries.push({ username: l.username, password: l.password }));
  for (const t of tries) {
    try { return await drivers.openApi({ host: o.host, port: api ? o.port || undefined : undefined, username: t.username || 'admin', password: t.password || '', secure: d.method === 'mikrotik-ssl', timeout: 8000 }); } catch (e) { /* next login */ }
  }
  return null;
}

async function check(id) {
  const d = deviceOf(id);
  const writeOn = provision.settings().allowWrite;
  // Already read over SNMP: if its community answers, there is nothing to set up.
  if (d.method === 'snmp') {
    const o = devices.connectionOptions(d);
    const t = o.community ? await drivers.snmpTest({ host: o.host, community: o.community, version: o.version || '2c', timeout: 4000 }).catch(() => null) : null;
    if (t && t.ok) return { ok: true, kind: isMikrotik(d) ? 'mikrotik' : isAiros(d) ? 'airos' : 'unknown', enabled: true, communities: null, working: true, canSetUp: false, writeOn, note: 'TowerDesk already reads this device over SNMP.' };
  }
  if (isMikrotik(d)) {
    const s = await mikrotikSession(d);
    if (!s) return { ok: true, kind: 'mikrotik', enabled: null, communities: null, canSetUp: false, writeOn, note: 'TowerDesk could not log in to this MikroTik to look at its SNMP settings. Switch on IP → Services → api, or save a login that works on it, then check again.' };
    try {
      const snmp = (await s.run(['/snmp/print']))[0] || {};
      const comms = await s.run(['/snmp/community/print']).catch(() => []);
      const usable = comms.filter((c) => String(c.disabled) !== 'true' && String(c['read-access']) !== 'false');
      const enabled = String(snmp.enabled) === 'true';
      return { ok: true, kind: 'mikrotik', enabled, communities: usable.length, canSetUp: true, writeOn,
        note: enabled ? 'SNMP is on and has ' + usable.length + ' communit' + (usable.length === 1 ? 'y' : 'ies') + '.' : 'SNMP is switched off on this device.' };
    } finally { s.close(); }
  }
  if (isAiros(d)) {
    const o = devices.connectionOptions(d);
    let sh = null;
    try {
      sh = await drivers.openSsh({ host: o.host, port: Number(d.sshPort) || 22, username: o.username || 'ubnt', password: o.password });
      const cfg = await drivers.readCfg(sh);
      const enabled = String(cfg['snmp.status'] || '') === 'enabled';
      return { ok: true, kind: 'airos', enabled, communities: enabled && cfg['snmp.community'] ? 1 : 0, canSetUp: false, writeOn,
        note: enabled ? 'SNMP is on on this radio.' : 'SNMP is switched off on this radio. Switch it on in the radio\'s own page: Services → SNMP Agent, then type its community here.' };
    } catch (e) {
      return { ok: true, kind: 'airos', enabled: null, communities: null, canSetUp: false, writeOn, note: 'TowerDesk could not log in to this radio over SSH to look at its SNMP settings. Check in the radio\'s own page: Services → SNMP Agent.' };
    } finally { try { sh && sh.end(); } catch (e) { /* closed */ } }
  }
  return { ok: true, kind: 'unknown', enabled: null, communities: null, canSetUp: false, writeOn, note: 'TowerDesk cannot look inside this kind of device. Check on the device that SNMP is switched on and which community it uses.' };
}

// What setup would type on the router. The community name is a secret, so it is masked.
function commands() {
  return ['/snmp/community/add name=•••••••• read-access=yes write-access=no comment="' + COMMENT + '"', '/snmp/set enabled=yes'];
}
function plan(id) {
  const d = deviceOf(id);
  if (!isMikrotik(d)) return { ok: false, error: 'TowerDesk can set up SNMP only on MikroTik for now. On this device, switch SNMP on in its own settings, then type its community here.' };
  return { ok: true, commands: commands(), writeOn: provision.settings().allowWrite };
}

async function setup(id, body) {
  body = body || {};
  const d = deviceOf(id);
  if (!provision.settings().allowWrite) throw new Error('Writing to devices is switched off. An admin can switch it on in Settings (Device setup).');
  if (!isMikrotik(d)) throw new Error('TowerDesk can set up SNMP only on MikroTik for now.');
  const s = await mikrotikSession(d);
  if (!s) throw new Error('TowerDesk could not log in to this MikroTik. Switch on IP → Services → api, or save a login that works on it.');
  const community = drivers.newCommunity();
  try {
    await s.run(['/snmp/community/add', '=name=' + community, '=read-access=yes', '=write-access=no', '=comment=' + COMMENT]);
    await s.run(['/snmp/set', '=enabled=yes']);
  } catch (e) {
    throw new Error('Logged in, but the router refused the change (' + String((e && e.message) || 'error').replace(community, '••••').slice(0, 80) + '). The login may not be allowed to write.');
  } finally { s.close(); }
  const o = devices.connectionOptions(d);
  let verify = null;
  for (let i = 0; i < 3 && !(verify && verify.ok); i++) verify = await drivers.snmpTest({ host: o.host, community, version: '2c', timeout: 4000 });
  if (!verify.ok) return { ok: false, verified: false, switched: false, error: 'SNMP was switched on, but it does not answer TowerDesk yet. A firewall rule on the router may block it (UDP 161).' };
  devices.reconfigure(d.id, { method: 'snmp', community, port: null, lastTest: verify });
  let savedAsDefault = false;
  if (body.saveAsDefault) { credentials.addCommunity({ label: String(body.label || 'TowerDesk SNMP').slice(0, 60), community }); savedAsDefault = true; }
  return { ok: true, verified: true, switched: true, savedAsDefault };
}

module.exports = { check, plan, setup, commands, _use: (x) => { drivers = Object.assign({}, drivers, x); } };
