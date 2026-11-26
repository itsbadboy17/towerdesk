// Set up a Cisco switch, against a FAKE switch that plays IOS output (boot text, the initial dialog, Username /
// Password, > and # prompts, --More-- paging, show outputs of a 24-port and an 8-port 2960, and "% Invalid input" on
// a bad line). Never touches the network except a local Telnet server on 127.0.0.1 run by this test.
process.env.TOWERDESK_DATA_DIR = require('path').join(require('os').tmpdir(), 'towerdesk-test-ciscosetup-' + process.pid);
const assert = require('assert');
const net = require('net');
const { EventEmitter } = require('events');
const M = require('../public/ciscosetup-model.js');
const C = require('../src/transports/cisco-console');
const serial = require('../src/transports/serial');
const devices = require('../src/devices');
const provision = require('../src/provision');
const CS = require('../src/ciscosetup');

let fails = 0;
async function check(name, fn) { try { await fn(); console.log('pass  ' + name); } catch (e) { fails++; console.log('FAIL  ' + name + '\n      ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n      ') : e)); } }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------- what a 2960 prints ----------------
function statusTable(ports) {
  const head = 'Port      Name               Status       Vlan       Duplex  Speed Type\r\n';
  return head + ports.map((p) => (p[0] + '          ').slice(0, 10) + (p[1] + '                   ').slice(0, 19) + (p[2] + '             ').slice(0, 13) + '1            ' + (p[2] === 'connected' ? 'a-full  a-100 ' : '  auto   auto ') + (p[0][0] === 'G' ? '10/100/1000BaseTX' : '10/100BaseTX')).join('\r\n');
}
function sw24() {
  const ports = [];
  for (let i = 1; i <= 24; i++) ports.push(['Fa0/' + i, i === 3 ? 'tower A sector' : '', i <= 4 ? 'connected' : 'notconnect']);
  ports.push(['Gi0/1', 'uplink mikrotik', 'connected'], ['Gi0/2', '', 'notconnect']);
  return {
    hostname: 'Tower1-SW',
    version: 'Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE11, RELEASE SOFTWARE (fc3)\r\nTechnical Support: http://www.cisco.com/techsupport\r\nCopyright (c) 1986-2017 by Cisco Systems, Inc.\r\n\r\nROM: Bootstrap program is C2960 boot loader\r\n\r\nTower1-SW uptime is 3 days, 4 hours, 12 minutes\r\nSystem image file is "flash:c2960-lanbasek9-mz.150-2.SE11.bin"\r\n\r\ncisco WS-C2960-24TT-L (PowerPC405) processor (revision B0) with 65536K bytes of memory.\r\nProcessor board ID FOC1234X0AB\r\n24 FastEthernet interfaces\r\n2 Gigabit Ethernet interfaces\r\n\r\nModel number                    : WS-C2960-24TT-L\r\nSystem serial number            : FOC1234X0AB\r\n\r\nSwitch Ports Model              SW Version            SW Image\r\n------ ----- -----              ----------            ----------\r\n*    1 26    WS-C2960-24TT-L    15.0(2)SE11           C2960-LANBASEK9-M\r\n\r\nConfiguration register is 0xF',
    status: statusTable(ports),
    brief: 'Interface              IP-Address      OK? Method Status                Protocol\r\nVlan1                  192.168.1.10    YES NVRAM  up                    up\r\n' + ports.map((p) => (p[0].replace('Fa', 'FastEthernet').replace('Gi', 'GigabitEthernet') + '                       ').slice(0, 23) + 'unassigned      YES unset  ' + (p[2] === 'connected' ? 'up                    up' : 'down                  down')).join('\r\n'),
    running: ['Building configuration...', '', 'Current configuration : 1764 bytes', '!', 'version 15.0', 'hostname Tower1-SW', '!', 'enable secret 5 $1$abcd$SECRETHASHxx', '!', 'username admin privilege 15 secret 5 $1$efgh$USERHASHyy', 'no aaa new-model', '!']
      .concat(ports.map((p) => '!\r\ninterface ' + p[0].replace('Fa', 'FastEthernet').replace('Gi', 'GigabitEthernet') + (p[1] ? '\r\n description ' + p[1] : '')))
      .concat(['!', 'interface Vlan1', ' ip address 192.168.1.10 255.255.255.0', '!', 'ip default-gateway 192.168.1.1', 'ip http server', '!', 'snmp-server community public RO', '!', 'line con 0', 'line vty 0 4', ' password vtyline123', ' login', 'line vty 5 15', ' login', '!', 'end']).join('\r\n'),
    snooping: 'Switch DHCP snooping is disabled\r\nDHCP snooping is configured on following VLANs:\r\nnone\r\nDHCP snooping is operational on following VLANs:\r\nnone\r\nDHCP snooping is configured on the following L3 Interfaces:\r\n\r\nInsertion of option 82 is enabled\r\n   circuit-id default format: vlan-mod-port\r\n   remote-id: 0011.2233.4455 (MAC)\r\nOption 82 on untrusted port is not allowed\r\nVerification of hwaddr field is enabled\r\nVerification of giaddr field is enabled\r\nDHCP snooping trust/rate is configured on the following Interfaces:\r\n\r\nInterface                  Trusted    Allow option    Rate limit (pps)\r\n-----------------------    -------    ------------    ----------------'
  };
}
function sw8() {
  const ports = [];
  for (let i = 1; i <= 8; i++) ports.push(['Fa0/' + i, '', i === 1 ? 'connected' : 'notconnect']);
  ports.push(['Gi0/1', '', 'connected']);
  return {
    hostname: 'Switch',
    version: 'Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 12.2(55)SE12, RELEASE SOFTWARE (fc2)\r\nSwitch uptime is 2 minutes\r\ncisco WS-C2960-8TC-L (PowerPC405) processor (revision D0) with 65536K bytes of memory.\r\nModel number                    : WS-C2960-8TC-L',
    status: statusTable(ports),
    brief: 'Interface              IP-Address      OK? Method Status                Protocol\r\nVlan1                  unassigned      YES unset  administratively down down\r\nFastEthernet0/1        unassigned      YES unset  up                    up',
    running: 'Building configuration...\r\n!\r\nhostname Switch\r\n!\r\ninterface GigabitEthernet0/1\r\n ip dhcp snooping trust\r\n!\r\ninterface Vlan1\r\n no ip address\r\n shutdown\r\n!\r\nip dhcp snooping vlan 1\r\nno ip dhcp snooping information option\r\nip dhcp snooping\r\nend',
    snooping: 'Switch DHCP snooping is enabled\r\nDHCP snooping is configured on following VLANs:\r\n1\r\nDHCP snooping is operational on following VLANs:\r\n1\r\nInsertion of option 82 is disabled\r\n\r\nInterface                  Trusted    Allow option    Rate limit (pps)\r\n-----------------------    -------    ------------    ----------------\r\nGigabitEthernet0/1         yes        yes             unlimited\r\n  Custom circuit-ids:'
  };
}

// ---------------- the fake switch ----------------
// o: { data: sw24()|sw8(), boot, dialog, login: 'none'|'local'|'line', user, pass, enable (secret or ''), reject (RegExp),
//      silent, keepPaging (ignores "terminal length 0", to test --More--) }
class FakeSwitch extends EventEmitter {
  constructor(o) {
    super();
    this.o = Object.assign({ data: sw24(), login: 'none', enable: '' }, o);
    this.d = this.o.data;
    this.inbuf = ''; this.typed = []; this.config = []; this.saved = 0; this.paging = true; this.pending = null;
    this.mode = this.o.boot ? 'boot' : 'idle';
    if (this.o.boot) this.bootUp();
  }
  out(t) { if (!this.o.silent) setTimeout(() => this.emit('data', Buffer.from(t, 'latin1')), 2); }
  prompt() { const h = this.d.hostname; return { user: h + '>', priv: h + '#', config: h + '(config)#', 'config-if': h + '(config-if)#' }[this.mode] || ''; }
  async bootUp() {
    const lines = ['Boot Sector Filesystem (bs:) installed', 'Base ethernet MAC Address: 00:11:22:33:44:55', 'Loading "flash:c2960-lanbasek9-mz.150-2.SE11.bin"...@@@@@@@@@@@@@@@@@@@@@@@@@@', 'File "flash:c2960.bin" uncompressed and installed, entry point: 0x3000', '##########################################', 'POST: CPU MIC register Tests : Begin', 'POST: CPU MIC register Tests : End, Status Passed', 'Initializing flashfs...', 'Cisco IOS Software, C2960 Software (C2960-LANBASEK9-M), Version 15.0(2)SE11', '%LINK-3-UPDOWN: Interface FastEthernet0/1, changed state to up'];
    for (const l of lines) { await sleep(40); this.out(l + '\r\n'); }
    await sleep(60);
    if (this.o.dialog) { this.mode = 'dialog'; this.out('\r\n         --- System Configuration Dialog ---\r\n\r\nWould you like to enter the initial configuration dialog? [yes/no]: '); }
    else this.pressReturn();
  }
  pressReturn() { this.mode = 'press'; this.out('\r\n\r\nPress RETURN to get started!\r\n\r\n'); }
  afterReturn() {
    if (this.o.login === 'local') { this.mode = 'login-user'; this.out('\r\nUser Access Verification\r\n\r\nUsername: '); }
    else if (this.o.login === 'line') { this.mode = 'login-pass'; this.out('\r\nUser Access Verification\r\n\r\nPassword: '); }
    else { this.mode = 'user'; this.out('\r\n' + this.prompt()); }
  }
  write(d) {
    const s = String(d);
    for (const ch of s) {
      if (this.pending && ch === ' ') { this.more(); continue; }
      if (ch === '\r' || ch === '\n') { const line = this.inbuf; this.inbuf = ''; this.line(line); continue; }
      this.inbuf += ch;
    }
    return true;
  }
  end() { this.mode = 'closed'; setTimeout(() => this.emit('close'), 1); }
  more() {
    const rest = this.pending; this.pending = null;
    const back = '\b\b\b\b\b\b\b\b\b        \b\b\b\b\b\b\b\b\b';
    if (rest.length > 20) { this.pending = rest.slice(20); this.out(back + rest.slice(0, 20).join('\r\n') + '\r\n --More-- '); }
    else this.out(back + rest.join('\r\n') + '\r\n' + this.prompt());
  }
  show(text) {
    const ls = text.split('\r\n');
    if (this.paging && ls.length > 22) { this.pending = ls.slice(22); this.out(ls.slice(0, 22).join('\r\n') + '\r\n --More-- '); }
    else this.out(text + '\r\n' + this.prompt());
  }
  line(l) {
    this.typed.push(l);
    const secretPrompt = /login-pass|enable-pass/.test(this.mode);
    if (this.mode !== 'boot' && this.mode !== 'press' && !secretPrompt) this.out(l + '\r\n');
    const m = this.mode;
    if (m === 'boot' || m === 'closed') return;
    if (m === 'idle') { if (l === '') return this.afterReturn(); return; }
    if (m === 'dialog') { if (/^no?$/i.test(l)) { this.mode = 'auto'; this.out('\r\nWould you like to terminate autoinstall? [yes]: '); } return; }
    if (m === 'auto') { this.pressReturn(); return; }
    if (m === 'press') { this.afterReturn(); return; }
    if (m === 'login-user') { this.gotUser = l; this.mode = 'login-pass'; this.out('Password: '); return; }
    if (m === 'login-pass') {
      const ok = (this.o.login === 'line' || this.gotUser === this.o.user) && l === this.o.pass;
      if (ok) { this.mode = 'user'; this.out('\r\n' + this.prompt()); }
      else if (this.o.login === 'local') { this.mode = 'login-user'; this.out('\r\n% Login invalid\r\n\r\nUsername: '); }
      else { this.out('\r\nPassword: '); }
      return;
    }
    if (m === 'enable-pass') {
      if (l === this.o.enable) { this.mode = 'priv'; this.out('\r\n' + this.prompt()); }
      else { this.mode = 'user'; this.out('% Access denied\r\n\r\n' + this.prompt()); }
      return;
    }
    if (m === 'user') {
      if (l === 'enable') { if (this.o.enable) { this.mode = 'enable-pass'; this.out('Password: '); } else { this.mode = 'priv'; this.out(this.prompt()); } }
      else this.out(this.prompt());
      return;
    }
    if (m === 'priv') {
      const shows = { 'show version': 'version', 'show interfaces status': 'status', 'show ip interface brief': 'brief', 'show running-config': 'running', 'show ip dhcp snooping': 'snooping' };
      if (l === 'terminal length 0') { if (!this.o.keepPaging) this.paging = false; return this.out(this.prompt()); }
      if (l === 'terminal width 0' || l === '') return this.out(this.prompt());
      if (shows[l]) return this.show(this.d[shows[l]]);
      if (l === 'configure terminal') { this.mode = 'config'; return this.out('Enter configuration commands, one per line.  End with CNTL/Z.\r\n' + this.prompt()); }
      if (l === 'write memory') { this.saved++; return setTimeout(() => this.out('Building configuration...\r\n[OK]\r\n' + this.prompt()), 20); }
      if (l === 'exit') return this.end();
      return this.out("        ^\r\n% Invalid input detected at '^' marker.\r\n\r\n" + this.prompt());
    }
    if (m === 'config' || m === 'config-if') {
      this.config.push(l);
      if (this.o.reject && this.o.reject.test(l)) return this.out("                 ^\r\n% Invalid input detected at '^' marker.\r\n\r\n" + this.prompt());
      if (l === 'end') { this.mode = 'priv'; return this.out(this.prompt()); }
      if (l === 'exit') { this.mode = m === 'config-if' ? 'config' : 'priv'; return this.out(this.prompt()); }
      if (/^interface (vlan 1|Fa0\/\d+|Gi0\/\d+)$/.test(l)) { this.mode = 'config-if'; return this.out(this.prompt()); }
      if (l === 'no shutdown') { this.mode = 'config-if'; this.out(this.prompt()); return setTimeout(() => this.out('\r\n%LINK-3-UPDOWN: Interface Vlan1, changed state to up\r\n'), 5); }
      return this.out(this.prompt());
    }
  }
}

const FAST = { quietMs: 60, silentMs: 300, bootMs: 20000 };
function useFake(opts, extra) {
  const made = [];
  CS._use(Object.assign({
    openSerial: async () => { const f = new FakeSwitch(opts); made.push(f); return f; },
    openTelnet: async () => { const f = new FakeSwitch(opts); made.push(f); return f; },
    openSsh: async (o) => { if (o.username !== 'admin' || o.password !== 'Sshpass#77') { const e = new Error('The switch refused that username and password.'); e.kind = 'auth'; throw e; } const f = new FakeSwitch(Object.assign({}, opts, { login: 'none' })); made.push(f); f.mode = 'user'; f.out('\r\n' + f.prompt()); return f; },
    snmpTest: async (o) => ({ ok: true, details: { name: 'Tower1-SW' } }),
    newCommunity: () => 'td0123456789ab',
    listPorts: async () => [{ port: 'COM3', name: 'USB Serial Port (COM3)' }],
    consoleOpts: FAST
  }, extra || {}));
  return made;
}
async function until(id, fn, ms) {
  const end = Date.now() + (ms || 15000);
  for (;;) { const v = CS.status(id); if (fn(v)) return v; if (Date.now() > end) throw new Error('timed out; state ' + v.state + ' need ' + v.need + ' error ' + JSON.stringify(v.error)); await sleep(30); }
}
async function connectReady(opts, body) {
  const made = useFake(opts);
  const v = CS.start(Object.assign({ via: 'serial', comPort: 'COM3', baud: 9600 }, body || {}));
  await CS._wait(v.id);
  return { id: v.id, made };
}
async function readIt(id) { CS.read(id); await CS._wait(id); return CS.status(id); }

// Everything written to console.log / console.error while fn runs (to prove no password is logged).
async function capture(fn) {
  const seen = [];
  const keep = { log: console.log, error: console.error, warn: console.warn };
  ['log', 'error', 'warn'].forEach((k) => { console[k] = (...a) => seen.push(a.join(' ')); });
  try { await fn(); } finally { Object.assign(console, keep); }
  return seen.join('\n');
}

(async () => {
  // ---------------- state detection ----------------
  await check('detectState: each thing a switch prints', () => {
    const d = (t) => C.detectState(t).state;
    assert.strictEqual(d(''), 'silent');
    assert.strictEqual(d('Base ethernet MAC Address: 00:11:22\nLoading "flash:c2960.bin"...@@@@@@@@'), 'booting');
    assert.strictEqual(d('#####################################'), 'booting');
    assert.strictEqual(d('POST: CPU MIC register Tests : Begin\n'), 'booting');
    assert.strictEqual(d('Would you like to enter the initial configuration dialog? [yes/no]: '), 'dialog');
    assert.strictEqual(d('Would you like to terminate autoinstall? [yes]: '), 'autoinstall');
    assert.strictEqual(d('\n\nPress RETURN to get started!\n\n'), 'press-return');
    assert.strictEqual(d('User Access Verification\n\nUsername: '), 'username');
    assert.strictEqual(d('Password: '), 'password');
    assert.strictEqual(d('\nTower1-SW>'), 'user');
    assert.strictEqual(d('\nTower1-SW#'), 'privileged');
    assert.strictEqual(d('Tower1-SW(config-if)#'), 'config');
    assert.strictEqual(d('\nswitch: '), 'loader');
    assert.strictEqual(d('line 1\nline 2\n --More-- '), 'more');
    const r = C.detectState('\n% Login invalid\n\nUsername: ');
    assert.strictEqual(r.state, 'username'); assert.strictEqual(r.refused, true);
    assert.strictEqual(C.detectState('\nTower1-SW#').host, 'Tower1-SW');
  });

  // ---------------- parsers ----------------
  await check('parsers: 24-port 2960', () => {
    const d = sw24();
    const v = M.parseVersion(d.version);
    assert.strictEqual(v.model, 'WS-C2960-24TT-L'); assert.strictEqual(v.ios, '15.0(2)SE11'); assert.strictEqual(v.hostname, 'Tower1-SW');
    const ports = M.parseInterfacesStatus(d.status);
    assert.strictEqual(ports.length, 26);
    assert.deepStrictEqual(ports[2], { name: 'Fa0/3', desc: 'tower A sector', status: 'connected', vlan: '1', duplex: 'a-full', speed: 'a-100', type: '10/100BaseTX' });
    assert.strictEqual(ports[24].desc, 'uplink mikrotik');
    assert.strictEqual(ports[25].status, 'notconnect');
    const s = M.summary(d);
    assert.strictEqual(s.hostname, 'Tower1-SW');
    assert.deepStrictEqual(s.vlan1, { ip: '192.168.1.10', mask: '255.255.255.0', dhcp: false, up: true });
    assert.strictEqual(s.gateway, '192.168.1.1');
    assert.deepStrictEqual(s.snooping, { supported: true, on: false, vlans: '', option82: true, trusted: [] });
    assert.strictEqual(s.snmpCommunities, 1);
    const txt = JSON.stringify(s);
    ['public', 'vtyline123', 'SECRETHASH', 'USERHASH'].forEach((x) => assert.ok(txt.indexOf(x) < 0, 'summary leaks ' + x));
  });
  await check('parsers: 8-port 2960 with snooping on', () => {
    const s = M.summary(sw8());
    assert.strictEqual(s.model, 'WS-C2960-8TC-L'); assert.strictEqual(s.ios, '12.2(55)SE12');
    assert.deepStrictEqual(s.ports.map((p) => p.name), ['Fa0/1', 'Fa0/2', 'Fa0/3', 'Fa0/4', 'Fa0/5', 'Fa0/6', 'Fa0/7', 'Fa0/8', 'Gi0/1']);
    assert.strictEqual(s.vlan1.ip, ''); assert.strictEqual(s.vlan1.up, false);
    assert.deepStrictEqual(s.snooping, { supported: true, on: true, vlans: '1', option82: false, trusted: ['Gi0/1'] });
    assert.deepStrictEqual(M.parseRunning(sw8().running).trusted, ['Gi0/1']);
    assert.deepStrictEqual(M.parseIpBrief(sw8().brief)[0], { iface: 'Vlan1', ip: 'unassigned', method: 'unset', status: 'administratively down', protocol: 'down' });
    assert.strictEqual(M.shortName('TenGigabitEthernet1/1/1'), 'Te1/1/1');
    assert.strictEqual(M.parseSnooping("        ^\n% Invalid input detected at '^' marker.").supported, false);
  });

  // ---------------- validation ----------------
  const P24 = M.parseInterfacesStatus(sw24().status);
  await check('validate: good values, mask forms, quick picks', () => {
    const last4 = M.lastPorts(P24, 4);
    assert.deepStrictEqual(last4, ['Fa0/23', 'Fa0/24', 'Gi0/1', 'Gi0/2']);
    assert.deepStrictEqual(M.lastPorts(P24, 2), ['Gi0/1', 'Gi0/2']);
    const v = M.validate({ upstream: ['Gi0/2', 'Fa0/23', 'Gi0/1', 'Fa0/24'], ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' }, P24);
    assert.ok(v.ok, JSON.stringify(v.errors));
    assert.deepStrictEqual(v.clean.upstream, last4); // put back in the switch's own order
    assert.strictEqual(M.validate({ upstream: ['Gi0/1'], ip: '10.0.0.5', mask: '/16', gateway: '10.0.200.1' }, P24).clean.mask, '255.255.0.0');
    assert.strictEqual(M.validate({ upstream: ['Gi0/1'], ip: '10.0.0.5', mask: '24', gateway: '10.0.0.1' }, P24).clean.prefix, 24);
  });
  await check('validate: refuses bad values before any command is built', () => {
    const base = { upstream: ['Gi0/1'], ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' };
    const bad = (patch, field) => { const v = M.validate(Object.assign({}, base, patch), P24); assert.ok(!v.ok && v.errors[field], field + ' ' + JSON.stringify(patch)); assert.strictEqual(v.clean, null); };
    bad({ ip: '192.168.1.300' }, 'ip');
    bad({ ip: '192.168.1.10; reload' }, 'ip');
    bad({ ip: '192.168.1.0' }, 'ip');
    bad({ ip: '192.168.1.255' }, 'ip');
    bad({ mask: '255.255.0.255' }, 'mask');
    bad({ mask: '32' }, 'mask');
    bad({ gateway: '10.0.0.1' }, 'gateway');
    bad({ gateway: '192.168.1.10' }, 'gateway');
    bad({ upstream: [] }, 'upstream');
    bad({ upstream: ['Gi0/9'] }, 'upstream');
    bad({ upstream: ['Gi0/1\r\nreload'] }, 'upstream');
    bad({ upstream: P24.map((p) => p.name) }, 'upstream');
    const net = M.validate(Object.assign({}, base, { ip: '192.168.1.20' }), P24, { connectedTo: '192.168.1.10' });
    assert.ok(net.errors.ip && /console cable/.test(net.errors.ip));
    assert.ok(M.validate(base, P24, { connectedTo: '192.168.1.10' }).ok);
  });
  await check('commands: the exact list for "last 4 upstream" on a 24-port switch', () => {
    const v = M.validate({ upstream: M.lastPorts(P24, 4), ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1', snmp: true }, P24);
    const list = M.commands(v.clean, 'td0123456789ab');
    assert.deepStrictEqual(M.preview(list), [
      'interface Fa0/23', ' ip dhcp snooping trust', ' exit',
      'interface Fa0/24', ' ip dhcp snooping trust', ' exit',
      'interface Gi0/1', ' ip dhcp snooping trust', ' exit',
      'interface Gi0/2', ' ip dhcp snooping trust', ' exit',
      'no ip dhcp snooping information option',
      'ip dhcp snooping vlan 1',
      'ip dhcp snooping',
      'snmp-server community •••••••• RO',
      'ip default-gateway 192.168.1.1',
      'interface vlan 1', ' ip address 192.168.1.10 255.255.255.0', ' no shutdown', ' exit'
    ]);
    assert.strictEqual(list[15].cmd, 'snmp-server community td0123456789ab RO');
    assert.ok(M.previewPlan(v.clean).join('\n').indexOf('td0') < 0);
    assert.throws(() => M.commands(v.clean, 'public RW'), /community/);
    const noSnmp = M.commands(Object.assign({}, v.clean, { snmp: false }), '');
    assert.ok(!noSnmp.some((l) => /snmp-server/.test(l.cmd)));
  });

  // ---------------- serial helpers (no port opened) ----------------
  await check('serial: COM list from PowerShell JSON, checked script values', () => {
    assert.deepStrictEqual(serial.parseList('{"names":["COM1","COM10","COM3"],"pnp":["USB Serial Port (COM3)","Prolific USB-to-Serial Comm Port (COM10)","Communications Port (COM1)"]}'),
      [{ port: 'COM1', name: 'Communications Port (COM1)' }, { port: 'COM3', name: 'USB Serial Port (COM3)' }, { port: 'COM10', name: 'Prolific USB-to-Serial Comm Port (COM10)' }]);
    assert.deepStrictEqual(serial.parseList('{"names":"COM4","pnp":[]}'), [{ port: 'COM4', name: 'COM4' }]);
    assert.deepStrictEqual(serial.parseList('not json'), []);
    assert.throws(() => serial.relayScript("COM3'; Remove-Item x", 9600));
    assert.throws(() => serial.relayScript('COM3', 9601));
    assert.ok(/'COM3', 115200,/.test(serial.relayScript('COM3', 115200)));
  });
  await check('serial: open() relays bytes both ways through the child and ends it when stdin closes', async () => {
    const { PassThrough } = require('stream');
    let gotScript = '';
    serial._use((args) => {
      gotScript = Buffer.from(args[args.length - 1], 'base64').toString('utf16le');
      const child = new EventEmitter();
      child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough();
      child.stdin.on('data', (d) => child.stdout.write(Buffer.from('echo:' + d)));
      child.stdin.on('finish', () => setTimeout(() => child.emit('close', 0), 5));
      child.kill = () => child.emit('close', 1);
      setTimeout(() => child.stderr.write('READY\r\n'), 5);
      return child;
    });
    const s = await serial.open({ port: 'com3', baud: 9600 });
    assert.ok(/'COM3', 9600,/.test(gotScript));
    let got = '';
    s.on('data', (d) => { got += d; });
    const closed = new Promise((r) => s.on('close', r));
    s.write('show version\r');
    await sleep(20);
    s.end();
    await closed;
    assert.strictEqual(got, 'echo:show version\r');
    serial._use((args) => { const child = new EventEmitter(); child.stdin = new PassThrough(); child.stdout = new PassThrough(); child.stderr = new PassThrough(); setTimeout(() => { child.stderr.write("ERR Access to the port 'COM3' is denied.\r\n"); child.emit('close', 2); }, 5); return child; });
    await assert.rejects(serial.open({ port: 'COM3', baud: 9600 }), /in use by another program/);
  });

  // ---------------- sessions with the fake switch ----------------
  await check('console cable: a fresh switch booting, the dialog answered "no", then ready without a login', async () => {
    const { id, made } = await connectReady({ boot: true, dialog: true });
    const v = CS.status(id);
    assert.strictEqual(v.ready, true, JSON.stringify(v));
    const seen = v.steps.map((x) => x.state);
    ['booting', 'dialog', 'autoinstall', 'press-return', 'user', 'ready'].forEach((st) => assert.ok(seen.indexOf(st) >= 0, 'missing ' + st + ' in ' + seen));
    assert.deepStrictEqual(made[0].typed.filter((l) => /^(no|yes|enable|terminal length 0)$/.test(l)), ['no', 'yes', 'enable', 'terminal length 0']);
    CS.close(id);
  });

  await check('login: asks for username/password, a refused one asks again, then the enable password', async () => {
    const opts = { login: 'local', user: 'admin', pass: 'Corr3ct-pass', enable: 'En4ble!secret' };
    let id;
    const logged = await capture(async () => {
      ({ id } = await connectReady(opts));
      let v = CS.status(id);
      assert.deepStrictEqual(v.need, ['username', 'password']); assert.strictEqual(v.state, 'username'); assert.strictEqual(v.refused, false);
      CS.login(id, { username: 'admin', password: 'Wr0ng-pass' }); await CS._wait(id);
      v = CS.status(id);
      assert.deepStrictEqual(v.need, ['username', 'password']); assert.strictEqual(v.refused, true);
      CS.login(id, { username: 'admin', password: 'Corr3ct-pass' }); await CS._wait(id);
      v = CS.status(id);
      assert.deepStrictEqual(v.need, ['enablePassword']); assert.strictEqual(v.state, 'enable');
      CS.login(id, { enablePassword: 'nope' }); await CS._wait(id);
      v = CS.status(id);
      assert.deepStrictEqual(v.need, ['enablePassword']); assert.strictEqual(v.refused, true);
      CS.login(id, { enablePassword: 'En4ble!secret' }); await CS._wait(id);
      v = CS.status(id);
      assert.strictEqual(v.ready, true, JSON.stringify(v));
      await readIt(id);
      const all = JSON.stringify(CS.status(id)) + JSON.stringify(CS.plan(id, { upstream: ['Gi0/1'], ip: '192.168.1.10', mask: '24', gateway: '192.168.1.1' }));
      ['Corr3ct-pass', 'Wr0ng-pass', 'En4ble!secret', 'vtyline123', 'SECRETHASH', 'public'].forEach((x) => assert.ok(all.indexOf(x) < 0, 'leaks ' + x));
    });
    ['Corr3ct-pass', 'Wr0ng-pass', 'En4ble!secret'].forEach((x) => assert.ok(logged.indexOf(x) < 0, 'logged ' + x));
    CS.close(id);
  });

  await check('line password only (no username), and a password in an error is masked', async () => {
    const { id } = await connectReady({ login: 'line', pass: 'linepw42' });
    assert.deepStrictEqual(CS.status(id).need, ['password']);
    CS.login(id, { password: 'linepw42' }); await CS._wait(id);
    assert.strictEqual(CS.status(id).ready, true);
    CS.close(id);
    const con = new C.CiscoConsole(new FakeSwitch({}), FAST);
    con.keep('s3cretX');
    assert.strictEqual(con.mask('% bad s3cretX here'), '% bad •••••••• here');
  });

  await check('SSH: asks for the login first, refused login asks again, then ready', async () => {
    useFake({});
    let v = CS.start({ via: 'ssh', host: '192.168.1.10' });
    await CS._wait(v.id);
    v = CS.status(v.id);
    assert.deepStrictEqual(v.need, ['username', 'password']);
    CS.login(v.id, { username: 'admin', password: 'bad' }); await CS._wait(v.id);
    assert.strictEqual(CS.status(v.id).refused, true);
    CS.login(v.id, { username: 'admin', password: 'Sshpass#77' }); await CS._wait(v.id);
    v = CS.status(v.id);
    assert.strictEqual(v.ready, true, JSON.stringify(v));
    assert.ok(JSON.stringify(v).indexOf('Sshpass#77') < 0);
    CS.close(v.id);
  });

  await check('no answer: a silent cable says so', async () => {
    const { id } = await connectReady({ silent: true });
    const v = CS.status(id);
    assert.strictEqual(v.state, 'failed'); assert.strictEqual(v.error.kind, 'silent');
    CS.close(id);
  });

  await check('--More-- paging is followed when the switch keeps paging', async () => {
    const { id } = await connectReady({ keepPaging: true });
    const v = await readIt(id);
    assert.strictEqual(v.job.ok, true, JSON.stringify(v.job));
    assert.strictEqual(v.summary.ports.length, 26);
    assert.strictEqual(v.summary.gateway, '192.168.1.1');
    CS.close(id);
  });

  await check('read: the 8-port switch summary', async () => {
    const { id } = await connectReady({ data: sw8() });
    const v = await readIt(id);
    assert.strictEqual(v.summary.model, 'WS-C2960-8TC-L');
    assert.strictEqual(v.summary.ports.length, 9);
    assert.deepStrictEqual(v.summary.snooping.trusted, ['Gi0/1']);
    CS.close(id);
  });

  const CHOICE = { upstream: ['Fa0/23', 'Fa0/24', 'Gi0/1', 'Gi0/2'], ip: '192.168.1.10', mask: '255.255.255.0', gateway: '192.168.1.1' };
  await check('apply: refused while "allow writing" is off (reading still works)', async () => {
    provision.setAllowWrite(false);
    const { id, made } = await connectReady({});
    await readIt(id);
    assert.ok(CS.plan(id, CHOICE).ok);
    assert.throws(() => CS.apply(id, Object.assign({ save: true }, CHOICE)), /switched off/);
    assert.strictEqual(made[0].config.length, 0);
    assert.throws(() => CS.save(id), /switched off/);
    assert.strictEqual(made[0].saved, 0);
    CS.close(id);
  });

  await check('apply: every line typed in config mode, no "write memory" unless confirmed', async () => {
    provision.setAllowWrite(true);
    const { id, made } = await connectReady({});
    await readIt(id);
    CS.apply(id, CHOICE); await CS._wait(id);
    let v = CS.status(id);
    assert.strictEqual(v.job.ok, true, JSON.stringify(v.job));
    assert.strictEqual(v.job.saved, false);
    assert.strictEqual(made[0].saved, 0);
    assert.deepStrictEqual(made[0].config, M.commands(M.validate(CHOICE, M.summary(sw24()).ports).clean, '').map((l) => l.cmd).concat(['end']));
    assert.strictEqual(v.job.lines.length, 20);
    assert.ok(v.job.lines.every((l) => l.ok));
    CS.save(id); await CS._wait(id);
    v = CS.status(id);
    assert.strictEqual(v.job.saved, true); assert.strictEqual(made[0].saved, 1);
    CS.close(id);
  });

  await check('apply: stops at the first line the switch rejects and shows it', async () => {
    const { id, made } = await connectReady({ reject: /^no ip dhcp snooping information option$/ });
    await readIt(id);
    CS.apply(id, Object.assign({ save: true }, CHOICE)); await CS._wait(id);
    const v = CS.status(id);
    assert.strictEqual(v.job.ok, false);
    assert.strictEqual(v.job.failedAt, 12);
    assert.ok(/Invalid input/.test(v.job.answer), v.job.answer);
    assert.strictEqual(v.job.lines.length, 13);
    assert.strictEqual(v.job.lines[12].ok, false);
    assert.ok(made[0].config.indexOf('ip dhcp snooping') < 0, 'kept typing after the rejected line');
    assert.strictEqual(made[0].config[made[0].config.length - 1], 'end');
    assert.strictEqual(made[0].saved, 0);
    CS.close(id);
  });

  await check('apply with SNMP + save: community never shown, switch added to monitoring', async () => {
    const { id, made } = await connectReady({});
    await readIt(id);
    const p = CS.plan(id, Object.assign({ snmp: true }, CHOICE));
    assert.ok(p.commands.indexOf('snmp-server community •••••••• RO') >= 0);
    CS.apply(id, Object.assign({ snmp: true, save: true }, CHOICE)); await CS._wait(id);
    const v = CS.status(id);
    assert.strictEqual(v.job.ok, true, JSON.stringify(v.job));
    assert.strictEqual(v.job.saved, true);
    assert.ok(made[0].config.indexOf('snmp-server community td0123456789ab RO') >= 0);
    assert.ok(JSON.stringify(v).indexOf('td0123456789ab') < 0, 'community shown');
    assert.strictEqual(v.job.monitor.done, 'added'); assert.strictEqual(v.job.monitor.verified, true);
    const d = devices.list().find((x) => x.ip === '192.168.1.10');
    assert.ok(d && d.method === 'snmp' && d.type === 'cisco' && d.name === 'Tower1-SW' && d.hasCommunity);
    assert.ok(JSON.stringify(devices.list()).indexOf('td0123456789ab') < 0);
    assert.strictEqual(devices.connectionOptions(devices.get(d.id)).community, 'td0123456789ab');
    CS.close(id);
  });

  await check('network: changing the address the switch is reached at is refused; values checked server-side', async () => {
    useFake({});
    let v = CS.start({ via: 'telnet', host: '192.168.1.10' });
    await CS._wait(v.id);
    await readIt(v.id);
    const p = CS.plan(v.id, Object.assign({}, CHOICE, { ip: '192.168.1.20' }));
    assert.strictEqual(p.ok, false); assert.ok(p.errors.ip);
    assert.throws(() => CS.apply(v.id, Object.assign({}, CHOICE, { upstream: ['Gi0/1\rreload'] })), /Check the values/);
    CS.close(v.id);
    assert.throws(() => CS.start({ via: 'telnet', host: '192.168.1.10 ; x' }), /address/);
    assert.throws(() => CS.start({ via: 'serial', comPort: 'COM3', baud: 1234 }), /speed/);
    assert.throws(() => CS.start({ via: 'serial', comPort: '\\\\.\\COM3', baud: 9600 }), /COM port/);
    assert.throws(() => CS.start({ via: 'carrier-pigeon' }), /connected/);
  });

  await check('telnet stream: a real local socket with option negotiation (like the GNS3 console)', async () => {
    const fake = new FakeSwitch({ boot: false, login: 'line', pass: 'telpw9' });
    const server = net.createServer((sock) => {
      sock.write(Buffer.from([255, 251, 1, 255, 251, 3, 255, 253, 24, 255, 253, 31])); // WILL ECHO, WILL SGA, DO TTYPE, DO NAWS
      fake.on('data', (d) => sock.write(d));
      sock.on('data', (d) => { const keep = Buffer.from(Array.from(d).filter((b, i, a) => !(b === 255 || (i > 0 && a[i - 1] === 255) || (i > 1 && a[i - 2] === 255)))); if (keep.length) fake.write(keep.toString('latin1')); });
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const stream = await C.telnetStream({ host: '127.0.0.1', port: server.address().port });
    const con = new C.CiscoConsole(stream, FAST);
    let r = await con.login({}, null);
    assert.deepStrictEqual(r.need, ['password']);
    r = await con.login({ password: 'telpw9' }, null);
    assert.strictEqual(r.state, 'ready');
    const out = await con.run('show version');
    assert.strictEqual(M.parseVersion(out).model, 'WS-C2960-24TT-L');
    con.close();
    await sleep(300);
    server.close();
  });

  await check('ports: the COM list goes through', async () => {
    useFake({});
    const r = await CS.ports();
    assert.deepStrictEqual(r.ports, [{ port: 'COM3', name: 'USB Serial Port (COM3)' }]);
    assert.ok(r.bauds.indexOf(9600) >= 0);
  });

  require('fs').rmSync(process.env.TOWERDESK_DATA_DIR, { recursive: true, force: true });
  console.log(fails ? '\n' + fails + ' FAILED' : '\nAll Cisco setup tests passed');
  process.exit(fails ? 1 : 0);
})();
