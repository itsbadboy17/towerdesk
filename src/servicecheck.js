// "Is it down?" service check. Runs only when the owner presses "Check now" (it uses the internet; nothing runs in
// the background). Each switched-on service: a DNS lookup of two of its hostnames, then an HTTPS request to the
// address it resolved to, plus its official status feed where one exists (see public/servicecheck-model.js).
// The whole check takes at most about 10 seconds. The last 50 checks are kept in data/servicecheck.json.
// The network parts are drivers, replaced in tests with _use({...}), so tests never touch the network.
const fs = require('fs');
const path = require('path');
const https = require('https');
const dns = require('dns');
const { dataDir } = require('./paths');
const model = require('../public/servicecheck-model.js');

const FILE = () => path.join(dataDir(), 'servicecheck.json');

// ---------------- settings and history ----------------
function load() { try { const v = JSON.parse(fs.readFileSync(FILE(), 'utf8')); return v && typeof v === 'object' ? v : {}; } catch (e) { return {}; } }
function save(v) { const f = FILE(); fs.mkdirSync(path.dirname(f), { recursive: true }); const t = f + '.tmp'; fs.writeFileSync(t, JSON.stringify(v, null, 2)); fs.renameSync(t, f); }
function services() { const on = model.enabledMap(load().on); return model.SERVICES.map((s) => ({ key: s.key, name: s.name, hosts: s.hosts.slice(), feed: s.feed ? model.FEEDS[s.feed].page : '', downdetector: s.downdetector, on: on[s.key] })); }
function getSettings() { return { services: services() }; }
function setSettings(input) {
  const r = model.validateSettings(input);
  if (!r.ok) return r;
  const v = load(), on = Object.assign(model.enabledMap(v.on), r.clean);
  if (!Object.keys(on).some((k) => on[k])) return { ok: false, errors: { on: 'Switch on at least one service.' } };
  v.on = on; save(v);
  return { ok: true, settings: getSettings() };
}
function history() { return (load().runs || []).slice(); }
function addRun(run) { const v = load(); v.runs = model.capHistory([run].concat(v.runs || []), model.MAX_RUNS); save(v); return run; }

// ---------------- the network (drivers) ----------------
function withTimeout(p, ms, code) {
  let t; const timer = new Promise((resolve, reject) => { t = setTimeout(() => reject(Object.assign(new Error(code), { code })), ms); });
  return Promise.race([p, timer]).finally(() => clearTimeout(t));
}
// DNS through Windows (like a browser). The address is then used for the HTTPS request, so we know which one answered.
function lookup(host, ms) { return withTimeout(dns.promises.lookup(host, { family: 0 }), ms, 'DNSTIMEOUT'); }
// An HTTPS GET to `ip` for `host` (certificate checked for `host`); resolves on the response headers, then drops the body.
function request(host, ip, ms) {
  return new Promise((resolve, reject) => {
    let done = false;
    const end = (fn, v) => { if (done) return; done = true; clearTimeout(t); fn(v); };
    const req = https.request({ host: ip, servername: host, path: '/', method: 'GET', agent: false, headers: { Host: host, 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) TowerDesk', Accept: '*/*' } }, (res) => {
      end(resolve, { status: res.statusCode }); res.destroy();
    });
    const t = setTimeout(() => { const e = Object.assign(new Error('TIMEOUT'), { code: 'TIMEOUT' }); req.destroy(e); end(reject, e); }, ms);
    req.on('error', (e) => end(reject, e));
    req.end();
  });
}
function getJson(url, ms) {
  return new Promise((resolve, reject) => {
    const req = https.get(url, { timeout: ms, headers: { 'User-Agent': 'TowerDesk', Accept: 'application/json' } }, (res) => {
      if (res.statusCode !== 200) { res.resume(); return reject(new Error('HTTP ' + res.statusCode)); }
      let body = ''; res.setEncoding('utf8');
      res.on('data', (c) => { body += c; if (body.length > 3e6) req.destroy(new Error('too big')); });
      res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
    });
    req.on('timeout', () => req.destroy(new Error('timeout'))); req.on('error', reject);
  });
}
let drivers = { lookup, request, getJson, now: () => Date.now() };

// One address: DNS, then HTTPS. Never throws; the whole thing stays inside TIMEOUT_MS.
async function probeHost(host, timeoutMs) {
  const total = timeoutMs || model.TIMEOUT_MS, t0 = drivers.now();
  const out = { host, dns: 'fail', ip: '', status: null, ms: null, error: '' };
  try {
    const a = await drivers.lookup(host, Math.min(3000, total));
    out.dns = 'ok'; out.ip = String((a && a.address) || a || '');
  } catch (e) { out.error = String((e && e.code) || 'ENOTFOUND'); out.ms = drivers.now() - t0; return out; }
  const t1 = drivers.now();
  try {
    const r = await drivers.request(host, out.ip, Math.max(500, total - (t1 - t0)));
    out.status = r.status; out.ms = drivers.now() - t0;
  } catch (e) { out.error = String((e && e.code) || (e && e.message) || 'error').slice(0, 40); out.ms = drivers.now() - t0; }
  return out;
}
// Runs `jobs` (functions returning promises) with at most `limit` at once.
function pool(jobs, limit) {
  const results = new Array(jobs.length); let next = 0;
  const worker = async () => { while (next < jobs.length) { const i = next++; results[i] = await jobs[i](); } };
  return Promise.all(Array.from({ length: Math.min(limit, jobs.length) }, worker)).then(() => results);
}
async function readFeed(key) {
  const f = model.FEEDS[key];
  try { return model.parseStatuspage(await drivers.getJson(f.url, model.TIMEOUT_MS), f); }
  catch (e) { return { state: 'unknown', text: '' }; }
}

// ---------------- one check ----------------
let running = null;
function run(opts) {
  if (running) return Promise.reject(Object.assign(new Error('A check is already running.'), { status: 409 }));
  running = doRun(opts || {}).finally(() => { running = null; });
  return running;
}
async function doRun(opts) {
  const start = drivers.now(), on = model.enabledMap(load().on);
  const list = model.SERVICES.filter((s) => on[s.key]);
  const deadline = opts.deadlineMs || model.DEADLINE_MS, timeout = opts.timeoutMs || model.TIMEOUT_MS;
  // Every address gets a slot; one not finished by the deadline counts as "no answer in time".
  const slots = [];
  list.forEach((s) => s.hosts.forEach((h) => slots.push({ key: s.key, host: h, result: null, started: false })));
  const jobs = slots.map((sl) => () => { sl.started = true; return probeHost(sl.host, timeout).then((r) => { sl.result = r; }); });
  const feedKeys = list.filter((s) => s.feed).map((s) => s.feed);
  const feeds = {};
  const feedJob = Promise.all(feedKeys.map((k) => readFeed(k).then((r) => { feeds[k] = r; })));
  let timer;
  const stop = new Promise((resolve) => { timer = setTimeout(resolve, deadline); });
  await Promise.race([Promise.all([pool(jobs, opts.concurrency || model.CONCURRENCY), feedJob]), stop]);
  clearTimeout(timer);
  const results = list.map((s) => {
    const probes = slots.filter((sl) => sl.key === s.key).map((sl) => sl.result || (sl.started ? { host: sl.host, dns: 'ok', ip: '', status: null, ms: null, error: 'DEADLINE' } : { host: sl.host, skipped: true }));
    const feed = s.feed ? (feeds[s.feed] || { state: 'unknown', text: '' }) : null;
    const c = model.classifyService(probes, feed);
    return Object.assign({ key: s.key }, c, { hosts: probes.map((p) => ({ host: p.host, dns: p.skipped ? '' : p.dns, ip: p.ip || '', status: p.status == null ? null : p.status, ms: p.ms == null ? null : p.ms, error: p.error || (p.skipped ? 'not checked' : '') })) });
  });
  const run = { at: new Date(start).toISOString(), ms: drivers.now() - start, results };
  return addRun(run);
}

module.exports = { getSettings, setSettings, history, addRun, run, probeHost, pool, isRunning: () => !!running, _use: (d) => { drivers = Object.assign({}, drivers, d); } };
