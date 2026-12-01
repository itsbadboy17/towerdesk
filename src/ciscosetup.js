// Set up a Cisco IOS switch (page /cisco-setup). One "session" per switch being set up, kept in memory only:
//   start   open the way in (SSH, Telnet, or a console cable on a COM port) and bring the switch to its # prompt,
//           telling the page every state on the way (booting, login, enable, ready). It stops and waits when the
//           switch asks for a username / password / enable password; login() carries on with what the owner typed.
//   read    READ-ONLY: show version, show interfaces status, show ip interface brief, show running-config,
//           show ip dhcp snooping. Only a summary leaves the server (the running-config holds secrets).
//   plan    READ-ONLY: checks the owner's choices and shows the exact commands (secrets masked).
//   apply   only when an admin has switched writing on (Settings > Device setup): types the commands in config
//           mode and stops at the first line the switch rejects. "write memory" only when the owner ticked it in the
//           preview (or later with save()). With SNMP ticked: adds a read-only community (random name, never shown)
//           and adds the switch to monitoring with it, like snmpsetup.js.
// Passwords the owner types are used for that one login and never stored, logged or sent back.
const crypto = require('crypto');
const devices = require('./devices');
const provision = require('./provision');
const model = require('../public/ciscosetup-model.js');
const serial = require('./transports/serial');
const snmpT = require('./transports/snmp');
const { isValidHost, toPort } = require('./transports/common');
const { CiscoConsole, telnetStream, sshStream } = require('./transports/cisco-console');

let drivers = {
  listPorts: () => serial.listPorts(),
  openSerial: (o) => serial.open(o),
  openTelnet: (o) => telnetStream(o),
  openSsh: (o) => sshStream(o),
  snmpTest: (o) => snmpT.test(o),
  newCommunity: () => 'td' + crypto.randomBytes(6).toString('hex'),
  consoleOpts: {}
};

const sessions = new Map();
const IDLE_MS = 15 * 60000;
const WRITE_OFF = 'Writing to devices is switched off. An admin can switch it on in Settings (Device setup).';

function fail(message, status) { const e = new Error(message); e.status = status || 400; return e; }
function sessionOf(id) {
  const s = sessions.get(String(id || ''));
  if (!s) throw fail('This setup has ended. Start again from step 1.', 404);
  s.used = Date.now();
  return s;
}

// A typed login value: short, printable, no line breaks (it is typed at a prompt).
function secretOk(v) { return v === undefined || v === null || v === '' || (typeof v === 'string' && v.length <= 64 && /^[\x20-\x7e]+$/.test(v)); }
function credsOf(body) {
  body = body || {};
  ['username', 'password', 'enablePassword'].forEach((k) => { if (!secretOk(body[k])) throw fail('Logins may use letters, numbers and symbols, up to 64, with no line breaks.'); });
  return { username: body.username || '', password: body.password || '', enablePassword: body.enablePassword || '' };
}

function setState(s, st) {
  s.state = st.state;
  s.line = st.line || '';
  if (st.host) s.hostname = st.host;
  const last = s.steps[s.steps.length - 1];
  if (!last || last.state !== st.state) s.steps.push({ state: st.state, at: new Date().toISOString() });
  if (s.steps.length > 40) s.steps.splice(0, s.steps.length - 40);
}

function view(s) {
  return {
    ok: true, id: s.id, via: s.via, target: s.via === 'serial' ? s.comPort + ' · ' + s.baud : s.host + ':' + s.port,
    state: s.state, line: s.line, hostname: s.hostname || '', steps: s.steps.slice(-12), need: s.need.slice(), refused: !!s.refused,
    busy: s.busy, ready: !!(s.con && s.con.ready && !s.closed), error: s.error, summary: s.summary,
    job: s.job ? { kind: s.job.kind, running: s.job.running, lines: s.job.lines.slice(), ok: s.job.ok, error: s.job.error, failedAt: s.job.failedAt, answer: s.job.answer, saved: s.job.saved, saveAnswer: s.job.saveAnswer, monitor: s.job.monitor } : null,
    writeOn: provision.settings().allowWrite
  };
}

function closeSession(s) {
  sessions.delete(s.id);
  s.closed = true;
  try { s.con && s.con.close(); } catch (e) { /* closed */ }
  s.con = null; s.reads = null;
}

// ---------------- connecting and logging in ----------------
async function advance(s, creds) {
  s.busy = true; s.need = []; s.error = null; s.refused = false;
  try {
    if (!s.con) {
      let stream;
      setState(s, { state: 'connecting' });
      if (s.via === 'serial') stream = await drivers.openSerial({ port: s.comPort, baud: s.baud });
      else if (s.via === 'telnet') stream = await drivers.openTelnet({ host: s.host, port: s.port });
      else {
        // Cisco asks for the SSH login before anything is printed, so the page asks for it first.
        if (!creds.username) { s.need = ['username', 'password']; setState(s, { state: 'username' }); return; }
        try { stream = await drivers.openSsh({ host: s.host, port: s.port, username: creds.username, password: creds.password }); } catch (e) {
          if (e.kind === 'auth') { s.need = ['username', 'password']; s.refused = true; setState(s, { state: 'username' }); return; }
          throw e;
        }
        creds = { enablePassword: creds.enablePassword };
      }
      const con = new CiscoConsole(stream, Object.assign({ bootMs: s.via === 'serial' ? 6 * 60000 : 60000 }, drivers.consoleOpts));
      s.con = con; s.closed = false;
      stream.on('close', () => { if (s.con === con) { s.closed = true; if (!s.error && !s.busy) s.error = { kind: 'closed', message: 'The connection to the switch closed.' }; } });
    }
    const r = await s.con.login(creds, (st) => setState(s, st));
    if (r.state === 'need') { s.need = r.need; s.refused = !!r.refused; setState(s, { state: r.need[0] === 'enablePassword' ? 'enable' : r.need[0], line: s.line }); }
  } catch (e) {
    s.error = { kind: e.kind || 'error', message: String(e.message || 'It did not work.').slice(0, 240) };
    setState(s, { state: 'failed', line: s.line });
    try { s.con && s.con.close(); } catch (x) { /* closed */ }
    s.con = null;
  } finally { s.busy = false; }
}

function start(body) {
  body = body || {};
  const via = ['ssh', 'telnet', 'serial'].indexOf(body.via) >= 0 ? body.via : null;
  if (!via) throw fail('Choose how the switch is connected.');
  const s = { id: crypto.randomBytes(8).toString('hex'), via, need: [], steps: [], state: 'connecting', line: '', busy: false, error: null, job: null, con: null, summary: null, used: Date.now() };
  if (via === 'serial') {
    s.comPort = String(body.comPort || '').toUpperCase();
    s.baud = Number(body.baud) || 9600;
    if (!serial.COM_RE.test(s.comPort)) throw fail('Choose a COM port from the list.');
    if (model.BAUDS.indexOf(s.baud) < 0) throw fail('Choose a speed from the list.');
  } else {
    s.host = String(body.host || '').trim();
    if (!model.parseIp(s.host) || !isValidHost(s.host)) throw fail('The switch address looks like 192.168.1.10.');
    s.host = model.parseIp(s.host).text;
    s.port = toPort(body.port, via === 'ssh' ? 22 : 23);
  }
  // One session per switch: starting again on the same port or address ends the old one.
  sessions.forEach((o) => { if ((via === 'serial' && o.comPort === s.comPort) || (via !== 'serial' && o.host === s.host)) closeSession(o); });
  if (sessions.size >= 4) closeSession(Array.from(sessions.values()).sort((a, b) => a.used - b.used)[0]);
  sessions.set(s.id, s);
  const creds = credsOf(body);
  s.task = advance(s, creds);
  return view(s);
}

function login(id, body) {
  const s = sessionOf(id);
  if (s.busy) throw fail('Wait, TowerDesk is still talking to the switch.', 409);
  const creds = credsOf(body);
  s.task = advance(s, creds);
  return view(s);
}

function status(id) { return view(sessionOf(id)); }

// ---------------- jobs (read, apply, save) ----------------
function job(s, kind, fn) {
  if (s.busy || (s.job && s.job.running)) throw fail('Wait, TowerDesk is still talking to the switch.', 409);
  if (!s.con || !s.con.ready || s.closed) throw fail('The switch is not connected any more. Go back to step 2 and connect again.', 409);
  const j = s.job = { kind, running: true, lines: [], ok: null, error: null };
  s.task = (async () => {
    try { await fn(j); if (j.ok === null) j.ok = true; } catch (e) { j.ok = false; j.error = String(e.message || 'It did not work.').slice(0, 240); } finally { j.running = false; }
  })();
  return view(s);
}

const READS = [['version', 'show version'], ['status', 'show interfaces status'], ['brief', 'show ip interface brief'], ['running', 'show running-config'], ['snooping', 'show ip dhcp snooping']];
function read(id) {
  const s = sessionOf(id);
  return job(s, 'read', async (j) => {
    const reads = {};
    for (const [key, cmd] of READS) {
      j.lines.push({ cmd, ok: null });
      reads[key] = await s.con.run(cmd, key === 'running' ? 90000 : 30000);
      j.lines[j.lines.length - 1].ok = true;
    }
    s.reads = reads; // in memory only, gone when the session ends
    s.summary = model.summary(reads);
    if (!s.summary.ports.length) throw new Error('The switch did not list its ports.');
  });
}

function checked(s, body) {
  if (!s.summary) throw fail('Read the switch first (step 3).', 409);
  const net = s.via !== 'serial' && s.host === s.summary.vlan1.ip ? s.host : null;
  return model.validate(body, s.summary.ports, { connectedTo: net });
}

function plan(id, body) {
  const s = sessionOf(id);
  const v = checked(s, body);
  if (!v.ok) return { ok: false, errors: v.errors };
  const notes = [];
  if (s.via !== 'serial' && s.summary.gateway && s.summary.gateway !== v.clean.gateway) notes.push('gateway');
  if (v.clean.snmp) notes.push('snmp');
  return { ok: true, commands: model.previewPlan(v.clean), notes, writeOn: provision.settings().allowWrite, clean: { upstream: v.clean.upstream, ip: v.clean.ip, mask: v.clean.mask, gateway: v.clean.gateway, snmp: v.clean.snmp } };
}

// Add the switch to monitoring over SNMP, or switch the saved one at that address to SNMP.
async function monitor(s, ip, community) {
  let verify = null;
  for (let i = 0; i < 3 && !(verify && verify.ok); i++) verify = await drivers.snmpTest({ host: ip, community, version: '2c', timeout: 4000 }).catch(() => null);
  const lastTest = verify && verify.ok ? verify : { ok: false, error: 'No SNMP reply yet' };
  const old = devices.list().find((d) => d.ip === ip);
  if (old) { devices.reconfigure(old.id, { method: 'snmp', community, port: null, lastTest }); return { done: 'updated', id: old.id, verified: !!(verify && verify.ok) }; }
  const name = String(s.hostname || (s.summary && s.summary.hostname) || 'Cisco switch').replace(/[^\w.\-]/g, '').slice(0, 60) || 'Cisco switch';
  const d = devices.add({ name, type: 'cisco', ip, method: 'snmp', community }, lastTest);
  return { done: 'added', id: d.id, verified: !!(verify && verify.ok) };
}

function apply(id, body) {
  body = body || {};
  const s = sessionOf(id);
  if (!provision.settings().allowWrite) throw fail(WRITE_OFF, 403);
  const v = checked(s, body);
  if (!v.ok) { const e = fail('Check the values on step 4.'); e.errors = v.errors; throw e; }
  const community = v.clean.snmp ? drivers.newCommunity() : '';
  const list = model.commands(v.clean, community);
  return job(s, 'apply', async (j) => {
    const r = await s.con.configure(list, (l) => j.lines.push({ cmd: (list[l.i].sub ? ' ' : '') + l.cmd, ok: l.ok, answer: l.ok ? '' : l.answer }), model.maskLine);
    if (!r.ok) { j.ok = false; j.failedAt = r.failedAt; j.answer = r.answer; j.saved = false; return; }
    j.saved = false;
    if (body.save === true) {
      const sv = await s.con.save();
      j.saved = sv.ok; j.saveAnswer = sv.ok ? '' : sv.answer;
    }
    if (v.clean.snmp) j.monitor = await monitor(s, v.clean.ip, community);
    j.ok = true;
  });
}

function save(id) {
  const s = sessionOf(id);
  if (!provision.settings().allowWrite) throw fail(WRITE_OFF, 403);
  return job(s, 'save', async (j) => {
    const sv = await s.con.save();
    j.saved = sv.ok; j.saveAnswer = sv.ok ? '' : sv.answer;
    j.lines.push({ cmd: 'write memory', ok: sv.ok, answer: sv.ok ? '' : sv.answer });
    j.ok = sv.ok;
    if (!sv.ok) j.error = 'The switch did not confirm the save.';
  });
}

function close(id) { const s = sessions.get(String(id || '')); if (s) closeSession(s); return { ok: true }; }

async function ports() { return { ok: true, ports: await drivers.listPorts(), bauds: model.BAUDS }; }

// Sessions nobody looked at for a while are closed (the console cable is freed).
setInterval(() => { const now = Date.now(); sessions.forEach((s) => { if (now - s.used > IDLE_MS && !s.busy && !(s.job && s.job.running)) closeSession(s); }); }, 60000).unref();

module.exports = {
  start, login, status, read, plan, apply, save, close, ports,
  _use: (x) => { drivers = Object.assign({}, drivers, x); },
  _wait: (id) => { const s = sessions.get(id); return s ? s.task : Promise.resolve(); },
  _session: (id) => sessions.get(id)
};
