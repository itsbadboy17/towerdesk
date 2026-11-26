// Talking to a Cisco IOS switch like a person at its console. It works on any stream that has on('data'),
// on('close'), write() and end(): a console cable (serial.js), a Telnet socket (telnetStream below) or an SSH shell
// (sshStream below). The same code finds out what state the switch is in from what it prints:
//   silent        nothing comes back (cable, COM port or speed)
//   booting       start-up messages; loader = stopped at the "switch:" boot loader
//   press-return  "Press RETURN to get started" (start-up finished)
//   dialog        "Would you like to enter the initial configuration dialog? [yes/no]" (answered: no)
//   autoinstall   "Would you like to terminate autoinstall? [yes]" (answered: yes)
//   username / password   the login asks (the owner types them in the page; never logged or shown back)
//   user          ">" prompt: needs "enable" (maybe with an enable password)
//   config        "(config)#": left with "end"
//   privileged    "#" prompt: ready
// Passwords are masked out of everything this file reports. It reuses Expect from mikrotik-mac.js (wait until the
// end of the output matches) and stripNegotiation from telnet.js.
const net = require('net');
const { Client } = require('ssh2');
const { EventEmitter } = require('events');
const { Expect } = require('./mikrotik-mac');
const { stripNegotiation } = require('./telnet');
const { friendlyError } = require('./common');
const { REJECT_RE } = require('../../public/ciscosetup-model.js');

class CiscoError extends Error {
  constructor(kind, message, extra) { super(message); this.name = 'CiscoError'; this.kind = kind; Object.assign(this, extra || {}); }
}

// host(config-if)# -> mode config, host# -> privileged, host> -> user
const PROMPT_RE = /(?:^|\n)([A-Za-z0-9][\w.\-]{0,62})(\(([\w\-]+)\))?([>#]) ?$/;
const PRIV_RE = /(?:^|\n)[A-Za-z0-9][\w.\-]{0,62}# ?$/;
const CONF_RE = /(?:^|\n)[A-Za-z0-9][\w.\-]{0,62}\(config[\w\-]*\)# ?$/;
const MORE_RE = /--More--\s*$/;
const BOOT_RE = /boot|loading|initializ|decompress|flash:|base ethernet|POST:|xmodem|#{6,}|@{6,}|cisco ios software|copyright|compiled|board id|%(LINK|LINEPROTO|SYS|SPANTREE)-|power-on|self test|cpu rev|motherboard|press return/i;
const REFUSED_RE = /% ?(login invalid|authentication failed|bad passwords?|bad secrets|access denied|login incorrect)/i;

// What the switch is showing, from the text it printed since TowerDesk last typed something.
function detectState(text) {
  const t = String(text || '').replace(/\x08+/g, '').replace(/[ \t]+$/gm, '');
  const tail = t.slice(-600).replace(/\s+$/, '');
  const refused = REFUSED_RE.test(tail);
  const last = tail.split('\n').pop();
  const r = (state, extra) => Object.assign({ state, refused, line: lastLine(t) }, extra || {});
  if (!t.trim()) return r('silent');
  if (MORE_RE.test(tail)) return r('more');
  if (/initial configuration dialog\?\s*\[yes\/no\]:?$/i.test(tail)) return r('dialog');
  if (/terminate autoinstall\?\s*\[yes\]:?$/i.test(tail)) return r('autoinstall');
  if (/^switch:$/i.test(last.trim()) || /^rommon \d+ >$/i.test(last.trim())) return r('loader');
  if (/(username|user name|login):$/i.test(tail)) return r('username');
  if (/password:$/i.test(tail)) return r('password');
  const p = tail.match(PROMPT_RE);
  if (p) {
    const host = p[1], mode = p[3] || '';
    if (/^config/.test(mode)) return r('config', { host });
    return r(p[4] === '#' ? 'privileged' : 'user', { host });
  }
  if (/press return to get started/i.test(tail)) return r('press-return');
  if (BOOT_RE.test(tail)) return r('booting');
  return r('unknown');
}
function lastLine(t) {
  const ls = String(t).split('\n').map((x) => x.trim()).filter((x) => x && !/^[#@.\s]+$/.test(x));
  return (ls.pop() || '').slice(0, 120);
}

// Something an outsider may see: masked, single spaces, short.
function clean(text, secrets) {
  let s = String(text || '');
  (secrets || []).filter(Boolean).forEach((x) => { s = s.split(x).join('••••••••'); });
  return s.replace(/[^\x20-\x7e\n•]/g, '').replace(/[ \t]+/g, ' ').trim();
}

const CR = String.fromCharCode(13);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CiscoConsole {
  // opts: { bootMs (how long to wait for start-up), quietMs, silentMs, now }
  constructor(stream, opts) {
    this.stream = stream;
    this.opts = Object.assign({ bootMs: 6 * 60000, quietMs: 700, silentMs: 4000, cmdMs: 30000 }, opts || {});
    this.ex = new Expect(stream, []);
    this.secrets = [];
    this.lastData = Date.now();
    this.ready = false;
    this.host = '';
    stream.on('data', () => { this.lastData = Date.now(); });
  }
  keep(...secrets) { secrets.filter(Boolean).forEach((s) => { if (this.secrets.indexOf(s) < 0) this.secrets.push(s); }); this.ex.secrets = this.secrets; }
  mask(t) { return clean(t, this.secrets); }
  type(line) { this.ex.send(line); }
  raw(chars) { this.ex.buf = ''; this.stream.write(chars); }

  // Wait until the switch has printed something and then gone quiet, or a prompt is at the end, or maxMs passes.
  async settle(maxMs) {
    const start = Date.now();
    for (;;) {
      await sleep(100);
      if (this.ex.closed) throw new CiscoError('closed', 'The connection to the switch closed.');
      const quiet = Date.now() - this.lastData;
      const b = this.ex.buf;
      if (b && quiet >= this.opts.quietMs) return b;
      if (b && /[:#>\]]\s*$/.test(b) && quiet >= 250) return b;
      if (Date.now() - start >= maxMs) return b;
    }
  }

  // Bring the switch to the "#" prompt. creds: { username, password, enablePassword } (each used once: a login that
  // is asked again means it was refused). onState(state) is told every step (masked).
  // -> { state: 'ready', host } or { state: 'need', need: ['username', 'password'] | ['enablePassword'], refused }
  async login(creds, onState) {
    creds = Object.assign({}, creds || {});
    this.keep(creds.password, creds.enablePassword, creds.username && creds.username.length >= 3 ? creds.username : null);
    const tell = (s) => { try { onState && onState(Object.assign({}, s, { line: this.mask(s.line || '') })); } catch (e) { /* page gone */ } };
    const deadline = Date.now() + this.opts.bootMs;
    // Kept on the object, so a login paused for the owner to type something carries on where it stopped.
    const W = this.w = this.w || { enableTries: 0, askedUser: false, enabling: false };
    let silent = 0, wokeAt = 0, loaderSince = 0, steps = 0;
    if (!this.ex.buf) this.raw(CR);
    while (Date.now() < deadline && steps++ < 3000) {
      const text = await this.settle(this.opts.silentMs);
      const s = detectState(text);
      tell(s);
      if (s.state !== 'silent') silent = 0;
      switch (s.state) {
        case 'silent':
          if (++silent >= 3) throw new CiscoError('silent', 'The switch does not answer.');
          this.raw(CR);
          break;
        case 'booting': case 'unknown':
          // Start-up text keeps coming; once it stops for a while, press Enter to see where it is.
          if (Date.now() - this.lastData > 5000 && Date.now() - wokeAt > 5000) { wokeAt = Date.now(); this.raw(CR); }
          else await sleep(400);
          break;
        case 'loader':
          if (!loaderSince) loaderSince = Date.now();
          if (Date.now() - loaderSince > 60000) throw new CiscoError('loader', 'The switch stopped in its boot loader (switch: prompt).');
          await sleep(2000);
          break;
        case 'press-return': this.raw(CR); break;
        case 'dialog': this.type('no'); break;
        case 'autoinstall': this.type('yes'); break;
        case 'more': this.raw(' '); break;
        case 'config': this.type('end'); break;
        case 'username':
          W.askedUser = true; W.enabling = false;
          if (!creds.username) return { state: 'need', need: ['username', 'password'], refused: s.refused };
          this.type(creds.username); creds.username = null;
          break;
        case 'password':
          if (W.enabling) {
            // Left waiting at the prompt: the owner types the enable password in the page.
            if (!creds.enablePassword) return { state: 'need', need: ['enablePassword'], refused: s.refused };
            this.type(creds.enablePassword); creds.enablePassword = null;
          } else {
            if (!creds.password) return { state: 'need', need: W.askedUser ? ['username', 'password'] : ['password'], refused: s.refused };
            this.type(creds.password); creds.password = null;
          }
          break;
        case 'user':
          if (/no password set/i.test(text)) throw new CiscoError('no-enable', 'This switch has no enable password, so it does not allow "enable" over the network.');
          if (W.enableTries >= 1 && !creds.enablePassword) return { state: 'need', need: ['enablePassword'], refused: s.refused };
          W.enableTries++; W.enabling = true;
          this.type('enable');
          break;
        case 'privileged':
          this.host = s.host;
          this.type('terminal length 0');
          await this.ex.waitFor(PRIV_RE, 8000).catch(() => { /* older images: paging is handled anyway */ });
          this.type('terminal width 0');
          await this.ex.waitFor(PRIV_RE, 8000).catch(() => { /* not on every image */ });
          this.ready = true;
          tell({ state: 'ready', host: s.host, line: '' });
          return { state: 'ready', host: s.host };
        default: await sleep(300);
      }
    }
    throw new CiscoError('timeout', 'The switch did not finish starting in time.');
  }

  // Run one command at the "#" prompt and return what it printed (without the echoed command and the prompt).
  async run(cmd, ms) {
    if (!this.ready) throw new CiscoError('not-ready', 'The switch is not at its # prompt.');
    this.type(cmd);
    let all = '';
    for (let i = 0; i < 500; i++) {
      const r = await this.ex.waitFor([PRIV_RE, MORE_RE], ms || this.opts.cmdMs)
        .catch((e) => { throw new CiscoError(e.kind === 'closed' ? 'closed' : 'timeout', 'The switch stopped answering.'); });
      all += r.text;
      if (r.index === 0) break;
      all = all.replace(MORE_RE, '');
      this.stream.write(' ');
    }
    return tidy(all, cmd);
  }

  // Type a list of configuration lines. Stops at the first line the switch rejects.
  // list: [{ cmd, secret }] ; onLine({ i, cmd (masked), ok, answer }) after each line.
  // -> { ok, done: n lines accepted, failedAt, answer }
  async configure(list, onLine, maskLine) {
    if (!this.ready) throw new CiscoError('not-ready', 'The switch is not at its # prompt.');
    list.forEach((l) => this.keep(l.secret));
    const show = (l) => (maskLine ? maskLine(l) : this.mask(l.cmd));
    this.type('configure terminal');
    const c = await this.ex.waitFor(CONF_RE, 10000).catch(() => { throw new CiscoError('config', 'The switch did not go into configuration mode.'); });
    if (REJECT_RE.test(c.text)) throw new CiscoError('config', 'The switch did not go into configuration mode.');
    let result = { ok: true, done: 0 };
    for (let i = 0; i < list.length; i++) {
      this.type(list[i].cmd);
      const r = await this.ex.waitFor([CONF_RE, PRIV_RE], 15000).catch(() => null);
      const answer = r ? this.mask(tidy(r.text, list[i].cmd)) : '';
      const ok = !!r && r.index === 0 && !REJECT_RE.test(r.text);
      try { onLine && onLine({ i, cmd: show(list[i]), ok, answer: answer.slice(0, 300) }); } catch (e) { /* page gone */ }
      if (!ok) { result = { ok: false, done: i, failedAt: i, answer: r ? answer.slice(0, 300) : 'The switch did not answer.' }; break; }
      result.done = i + 1;
    }
    // Back to the "#" prompt whatever happened.
    this.type('end');
    await this.ex.waitFor(PRIV_RE, 10000).catch(() => { /* reported by the next command if it matters */ });
    return result;
  }

  // write memory: keep the configuration after a restart.
  async save() {
    if (!this.ready) throw new CiscoError('not-ready', 'The switch is not at its # prompt.');
    this.type('write memory');
    let all = '';
    for (let i = 0; i < 4; i++) {
      const r = await this.ex.waitFor([PRIV_RE, /\[confirm\]\s*$/i, /\[startup-config\]\?\s*$/i], 60000)
        .catch(() => { throw new CiscoError('save', 'The switch did not finish saving in time.'); });
      all += r.text;
      if (r.index === 0) break;
      this.raw('\r');
    }
    const ok = /\[OK\]/i.test(all) && !REJECT_RE.test(all);
    return { ok, answer: this.mask(tidy(all, 'write memory')).slice(0, 300) };
  }

  close() {
    try { if (this.ready) this.stream.write('exit\r'); } catch (e) { /* closed */ }
    setTimeout(() => { try { this.stream.end(); } catch (e) { /* closed */ } }, 150);
  }
}

// Drop the echoed command (first line) and the prompt (last line).
function tidy(text, cmd) {
  // After "--More--" IOS rubs the word out with backspaces and spaces before the next line.
  const ls = String(text || '').replace(/ ?--More-- ?/g, '').replace(/ *\x08+ *\x08*/g, '').split('\n');
  if (ls.length && cmd && ls[0].trim().endsWith(cmd.trim())) ls.shift();
  if (ls.length && PROMPT_RE.test('\n' + ls[ls.length - 1].replace(/\s+$/, ''))) ls.pop();
  return ls.join('\n').replace(/^\n+|\s+$/g, '');
}

// ---------------- the network streams ----------------
// Telnet: a socket whose option negotiation is refused (telnet.js), giving plain text. The GNS3 console is the same.
function telnetStream({ host, port = 23, timeout = 8000 }) {
  return new Promise((resolve, reject) => {
    const sock = net.connect({ host, port });
    const s = new EventEmitter();
    let up = false;
    const timer = setTimeout(() => { if (!up) { sock.destroy(); reject(new CiscoError('connect', friendlyError({ code: 'ETIMEDOUT' }))); } }, timeout);
    sock.on('connect', () => { up = true; clearTimeout(timer); resolve(s); });
    sock.on('data', (d) => { const { text, reply } = stripNegotiation(d); if (reply.length) sock.write(reply); if (text) s.emit('data', text); });
    sock.on('error', (err) => { if (!up) { clearTimeout(timer); reject(new CiscoError('connect', friendlyError(err))); } });
    sock.on('close', () => s.emit('close'));
    s.write = (d) => { try { return sock.write(d); } catch (e) { return false; } };
    s.end = () => { try { sock.end(); setTimeout(() => sock.destroy(), 500); } catch (e) { /* closed */ } };
  });
}

// SSH: Cisco asks for the login in SSH itself, so a refused login is an 'auth' error here, not a prompt.
function sshStream({ host, port = 22, username, password, timeout = 10000 }) {
  return new Promise((resolve, reject) => {
    const conn = new Client();
    let done = false;
    const fail = (kind, msg) => { if (done) return; done = true; try { conn.end(); } catch (e) { /* closed */ } reject(new CiscoError(kind, msg)); };
    conn.on('ready', () => {
      conn.shell({ term: 'vt100', cols: 200, rows: 50 }, (err, stream) => {
        if (err) return fail('connect', friendlyError(err));
        done = true;
        const end = stream.end.bind(stream);
        stream.end = () => { try { end(); } catch (e) { /* closed */ } try { conn.end(); } catch (e) { /* closed */ } };
        resolve(stream);
      });
    });
    conn.on('keyboard-interactive', (n, i, l, prompts, reply) => reply(prompts.map(() => password || '')));
    conn.on('error', (err) => fail(err && err.level === 'client-authentication' ? 'auth' : 'connect', err && err.level === 'client-authentication' ? 'The switch refused that username and password.' : friendlyError(err)));
    try {
      conn.connect({
        host, port, username: String(username || ''), password: password || '', tryKeyboard: true, readyTimeout: timeout,
        algorithms: {
          kex: { append: ['diffie-hellman-group14-sha1', 'diffie-hellman-group-exchange-sha1', 'diffie-hellman-group1-sha1'] },
          serverHostKey: { append: ['ssh-rsa', 'ssh-dss'] },
          cipher: { append: ['aes128-cbc', 'aes256-cbc', '3des-cbc'] }
        }
      });
    } catch (err) { fail('connect', friendlyError(err)); }
  });
}

module.exports = { CiscoConsole, CiscoError, detectState, tidy, clean, telnetStream, sshStream, PROMPT_RE, PRIV_RE, CONF_RE };
