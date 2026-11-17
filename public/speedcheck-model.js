// Speed check: what is measured, how a speed becomes a verdict, and the exact RouterOS commands for a router run.
// Pure functions shared by the page, the server and the tests. Nothing here touches the network.
//
// The idea: a separate PPPoE test session is not shared with anyone, so if it reaches the speed the provider gives
// on each path (GGC, FNA, Akamai, Cloudflare, international), the provider side is fine and a complaint lies in the
// owner's own network or at the customer. A path that cannot be confirmed is never blamed on the provider.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else { root.TowerDesk = root.TowerDesk || {}; root.TowerDesk.speedcheckModel = api; }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var COMMENT = 'TowerDesk speed check';
    var IFACE = 'td-speed';
    // Default test files, checked from an Iraqi line on 2026-11-17: Akamai (Steam's Akamai host) came from the local
    // Akamai range (109.230.127.x, the same as TikTok); the FNA file (WhatsApp's app, on Meta's network) came from Meta
    // abroad from that line, so whether a tower's FNA serves it is shown by 'Came from'. The owner can change any of them.
    var DEFAULT_PATHS = [
        { key: 'ggc', name: 'GGC', about: 'Google cache: YouTube, Play Store', url: 'https://redirector.gvt1.com/edgedl/chrome/install/GoogleChromeStandaloneEnterprise64.msi', expectedMbps: null, addressList: '' },
        { key: 'fna', name: 'FNA', about: 'Facebook cache: Facebook, Instagram, WhatsApp', url: 'https://www.whatsapp.com/android/current/WhatsApp.apk', expectedMbps: null, addressList: '' },
        { key: 'akamai', name: 'Akamai', about: 'Akamai cache: TikTok and others', url: 'https://cdn.akamai.steamstatic.com/client/installer/steam.dmg', expectedMbps: null, addressList: '' },
        { key: 'cloudflare', name: 'Cloudflare', about: 'Cloudflare network', url: 'https://speed.cloudflare.com/__down?bytes=25000000', expectedMbps: null, addressList: '' },
        { key: 'intl', name: 'International', about: 'Not cached in Iraq', url: 'https://proof.ovh.net/files/100Mb.dat', expectedMbps: null, addressList: '' }
    ];

    var CACHE = { ggc: 1, fna: 1, akamai: 1 };
    var MAX_BACKUPS = 4;
    // The files to try for a path, main first.
    function filesOf(p) { return [p && p.url].concat((p && p.backups) || []).filter(function (u) { return !!u; }); }
    var URL_RE = /^https?:\/\/[^\s"'<>\\`]+$/i;
    var LIST_RE = /^[A-Za-z0-9._-]{1,40}$/;
    var IFACE_RE = /^[A-Za-z0-9._\/-]{1,32}$/;
    var USER_RE = /^[A-Za-z0-9._@+:-]{1,64}$/;
    var PASS_RE = /^[A-Za-z0-9._@#%+=:,!^*()\/-]{1,64}$/;
    var HOST_RE = /^[A-Za-z0-9.-]{1,253}$/;

    function mbps(bytes, ms) { return ms > 0 ? (bytes * 8) / (ms * 1000) : 0; }
    // Under 10 Mb/s one decimal (1.8), above it whole numbers (15).
    function roundMbps(n) { n = Number(n) || 0; return n < 9.95 ? Math.round(n * 10) / 10 : Math.round(n); }

    // { ok, errors: { key: message }, clean: [paths] }
    function validatePaths(paths) {
        var errors = {}, clean = [];
        (paths || []).forEach(function (p) {
            var c = { key: String(p.key || ''), name: String(p.name || p.key || '').slice(0, 30), about: String(p.about || '').slice(0, 80) };
            var url = String(p.url || '').trim();
            if (url && !URL_RE.test(url)) errors[c.key] = 'Use a web address that starts with http:// or https://.';
            c.url = url;
            // Up to 4 backup test files (another address or IP for the same path), tried in order when one fails.
            c.backups = [];
            (Array.isArray(p.backups) ? p.backups : []).forEach(function (b) {
                b = String(b || '').trim();
                if (!b) return;
                if (!URL_RE.test(b)) errors[c.key] = 'Each backup is a web address that starts with http:// or https://.';
                else if (b !== url && c.backups.indexOf(b) === -1 && c.backups.length < MAX_BACKUPS) c.backups.push(b);
            });
            var e = p.expectedMbps === undefined || p.expectedMbps === null || p.expectedMbps === '' ? null : Number(p.expectedMbps);
            if (e !== null && !(e > 0 && e <= 10000)) errors[c.key] = 'The expected speed is a number of Mb/s, or empty.';
            c.expectedMbps = e;
            var al = String(p.addressList || '').trim();
            if (al && !LIST_RE.test(al)) errors[c.key] = 'An address-list name uses letters, numbers, dot, dash or underscore.';
            c.addressList = al;
            clean.push(c);
        });
        return { ok: Object.keys(errors).length === 0, errors: errors, clean: clean };
    }

    function median(a) { var s = a.slice().sort(function (x, y) { return x - y; }); var m = Math.floor(s.length / 2); return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; }

    // paths + results -> rows with a state each, and one overall verdict:
    //   ok, low (below the expected speed), below-others (far below the other paths, no expected speed set),
    //   unconfirmed (the download did not come from where it should), failed.
    function verdict(paths, results) {
        var byKey = {}; (results || []).forEach(function (r) { byKey[r.key] = r; });
        // Without an expected speed only the cache paths can be compared with each other: international and
        // Cloudflare are normally slower than a local cache, which is not a fault.
        var good = (results || []).filter(function (r) { return r.ok && r.confirmed !== false && CACHE[r.key]; });
        var rows = (paths || []).map(function (p) {
            var r = byKey[p.key];
            var row = { key: p.key, name: p.name, mbps: r && r.ok ? roundMbps(r.mbps) : null, expected: p.expectedMbps, state: 'ok', note: '' };
            if (!p.url) { row.state = 'skipped'; row.note = 'No test file set yet'; return row; }
            if (!r || !r.ok) { row.state = 'failed'; row.note = (r && r.error) || 'Could not download'; return row; }
            if (r.confirmed === false) { row.state = 'unconfirmed'; row.note = 'The file did not come from the ' + p.name + ' path'; return row; }
            if (p.expectedMbps) { if (r.mbps < p.expectedMbps * 0.8) { row.state = 'low'; row.note = 'Below the ' + roundMbps(p.expectedMbps) + ' Mb/s it should get'; } }
            else {
                var others = good.filter(function (x) { return x.key !== r.key; }).map(function (x) { return x.mbps; });
                if (CACHE[p.key] && others.length >= 1) { if (r.mbps < median(others) * 0.5) { row.state = 'below-others'; row.note = 'Far below the other cache paths'; } }
                else { row.state = 'measured'; row.note = 'Enter the speed your provider gives to judge it'; }
            }
            return row;
        });
        var low = rows.filter(function (r) { return r.state === 'low' || r.state === 'below-others'; });
        var unsure = rows.filter(function (r) { return r.state === 'failed' || r.state === 'unconfirmed'; });
        var skipped = rows.filter(function (r) { return r.state === 'skipped'; });
        var unjudged = rows.filter(function (r) { return r.state === 'measured'; });
        var overall, sentence;
        if (low.length) { overall = 'provider-low'; sentence = low.map(function (r) { return r.name; }).join(', ') + (low.length === 1 ? ' is' : ' are') + ' too slow on the test connection. That is on the provider side: call your provider with this result.'; }
        else if (unsure.length) {
            overall = 'unclear';
            var okRows = rows.filter(function (r) { return r.state === 'ok'; });
            sentence = !okRows.length && !unjudged.length
                ? 'No path could be checked (' + unsure.map(function (r) { return r.name; }).join(', ') + '). Check that the PPPoE test account reaches the internet, then try again.'
                : 'Not every path could be checked (' + unsure.map(function (r) { return r.name; }).join(', ') + ').' + (okRows.length ? ' ' + okRows.map(function (r) { return r.name; }).join(', ') + (okRows.length === 1 ? ' is' : ' are') + ' at full speed.' : '');
        }
        else if (unjudged.length) { overall = 'unjudged'; sentence = 'No problem found on the paths that could be judged. ' + unjudged.map(function (r) { return r.name; }).join(', ') + (unjudged.length === 1 ? ' was' : ' were') + ' measured, but need the speed your provider gives to say whether that is right: ask your provider and enter it in Settings.'; }
        else { overall = 'provider-ok'; sentence = (skipped.length ? 'Every path that was checked is at full speed' : 'Every path is at full speed') + '. The provider side is fine: the problem is in your network or at the customer.' + (skipped.length ? ' Not checked (no test file set): ' + skipped.map(function (r) { return r.name; }).join(', ') + '.' : ''); }
        return { rows: rows, overall: overall, sentence: sentence };
    }

    function reportText(run, lang) {
        var v = verdict(run.paths, run.results);
        var ar = lang === 'ar';
        var when = run.at ? new Date(run.at).toLocaleString(ar ? 'ar-IQ' : 'en-GB') : '';
        var head = ar ? 'فحص السرعة (' + (run.mode === 'router' ? 'من الراوتر' : 'من اللابتوب') + ') ' + when : 'Speed check (' + (run.mode === 'router' ? 'router' : 'laptop') + ') ' + when;
        var lines = v.rows.map(function (r) {
            var val = r.state === 'skipped' ? (ar ? 'لم يُحدَّد ملف' : 'not set') : r.mbps === null ? (ar ? 'فشل' : 'failed') : r.mbps + ' Mb/s';
            return '• ' + r.name + ': ' + val + (r.expected ? ' / ' + roundMbps(r.expected) : '') + (r.state === 'ok' ? ' ✓' : r.state === 'measured' || r.state === 'skipped' ? '' : ' ✗');
        });
        var verdictLine = ar ? ({ 'provider-ok': 'كل المسارات بالسرعة الكاملة. جهة المزوّد سليمة.', 'provider-low': 'مسار أو أكثر أبطأ من المطلوب على خط الاختبار: المشكلة من جهة المزوّد.', unclear: 'لم يمكن فحص كل المسارات.', unjudged: 'تم القياس، لكن بعض المسارات تحتاج السرعة المفروضة من المزوّد للحكم عليها.' })[v.overall] : v.sentence;
        return [head].concat(lines, [verdictLine]).join('\n');
    }

    function q(v) { return '"' + v + '"'; }
    // The commands a router run adds, in order. Each line: { cmd (shown, password masked), send (sent as is), why }.
    // RouterOS 7 uses its own routing table; RouterOS 6 a routing mark. The test downloads use the test session's own
    // address as their source (fetch src-address), and only packets FROM that address are sent through the test
    // session: customer traffic and TowerDesk's own connection to the router are never touched. The address is only
    // known once the session is up, so the marking rule comes from markLine() afterwards.
    function routerScript(o) {
        o = o || {};
        var v = Number(o.version) === 6 ? 6 : 7;
        if (!IFACE_RE.test(String(o.port || ''))) throw new Error('Choose the port that faces the provider.');
        if (!USER_RE.test(String(o.user || ''))) throw new Error('The test account name has characters TowerDesk does not accept.');
        if (o.password !== undefined && o.password !== '' && !PASS_RE.test(String(o.password))) throw new Error('The test account password has characters TowerDesk does not accept here.');
        var c = ' comment=' + q(COMMENT);
        var lines = [];
        var pp = '/interface/pppoe-client/add name=' + IFACE + ' interface=' + o.port + ' user=' + o.user + ' add-default-route=no use-peer-dns=no disabled=no' + c;
        lines.push({ cmd: pp + ' password=••••••••', send: pp + ' password=' + (o.password || ''), why: 'Open the PPPoE test session on the port that faces the provider.' });
        if (v === 7) {
            lines.push({ cmd: '/routing/table/add name=' + IFACE + ' fib' + c, why: 'A routing table used only by the test.' });
            lines.push({ cmd: '/ip/route/add dst-address=0.0.0.0/0 gateway=' + IFACE + ' routing-table=' + IFACE + c, why: 'In that table, everything goes out through the test session.' });
        } else {
            lines.push({ cmd: '/ip/route/add dst-address=0.0.0.0/0 gateway=' + IFACE + ' routing-mark=' + IFACE + c, why: 'Marked traffic goes out through the test session.' });
        }
        lines.forEach(function (l) { if (!l.send) l.send = l.cmd; });
        return lines;
    }
    // The marking rule, once the test session's own address is known ('' in a preview shows a placeholder).
    function markLine(src) {
        if (src && !/^(\d{1,3}\.){3}\d{1,3}$/.test(src)) throw new Error('The test session has no usable address.');
        var cmd = '/ip/firewall/mangle/add chain=output src-address=' + (src || '<test session address>') + ' action=mark-routing new-routing-mark=' + IFACE + ' passthrough=no comment=' + q(COMMENT);
        return { cmd: cmd, send: cmd, why: 'Only the test downloads (sent from the test session\'s address) go through the test session.' };
    }
    // Removes everything a router run added, newest first, whatever happened.
    function cleanupScript(version) {
        var f = ' [find comment=' + q(COMMENT) + ']';
        var out = ['/ip/firewall/nat/remove' + f, '/ip/firewall/mangle/remove' + f, '/ip/firewall/address-list/remove' + f, '/ip/route/remove' + f];
        if (Number(version) !== 6) out.push('/routing/table/remove' + f);
        out.push('/interface/pppoe-client/remove' + f);
        return out;
    }

    function hostOf(url) { var m = /^https?:\/\/([^\/:?#]+)/i.exec(String(url || '')); return m ? m[1].toLowerCase() : ''; }

    return { MAX_BACKUPS: MAX_BACKUPS, filesOf: filesOf, COMMENT: COMMENT, IFACE: IFACE, DEFAULT_PATHS: DEFAULT_PATHS, mbps: mbps, roundMbps: roundMbps, validatePaths: validatePaths, verdict: verdict, reportText: reportText, routerScript: routerScript, markLine: markLine, cleanupScript: cleanupScript, hostOf: hostOf };
}));
