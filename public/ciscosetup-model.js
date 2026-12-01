// Setting up a Cisco IOS switch: pure functions shared by the page, the server and the tests. Nothing here touches
// the network. It reads what the switch printed (show version, show interfaces status, show ip interface brief,
// show running-config, show ip dhcp snooping), checks what the owner chose, and builds the FIXED list of commands.
//
// Every value placed in a command is checked first against a narrow pattern (an IP address, a mask, a port name
// that is in the switch's own port list), so nothing typed can add a second command. Secrets (the SNMP community)
// are only ever shown masked.
(function (root, factory) {
    var mr = typeof module === 'object' && module.exports ? require('./macreach-model.js') : (root.TowerDesk || {}).macreachModel;
    var api = factory(mr);
    if (typeof module === 'object' && module.exports) module.exports = api;
    else { root.TowerDesk = root.TowerDesk || {}; root.TowerDesk.ciscoModel = api; }
}(typeof self !== 'undefined' ? self : this, function (mr) {
    'use strict';

    var MASKED = '••••••••';
    var BAUDS = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];
    var PORT_RE = /^[A-Za-z]{2,4}\d{1,2}(\/\d{1,3}){0,2}$/;     // Fa0/1, Gi1/0/24, Et0/0, Te1/1/1
    var COMMUNITY_RE = /^td[0-9a-f]{8,24}$/;                    // only the random names TowerDesk makes
    // A line the switch rejected starts with "% " (async log messages start with "%LINK-..." with no space).
    var REJECT_RE = /^% (?!Warning)/m;

    // Long interface names (running-config, snooping table) to the short ones `show interfaces status` uses.
    var LONG = [['TwentyFiveGigE', 'Twe'], ['TwoGigabitEthernet', 'Tw'], ['TenGigabitEthernet', 'Te'], ['FortyGigabitEthernet', 'Fo'],
        ['GigabitEthernet', 'Gi'], ['FastEthernet', 'Fa'], ['Ethernet', 'Et'], ['Port-channel', 'Po']];
    function shortName(n) {
        n = String(n || '').trim();
        for (var i = 0; i < LONG.length; i++) if (n.toLowerCase().indexOf(LONG[i][0].toLowerCase()) === 0) return LONG[i][1] + n.slice(LONG[i][0].length);
        return n;
    }

    function lines(text) { return String(text || '').replace(/\r/g, '').split('\n'); }

    // ---------------- reading what the switch printed ----------------

    // show version -> { model, ios, image, hostname, uptime, serial }
    function parseVersion(text) {
        var t = String(text || ''), r = { model: '', ios: '', image: '', hostname: '', uptime: '', serial: '' };
        var m = t.match(/Model number\s*:\s*(\S+)/i) || t.match(/^cisco\s+(\S+)\s+\(/im);
        if (m) r.model = m[1];
        m = t.match(/Cisco IOS Software.*?\(([^)]+)\),\s*Version\s+([^\s,]+)/i) || t.match(/IOS.*?Version\s+([^\s,]+)/i);
        if (m) { if (m[2]) { r.image = m[1]; r.ios = m[2]; } else r.ios = m[1]; }
        m = t.match(/^(\S+)\s+uptime is\s+(.+)$/im);
        if (m) { r.hostname = m[1]; r.uptime = m[2].trim(); }
        m = t.match(/System serial number\s*:\s*(\S+)/i) || t.match(/Processor board ID\s+(\S+)/i);
        if (m) r.serial = m[1];
        return r;
    }

    // show interfaces status -> [{ name, desc, status, vlan, duplex, speed, type }]
    // The Name column can be empty or hold spaces, so it is cut by the header's column positions.
    function parseInterfacesStatus(text) {
        var ls = lines(text), out = [], h = -1, cols = null;
        for (var i = 0; i < ls.length; i++) {
            if (/^Port\s+Name\s+Status\s+Vlan/i.test(ls[i])) { h = i; cols = { name: ls[i].indexOf('Name'), status: ls[i].indexOf('Status') }; break; }
        }
        if (h < 0) return out;
        for (var j = h + 1; j < ls.length; j++) {
            var l = ls[j];
            var first = (l.match(/^(\S+)/) || [])[1];
            if (!first || !PORT_RE.test(first)) continue;
            var desc = l.length > cols.name ? l.slice(cols.name, cols.status).trim() : '';
            var rest = l.slice(cols.status).trim().split(/\s+/);
            // A name longer than its column pushes the rest to the right; then the status is the first known word.
            var k = 0;
            while (k < rest.length && !/^(connected|notconnect|disabled|err-disabled|inactive|monitoring|faulty|sfpAbsent|suspended)$/i.test(rest[k])) k++;
            if (k === rest.length) k = 0;
            out.push({ name: first, desc: desc, status: (rest[k] || '').toLowerCase(), vlan: rest[k + 1] || '', duplex: rest[k + 2] || '', speed: rest[k + 3] || '', type: rest.slice(k + 4).join(' ') });
        }
        return out;
    }

    // show ip interface brief -> [{ iface, ip, method, status, protocol }]
    function parseIpBrief(text) {
        var out = [];
        lines(text).forEach(function (l) {
            var p = l.trim().split(/\s+/);
            if (p.length < 6 || /^Interface$/i.test(p[0])) return;
            if (!/^[A-Za-z][\w\-\/.]*\d$/.test(p[0])) return;
            out.push({ iface: p[0], ip: p[1], method: p[3], status: p.slice(4, p.length - 1).join(' '), protocol: p[p.length - 1] });
        });
        return out;
    }

    // show running-config -> what matters here. Secrets in it (passwords, communities) are never returned:
    // only how many SNMP communities exist.
    function parseRunning(text) {
        var r = { hostname: '', vlan1: { ip: '', mask: '', shutdown: false, dhcp: false }, gateway: '', snooping: { on: false, vlans: '', option82: true }, trusted: [], snmpCommunities: 0 };
        var cur = null;
        lines(text).forEach(function (l) {
            var m;
            if (/^\S/.test(l)) cur = null;
            if ((m = l.match(/^hostname\s+(\S+)/))) r.hostname = m[1];
            else if ((m = l.match(/^ip default-gateway\s+(\S+)/))) r.gateway = m[1];
            else if (/^ip dhcp snooping\s*$/.test(l)) r.snooping.on = true;
            else if ((m = l.match(/^ip dhcp snooping vlan\s+(\S+)/))) r.snooping.vlans = m[1];
            else if (/^no ip dhcp snooping information option/.test(l)) r.snooping.option82 = false;
            else if (/^snmp-server community\s/.test(l)) r.snmpCommunities++;
            else if ((m = l.match(/^interface\s+(\S+)/))) cur = m[1];
            else if (cur && /^ /.test(l)) {
                if (/^vlan\s*1$/i.test(cur)) {
                    if ((m = l.match(/^\s+ip address\s+(\d+\.\d+\.\d+\.\d+)\s+(\d+\.\d+\.\d+\.\d+)\s*$/))) { r.vlan1.ip = m[1]; r.vlan1.mask = m[2]; }
                    else if (/^\s+ip address dhcp/.test(l)) r.vlan1.dhcp = true;
                    else if (/^\s+shutdown/.test(l)) r.vlan1.shutdown = true;
                } else if (/^\s+ip dhcp snooping trust/.test(l)) r.trusted.push(shortName(cur));
            }
        });
        return r;
    }

    // show ip dhcp snooping -> { supported, on, vlans, option82, trusted }
    function parseSnooping(text) {
        var t = String(text || '');
        if (REJECT_RE.test(t) && !/snooping is/i.test(t)) return { supported: false, on: false, vlans: '', option82: true, trusted: [] };
        var r = { supported: true, on: /DHCP snooping is enabled/i.test(t), vlans: '', option82: !/Insertion of option 82 is disabled/i.test(t), trusted: [] };
        var m = t.match(/configured on following VLANs:\s*\n\s*([0-9,\-\s]*?)\s*\n/i);
        if (m) r.vlans = m[1].trim();
        lines(t).forEach(function (l) {
            var p = l.trim().split(/\s+/);
            if (p.length >= 2 && /^[A-Za-z]/.test(p[0]) && /\d/.test(p[0]) && /^(yes|no)$/i.test(p[1]) && PORT_RE.test(shortName(p[0])) && /^yes$/i.test(p[1])) r.trusted.push(shortName(p[0]));
        });
        return r;
    }

    // Everything the page shows on "What it has now". No secrets in it.
    // reads: { version, status, brief, running, snooping } (the raw text of each command)
    function summary(reads) {
        reads = reads || {};
        var v = parseVersion(reads.version), run = parseRunning(reads.running), sn = parseSnooping(reads.snooping);
        var ports = parseInterfacesStatus(reads.status).filter(function (p) { return !/^Po/i.test(p.name); });
        var vlan = parseIpBrief(reads.brief).filter(function (x) { return /^vlan0*1$/i.test(x.iface); })[0] || null;
        var ip = run.vlan1.ip || (vlan && /^\d/.test(vlan.ip) ? vlan.ip : '');
        var trusted = sn.supported && sn.trusted.length ? sn.trusted : run.trusted;
        return {
            hostname: run.hostname || v.hostname, model: v.model, ios: v.ios, uptime: v.uptime,
            ports: ports.map(function (p) { return { name: p.name, status: p.status, desc: p.desc, speed: p.speed }; }),
            vlan1: { ip: ip, mask: run.vlan1.mask, dhcp: run.vlan1.dhcp, up: vlan ? /^up$/i.test(vlan.status) : !run.vlan1.shutdown },
            gateway: run.gateway,
            snooping: { supported: sn.supported, on: sn.supported ? sn.on : run.snooping.on, vlans: sn.vlans || run.snooping.vlans, option82: sn.supported ? sn.option82 : run.snooping.option82, trusted: trusted },
            snmpCommunities: run.snmpCommunities
        };
    }

    // The last n physical ports of the switch's own list ("last 2", "last 4").
    function lastPorts(ports, n) {
        var names = (ports || []).map(function (p) { return typeof p === 'string' ? p : p.name; }).filter(function (x) { return !/^Po/i.test(x); });
        return names.slice(Math.max(0, names.length - n));
    }

    // ---------------- checking what the owner chose ----------------
    function parseIp(v) {
        var s = String(v === undefined || v === null ? '' : v).trim();
        if (!/^(\d{1,3}\.){3}\d{1,3}$/.test(s)) return null;
        var p = s.split('.').map(Number);
        if (p.some(function (x) { return x > 255; })) return null;
        return { text: p.join('.'), n: (((p[0] * 256 + p[1]) * 256 + p[2]) * 256 + p[3]) >>> 0 };
    }
    // "255.255.255.0", "/24" or "24" -> { mask: '255.255.255.0', prefix: 24 }, or null. Only 8 to 30.
    function parseMask(v) {
        var s = String(v === undefined || v === null ? '' : v).trim().replace(/^\//, '');
        var prefix = null;
        if (/^\d{1,2}$/.test(s)) prefix = Number(s);
        else {
            var ip = parseIp(s);
            if (!ip) return null;
            var n = ip.n, bits = 0;
            while (bits < 32 && (n & (0x80000000 >>> bits)) !== 0) bits++;
            if (bits < 32 && ((n << bits) >>> 0) !== 0) return null; // not a run of ones then zeros
            prefix = bits;
        }
        if (!(prefix >= 8 && prefix <= 30)) return null;
        var m = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
        return { mask: [m >>> 24, (m >>> 16) & 255, (m >>> 8) & 255, m & 255].join('.'), prefix: prefix };
    }
    function hostPart(ip, prefix) {
        var m = (~0 << (32 - prefix)) >>> 0;
        var h = (ip.n & ~m) >>> 0;
        return { network: h === 0, broadcast: h === ((~m) >>> 0) };
    }

    // input: { upstream: [port names], ip, mask, gateway, snmp } ; ports: the switch's own port list (names or {name})
    // opts: { connectedTo }: the address TowerDesk reached the switch at over the network (not for the console cable)
    // -> { ok, errors: { field: text }, clean: { upstream, ip, mask, prefix, gateway, snmp } }
    function validate(input, ports, opts) {
        input = input || {}; opts = opts || {};
        var e = {}, c = {};
        var names = (ports || []).map(function (p) { return typeof p === 'string' ? p : p.name; });
        var up = Array.isArray(input.upstream) ? input.upstream.map(String) : [];
        var seen = {};
        up = up.filter(function (n) { if (seen[n]) return false; seen[n] = 1; return true; });
        if (!up.length) e.upstream = 'Choose at least one upstream port (the ports that go to your router).';
        else if (up.some(function (n) { return names.indexOf(n) < 0 || !PORT_RE.test(n); })) e.upstream = 'Choose ports from the switch\'s own list.';
        else if (up.length >= names.length) e.upstream = 'Leave at least one port for customers. Not every port can be upstream.';
        else c.upstream = names.filter(function (n) { return seen[n]; }); // in the switch's own order

        var ip = parseIp(input.ip), mk = parseMask(input.mask), gw = parseIp(input.gateway);
        if (!mk) e.mask = 'The mask looks like 255.255.255.0 (or 24).';
        else { c.mask = mk.mask; c.prefix = mk.prefix; }
        if (!ip) e.ip = 'The address looks like 192.168.1.10.';
        else if (mk && (hostPart(ip, mk.prefix).network || hostPart(ip, mk.prefix).broadcast)) e.ip = 'That is the network\'s first or last address. Choose another one.';
        else c.ip = ip.text;
        if (!gw) e.gateway = 'The gateway looks like 192.168.1.1 (usually your router).';
        else if (c.ip && mk && !mr.sameNet(c.ip, gw.text, mk.prefix)) e.gateway = 'The gateway must be in the same network as the address.';
        else if (c.ip && gw.text === c.ip) e.gateway = 'The gateway cannot be the switch\'s own address.';
        else c.gateway = gw.text;
        if (c.ip && opts.connectedTo && c.ip !== opts.connectedTo) e.ip = 'TowerDesk reaches the switch at this address now. Changing it over the network would cut the connection before it is saved. Keep it, or use the console cable.';
        c.snmp = input.snmp === true;
        var ok = !Object.keys(e).length;
        return { ok: ok, errors: e, clean: ok ? c : null };
    }

    // ---------------- the commands ----------------
    // clean: from validate(). community: the SNMP community to add (only when clean.snmp), never shown.
    // -> [{ cmd, sub, secret }]: sub = typed inside an interface (shown indented); secret = the text to mask.
    function commands(clean, community) {
        var out = [];
        function add(cmd, sub, secret) { out.push({ cmd: cmd, sub: !!sub, secret: secret || '' }); }
        // Trust the upstream ports first, so DHCP answers from the router are never dropped while snooping comes on.
        clean.upstream.forEach(function (p) {
            add('interface ' + p);
            add('ip dhcp snooping trust', true);
            add('exit', true);
        });
        // With snooping on, the switch adds "option 82" to customers' DHCP requests (with an empty relay address).
        // A MikroTik DHCP server, like many others, then gives no address. This keeps option 82 out.
        add('no ip dhcp snooping information option');
        add('ip dhcp snooping vlan 1');
        add('ip dhcp snooping');
        if (clean.snmp) {
            if (!COMMUNITY_RE.test(String(community || ''))) throw new Error('No SNMP community was made.');
            add('snmp-server community ' + community + ' RO', false, community);
        }
        add('ip default-gateway ' + clean.gateway);
        add('interface vlan 1');
        add('ip address ' + clean.ip + ' ' + clean.mask, true);
        add('no shutdown', true);
        add('exit', true);
        return out;
    }
    function maskLine(l) { return l.secret ? l.cmd.split(l.secret).join(MASKED) : l.cmd; }
    // What the preview shows: the exact lines, secrets masked, interface lines indented.
    function preview(list) { return list.map(function (l) { return (l.sub ? ' ' : '') + maskLine(l); }); }
    // Same list for the plan step, before a community exists (masked placeholder).
    function previewPlan(clean) {
        return preview(commands(clean, clean.snmp ? 'td000000000000' : '')).map(function (l) { return l.replace('td000000000000', MASKED); });
    }

    return {
        BAUDS: BAUDS, MASKED: MASKED, PORT_RE: PORT_RE, REJECT_RE: REJECT_RE,
        shortName: shortName, parseVersion: parseVersion, parseInterfacesStatus: parseInterfacesStatus, parseIpBrief: parseIpBrief,
        parseRunning: parseRunning, parseSnooping: parseSnooping, summary: summary, lastPorts: lastPorts,
        parseIp: parseIp, parseMask: parseMask, validate: validate, commands: commands, maskLine: maskLine, preview: preview, previewPlan: previewPlan
    };
}));
