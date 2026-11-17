// Speed check: the maths, the verdicts and the router commands (pure model), then storage, the laptop
// measurement against a local paced server, and the router run against a fake RouterOS session.
process.env.TOWERDESK_DATA_DIR = require('path').join(require('os').tmpdir(), 'towerdesk-test-speedcheck-' + process.pid);
const assert = require('assert');
const M = require('../public/speedcheck-model.js');

let fails = 0;
async function check(name, fn) { try { await fn(); console.log('pass  ' + name); } catch (e) { fails++; console.log('FAIL  ' + name + '\n      ' + e.message); } }

// Every path with a test file (two defaults ship empty until confirmed on a real line).
const P = (over) => M.DEFAULT_PATHS.map((p) => Object.assign({}, p, { url: p.url || 'https://files.example.test/' + p.key + '.bin' }, (over || {})[p.key] || {}));
const R = (key, mbps, extra) => Object.assign({ key, ok: true, mbps, confirmed: true }, extra || {});

(async () => {
  // ---------- the model ----------
  await check('speed maths: bytes and time to Mb/s, rounded the way the owner reads it', () => {
    assert.strictEqual(M.mbps(15e6, 8000), 15);
    assert.strictEqual(M.mbps(0, 0), 0);
    assert.strictEqual(M.roundMbps(1.84), 1.8); assert.strictEqual(M.roundMbps(14.6), 15); assert.strictEqual(M.roundMbps(9.96), 10);
  });
  await check('the default paths are the five the provider limits', () => {
    assert.deepStrictEqual(M.DEFAULT_PATHS.map((p) => p.key), ['ggc', 'fna', 'akamai', 'cloudflare', 'intl']);
    assert.ok(M.validatePaths(M.DEFAULT_PATHS).ok);
  });
  await check('path settings are checked: web address, speed range, address-list name', () => {
    const bad = (o) => M.validatePaths(P({ ggc: o })).errors.ggc;
    assert.ok(bad({ url: 'ftp://x/y' })); assert.ok(bad({ url: 'https://a b' })); assert.ok(bad({ url: 'https://x/"y' }));
    assert.ok(bad({ expectedMbps: 0 })); assert.ok(bad({ expectedMbps: 20000 })); assert.ok(bad({ addressList: 'GGC list' }));
    const c = M.validatePaths(P({ ggc: { expectedMbps: '15', addressList: 'GGC' } })).clean;
    assert.strictEqual(c[0].expectedMbps, 15); assert.strictEqual(c[0].addressList, 'GGC');
    assert.strictEqual(M.validatePaths(P({ ggc: { expectedMbps: '' } })).clean[0].expectedMbps, null);
  });
  await check('with expected speeds: full speed is fine, well below is the provider', () => {
    const paths = P({ ggc: { expectedMbps: 15 }, akamai: { expectedMbps: 15 } });
    const v = M.verdict(paths, [R('ggc', 14.6), R('fna', 15), R('akamai', 6), R('cloudflare', 15), R('intl', 1.7)]);
    assert.strictEqual(v.rows.find((r) => r.key === 'ggc').state, 'ok');
    assert.strictEqual(v.rows.find((r) => r.key === 'akamai').state, 'low');
    assert.strictEqual(v.overall, 'provider-low'); assert.ok(/Akamai/.test(v.sentence));
  });
  await check('without expected speeds: a cache path far below the other caches stands out', () => {
    const v = M.verdict(P(), [R('ggc', 15), R('fna', 14.8), R('akamai', 4), R('cloudflare', 15.2), R('intl', 14.9)]);
    assert.strictEqual(v.rows.find((r) => r.key === 'akamai').state, 'below-others');
    assert.strictEqual(v.overall, 'provider-low');
  });
  await check('without expected speeds: international slower than the cache is normal, not a provider fault', () => {
    const v = M.verdict(P(), [R('ggc', 33), R('fna', 30), R('akamai', 31), R('cloudflare', 0.6), R('intl', 1.8)]);
    assert.strictEqual(v.rows.find((r) => r.key === 'intl').state, 'measured');
    assert.strictEqual(v.rows.find((r) => r.key === 'cloudflare').state, 'measured');
    assert.strictEqual(v.overall, 'unjudged'); assert.ok(/provider gives/.test(v.sentence));
  });
  await check('with every expected speed met, the provider side is fine', () => {
    const paths = P({ ggc: { expectedMbps: 15 }, fna: { expectedMbps: 15 }, akamai: { expectedMbps: 15 }, cloudflare: { expectedMbps: 15 }, intl: { expectedMbps: 1.8 } });
    const all = M.verdict(paths, [R('ggc', 15), R('fna', 14.8), R('akamai', 15), R('cloudflare', 15.2), R('intl', 1.75)]);
    assert.strictEqual(all.overall, 'provider-ok'); assert.ok(/customer|your network/i.test(all.sentence));
  });
  await check('a download from an unconfirmed place is never blamed on the provider', () => {
    const paths = P({ akamai: { expectedMbps: 15 } });
    const v = M.verdict(paths, [R('ggc', 15), R('fna', 15), R('akamai', 3, { confirmed: false }), R('cloudflare', 15), R('intl', 15)]);
    assert.strictEqual(v.rows.find((r) => r.key === 'akamai').state, 'unconfirmed');
    assert.notStrictEqual(v.overall, 'provider-low');
  });
  await check('a path with no test file yet is shown as not set, and does not spoil the verdict', () => {
    const paths = P({ fna: { url: '' }, cloudflare: { expectedMbps: 15 }, intl: { expectedMbps: 15 } });
    const v = M.verdict(paths, [R('ggc', 15), R('akamai', 15), R('cloudflare', 15), R('intl', 15)]);
    assert.strictEqual(v.rows.find((r) => r.key === 'fna').state, 'skipped');
    assert.strictEqual(v.overall, 'provider-ok'); assert.ok(/FNA/.test(v.sentence));
    assert.ok(M.validatePaths(paths).ok);
  });
  await check('a failed download says so and is not counted as slow', () => {
    const v = M.verdict(P(), [R('ggc', 15), { key: 'fna', ok: false, error: 'refused' }, R('akamai', 15), R('cloudflare', 15), R('intl', 15)]);
    assert.strictEqual(v.rows.find((r) => r.key === 'fna').state, 'failed');
    assert.strictEqual(v.overall, 'unclear');
  });
  await check('router commands (RouterOS 7): PPPoE client and its own table, all tagged, password masked', () => {
    const s = M.routerScript({ version: 7, port: 'ether1', user: 'test@isp' }).map((l) => l.cmd);
    assert.ok(s[0].startsWith('/interface/pppoe-client/add') && s[0].includes('add-default-route=no') && s[0].includes('password=••••••••') && s[0].includes('interface=ether1'));
    assert.ok(s.some((c) => c.startsWith('/routing/table/add')) && s.some((c) => c.includes('routing-table=td-speed')));
    s.forEach((c) => assert.ok(c.includes('comment="TowerDesk speed check"'), c));
  });
  await check('only traffic FROM the test session address is marked (never customers or TowerDesk itself)', () => {
    const l = M.markLine('10.99.99.50').cmd;
    assert.ok(l.includes('chain=output src-address=10.99.99.50 action=mark-routing new-routing-mark=td-speed')); assert.ok(l.includes('TowerDesk speed check'));
    assert.throws(() => M.markLine('10.0.0.1;x')); assert.ok(M.markLine('').cmd.includes('<test session address>'));
  });
  await check('router commands (RouterOS 6): routing mark instead of a routing table', () => {
    const s = M.routerScript({ version: 6, port: 'ether1', user: 'u' }).map((l) => l.cmd);
    assert.ok(!s.some((c) => c.includes('routing/table'))); assert.ok(s.some((c) => c.includes('routing-mark=td-speed')));
  });
  await check('the real password goes only into the command sent, never into the preview', () => {
    const s = M.routerScript({ version: 7, port: 'ether1', user: 'u', password: 'S3cret!x' });
    assert.ok(!s.some((l) => l.cmd.includes('S3cret')));
    assert.ok(s[0].send.includes('password=S3cret!x'));
  });
  await check('values that could add a second command are refused', () => {
    assert.throws(() => M.routerScript({ version: 7, port: 'ether1;/system reset', user: 'u', hosts: [] }));
    assert.throws(() => M.routerScript({ version: 7, port: 'ether1', user: 'u"x', hosts: [] }));
  });
  await check('cleanup removes everything tagged, in reverse order', () => {
    const c = M.cleanupScript(7);
    assert.ok(/nat/.test(c[0]) || /mangle/.test(c[0])); assert.ok(/pppoe-client/.test(c[c.length - 1]) || /routing\/table/.test(c[c.length - 1]));
    c.forEach((x) => assert.ok(x.includes('[find comment="TowerDesk speed check"]'), x));
    assert.ok(!M.cleanupScript(6).some((x) => /routing\/table/.test(x)));
  });
  await check('the text to send has every path and the verdict, and no password', () => {
    const run = { at: '2026-11-16T10:00:00Z', mode: 'laptop', paths: P({ ggc: { expectedMbps: 15 } }), results: [R('ggc', 14.6), R('fna', 15), R('akamai', 15), R('cloudflare', 15), R('intl', 1.7)] };
    const t = M.reportText(run, 'en');
    ['GGC', 'FNA', 'Akamai', 'Cloudflare', 'International'].forEach((n) => assert.ok(t.includes(n), n));
    assert.ok(t.includes('15')); assert.ok(!/password/i.test(t));
    assert.ok(M.reportText(run, 'ar').length > 20);
  });

  // ---------- storage ----------
  const S = require('../src/speedcheck');
  S._use({ outages: async () => null }); // the status feeds are never read in tests (one check below fakes the feed reader)
  const fs = require('fs');
  await check('settings keep the test account encrypted and never return the password', () => {
    const r = S.setSettings({ accountUser: 'test@isp', accountPassword: 'Pp-s3cret', port: 'ether1', paths: P({ ggc: { expectedMbps: 15 } }) });
    assert.ok(r.ok, JSON.stringify(r.errors));
    const g = S.getSettings();
    assert.strictEqual(g.hasAccount, true); assert.strictEqual(g.accountUser, 'test@isp'); assert.strictEqual(g.paths[0].expectedMbps, 15);
    assert.ok(!JSON.stringify(g).includes('Pp-s3cret'));
    const file = require('path').join(process.env.TOWERDESK_DATA_DIR, 'speedcheck.json');
    assert.ok(!fs.readFileSync(file, 'utf8').includes('Pp-s3cret'));
    S.setSettings({ accountUser: 'test@isp', accountPassword: '' });
    assert.strictEqual(S._account().password, 'Pp-s3cret', 'a blank password keeps the old one');
  });
  await check('a test file the owner cleared stays cleared (it does not fall back to the default)', () => {
    S.setSettings({ paths: P({ cloudflare: { url: '' } }) });
    assert.strictEqual(S.getSettings().paths.find((p) => p.key === 'cloudflare').url, '');
  });
  await check('bad settings come back as field errors', () => {
    const r = S.setSettings({ port: 'ether1;x', accountUser: 'a b' }); assert.strictEqual(r.ok, false); assert.ok(r.errors.port && r.errors.accountUser);
  });
  await check('history keeps the last 1000 runs (six weeks of hourly checks), newest first', () => {
    for (let i = 0; i < 1001; i++) S.addRun({ at: new Date(Date.UTC(2026, 0, 1) + i * 3600000).toISOString(), mode: 'laptop', paths: [], results: [] });
    const h = S.history(); assert.strictEqual(h.length, 1000); assert.strictEqual(h[0].at, new Date(Date.UTC(2026, 0, 1) + 1000 * 3600000).toISOString());
  });

  // ---------- A: measuring against a local server paced to about 16 Mb/s ----------
  const http = require('http');
  const paced = http.createServer((req, res) => {
    if (req.url.startsWith('/small')) { res.end(Buffer.alloc(100000)); return; }
    res.writeHead(200);
    // 2 MB/s = 16 Mb/s, paced by elapsed time (Windows timers fire every ~16 ms, not every 10)
    const t0 = Date.now(); let sent = 0;
    const t = setInterval(() => { const due = Math.floor((Date.now() - t0) * 2000) - sent; if (due > 0) { res.write(Buffer.alloc(due)); sent += due; } }, 10);
    res.on('close', () => clearInterval(t));
  });
  await new Promise((r) => paced.listen(0, '127.0.0.1', r));
  const base = 'http://127.0.0.1:' + paced.address().port;
  await check('a paced 16 Mb/s download measures about 16 Mb/s, from the address it connected to', async () => {
    const r = await S.measureUrl(base + '/big', { seconds: 3, streams: 1, warmupMs: 500 });
    assert.ok(r.ok); assert.ok(r.mbps > 12 && r.mbps < 19, 'measured ' + r.mbps); assert.strictEqual(r.ip, '127.0.0.1');
  });
  await check('a small file is fetched again and again, never reported faster than it came', async () => {
    const r = await S.measureUrl(base + '/small', { seconds: 1, streams: 1, warmupMs: 200 });
    assert.ok(r.ok); assert.ok(r.totalBytes >= 100000);
  });
  await check('a server that refuses is a plain error, not a speed', async () => {
    const r = await S.measureUrl('http://127.0.0.1:1/x', { seconds: 1, streams: 2, warmupMs: 100 });
    assert.strictEqual(r.ok, false); assert.ok(/refused/.test(r.error));
  });
  paced.close();

  // ---------- path proof ----------
  await check('an address is matched against a router address list (single address or range)', () => {
    const list = [{ address: '10.20.0.0/16' }, { address: '185.60.216.35' }];
    assert.ok(S.inList('10.20.5.9', list)); assert.ok(S.inList('185.60.216.35', list)); assert.ok(!S.inList('8.8.8.8', list)); assert.ok(!S.inList('', list));
  });
  await check('outage check: only Iraq data centres and delivery parts count, and Downdetector links are given', async () => {
    const real = require('../src/speedcheck');
    real._use({ getJson: async (url) => {
      if (/cloudflare/.test(url)) return { status: { indicator: 'minor', description: 'Partially Degraded Service' }, incidents: [], components: [{ name: 'Erbil, Iraq - (EBL)', status: 'under_maintenance' }, { name: 'Baghdad, Iraq - (BGW)', status: 'operational' }, { name: 'Arica, Chile - (ARI)', status: 'partial_outage' }] };
      if (/akamai/.test(url)) return { status: { indicator: 'minor' }, incidents: [], components: [{ name: 'Content Delivery', status: 'operational' }, { name: 'Chat', status: 'major_outage' }] };
      if (/google/.test(url)) return [{ end: '2026-01-01', external_desc: 'old' }];
      throw new Error('unexpected ' + url);
    } });
    const o = await real.outages();
    assert.strictEqual(o.cloudflare.state, 'issue'); assert.ok(/Erbil, Iraq under maintenance/.test(o.cloudflare.text)); assert.ok(!/Chile/.test(o.cloudflare.text));
    assert.strictEqual(o.akamai.state, 'ok', 'Akamai chat being down is not a delivery problem');
    assert.strictEqual(o.ggc.state, 'ok');
    assert.strictEqual(o.fna.state, 'none'); assert.ok(o.fna.downdetector.includes('downdetector.com/status/facebook'));
    real._use({ getJson: async () => { throw new Error('offline'); } });
    assert.strictEqual((await real.outages()).akamai.state, 'unknown', 'offline is unknown, never a problem');
  });
  await check('backup test files: saved (up to 4), and tried in order when the main one fails', async () => {
    const bad = S.setSettings({ paths: P({ ggc: { backups: ['ftp://nope'] } }) });
    assert.strictEqual(bad.ok, false);
    const ok = S.setSettings({ paths: P({ ggc: { url: 'http://main.test/f', backups: ['http://b1.test/f', '', 'http://b2.test/f', 'http://main.test/f', 'http://b3.test/f', 'http://b4.test/f', 'http://b5.test/f'] } }) });
    assert.ok(ok.ok);
    const g = S.getSettings().paths.find((p) => p.key === 'ggc');
    assert.deepStrictEqual(g.backups, ['http://b1.test/f', 'http://b2.test/f', 'http://b3.test/f', 'http://b4.test/f'], 'empty and duplicate dropped, at most 4 kept');
    const asked = [];
    S._use({ pppoeActive: async () => ({ active: true, name: 'T' }), proveIps: async () => ({}), measure: async (u) => { asked.push(u); return /main|b1/.test(u) ? { ok: false, error: 'refused' } : { ok: true, mbps: 30, bytes: 1, ms: 1, ip: '10.20.0.1', host: 'x' }; } });
    const run = await S.runLaptop();
    const r = run.results.find((x) => x.key === 'ggc');
    assert.strictEqual(r.ok, true); assert.strictEqual(r.file, 2, 'the second backup answered'); assert.strictEqual(r.files, 5);
    assert.deepStrictEqual(asked.filter((u) => /\.test\//.test(u)), ['http://main.test/f', 'http://b1.test/f', 'http://b2.test/f'], 'stops at the first that works');
    S.setSettings({ paths: P() });
  });
  await check('a laptop run marks a download outside its address list as not confirmed', async () => {
    S._use({ pppoeActive: async () => ({ active: true, name: 'Test PPPoE' }), measure: async (u) => ({ ok: true, mbps: 15, bytes: 1, ms: 1, ip: /fna|whatsapp/.test(u) ? '8.8.8.8' : '10.20.0.1', host: 'x' }), proveIps: async (checks) => { const o = {}; checks.forEach((c) => { if (c.addressList) o[c.ip] = c.ip.startsWith('10.20.'); }); return o; } });
    S.setSettings({ paths: P({ fna: { addressList: 'FNA' }, ggc: { addressList: 'GGC' } }) });
    const run = await S.runLaptop();
    assert.strictEqual(run.onPppoe, true);
    assert.strictEqual(run.results.find((r) => r.key === 'fna').confirmed, false);
    assert.strictEqual(run.results.find((r) => r.key === 'ggc').confirmed, true);
    assert.ok(!JSON.stringify(run).includes('Pp-s3cret'));
  });
  await check('paths are checked one at a time: the others wait, finished ones are done', async () => {
    const seen = [];
    S._use({ measure: async (u) => { seen.push(S.progress().steps.map((s) => s.state).join(',')); return { ok: true, mbps: 12.34, bytes: 1, ms: 1, ip: '10.20.0.1', host: 'x' }; } });
    S.setSettings({ paths: P() });
    await S.runLaptop();
    const keys = S.progress().steps.filter((s) => s.state !== 'skipped');
    assert.strictEqual(seen[0].split(',').filter((x) => x === 'running').length, 1, 'only one path runs at a time');
    assert.ok(seen[0].includes('waiting'), 'the rest wait');
    assert.ok(/done.*running/.test(seen[1]), 'the first is done when the second starts');
    assert.ok(keys.every((s) => s.state === 'done' && s.mbps === 12), 'all done with their speed');
    assert.strictEqual(S.progress().running, false);
  });

  // ---------- B: router run against a fake RouterOS ----------
  const devices = require('../src/devices');
  const provision = require('../src/provision');
  const gw = devices.add({ name: 'Main', type: 'mikrotik', ip: '10.0.0.1', method: 'mikrotik', username: 'admin', password: 'x' }, { ok: true });
  S.setSettings({ routerId: gw.id, port: 'ether1', paths: P() });
  function fakeRouter(o) {
    o = o || {};
    const st = { log: [], items: [], clock: 0, fetching: 0, running: !o.neverUp };
    const mk = () => ({
      run: async (w) => {
        st.log.push(w.join(' '));
        const cmd = w[0];
        if (cmd === '/system/resource/print') return [{ version: o.version || '7.11' }];
        if (/\/add$/.test(cmd)) { st.items.push({ menu: cmd.replace(/\/add$/, ''), '.id': '*' + st.items.length }); return []; }
        if (/\/print$/.test(cmd) && w.some((x) => x.startsWith('?comment='))) return st.items.filter((i) => i.menu === cmd.replace(/\/print$/, ''));
        if (/\/remove$/.test(cmd)) { const id = w[1].slice(5); st.items = st.items.filter((i) => i['.id'] !== id); return []; }
        if (cmd === '/interface/pppoe-client/print') return [{ running: String(st.running) }];
        if (cmd === '/ip/address/print') return [{ address: '10.99.99.50/32' }];
        if (cmd === '/interface/print') return [{ 'rx-byte': String(Math.round((st.fetching ? 15e6 / 8 : 0) * st.clock / 1000)) }];
        if (cmd === '/tool/fetch') { if (o.fetchThrows) throw new Error('fetch failed'); st.fetching++; return new Promise(() => {}); }
        return [];
      },
      close: () => {}
    });
    // The safe-mode terminal: changes are tracked, and undo() (Ctrl+D) takes them all back.
    const safe = () => ({
      get lost() { return !!st.lostNow; },
      run: async (line) => {
        st.log.push('SAFE ' + line);
        if (o.loseAt && line.includes(o.loseAt)) { st.lostNow = true; throw Object.assign(new Error('The router stopped answering.'), { kind: 'lost' }); }
        const m = /^(\/[\w\/-]+)\/add /.exec(line); if (m) st.items.push({ menu: m[1], '.id': '*' + st.items.length, safe: true });
        return '';
      },
      undo: async () => { st.undone = true; st.items = st.items.filter((i) => !i.safe); return { undone: 'ctrl-d' }; }
    });
    S._use({ openApi: async () => mk(), openSafe: async () => { if (o.noSsh) throw new Error('ssh refused'); return safe(); }, sleep: async (ms) => { st.clock += ms; }, now: () => st.clock, finalUrl: async (u) => u });
    return st;
  }
  await check('router run: refused while writing is switched off, nothing sent', async () => {
    const st = fakeRouter(); provision.setAllowWrite(false);
    await assert.rejects(() => S.runRouter(), /switched off/); assert.ok(!st.log.some((l) => /\/add/.test(l)));
  });
  await check('router run preview masks the password and lists the cleanup', async () => {
    fakeRouter();
    const p = await S.planRouter();
    assert.ok(p.commands.length >= 4); assert.ok(!JSON.stringify(p).includes('Pp-s3cret')); assert.ok(p.cleanup.length >= 5);
  });
  provision.setAllowWrite(true);
  await check('router run: cleans first, adds the test session, measures each path from its byte counter, removes everything', async () => {
    const st = fakeRouter();
    const run = await S.runRouter({ seconds: 3, warmupMs: 500 });
    assert.strictEqual(run.mode, 'router'); assert.strictEqual(run.results.length, 5);
    run.results.forEach((r) => { assert.ok(r.ok, r.error); assert.ok(r.mbps > 14 && r.mbps < 16, 'mbps ' + r.mbps); });
    assert.strictEqual(st.items.length, 0, 'everything removed');
    const firstAdd = st.log.findIndex((l) => l.startsWith('SAFE ')), firstPrintComment = st.log.findIndex((l) => /\?comment=/.test(l));
    assert.ok(firstPrintComment < firstAdd, 'leftovers cleaned before adding');
    assert.ok(st.log.some((l) => l.startsWith('SAFE /interface/pppoe-client/add') && l.includes('password=Pp-s3cret')), 'the test session is added in safe mode, with the real password');
    assert.ok(st.log.some((l) => l.startsWith('SAFE /ip/firewall/mangle/add') && l.includes('src-address=10.99.99.50')), 'marks only the test session address');
    assert.ok(!st.log.some((l) => !l.startsWith('SAFE ') && l.split(' ')[0].endsWith('/add')), 'nothing is added outside safe mode');
    assert.strictEqual(st.undone, true, 'safe mode is left with Ctrl+D (undo)');
    const fetches = st.log.filter((l) => l.startsWith('/tool/fetch'));
    assert.ok(fetches.length > 0 && fetches.every((l) => l.includes('=src-address=10.99.99.50')), 'downloads leave from the test session address');
  });
  await check('router run: no SSH means no run (it never changes the router outside safe mode)', async () => {
    const st = fakeRouter({ noSsh: true });
    await assert.rejects(() => S.runRouter({ seconds: 2, warmupMs: 200 }), /safe mode, over SSH/); assert.ok(!st.log.some((l) => l.startsWith('SAFE ')));
  });
  await check('router run: if the router stops answering, the owner is told plainly and safe mode undoes it', async () => {
    const st = fakeRouter({ loseAt: 'mangle' });
    await assert.rejects(() => S.runRouter({ seconds: 2, warmupMs: 200 }), (e) => e.lost === true && /stopped answering/.test(e.message) && /safe mode/.test(e.message));
    assert.strictEqual(st.items.filter((i) => i.safe).length, 0);
  });
  await check('router run: a test session that never comes up is reported and still cleaned up', async () => {
    const st = fakeRouter({ neverUp: true });
    await assert.rejects(() => S.runRouter({ seconds: 2, warmupMs: 200 }), /did not come up/);
    assert.strictEqual(st.items.length, 0);
  });
  await check('router run on RouterOS 6 uses a routing mark and still cleans up', async () => {
    const st = fakeRouter({ version: '6.49.13' });
    await S.runRouter({ seconds: 2, warmupMs: 200 });
    assert.ok(!st.log.some((l) => /routing\/table/.test(l))); assert.strictEqual(st.items.length, 0);
  });
  await check('only one speed check runs at a time', async () => {
    const st = fakeRouter(); let release; S._use({ sleep: (ms) => new Promise((r) => { st.clock += ms; release = r; setTimeout(r, 5); }) });
    const a = S.runRouter({ seconds: 2, warmupMs: 200 });
    await assert.rejects(() => S.runLaptop(), /already running/);
    await a;
  });

  await check('every hour: once per hour on the hour, kept awake, and a failed hour is kept with its reason', async () => {
    const keep = require('../src/keepawake');
    let spawned = 0, ended = 0;
    keep._use(() => { spawned++; const ee = new (require('events'))(); ee.stdin = { end() { ended++; } }; ee.kill = () => {}; return ee; });
    let clock = new Date(2026, 10, 17, 13, 40).getTime(), fail = false, measured = 0;
    S._use({ now: () => clock, pppoeActive: async () => ({ active: true, name: 'T' }), proveIps: async () => ({}), measure: async () => { measured++; if (fail) return { ok: false, error: 'down' }; return { ok: true, mbps: 20, bytes: 1, ms: 1, ip: '10.20.0.1', host: 'x' }; } });
    S.setSettings({ paths: P() });
    const before = S.history().length;
    const r = S.setSchedule({ on: true, mode: 'laptop' });
    assert.ok(r.ok); assert.strictEqual(spawned, 1, 'the PC is kept awake');
    assert.strictEqual(new Date(r.schedule.next).getHours(), 14);
    assert.strictEqual(await S.tick(), null, 'nothing in the hour it was switched on');
    clock = new Date(2026, 10, 17, 14, 0, 10).getTime();
    const e1 = await S.tick(); assert.ok(e1 && e1.ok);
    assert.strictEqual(await S.tick(), null, 'only once in the 14:00 hour');
    assert.strictEqual(S.history()[0].scheduled, true);
    clock = new Date(2026, 10, 17, 15, 3).getTime(); fail = true; S._use({ measure: async () => { throw new Error('PPPoE gone'); } });
    const e2 = await S.tick(); assert.ok(e2 && !e2.ok && /PPPoE gone/.test(e2.error));
    assert.strictEqual(S.history()[0].failed, true); assert.strictEqual(S.history()[1].scheduled, true); void before;
    const d = S.day('2026-11-17'); assert.ok(d.runs.length >= 2); assert.ok(d.runs[0].at <= d.runs[d.runs.length - 1].at, 'oldest first');
    S.setSchedule({ on: false }); assert.strictEqual(ended, 1, 'sleep allowed again'); assert.strictEqual(S.schedule().on, false);
    clock = new Date(2026, 10, 17, 16, 0).getTime(); assert.strictEqual(await S.tick(), null, 'stopped means stopped');
    S._use({ now: () => Date.now() });
  });
  await check('every hour from the main router needs the write switch', () => {
    const was = provision.settings().allowWrite; provision.setAllowWrite(false);
    assert.ok(/switched off/.test(S.setSchedule({ on: true, mode: 'router' }).error));
    provision.setAllowWrite(was);
  });
  await check('safe-mode prompt as RouterOS 6.49 really prints it, and a command only ends on a new line', () => {
    const { SAFE_PROMPT, DONE } = require('../src/transports/mikrotik-safe');
    assert.ok(SAFE_PROMPT.test('[admin@Master] <SAFE> '));
    assert.ok(!DONE.test('\r[admin@Master] <SAFE> /ip firewall address-list \r[admin@Master] <SAFE> '), 'the redraw while typing is not the end');
    assert.ok(DONE.test('comment="TowerDesk probe"\r\n\r\r\r\r[admin@Master] <SAFE> '));
    assert.ok(DONE.test('done\r\n[admin@Master] > '));
  });
  await check('safe-mode terminal lines use the form RouterOS 6 and 7 both accept', () => {
    const { cliLine } = require('../src/transports/mikrotik-safe');
    assert.strictEqual(cliLine('/interface/pppoe-client/add name=td-speed comment="TowerDesk speed check"'), '/interface pppoe-client add name=td-speed comment="TowerDesk speed check"');
    assert.strictEqual(cliLine('/ip/route/add dst-address=0.0.0.0/0'), '/ip route add dst-address=0.0.0.0/0');
  });

  if (fails) { console.log('\n' + fails + ' speed check test(s) failed'); process.exit(1); }
  console.log('Speed check tests passed.');
})();
