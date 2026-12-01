// "Is it down?" service check: the list of services, how one probe and one service become a result, the official
// status feeds, the overall line and the settings. Pure functions shared by the page, the server and the tests.
// Nothing here touches the network.
//
// The idea: Downdetector cannot be read by a program (it answers 403), so each service is judged from this PC's
// own line (DNS, then an HTTPS request to two of its addresses) and, where the service has one, its own official
// status feed. "Not reachable from here" means from this PC's line, not necessarily for everyone.
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else { root.TowerDesk = root.TowerDesk || {}; root.TowerDesk.servicecheckModel = api; }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    var DD = 'https://downdetector.com/status/';
    function ddSearch(q) { return 'https://downdetector.com/search/?q=' + encodeURIComponent(q); }
    // PUBG Mobile: its game servers have no stable public name, so its two web addresses stand in.
    // Hostnames checked from an Iraqi line on 2026-11-26: every one answered except Telegram's (both timed out there).
    // Two per service, so one blocked or broken address is not a false alarm. Downdetector page names could not be
    // checked by a program (it answers 403 to everything): the less certain ones link to its search instead.
    var SERVICES = [
        { key: 'youtube', name: 'YouTube', hosts: ['www.youtube.com', 'i.ytimg.com'], feed: null, downdetector: DD + 'youtube/' },
        { key: 'google', name: 'Google search', hosts: ['www.google.com', 'www.gstatic.com'], feed: null, downdetector: DD + 'google/' },
        { key: 'play', name: 'Google Play', hosts: ['play.google.com', 'play.googleapis.com'], feed: null, downdetector: DD + 'google-play/' },
        { key: 'facebook', name: 'Facebook', hosts: ['www.facebook.com', 'static.xx.fbcdn.net'], feed: null, downdetector: DD + 'facebook/' },
        { key: 'instagram', name: 'Instagram', hosts: ['www.instagram.com', 'i.instagram.com'], feed: null, downdetector: DD + 'instagram/' },
        { key: 'whatsapp', name: 'WhatsApp', hosts: ['web.whatsapp.com', 'mmg.whatsapp.net'], feed: null, downdetector: DD + 'whatsapp/' },
        { key: 'tiktok', name: 'TikTok', hosts: ['www.tiktok.com', 'm.tiktok.com'], feed: null, downdetector: DD + 'tiktok/' },
        { key: 'snapchat', name: 'Snapchat', hosts: ['www.snapchat.com', 'app.snapchat.com'], feed: null, downdetector: DD + 'snapchat/' },
        { key: 'telegram', name: 'Telegram', hosts: ['web.telegram.org', 'telegram.org'], feed: null, downdetector: DD + 'telegram/' },
        { key: 'netflix', name: 'Netflix', hosts: ['www.netflix.com', 'assets.nflxext.com'], feed: null, downdetector: DD + 'netflix/' },
        { key: 'microsoft', name: 'Microsoft / Windows Update', hosts: ['www.microsoft.com', 'login.live.com'], feed: null, downdetector: ddSearch('microsoft') },
        { key: 'steam', name: 'Steam', hosts: ['store.steampowered.com', 'steamcommunity.com'], feed: null, downdetector: DD + 'steam/' },
        { key: 'pubg', name: 'PUBG Mobile', hosts: ['www.pubgmobile.com', 'esports.pubgmobile.com'], feed: null, downdetector: ddSearch('pubg mobile') },
        { key: 'discord', name: 'Discord', hosts: ['discord.com', 'gateway.discord.gg'], feed: 'discord', downdetector: DD + 'discord/' },
        { key: 'cloudflare', name: 'Cloudflare (many websites)', hosts: ['www.cloudflare.com', 'one.one.one.one'], feed: 'cloudflare', downdetector: DD + 'cloudflare/' }
    ];

    // Official status feeds that answered on 2026-11-26 and clearly concern one service. Google (YouTube, Play,
    // search), Meta (Facebook, Instagram, WhatsApp), TikTok, Snapchat, Telegram, Netflix, Microsoft and Steam have no
    // machine-readable public feed for the consumer service, so they are judged from this PC only.
    var FEEDS = {
        discord: { url: 'https://discordstatus.com/api/v2/summary.json', page: 'Discord status', pick: /^(API|Gateway|Media Proxy|Push Notifications|Desktop|Android|iOS|Web)$/, worldwide: true },
        // Only Cloudflare's data centres in Iraq. Its worldwide "partially degraded" line and Dashboard/API incidents
        // do not stop websites from loading here, so only a worldwide "critical" counts.
        cloudflare: { url: 'https://www.cloudflarestatus.com/api/v2/summary.json', page: 'Cloudflare in Iraq', pick: /, Iraq - \(/, worldwide: false }
    };

    var TIMEOUT_MS = 6000;   // one address
    var DEADLINE_MS = 10000; // the whole check
    var SLOW_MS = 4000;      // the fastest address of a service took longer than this (Iraqi lines often take 2-3 s)
    var MAX_RUNS = 50;
    var CONCURRENCY = 10;     // more at once made a slow line drop answers (tried 2026-11-26)

    function byKey(key) { for (var i = 0; i < SERVICES.length; i++) if (SERVICES[i].key === key) return SERVICES[i]; return null; }

    // A network error code to a failure kind.
    var DNS_CODES = { ENOTFOUND: 1, EAI_AGAIN: 1, ESERVFAIL: 1, ENODATA: 1, EAI_FAIL: 1, ENONAME: 1, DNSTIMEOUT: 1 };
    function failKind(code) {
        code = String(code || '');
        if (DNS_CODES[code]) return 'dns';
        if (code === 'TIMEOUT' || code === 'ETIMEDOUT' || code === 'DEADLINE') return 'timeout';
        if (code === 'ECONNREFUSED') return 'refused';
        if (code === 'ECONNRESET' || code === 'EPIPE' || code === 'ECONNABORTED' || code === 'SOCKETHANGUP') return 'reset';
        if (/^ERR_TLS|^ERR_SSL|CERT|^UNABLE_TO|^DEPTH_ZERO|^SELF_SIGNED|^EPROTO$|^HOSTNAME_MISMATCH/.test(code)) return 'tls';
        if (code === 'ENETUNREACH' || code === 'EHOSTUNREACH' || code === 'ENETDOWN') return 'nonet';
        return 'error';
    }

    // One address: any HTTP answer (even 3xx or 4xx) means it is reachable. DNS failure, refused, cut, TLS failure
    // or no answer in time means it is not.
    function classifyProbe(p) {
        p = p || {};
        if (p.dns === 'fail') return { reachable: false, kind: 'dns' };
        if (typeof p.status === 'number' && p.status >= 100 && p.status < 600) return { reachable: true, kind: 'ok' };
        return { reachable: false, kind: failKind(p.error) };
    }

    // Reads a Statuspage summary for one service: 'down' for a part that carries this service with a partial or
    // major outage, or (where `worldwide` is on) a major/critical worldwide state; 'critical' is always counted.
    // "Slow" parts are a note, not "down". Anything else, including the usual worldwide "minor" noise, is 'ok'.
    var STATUS_WORDS = { degraded_performance: 'slow', partial_outage: 'partly down', major_outage: 'down', under_maintenance: 'under maintenance' };
    function parseStatuspage(j, feed) {
        j = j || {};
        var parts = (j.components || []).filter(function (c) { return c && !c.group && feed.pick.test(String(c.name || '')); });
        var name = function (c) { return String(c.name).replace(/\s*-\s*\([A-Z]{3}\)$/, ''); };
        var down = parts.filter(function (c) { return c.status === 'partial_outage' || c.status === 'major_outage'; });
        var notes = parts.filter(function (c) { return c.status === 'degraded_performance' || c.status === 'under_maintenance'; });
        var ind = String((j.status || {}).indicator || 'none');
        var open = (j.incidents || []).filter(function (i) { return i && i.status !== 'resolved' && i.status !== 'postmortem'; });
        var big = open.filter(function (i) { return feed.worldwide ? (i.impact === 'major' || i.impact === 'critical') : i.impact === 'critical'; });
        var lines = down.map(function (c) { return name(c) + ' ' + STATUS_WORDS[c.status]; });
        if (ind === 'critical' || (feed.worldwide && ind === 'major') || big.length) lines.unshift(big[0] ? String(big[0].name || '').slice(0, 90) : String((j.status || {}).description || 'major outage'));
        if (lines.length) return { state: 'down', text: lines.slice(0, 3).join('; ') };
        if (notes.length) return { state: 'note', text: notes.slice(0, 3).map(function (c) { return name(c) + ' ' + STATUS_WORDS[c.status]; }).join('; ') };
        return { state: 'ok', text: '' };
    }

    // One service from its probes and its feed. state: ok | slow | unreachable | reported | unknown.
    // reason: a code the page turns into a fixed (translatable) sentence.
    function classifyService(probes, feed) {
        probes = probes || [];
        var tried = probes.filter(function (p) { return p && !p.skipped; });
        var good = [], bad = [];
        tried.forEach(function (p) { var c = classifyProbe(p); (c.reachable ? good : bad).push({ p: p, kind: c.kind }); });
        var best = good.slice().sort(function (a, b) { return (a.p.ms || 0) - (b.p.ms || 0); })[0];
        var out = { state: 'unknown', reason: 'not-checked', ms: best ? best.p.ms : null, ip: best ? best.p.ip || '' : '', answered: good.length, tried: tried.length, feed: feed && feed.state ? { state: feed.state, text: String(feed.text || '').slice(0, 200) } : null };
        if (good.length) {
            if (best.p.ms > SLOW_MS) { out.state = 'slow'; out.reason = 'slow'; }
            else { out.state = 'ok'; out.reason = bad.length ? 'works-one' : 'works'; }
        } else if (bad.length) {
            out.state = 'unreachable';
            var kinds = bad.map(function (b) { return b.kind; });
            out.reason = kinds.every(function (k) { return k === kinds[0]; }) ? kinds[0] : (kinds.indexOf('dns') === -1 ? kinds[0] : kinds.filter(function (k) { return k !== 'dns'; })[0]);
            out.ip = (bad.filter(function (b) { return b.p.ip; })[0] || { p: {} }).p.ip || '';
        }
        if (out.feed && out.feed.state === 'down') { out.state = 'reported'; out.reason = good.length ? 'feed-down-works' : 'feed-down'; }
        return out;
    }

    // The overall line as parts, so the page can keep fixed words in their own (translatable) text nodes.
    function overall(results) {
        results = results || [];
        var names = function (st) { return results.filter(function (r) { return r.state === st; }).map(function (r) { var s = byKey(r.key); return s ? s.name : r.key; }); };
        var n = results.length;
        if (!n) return { tone: 'none', kind: 'none-on', lines: [] };
        var unr = names('unreachable'), rep = names('reported'), slow = names('slow'), unk = names('unknown');
        if (unr.length === n && n > 1) return { tone: 'bad', kind: 'offline', count: n, lines: [] };
        if (!unr.length && !rep.length && !slow.length && !unk.length) return { tone: 'ok', kind: 'all-ok', count: n, lines: [] };
        var lines = [];
        if (rep.length) lines.push({ kind: 'reported', names: rep });
        if (unr.length) lines.push({ kind: 'unreachable', names: unr });
        if (slow.length) lines.push({ kind: 'slow', names: slow });
        if (unk.length) lines.push({ kind: 'unknown', names: unk });
        return { tone: rep.length || unr.length ? 'bad' : 'warn', kind: 'some', count: n, others: n - unr.length - rep.length - slow.length - unk.length, lines: lines };
    }

    // A short result for one row of the history table.
    function summary(results) {
        var o = overall(results);
        if (o.kind !== 'some') return { kind: o.kind, count: o.count || 0 };
        return { kind: 'some', parts: o.lines.map(function (l) { return { kind: l.kind, n: l.names.length }; }) };
    }

    // Which services are on. Unknown keys and non-true/false values are refused; at least one must stay on.
    function validateSettings(input) {
        var on = input && input.on, errors = {};
        if (!on || typeof on !== 'object' || Array.isArray(on)) return { ok: false, errors: { on: 'Send which services are on.' } };
        var clean = {};
        Object.keys(on).forEach(function (k) {
            if (!byKey(k)) errors[k] = 'Unknown service.';
            else if (typeof on[k] !== 'boolean') errors[k] = 'Use on or off.';
            else clean[k] = on[k];
        });
        if (Object.keys(errors).length) return { ok: false, errors: errors };
        return { ok: true, clean: clean };
    }
    // Saved choices over the defaults (every service on).
    function enabledMap(saved) {
        var out = {};
        SERVICES.forEach(function (s) { out[s.key] = !(saved && saved[s.key] === false); });
        return out;
    }
    function capHistory(list, max) { return (list || []).slice(0, max || MAX_RUNS); }

    return {
        SERVICES: SERVICES, FEEDS: FEEDS, TIMEOUT_MS: TIMEOUT_MS, DEADLINE_MS: DEADLINE_MS, SLOW_MS: SLOW_MS, MAX_RUNS: MAX_RUNS, CONCURRENCY: CONCURRENCY,
        byKey: byKey, failKind: failKind, classifyProbe: classifyProbe, parseStatuspage: parseStatuspage, classifyService: classifyService,
        overall: overall, summary: summary, validateSettings: validateSettings, enabledMap: enabledMap, capHistory: capHistory
    };
}));
