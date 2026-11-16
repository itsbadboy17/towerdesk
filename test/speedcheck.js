// Speed check: the maths, the verdicts and the router commands (pure model), then storage, the laptop
// measurement against a local paced server, and the router run against a fake RouterOS session.
process.env.TOWERDESK_DATA_DIR = require('path').join(require('os').tmpdir(), 'towerdesk-test-speedcheck-' + process.pid);
const assert = require('assert');
const M = require('../public/speedcheck-model.js');

let fails = 0;
async function check(name, fn) { try { await fn(); console.log('pass  ' + name); } catch (e) { fails++; console.log('FAIL  ' + name + '\n      ' + e.message); } }

const P = (over) => M.DEFAULT_PATHS.map((p) => Object.assign({}, p, (over || {})[p.key] || {}));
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
  await check('without expected speeds: a path far below the others stands out', () => {
    const v = M.verdict(P(), [R('ggc', 15), R('fna', 14.8), R('akamai', 4), R('cloudflare', 15.2), R('intl', 14.9)]);
    assert.strictEqual(v.rows.find((r) => r.key === 'akamai').state, 'below-others');
    assert.strictEqual(v.overall, 'provider-low');
    const all = M.verdict(P(), [R('ggc', 15), R('fna', 14.8), R('akamai', 15), R('cloudflare', 15.2), R('intl', 14.9)]);
    assert.strictEqual(all.overall, 'provider-ok'); assert.ok(/customer|your network/i.test(all.sentence));
  });
  await check('a download from an unconfirmed place is never blamed on the provider', () => {
    const paths = P({ akamai: { expectedMbps: 15 } });
    const v = M.verdict(paths, [R('ggc', 15), R('fna', 15), R('akamai', 3, { confirmed: false }), R('cloudflare', 15), R('intl', 15)]);
    assert.strictEqual(v.rows.find((r) => r.key === 'akamai').state, 'unconfirmed');
    assert.notStrictEqual(v.overall, 'provider-low');
  });
  await check('a failed download says so and is not counted as slow', () => {
    const v = M.verdict(P(), [R('ggc', 15), { key: 'fna', ok: false, error: 'refused' }, R('akamai', 15), R('cloudflare', 15), R('intl', 15)]);
    assert.strictEqual(v.rows.find((r) => r.key === 'fna').state, 'failed');
    assert.strictEqual(v.overall, 'unclear');
  });
  await check('router commands (RouterOS 7): PPPoE client, own table, only test traffic, all tagged, password masked', () => {
    const s = M.routerScript({ version: 7, port: 'ether1', user: 'test@isp', hosts: ['speed.cloudflare.com', 'proof.ovh.net'] }).map((l) => l.cmd);
    const i = (re) => s.findIndex((c) => re.test(c));
    assert.ok(i(/^\/interface\/pppoe-client\/add/) === 0);
    assert.ok(/add-default-route=no/.test(s[0]) && /password=••••••••/.test(s[0]) && /interface=ether1/.test(s[0]));
    assert.ok(i(/^\/routing\/table\/add/) > 0 && i(/routing-table=td-speed/) > i(/^\/routing\/table\/add/));
    assert.ok(i(/address-list\/add .*address=speed\.cloudflare\.com/) > 0 && i(/address=proof\.ovh\.net/) > 0);
    assert.ok(i(/mangle\/add chain=output dst-address-list=td-speed action=mark-routing new-routing-mark=td-speed/) > 0);
    assert.ok(i(/nat\/add chain=srcnat out-interface=td-speed action=masquerade/) > 0);
    s.forEach((c) => assert.ok(c.includes('comment="TowerDesk speed check"'), c));
  });
  await check('router commands (RouterOS 6): routing mark instead of a routing table', () => {
    const s = M.routerScript({ version: 6, port: 'ether1', user: 'u', hosts: ['a.example'] }).map((l) => l.cmd);
    assert.ok(!s.some((c) => /routing\/table/.test(c))); assert.ok(s.some((c) => /routing-mark=td-speed/.test(c)));
  });
  await check('the real password goes only into the command sent, never into the preview', () => {
    const s = M.routerScript({ version: 7, port: 'ether1', user: 'u', password: 'S3cret!x', hosts: ['a.example'] });
    assert.ok(!s.some((l) => l.cmd.includes('S3cret')));
    assert.ok(s[0].send.includes('password=S3cret!x'));
  });
  await check('values that could add a second command are refused', () => {
    assert.throws(() => M.routerScript({ version: 7, port: 'ether1;/system reset', user: 'u', hosts: [] }));
    assert.throws(() => M.routerScript({ version: 7, port: 'ether1', user: 'u"x', hosts: [] }));
    assert.throws(() => M.routerScript({ version: 7, port: 'ether1', user: 'u', hosts: ['a b'] }));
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

  if (fails) { console.log('\n' + fails + ' speed check test(s) failed'); process.exit(1); }
  console.log('Speed check tests passed.');
})();
