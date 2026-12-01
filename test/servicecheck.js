// "Is it down?" service check: how a probe and a service become a result, the status feeds, the overall line,
// settings and history (pure model), then whole runs with fake DNS / HTTPS / feeds. Nothing here touches the network.
process.env.TOWERDESK_DATA_DIR = require('path').join(require('os').tmpdir(), 'towerdesk-test-servicecheck-' + process.pid);
const assert = require('assert');
const fs = require('fs');
const M = require('../public/servicecheck-model.js');
const sc = require('../src/servicecheck');

let fails = 0;
async function check(name, fn) { try { await fn(); console.log('pass  ' + name); } catch (e) { fails++; console.log('FAIL  ' + name + '\n      ' + e.message); } }
const ok = (host, ms, status) => ({ host, dns: 'ok', ip: '1.2.3.4', status: status || 200, ms: ms || 100, error: '' });
const fail = (host, error, dnsState) => ({ host, dns: dnsState || 'ok', ip: dnsState === 'fail' ? '' : '1.2.3.4', status: null, ms: 6000, error });
const R = (key, state) => ({ key, state });

(async () => {
  // ---------- one address ----------
  await check('any HTTP answer is reachable, even a redirect or 404', () => {
    [200, 301, 302, 403, 404, 503].forEach((s) => assert.strictEqual(M.classifyProbe(ok('a', 10, s)).reachable, true, 'status ' + s));
  });
  await check('DNS failure, refused, cut, TLS failure and timeout are not reachable', () => {
    assert.deepStrictEqual(M.classifyProbe(fail('a', 'ENOTFOUND', 'fail')), { reachable: false, kind: 'dns' });
    assert.strictEqual(M.classifyProbe(fail('a', 'ECONNREFUSED')).kind, 'refused');
    assert.strictEqual(M.classifyProbe(fail('a', 'ECONNRESET')).kind, 'reset');
    assert.strictEqual(M.classifyProbe(fail('a', 'ERR_TLS_CERT_ALTNAME_INVALID')).kind, 'tls');
    assert.strictEqual(M.classifyProbe(fail('a', 'UNABLE_TO_VERIFY_LEAF_SIGNATURE')).kind, 'tls');
    assert.strictEqual(M.classifyProbe(fail('a', 'TIMEOUT')).kind, 'timeout');
    assert.strictEqual(M.classifyProbe(fail('a', 'DEADLINE')).kind, 'timeout');
    assert.strictEqual(M.classifyProbe(fail('a', 'EHOSTUNREACH')).kind, 'nonet');
  });

  // ---------- one service ----------
  await check('two-hostname rule: one address failing is not a false alarm', () => {
    const c = M.classifyService([ok('a', 300), fail('b', 'ECONNRESET')], null);
    assert.strictEqual(c.state, 'ok'); assert.strictEqual(c.reason, 'works-one'); assert.strictEqual(c.ms, 300); assert.strictEqual(c.answered, 1);
    assert.strictEqual(M.classifyService([ok('a', 300), ok('b', 200)], null).reason, 'works');
    assert.strictEqual(M.classifyService([ok('a', 300), ok('b', 200)], null).ms, 200);
  });
  await check('both addresses failing is "not reachable", with the reason', () => {
    const c = M.classifyService([fail('a', 'TIMEOUT'), fail('b', 'TIMEOUT')], null);
    assert.strictEqual(c.state, 'unreachable'); assert.strictEqual(c.reason, 'timeout'); assert.strictEqual(c.ms, null);
    assert.strictEqual(M.classifyService([fail('a', 'ENOTFOUND', 'fail'), fail('b', 'ENOTFOUND', 'fail')], null).reason, 'dns');
    // mixed: DNS on one, a cut connection on the other -> the more telling reason (the cut)
    assert.strictEqual(M.classifyService([fail('a', 'ENOTFOUND', 'fail'), fail('b', 'ECONNRESET')], null).reason, 'reset');
  });
  await check('reachable but very slow is "slow"', () => {
    const c = M.classifyService([ok('a', M.SLOW_MS + 500), ok('b', M.SLOW_MS + 900)], null);
    assert.strictEqual(c.state, 'slow'); assert.strictEqual(c.ms, M.SLOW_MS + 500);
  });
  await check('nothing tried is "unknown"', () => {
    assert.strictEqual(M.classifyService([{ host: 'a', skipped: true }, { host: 'b', skipped: true }], null).state, 'unknown');
  });
  await check('an official "down" wins, and says whether it still works from here', () => {
    const a = M.classifyService([ok('a'), ok('b')], { state: 'down', text: 'API down' });
    assert.strictEqual(a.state, 'reported'); assert.strictEqual(a.reason, 'feed-down-works');
    const b = M.classifyService([fail('a', 'TIMEOUT'), fail('b', 'TIMEOUT')], { state: 'down', text: 'API down' });
    assert.strictEqual(b.state, 'reported'); assert.strictEqual(b.reason, 'feed-down');
    assert.strictEqual(M.classifyService([ok('a'), ok('b')], { state: 'note', text: 'Web slow' }).state, 'ok');
  });

  // ---------- status feeds ----------
  const cf = M.FEEDS.cloudflare, dc = M.FEEDS.discord;
  const page = (components, indicator, incidents) => ({ status: { indicator: indicator || 'none', description: 'x' }, components, incidents: incidents || [] });
  await check('Cloudflare: worldwide "minor" noise and Dashboard incidents are ignored; only Iraq counts', () => {
    const j = page([{ name: 'Baghdad, Iraq - (BGW)', status: 'operational' }, { name: 'Paris, France - (CDG)', status: 'major_outage' }, { name: 'Dashboard', status: 'partial_outage' }], 'minor',
      [{ name: 'Cloudflare Dashboard and Cloudflare API service issues', impact: 'major', status: 'investigating' }, { name: 'AI Gateway errors', impact: 'minor', status: 'investigating' }]);
    assert.strictEqual(M.parseStatuspage(j, cf).state, 'ok');
    const down = M.parseStatuspage(page([{ name: 'Baghdad, Iraq - (BGW)', status: 'major_outage' }, { name: 'Basra, Iraq - (BSR)', status: 'operational' }]), cf);
    assert.strictEqual(down.state, 'down'); assert.ok(/^Baghdad, Iraq down$/.test(down.text), down.text);
    assert.strictEqual(M.parseStatuspage(page([{ name: 'Erbil, Iraq - (EBL)', status: 'under_maintenance' }]), cf).state, 'note');
    assert.strictEqual(M.parseStatuspage(page([], 'critical'), cf).state, 'down');
  });
  await check('Discord: a core part down or a major incident counts; a voice region or degraded part does not', () => {
    assert.strictEqual(M.parseStatuspage(page([{ name: 'API', status: 'operational' }, { name: 'Brazil', status: 'major_outage', group_id: 'v' }]), dc).state, 'ok');
    assert.strictEqual(M.parseStatuspage(page([{ name: 'Gateway', status: 'partial_outage' }]), dc).state, 'down');
    assert.strictEqual(M.parseStatuspage(page([{ name: 'API', status: 'degraded_performance' }]), dc).state, 'note');
    assert.strictEqual(M.parseStatuspage(page([], 'minor', [{ name: 'Some minor thing', impact: 'minor', status: 'investigating' }]), dc).state, 'ok');
    assert.strictEqual(M.parseStatuspage(page([], 'major', [{ name: 'Messages failing', impact: 'major', status: 'identified' }]), dc).text, 'Messages failing');
    assert.strictEqual(M.parseStatuspage(page([], 'none', [{ name: 'Old', impact: 'critical', status: 'resolved' }]), dc).state, 'ok');
    assert.strictEqual(M.parseStatuspage({ components: [{ name: 'Voice', group: true, status: 'major_outage' }] }, dc).state, 'ok');
  });

  // ---------- overall line and history row ----------
  await check('overall: all fine, some not reachable, nothing answers', () => {
    assert.deepStrictEqual(M.overall([R('youtube', 'ok'), R('tiktok', 'ok')]).kind, 'all-ok');
    const o = M.overall([R('youtube', 'ok'), R('tiktok', 'unreachable'), R('discord', 'reported'), R('steam', 'slow')]);
    assert.strictEqual(o.kind, 'some'); assert.strictEqual(o.tone, 'bad'); assert.strictEqual(o.others, 1);
    assert.deepStrictEqual(o.lines.map((l) => l.kind + ':' + l.names.join(',')), ['reported:Discord', 'unreachable:TikTok', 'slow:Steam']);
    assert.strictEqual(M.overall([R('youtube', 'unreachable'), R('tiktok', 'unreachable')]).kind, 'offline');
    assert.strictEqual(M.overall([R('steam', 'slow'), R('youtube', 'ok')]).tone, 'warn');
    assert.strictEqual(M.overall([]).kind, 'none-on');
    assert.deepStrictEqual(M.summary([R('youtube', 'ok'), R('tiktok', 'unreachable')]), { kind: 'some', parts: [{ kind: 'unreachable', n: 1 }] });
  });
  await check('every service has two hostnames, a Downdetector link and a unique key', () => {
    const keys = {};
    M.SERVICES.forEach((s) => { assert.ok(!keys[s.key], s.key); keys[s.key] = 1; assert.strictEqual(s.hosts.length, 2, s.key); assert.ok(/^https:\/\/downdetector\.com\//.test(s.downdetector), s.key); if (s.feed) assert.ok(M.FEEDS[s.feed], s.key); });
    assert.ok(M.SERVICES.length >= 12);
  });

  // ---------- settings ----------
  await check('settings are checked: known keys, true/false only, at least one on', () => {
    assert.ok(!M.validateSettings(null).ok); assert.ok(!M.validateSettings({ on: [] }).ok);
    assert.ok(M.validateSettings({ on: { nosuch: true } }).errors.nosuch);
    assert.ok(M.validateSettings({ on: { youtube: 'yes' } }).errors.youtube);
    assert.ok(M.validateSettings({ on: { youtube: false } }).ok);
    const off = {}; M.SERVICES.forEach((s) => { off[s.key] = false; });
    const r = sc.setSettings({ on: off }); assert.ok(!r.ok); assert.ok(r.errors.on);
    const s = sc.setSettings({ on: { telegram: false } });
    assert.ok(s.ok); assert.strictEqual(s.settings.services.find((x) => x.key === 'telegram').on, false);
    assert.strictEqual(sc.getSettings().services.find((x) => x.key === 'youtube').on, true);
  });

  // ---------- whole runs with fakes ----------
  const fakeNet = (rule) => sc._use({
    lookup: async (host) => { const r = rule(host); if (r === 'dns') throw Object.assign(new Error('x'), { code: 'ENOTFOUND' }); return { address: '10.0.0.1', family: 4 }; },
    request: (host) => { const r = rule(host); if (r === 'hang') return new Promise(() => {}); if (typeof r === 'string') return Promise.reject(Object.assign(new Error(r), { code: r })); return Promise.resolve({ status: r || 200 }); },
    getJson: async (url) => /cloudflare/.test(url) ? page([{ name: 'Baghdad, Iraq - (BGW)', status: 'operational' }], 'minor') : page([{ name: 'API', status: 'major_outage' }])
  });
  await check('a run: blocked service, half-blocked service, official outage, switched-off service', async () => {
    fakeNet((h) => /telegram/.test(h) ? 'ECONNRESET' : h === 'www.tiktok.com' ? 'dns' : h === 'i.ytimg.com' ? 'TIMEOUT' : 302);
    sc.setSettings({ on: { telegram: true, netflix: false } });
    const run = await sc.run({ deadlineMs: 2000, timeoutMs: 500 });
    const get = (k) => run.results.find((r) => r.key === k);
    assert.strictEqual(get('telegram').state, 'unreachable'); assert.strictEqual(get('telegram').reason, 'reset');
    assert.strictEqual(get('tiktok').state, 'ok'); assert.strictEqual(get('tiktok').reason, 'works-one');
    assert.strictEqual(get('youtube').reason, 'works-one');
    assert.strictEqual(get('discord').state, 'reported');
    assert.strictEqual(get('cloudflare').state, 'ok');
    assert.ok(!get('netflix'), 'switched off is not checked');
    assert.strictEqual(get('tiktok').hosts[0].dns, 'fail'); assert.strictEqual(get('tiktok').hosts[1].ip, '10.0.0.1');
    assert.strictEqual(sc.history()[0].at, run.at);
  });
  await check('a run stops at the deadline: addresses that hang count as "no answer in time"', async () => {
    fakeNet((h) => /steam/.test(h) ? 'hang' : 200);
    const t = Date.now();
    const run = await sc.run({ deadlineMs: 400, timeoutMs: 5000 });
    assert.ok(Date.now() - t < 1500, 'took ' + (Date.now() - t));
    const s = run.results.find((r) => r.key === 'steam');
    assert.strictEqual(s.state, 'unreachable'); assert.strictEqual(s.reason, 'timeout');
  });
  await check('a probe times out on its own after its timeout', async () => {
    sc._use({ lookup: async () => ({ address: '10.0.0.1' }), request: () => new Promise((res, rej) => setTimeout(() => rej(Object.assign(new Error('TIMEOUT'), { code: 'TIMEOUT' })), 50)) });
    const p = await sc.probeHost('x.test', 100);
    assert.strictEqual(p.dns, 'ok'); assert.strictEqual(p.error, 'TIMEOUT'); assert.strictEqual(M.classifyProbe(p).kind, 'timeout');
  });
  await check('only one check at a time', async () => {
    fakeNet(() => 200);
    const a = sc.run({ deadlineMs: 300 });
    await assert.rejects(sc.run(), (e) => e.status === 409);
    await a;
  });
  await check('history keeps the last 50 checks, newest first', () => {
    for (let i = 0; i < 60; i++) sc.addRun({ at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(), ms: 1, results: [] });
    const h = sc.history();
    assert.strictEqual(h.length, M.MAX_RUNS); assert.ok(h[0].at > h[1].at);
    assert.strictEqual(M.capHistory(new Array(80).fill(1)).length, 50);
  });

  fs.rmSync(process.env.TOWERDESK_DATA_DIR, { recursive: true, force: true });
  console.log(fails ? fails + ' failed' : 'all passed');
  process.exit(fails ? 1 : 0);
})();
