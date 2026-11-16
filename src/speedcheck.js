// Speed check: settings and history, the laptop measurement (A) and the router run (B). See
// docs/superpowers/specs/2026-11-16-speed-check-design.md.
//   A, laptop: this PC is on the PPPoE test connection; Node downloads each test file and measures it.
//   B, router: the owner's main MikroTik opens a temporary PPPoE test session, downloads through it, and the speed is
//      read from that session's own byte counter. Everything added carries the comment "TowerDesk speed check" and
//      is removed whatever happens (and at the start of the next run). Needs the admin "allow writing" switch.
// The test account's password is stored encrypted, used in memory, and never logged or returned.
const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const dns = require('dns').promises;
const { execFile } = require('child_process');
const storage = require('./storage');
const { dataDir } = require('./paths');
const model = require('../public/speedcheck-model.js');

const FILE = path.join(dataDir(), 'speedcheck.json');
const MAX_RUNS = 50;
const ACCOUNT_USER_RE = /^[A-Za-z0-9._@+:-]{1,64}$/;

// ---------------- settings and history ----------------
function load() { try { const v = JSON.parse(fs.readFileSync(FILE, 'utf8')); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function save(v) { fs.mkdirSync(path.dirname(FILE), { recursive: true }); const t = FILE + '.tmp'; fs.writeFileSync(t, JSON.stringify(v, null, 2), { mode: 0o600 }); fs.renameSync(t, FILE); }

// Saved paths over the defaults: a default the owner never changed keeps following the shipped value.
function pathsOf(v) {
  const saved = {}; (v.paths || []).forEach((p) => { saved[p.key] = p; });
  return model.DEFAULT_PATHS.map((d) => Object.assign({}, d, saved[d.key] ? { url: saved[d.key].url !== undefined ? saved[d.key].url : d.url, expectedMbps: saved[d.key].expectedMbps == null ? null : saved[d.key].expectedMbps, addressList: saved[d.key].addressList || '' } : {}));
}
function getSettings() {
  const v = load();
  return { paths: pathsOf(v), hasAccount: !!(v.account && v.account.secret), accountUser: (v.account && v.account.user) || '', routerId: v.routerId || '', port: v.port || '' };
}
function setSettings(input) {
  input = input || {};
  const v = load(), errors = {};
  if (input.paths) { const r = model.validatePaths(input.paths); if (!r.ok) Object.assign(errors, r.errors); else v.paths = r.clean.map((p) => ({ key: p.key, url: p.url, expectedMbps: p.expectedMbps, addressList: p.addressList })); }
  if (input.accountUser !== undefined) {
    const u = String(input.accountUser || '').trim();
    if (u && !ACCOUNT_USER_RE.test(u)) errors.accountUser = 'Use letters, numbers and . _ @ + : - only.';
    else { v.account = v.account || {}; v.account.user = u; if (!u) v.account = null; }
  }
  if (input.accountPassword && v.account) v.account.secret = storage.encrypt(String(input.accountPassword).slice(0, 64));
  if (input.routerId !== undefined) v.routerId = String(input.routerId || '').slice(0, 40);
  if (input.port !== undefined) { const p = String(input.port || '').trim(); if (p && !/^[A-Za-z0-9._\/-]{1,32}$/.test(p)) errors.port = 'A port name such as ether1 or sfp1.'; else v.port = p; }
  if (Object.keys(errors).length) return { ok: false, errors };
  save(v);
  return { ok: true, settings: getSettings() };
}
function account() { const a = load().account; return a && a.secret ? { user: a.user, password: storage.decrypt(a.secret) } : null; }
function history() { return (load().runs || []).slice(); }
function addRun(run) { const v = load(); v.runs = [run].concat(v.runs || []).slice(0, MAX_RUNS); save(v); return run; }

// ---------------- A: measuring a download from this PC ----------------
// Downloads `url` on `streams` connections for `seconds`, restarting a stream whose file ends early, and reports
// the speed after the first `warmupMs` (TCP ramp-up). Redirects are followed (a cache often answers by redirect).
function measureUrl(url, opts) {
  opts = opts || {};
  const seconds = opts.seconds || 8, streams = opts.streams || 4, warmupMs = opts.warmupMs == null ? 1000 : opts.warmupMs;
  return new Promise((resolve) => {
    const start = Date.now(), endAt = start + seconds * 1000;
    let bytes = 0, warmBytes = null, warmAt = null, ip = '', host = '', finalUrl = '', lastError = '', live = 0, done = false, anyData = false;
    const reqs = new Set();
    const warmTimer = setTimeout(() => { warmBytes = bytes; warmAt = Date.now(); }, warmupMs);
    function finish() {
      if (done) return; done = true; clearTimeout(warmTimer); clearTimeout(stopTimer);
      reqs.forEach((r) => { try { r.destroy(); } catch (e) { /* closed */ } });
      const now = Date.now();
      const useWarm = warmAt !== null && now - warmAt > 300;
      const b = useWarm ? bytes - warmBytes : bytes, ms = useWarm ? now - warmAt : now - start;
      if (!anyData) return resolve({ ok: false, error: lastError || 'Nothing was downloaded', ip, host });
      resolve({ ok: true, bytes: b, ms, mbps: model.mbps(b, ms), totalBytes: bytes, ip, host, finalUrl });
    }
    const stopTimer = setTimeout(finish, seconds * 1000);
    function get(u, hops) {
      if (done || Date.now() >= endAt) return;
      let parsed; try { parsed = new URL(u); } catch (e) { lastError = 'Not a web address'; return; }
      const lib = parsed.protocol === 'http:' ? http : https;
      live++;
      const req = lib.get(u, { headers: { 'User-Agent': 'TowerDesk speed check', 'Cache-Control': 'no-cache' }, rejectUnauthorized: true, timeout: 6000 }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops < 5) { res.resume(); live--; reqs.delete(req); return get(new URL(res.headers.location, u).toString(), hops + 1); }
        if (res.statusCode >= 400) { lastError = 'The server answered ' + res.statusCode; res.resume(); return; }
        if (!ip) { ip = (res.socket && res.socket.remoteAddress) || ''; host = parsed.hostname; finalUrl = u; }
        res.on('data', (c) => { anyData = true; bytes += c.length; });
        res.on('end', () => { live--; reqs.delete(req); if (!done && Date.now() < endAt - 300) get(u, hops); });
        res.on('error', () => { /* counted what arrived */ });
      });
      reqs.add(req);
      req.on('timeout', () => { lastError = 'The server did not answer in time'; req.destroy(); });
      req.on('error', (e) => { live--; reqs.delete(req); if (!done) { lastError = friendly(e); if (!anyData && live <= 0) finish(); } });
    }
    for (let i = 0; i < streams; i++) get(withNonce(url, opts.cacheBust), 0);
  });
}
function withNonce(url, on) { if (!on) return url; return url + (url.includes('?') ? '&' : '?') + 'td=' + Math.random().toString(36).slice(2); }
function friendly(e) {
  const c = e && e.code;
  return c === 'ECONNREFUSED' ? 'The server refused the connection' : c === 'ENOTFOUND' || c === 'EAI_AGAIN' ? 'The name could not be found (no internet or DNS)' : c === 'ETIMEDOUT' ? 'The server did not answer in time' : 'The download failed';
}

// Is this PC's internet going through a PPPoE (dial-up style) connection right now? Windows only.
function pppoeActive() {
  if (process.platform !== 'win32') return Promise.resolve({ active: false, name: '' });
  const ps = "$r = Get-NetRoute -DestinationPrefix 0.0.0.0/0 -ErrorAction SilentlyContinue | Sort-Object RouteMetric | Select-Object -First 1; if ($r) { $a = Get-NetAdapter -InterfaceIndex $r.ifIndex -ErrorAction SilentlyContinue; if ($a) { $a.Name + '|' + $a.InterfaceDescription + '|' + $a.MediaType } }";
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', ps], { timeout: 8000, windowsHide: true }, (err, out) => {
      const [name = '', desc = '', media = ''] = String(out || '').trim().split('|');
      resolve({ active: !err && /ppp|wan miniport|broadband/i.test(desc + ' ' + media + ' ' + name), name });
    });
  });
}

async function rdns(ip) { try { return ((await dns.reverse(ip)) || [])[0] || ''; } catch (e) { return ''; } }

// ---------------- path proof ----------------
function ipNum(a) { return String(a).split('.').reduce((n, x) => n * 256 + Number(x), 0) >>> 0; }
function inList(ip, entries) {
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return false;
  return entries.some((e) => {
    const [base, bits] = String(e.address || '').split('/');
    if (!/^\d+\.\d+\.\d+\.\d+$/.test(base)) return false;
    const n = bits === undefined ? 32 : Number(bits);
    const mask = n === 0 ? 0 : (~0 << (32 - n)) >>> 0;
    return ((ipNum(ip) & mask) >>> 0) === ((ipNum(base) & mask) >>> 0);
  });
}
// For paths with an address-list name: is the IP the file came from in that list on the main router?
// { [ip]: true | false | null (could not read the router) }
async function proveIps(checks) {
  const want = (checks || []).filter((c) => c.ip && c.addressList);
  if (!want.length) return {};
  const out = {};
  let session = null;
  try {
    session = await openRouter();
    const lists = {};
    for (const c of want) {
      if (!lists[c.addressList]) lists[c.addressList] = await session.run(['/ip/firewall/address-list/print', '?list=' + c.addressList]).catch(() => []);
      out[c.ip] = inList(c.ip, lists[c.addressList]);
    }
  } catch (e) { want.forEach((c) => { out[c.ip] = null; }); } finally { if (session) session.close(); }
  return out;
}

// Live progress of the run in hand, for the page to poll: paths go one at a time, waiting -> running -> done / failed.
let progress = { running: false, mode: '', phase: '', steps: [] };
function startProgress(mode, paths) {
  progress = { running: true, mode, phase: '', steps: paths.map((p) => ({ key: p.key, state: p.url ? 'waiting' : 'skipped', mbps: null })) };
}
function setPhase(text) { progress.phase = text; }
function setStep(key, state, mbps) {
  const st = progress.steps.find((x) => x.key === key);
  if (st) { st.state = state; st.mbps = mbps == null ? null : model.roundMbps(mbps); }
}
function progressNow() { return JSON.parse(JSON.stringify(progress)); }

let busy = false;
function guard(fn) {
  return async (...a) => {
    if (busy) { const e = new Error('A speed check is already running.'); e.status = 409; throw e; }
    busy = true;
    try { return await fn(...a); } finally { busy = false; progress.running = false; progress.phase = ''; }
  };
}

// A whole laptop run: every path, one after another.
const runLaptop = guard(async (opts) => {
  opts = opts || {};
  const paths = getSettings().paths, results = [];
  startProgress('laptop', paths);
  const pp = await drivers.pppoeActive();
  for (const p of paths) {
    if (!p.url) continue; // no test file set for this path yet
    setStep(p.key, 'running');
    const r = await drivers.measure(p.url, { seconds: opts.seconds, streams: opts.streams, warmupMs: opts.warmupMs, cacheBust: p.key === 'intl' });
    const res = Object.assign({ key: p.key }, r);
    if (r.ok) res.rdns = await rdns(r.ip);
    results.push(res);
    setStep(p.key, r.ok ? 'done' : 'failed', r.ok ? r.mbps : null);
  }
  setPhase('Checking where each file came from…');
  await applyProof(paths, results);
  return addRun({ at: new Date().toISOString(), mode: 'laptop', onPppoe: pp.active, pppoeName: pp.name, paths, results: results.map(cleanResult) });
});
async function applyProof(paths, results) {
  const checks = results.filter((r) => r.ok && r.ip).map((r) => ({ ip: r.ip, addressList: (paths.find((p) => p.key === r.key) || {}).addressList }));
  const proof = await drivers.proveIps(checks);
  results.forEach((r) => { if (r.ok && proof[r.ip] !== undefined) { r.proof = proof[r.ip]; if (proof[r.ip] === false) r.confirmed = false; } });
}
function cleanResult(r) { return { key: r.key, ok: !!r.ok, mbps: r.ok ? r.mbps : null, bytes: r.bytes || 0, ms: r.ms || 0, ip: r.ip || '', host: r.host || '', rdns: r.rdns || '', proof: r.proof === undefined ? null : r.proof, confirmed: r.confirmed !== false, error: r.ok ? '' : String(r.error || 'failed').slice(0, 120) }; }

// ---------------- B: the router run ----------------
const devices = require('./devices');
const provision = require('./provision');
const mikrotik = require('./transports/mikrotik');

function mainRouter() {
  const id = getSettings().routerId;
  const d = id && devices.get(id);
  if (!d) throw new Error('Choose the main MikroTik (the one connected to your provider) in the speed check settings.');
  if (!/^mikrotik/.test(String(d.method || ''))) throw new Error('The main router must be a MikroTik that TowerDesk reads with the MikroTik API.');
  return d;
}
function openRouter(timeout) {
  const d = mainRouter(), o = devices.connectionOptions(d);
  return drivers.openApi({ host: o.host, port: o.port || undefined, username: o.username, password: o.password, secure: d.method === 'mikrotik-ssl', timeout: timeout || 10000 });
}
// "/a/b/add k=v x="y z"" -> ['/a/b/add', '=k=v', '=x=y z'] for the API.
function apiWords(line) {
  const parts = line.match(/(?:[^\s"]+|"[^"]*")+/g) || [];
  return [parts[0]].concat(parts.slice(1).map((p) => '=' + p.replace(/="([^"]*)"$/, '=$1')));
}
const MENUS = ['/ip/firewall/nat', '/ip/firewall/mangle', '/ip/firewall/address-list', '/ip/route', '/routing/table', '/interface/pppoe-client'];
async function cleanup(session, version) {
  for (const m of MENUS) {
    if (m === '/routing/table' && Number(version) === 6) continue;
    const items = await session.run([m + '/print', '?comment=' + model.COMMENT]).catch(() => []);
    for (const it of items) if (it['.id']) await session.run([m + '/remove', '=.id=' + it['.id']]).catch(() => {});
  }
}
async function versionOf(session) { const r = await session.run(['/system/resource/print']); return /^6\./.test(String((r[0] || {}).version || '')) ? 6 : 7; }

// Follow redirects from here so the router fetches the final address (its host must be in the test list).
function finalUrl(url) {
  return new Promise((resolve) => {
    let hops = 0;
    (function head(u) {
      let p; try { p = new URL(u); } catch (e) { return resolve(url); }
      const req = (p.protocol === 'http:' ? http : https).request(u, { method: 'HEAD', timeout: 5000 }, (res) => {
        res.resume();
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && hops++ < 5) head(new URL(res.headers.location, u).toString()); else resolve(u);
      });
      req.on('error', () => resolve(u)); req.on('timeout', () => { req.destroy(); resolve(u); }); req.end();
    })(url);
  });
}

// Read-only preview of what a router run adds.
async function planRouter() {
  const d = mainRouter(), s = getSettings(), acc = account();
  if (!acc) throw new Error('Enter the PPPoE test account from your provider first.');
  if (!s.port) throw new Error('Choose the port that faces your provider.');
  let version = 7, session = null;
  try { session = await openRouter(); version = await versionOf(session); } catch (e) { throw new Error('Could not read the main router (' + String((e && e.message) || 'error').slice(0, 60) + ').'); } finally { if (session) session.close(); }
  const lines = model.routerScript({ version, port: s.port, user: acc.user }).concat([model.markLine('')]);
  return { ok: true, router: { id: d.id, name: d.name, ip: d.ip }, version, writeOn: provision.settings().allowWrite, commands: lines.map((l) => ({ cmd: l.cmd, why: l.why })), cleanup: model.cleanupScript(version) };
}

const runRouter = guard(async (opts) => {
  opts = opts || {};
  if (!provision.settings().allowWrite) throw new Error('Writing to routers is switched off. An admin can switch it on in Settings (Device setup).');
  const d = mainRouter(), s = getSettings(), acc = account();
  if (!acc) throw new Error('Enter the PPPoE test account from your provider first.');
  if (!s.port) throw new Error('Choose the port that faces your provider.');
  const seconds = opts.seconds || 8, warmupMs = opts.warmupMs == null ? 1000 : opts.warmupMs, streams = opts.streams || 3;
  startProgress('router', s.paths);
  setPhase('Reading the main router…');
  const urls = await Promise.all(s.paths.map((p) => (p.url ? drivers.finalUrl(p.url) : '')));
  const session = await openRouter(30000);
  let version = 7, safe = null, lost = false;
  const results = [];
  try {
    version = await versionOf(session);
    await cleanup(session, version); // leftovers from a run that was cut short (before safe mode existed)
    // Every change goes through a safe-mode terminal: if the router loses contact, RouterOS undoes it all by itself.
    const o = devices.connectionOptions(d);
    setPhase('Opening safe mode…');
    try { safe = await drivers.openSafe({ host: o.host, port: Number(d.sshPort) || 22, username: o.username, password: o.password }); }
    catch (e) { throw new Error('Router checks run in RouterOS safe mode, over SSH. ' + (e && e.kind === 'safe' ? e.message : 'TowerDesk could not open SSH on ' + d.name + ': switch on IP → Services → ssh for this login, then try again.')); }
    const lines = model.routerScript({ version, port: s.port, user: acc.user, password: acc.password });
    setPhase('Starting the PPPoE test session (safe mode)…');
    for (const l of lines) await safe.run(l.send, l.cmd);
    // wait for the test session to come up
    let up = false;
    for (let i = 0; i < 20 && !up; i++) {
      const r = await session.run(['/interface/pppoe-client/print', '?name=' + model.IFACE]).catch(() => []);
      up = !!(r[0] && String(r[0].running) === 'true');
      if (!up) await drivers.sleep(1000);
    }
    if (!up) throw new Error('The PPPoE test session did not come up. Check the test account and the port that faces the provider.');
    // The test downloads leave from the test session's own address; only that traffic is sent through it.
    const addr = await session.run(['/ip/address/print', '?interface=' + model.IFACE]).catch(() => []);
    const src = String((addr[0] || {}).address || '').split('/')[0];
    await safe.run(model.markLine(src).send);
    setPhase('');
    for (let i = 0; i < s.paths.length; i++) {
      const p = s.paths[i];
      if (!p.url) continue; // no test file set for this path yet
      setStep(p.key, 'running');
      const url = withNonce(urls[i], p.key === 'intl');
      const fetchers = [];
      try {
        for (let k = 0; k < streams; k++) {
          const f = await openRouter(seconds * 1000 + 15000);
          fetchers.push(f);
          // A file that ends before the time is up is fetched again; one that fails three times in a row stops.
          (async () => {
            let failures = 0;
            while (!f.stopped && failures < 3) {
              try { await f.run(['/tool/fetch', '=url=' + url, '=keep-result=no', '=check-certificate=no', '=src-address=' + src]); failures = 0; }
              catch (e) { failures++; if (!f.stopped) await drivers.sleep(300); }
            }
          })();
        }
        await drivers.sleep(warmupMs);
        const b1 = await rxBytes(session), t1 = drivers.now();
        await drivers.sleep(seconds * 1000 - warmupMs);
        const b2 = await rxBytes(session), t2 = drivers.now();
        const bytes = Math.max(0, b2 - b1);
        results.push(bytes > 0 ? { key: p.key, ok: true, bytes, ms: t2 - t1, mbps: model.mbps(bytes, t2 - t1), host: model.hostOf(url) } : { key: p.key, ok: false, error: 'Nothing came through the test session', host: model.hostOf(url) });
      } catch (e) {
        results.push({ key: p.key, ok: false, error: String((e && e.message) || 'failed').slice(0, 100) });
      } finally { fetchers.forEach((f) => { f.stopped = true; try { f.close(); } catch (e) { /* closed */ } }); }
      const last = results[results.length - 1];
      setStep(p.key, last.ok ? 'done' : 'failed', last.ok ? last.mbps : null);
    }
    setPhase('Leaving safe mode: undoing the test settings…');
  } catch (e) {
    lost = !!(safe && safe.lost) || /stopped answering|ECONNRESET|closed|timeout/i.test(String(e && e.message));
    if (lost) { const err = new Error('The main router stopped answering during the test. It ran in safe mode, so RouterOS undoes the test settings by itself (usually within a minute). If ' + d.name + ' does not come back in a few minutes, check it on site: the test session may have upset its configuration.'); err.lost = true; throw err; }
    throw e;
  } finally {
    if (safe) await safe.undo().catch(() => {});
    await cleanup(session, version).catch(() => {}); // belt and braces: anything tagged is removed
    session.close();
  }
  return addRun({ at: new Date().toISOString(), mode: 'router', router: { id: d.id, name: d.name }, onPppoe: true, paths: s.paths, results: results.map(cleanResult) });
});
async function rxBytes(session) {
  const r = await session.run(['/interface/print', '?name=' + model.IFACE, '=.proplist=rx-byte']);
  return Number((r[0] || {})['rx-byte']) || 0;
}

let drivers = {
  openApi: (o) => mikrotik.Session.open(o),
  sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  now: () => Date.now(),
  measure: measureUrl,
  pppoeActive,
  proveIps,
  openSafe: (o) => require('./transports/mikrotik-safe').openSafe(o),
  finalUrl
};

module.exports = { getSettings, setSettings, history, addRun, measureUrl, pppoeActive, proveIps, inList, runLaptop, planRouter, runRouter, apiWords, progress: progressNow, _account: account, _use: (d) => { drivers = Object.assign({}, drivers, d); } };
