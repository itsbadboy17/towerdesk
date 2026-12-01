// "Set up a Cisco switch", one step at a time (/stepper.js): how it is connected -> connect (live state, login only
// when the switch asks) -> what it has now -> choose -> preview and apply -> done. The server keeps the connection
// (/api/cisco-setup/...); this page asks for its state every moment while something is going on. Passwords typed
// here are sent once for the login and cleared from the page straight after.
(function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var esc = window.TowerDesk.fmt.esc;
    var CM = window.TowerDesk.ciscoModel;
    var root = $('cs');
    var W = { via: '', id: '', view: null, timer: null, target: '', planned: null, chosenFor: '' };
    var ltr = function (v) { return '<bdi dir="ltr">' + esc(v) + '</bdi>'; };
    var t = function (s) { return '<span>' + esc(s) + '</span>'; };

    function api(method, url, body) {
        return fetch(url, { method: method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
            .then(function (r) { return r.json(); })
            .catch(function () { return { ok: false, error: 'TowerDesk did not answer. Is it still running?' }; });
    }

    // ---------------- what each state means, in plain words ----------------
    var STATES = {
        connecting: ['Connecting…', 'Opening the way to the switch.'],
        silent: ['Waiting for an answer…', 'Pressing Enter on the switch.'],
        unknown: ['The switch is talking', 'Waiting for its prompt.'],
        booting: ['The switch is starting', 'This takes 1 to 3 minutes after it is switched on. Wait here; TowerDesk carries on by itself.'],
        loader: ['Stopped in the boot loader', 'The switch shows "switch:". It may still be loading its software.'],
        'press-return': ['Start-up finished', 'Pressing Enter for you.'],
        dialog: ['First-start questions', 'The switch offers its setup questions. TowerDesk answers no.'],
        autoinstall: ['First-start questions', 'Stopping auto-install.'],
        more: ['Reading', 'Showing the next page.'],
        config: ['Leaving configuration mode', 'Going back to the normal prompt.'],
        username: ['The switch asks for a login', 'Type its username and password below.'],
        password: ['The switch asks for a password', 'Type it below.'],
        enable: ['The switch asks for its enable password', 'Type it below.'],
        user: ['Logged in', 'Asking for full access (enable).'],
        privileged: ['Logged in with full access', 'Getting ready.'],
        ready: ['Ready', 'TowerDesk is logged in with full access. Press Next to read its settings.'],
        failed: ['It did not work', '']
    };
    var HINTS = {
        silent: {
            serial: ['Check that the cable is in the switch\'s CONSOLE port.', 'Check that you chose the right COM port.', 'Try another speed. Most switches use 9600.', 'Check that the switch has power.'],
            net: ['Check the address.', 'Check that SSH or Telnet is switched on on the switch.']
        },
        loader: ['The switch did not find its software by itself. A person at the console has to start it (type boot).']
    };
    var PORT_STATUS = { connected: 'Connected', notconnect: 'Not connected', disabled: 'Switched off', 'err-disabled': 'Blocked by an error', inactive: 'Not active' };

    // ---------------- the steps ----------------
    var TITLES = { how: 'How it is connected', connect: 'Connect', now: 'What it has now', choose: 'Choose', preview: 'Preview and apply', done: '' };
    var INTRO = {
        how: 'How is the switch connected to this computer?',
        connect: 'TowerDesk is talking to the switch. It shows what the switch is doing at each moment.',
        now: 'This is how the switch is set up now. Nothing has been changed.',
        choose: 'Choose the upstream ports and the switch\'s address.',
        preview: 'These are the exact lines TowerDesk will type. Nothing has been typed yet.',
        done: 'Finished.'
    };
    var NEXT = { how: 'Connect', connect: 'Next: read its settings', now: 'Next: choose', choose: 'Preview', preview: 'Apply to the switch' };
    var FLOW = ['how', 'connect', 'now', 'choose', 'preview', 'done'];
    var S = window.TowerDesk.stepper({
        root: root,
        flow: function () { return FLOW; },
        title: function (s) { return TITLES[s]; },
        intro: function (s) { return esc(INTRO[s]); },
        nextLabel: function (s) { return NEXT[s]; },
        backTo: function (s) { return s === 'done' ? '' : null; }
    });

    // Step 1: how
    function choose(via) {
        W.via = via;
        Array.prototype.forEach.call(document.querySelectorAll('#cs-via .pv-card'), function (c) { var i = c.querySelector('input'); i.checked = i.value === via; c.classList.toggle('on', i.checked); });
        $('cs-net').hidden = via !== 'net';
        $('cs-cable').hidden = via !== 'serial';
        if (via === 'serial' && !$('cs-com').options.length) listPorts();
    }
    $('cs-via').addEventListener('change', function (e) { if (e.target.name === 'cs-via') choose(e.target.value); });
    $('cs-proto').addEventListener('change', function () { $('cs-port').placeholder = this.value === 'ssh' ? '22' : '23'; });
    $('cs-baud').innerHTML = CM.BAUDS.map(function (b) { return '<option value="' + b + '"' + (b === 9600 ? ' selected' : '') + '>' + b + '</option>'; }).join('');

    function listPorts() {
        $('cs-com-hint').textContent = 'Looking for cables…';
        $('cs-refresh').disabled = true;
        api('GET', '/api/cisco-setup/ports').then(function (r) {
            $('cs-refresh').disabled = false;
            var ports = (r && r.ports) || [];
            var keep = $('cs-com').value;
            $('cs-com').innerHTML = ports.map(function (p) { return '<option value="' + esc(p.port) + '">' + esc(p.name && p.name !== p.port ? p.name : p.port) + '</option>'; }).join('');
            if (keep && ports.some(function (p) { return p.port === keep; })) $('cs-com').value = keep;
            else if (ports.length) $('cs-com').value = ports[ports.length - 1].port; // a USB cable is usually the newest
            $('cs-com-hint').textContent = ports.length ? 'Choose the cable. A USB cable is often called "USB Serial Port".' : 'No COM port found. Plug the cable in, then refresh.';
        });
    }
    $('cs-refresh').addEventListener('click', listPorts);

    function target() {
        if (W.via === 'serial') return { via: 'serial', comPort: $('cs-com').value, baud: Number($('cs-baud').value) };
        return { via: $('cs-proto').value, host: $('cs-host').value.trim(), port: $('cs-port').value.trim() || undefined };
    }
    S.guard('how', function (done) {
        ['cs-host-e', 'cs-port-e', 'cs-com-e'].forEach(function (id) { $(id).textContent = ''; });
        if (!W.via) return done(false, 'Choose how the switch is connected.');
        var tg = target();
        if (W.via === 'serial') {
            if (!tg.comPort) { $('cs-com-e').textContent = 'Choose a COM port from the list.'; return done(false, 'Choose a COM port from the list.'); }
        } else {
            if (!CM.parseIp(tg.host)) { $('cs-host-e').textContent = 'The switch address looks like 192.168.1.10.'; return done(false, 'The switch address looks like 192.168.1.10.'); }
            if (tg.port && !/^\d{1,5}$/.test(tg.port)) { $('cs-port-e').textContent = 'A port is a number, like 22.'; return done(false, 'A port is a number, like 22.'); }
        }
        done(true);
    });

    // Step 2: connect
    function poll(ms) {
        clearTimeout(W.timer);
        W.timer = setTimeout(function () {
            if (!W.id) return;
            api('GET', '/api/cisco-setup/session/' + W.id).then(function (v) { got(v); });
        }, ms || 700);
    }
    var waiters = [];
    function got(v) {
        if (!v || v.ok === false) {
            W.view = null; W.id = '';
            renderState({ state: 'failed', error: { message: (v && v.error) || 'It did not work.' }, steps: [], need: [] });
            flush();
            return;
        }
        W.view = v;
        renderState(v);
        var working = v.busy || (v.job && v.job.running);
        if (S.step() === 'now') renderReading(v);
        if (S.step() === 'preview') renderApplying(v);
        if (working) poll(); else flush();
    }
    // Things waiting for the switch to be idle again (a read or an apply finishing).
    function whenIdle(fn) { waiters.push(fn); }
    function flush() { var w = waiters; waiters = []; w.forEach(function (fn) { fn(W.view); }); }

    function connect() {
        var tg = target();
        W.target = JSON.stringify(tg);
        W.view = null; W.planned = null; W.chosenFor = '';
        renderState({ state: 'connecting', steps: [], need: [] });
        api('POST', '/api/cisco-setup/connect', tg).then(function (v) { if (v && v.id) W.id = v.id; got(v); });
    }
    function endSession() {
        if (W.id) api('POST', '/api/cisco-setup/session/' + W.id + '/close');
        W.id = ''; W.view = null;
    }
    S.enter('connect', function () {
        // A new target (or a closed connection) means a new session; coming back to the same live one keeps it.
        if (!W.id || W.target !== JSON.stringify(target()) || (W.view && W.view.state === 'failed')) { endSession(); connect(); }
        else renderState(W.view);
    });
    S.guard('connect', function (done) {
        if (W.view && W.view.ready) return done(true);
        done(false, W.view && W.view.need && W.view.need.length ? 'Log in first.' : 'Wait until the switch is ready.');
    });
    $('cs-retry').addEventListener('click', function () { endSession(); connect(); });

    function renderState(v) {
        var key = v.ready ? 'ready' : v.state, st = STATES[key] || STATES.unknown;
        var h = '<div class="cs-state-head cs-' + esc(v.ready ? 'ok' : key === 'failed' ? 'bad' : 'wait') + '"><strong>' + esc(st[0]) + '</strong>';
        if (v.hostname) h += ' <span class="muted">' + ltr(v.hostname) + '</span>';
        h += '</div>';
        if (key === 'failed') {
            h += '<p>' + esc((v.error && v.error.message) || 'It did not work.') + '</p>';
            var hints = v.error && v.error.kind === 'silent' ? HINTS.silent[W.via === 'serial' ? 'serial' : 'net'] : v.error && v.error.kind === 'loader' ? HINTS.loader : null;
            if (hints) h += '<ul class="cs-hints">' + hints.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
        } else if (st[1]) h += '<p class="muted">' + esc(st[1]) + '</p>';
        if (v.line && !v.ready && key !== 'ready') h += '<p class="cs-line"><span class="muted">The switch says:</span> <bdi dir="ltr" class="mono">' + esc(v.line) + '</bdi></p>';
        $('cs-state').innerHTML = h;
        var trail = (v.steps || []).filter(function (s) { return STATES[s.state] && ['silent', 'more', 'unknown', 'connecting'].indexOf(s.state) < 0; });
        var words = [];
        trail.forEach(function (s) { var w = STATES[s.state][0]; if (words[words.length - 1] !== w) words.push(w); });
        $('cs-trail').innerHTML = words.slice(-6).map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('');
        var need = v.need || [];
        $('cs-login').hidden = !need.length || v.busy;
        $('cs-f-user').hidden = need.indexOf('username') < 0;
        $('cs-f-pass').hidden = need.indexOf('password') < 0;
        $('cs-f-en').hidden = need.indexOf('enablePassword') < 0;
        $('cs-refused').hidden = !v.refused;
        $('cs-again').hidden = key !== 'failed';
        if (need.length && !v.busy) {
            var first = need.indexOf('username') >= 0 ? 'cs-user' : need.indexOf('password') >= 0 ? 'cs-pass' : 'cs-en';
            if (document.activeElement && document.activeElement.closest && !document.activeElement.closest('#cs-login')) $(first).focus();
        }
    }
    $('cs-login').addEventListener('keydown', function (e) { if (e.key === 'Enter') e.stopPropagation(); }); // Enter logs in here, it is not Next
    $('cs-login').addEventListener('submit', function (e) {
        e.preventDefault();
        if (!W.id) return;
        var need = (W.view && W.view.need) || [], body = {};
        if (need.indexOf('username') >= 0) body.username = $('cs-user').value;
        if (need.indexOf('password') >= 0) body.password = $('cs-pass').value;
        if (need.indexOf('enablePassword') >= 0) body.enablePassword = $('cs-en').value;
        $('cs-pass').value = ''; $('cs-en').value = ''; // sent once, not kept in the page
        $('cs-login').hidden = true;
        api('POST', '/api/cisco-setup/session/' + W.id + '/login', body).then(got);
    });

    // Step 3: what it has now
    S.enter('now', function () {
        if (W.view && W.view.summary) { renderSummary(W.view.summary); return; }
        $('cs-summary').innerHTML = '';
        startJob('read', {}, function () { });
    });
    S.guard('now', function (done) {
        if (W.view && W.view.summary) return done(true);
        if (W.view && W.view.job && W.view.job.running) return done(false, 'Wait, TowerDesk is still reading the switch.');
        startJob('read', {}, function (v) { done(!!(v && v.summary), v && v.job && v.job.error); });
    });
    function startJob(kind, body, then) {
        if (!W.id) return then(null);
        api('POST', '/api/cisco-setup/session/' + W.id + '/' + kind, body).then(function (v) {
            if (!v || v.ok === false) { S.say((v && v.error) || 'It did not work.', true); return then(v); }
            whenIdle(then);
            got(v);
        });
    }
    function renderReading(v) {
        var j = v.job;
        if (!j || j.kind !== 'read') return;
        var h = '';
        if (j.running) h = '<p><strong>Reading the switch…</strong></p><ul class="cs-reads">' + j.lines.map(function (l) { return '<li class="' + (l.ok ? 'ok' : 'now') + '"><bdi dir="ltr" class="mono">' + esc(l.cmd) + '</bdi></li>'; }).join('') + '</ul>';
        else if (j.ok === false) h = '<p class="live-error">' + esc(j.error || 'It did not work.') + '</p>';
        $('cs-reading').innerHTML = h;
        if (!j.running && v.summary) renderSummary(v.summary);
    }
    function onOff(on) { return on ? '<span class="status-badge healthy">On</span>' : '<span class="status-badge">Off</span>'; }
    function portTiles(ports) {
        return ports.map(function (p) {
            var cls = p.status === 'connected' ? 'up' : /disabled/.test(p.status) ? 'off' : 'down';
            return '<li class="cs-port ' + cls + '"><bdi dir="ltr" class="cs-pname">' + esc(p.name) + '</bdi><span class="cs-pstat">' + (PORT_STATUS[p.status] ? esc(PORT_STATUS[p.status]) : ltr(p.status || '–')) + '</span>' + (p.desc ? '<bdi class="cs-pdesc muted">' + esc(p.desc) + '</bdi>' : '') + '</li>';
        }).join('');
    }
    function renderSummary(s) {
        var up = s.ports.filter(function (p) { return p.status === 'connected'; }).length;
        var row = function (label, value) { return '<div><dt>' + esc(label) + '</dt><dd>' + value + '</dd></div>'; };
        var none = t('Not set');
        var h = '<dl class="cs-facts">' +
            row('Model', s.model ? ltr(s.model) : t('Not known')) +
            row('Software', s.ios ? ltr('IOS ' + s.ios) : t('Not known')) +
            row('Name', s.hostname ? ltr(s.hostname) : none) +
            row('Address (VLAN 1)', s.vlan1.ip ? ltr(s.vlan1.ip + (s.vlan1.mask ? ' / ' + s.vlan1.mask : '')) : s.vlan1.dhcp ? t('From DHCP') : none) +
            row('Gateway', s.gateway ? ltr(s.gateway) : none) +
            row('DHCP snooping', s.snooping.supported ? onOff(s.snooping.on) : t('This switch does not have it')) +
            row('Trusted ports', s.snooping.trusted.length ? ltr(s.snooping.trusted.join(', ')) : t('None')) +
            row('Ports connected', ltr(up + ' / ' + s.ports.length)) +
            '</dl>';
        h += '<h3 class="cs-h">Ports</h3><ul class="cs-ports">' + portTiles(s.ports) + '</ul>';
        $('cs-summary').innerHTML = h;
    }

    // Step 4: choose
    S.enter('choose', function () {
        var s = W.view && W.view.summary;
        if (!s) return;
        var key = W.id + '|' + s.ports.length;
        if (W.chosenFor === key) return; // keep what the owner already chose
        W.chosenFor = key;
        var trusted = s.snooping.trusted || [];
        $('cs-upstream').innerHTML = s.ports.map(function (p) {
            return '<label class="cs-port cs-box ' + (p.status === 'connected' ? 'up' : 'down') + '"><input type="checkbox" value="' + esc(p.name) + '"' + (trusted.indexOf(p.name) >= 0 ? ' checked' : '') + '><bdi dir="ltr" class="cs-pname">' + esc(p.name) + '</bdi>' + (p.desc ? '<bdi class="cs-pdesc muted">' + esc(p.desc) + '</bdi>' : '') + '</label>';
        }).join('');
        if (!trusted.length) pick(4);
        $('cs-ip').value = s.vlan1.ip || (W.via !== 'serial' ? JSON.parse(W.target).host || '' : '');
        $('cs-mask').value = s.vlan1.mask || '255.255.255.0';
        $('cs-gw').value = s.gateway || '';
        $('cs-snmp').checked = false;
        markPicked();
    });
    function pick(n) {
        var names = CM.lastPorts((W.view.summary || {}).ports || [], n);
        Array.prototype.forEach.call(document.querySelectorAll('#cs-upstream input'), function (i) { i.checked = names.indexOf(i.value) >= 0; });
        markPicked();
    }
    function markPicked() { Array.prototype.forEach.call(document.querySelectorAll('#cs-upstream .cs-box'), function (l) { l.classList.toggle('on', l.querySelector('input').checked); }); }
    document.querySelector('.cs-quick').addEventListener('click', function (e) { var b = e.target.closest('[data-pick]'); if (b) pick(Number(b.dataset.pick)); });
    $('cs-upstream').addEventListener('change', markPicked);
    function choice() {
        return {
            upstream: Array.prototype.filter.call(document.querySelectorAll('#cs-upstream input'), function (i) { return i.checked; }).map(function (i) { return i.value; }),
            ip: $('cs-ip').value.trim(), mask: $('cs-mask').value.trim(), gateway: $('cs-gw').value.trim(), snmp: $('cs-snmp').checked
        };
    }
    function showErrors(e) { ['upstream', 'ip', 'mask', 'gateway'].forEach(function (f) { $('cs-e-' + f).textContent = (e && e[f]) || ''; }); }
    S.guard('choose', function (done) {
        var c = choice();
        var v = CM.validate(c, W.view.summary.ports); // the server checks again
        showErrors(v.errors);
        if (!v.ok) return done(false, 'Check the values marked above.');
        api('POST', '/api/cisco-setup/session/' + W.id + '/plan', c).then(function (p) {
            if (!p || p.ok === false) { showErrors(p && p.errors); return done(false, (p && p.error) || 'Check the values marked above.'); }
            W.planned = { choice: c, plan: p };
            done(true);
        });
    });

    // Step 5: preview and apply
    var NOTES = {
        gateway: 'The gateway changes. If TowerDesk reaches the switch through that gateway, the connection may drop after that line.',
        snmp: 'The SNMP community is shown as •••••••• here. TowerDesk keeps the real name.'
    };
    S.enter('preview', function () {
        var p = W.planned.plan;
        $('cs-cmds').textContent = p.commands.join('\n');
        $('cs-notes').innerHTML = (p.notes || []).map(function (n) { return NOTES[n] ? '<li>' + esc(NOTES[n]) + '</li>' : ''; }).join('');
        $('cs-writeoff').hidden = !!(W.view && W.view.writeOn);
        $('cs-applying').innerHTML = '';
    });
    S.guard('preview', function (done) {
        if (!(W.view && W.view.writeOn)) return done(false, 'Writing to devices is switched off. An admin can switch it on in Settings (Device setup).');
        var body = Object.assign({}, W.planned.choice, { save: $('cs-save').checked });
        startJob('apply', body, function (v) {
            if (!v || !v.job) return done(false, (v && v.error) || 'It did not work.');
            if (v.job.ok) return done(true);
            done(false, v.job.error || 'The switch refused a line. TowerDesk stopped there and typed nothing after it.');
        });
    });
    function lineList(lines, failedAt, answer) {
        return '<ol class="cs-lines" dir="ltr">' + lines.map(function (l, i) {
            return '<li class="' + (l.ok ? 'ok' : 'bad') + '"><span class="cs-mark" aria-hidden="true">' + (l.ok ? '✓' : '✗') + '</span><code>' + esc(l.cmd) + '</code>' +
                (i === failedAt && answer ? '<pre class="cs-answer mono" data-no-i18n>' + esc(answer) + '</pre>' : '') + '</li>';
        }).join('') + '</ol>';
    }
    function renderApplying(v) {
        var j = v.job;
        if (!j || j.kind !== 'apply') return;
        var h = '<p><strong>' + esc(j.running ? 'Typing on the switch…' : j.ok ? 'All lines were accepted.' : 'The switch refused a line. TowerDesk stopped there and typed nothing after it.') + '</strong></p>';
        $('cs-applying').innerHTML = h + lineList(j.lines, j.failedAt, j.answer);
    }

    // Done
    function savedLine(saved) {
        return saved ? '<span class="status-badge healthy">Saved</span> <span>The switch keeps this after a restart.</span>'
            : '<span class="status-badge warning">Not saved yet</span> <span>The switch forgets this when it restarts, until it is saved.</span>';
    }
    S.enter('done', function () {
        $('cs-savenow').hidden = false; $('cs-savemsg').textContent = '';
        var j = W.view.job, h = '<p class="cs-state-head cs-ok"><strong>All lines were accepted.</strong></p>' + lineList(j.lines);
        h += '<p id="cs-savedline">' + savedLine(j.saved) + '</p>';
        if (j.monitor) {
            h += '<p><span>' + esc(j.monitor.done === 'added' ? 'Added to Monitoring.' : 'The switch already in Monitoring now uses SNMP.') + '</span> ' +
                (j.monitor.verified ? '<span>SNMP answers.</span>' : '<span>SNMP does not answer TowerDesk yet. Check that this computer can reach the new address.</span>') + '</p>';
        }
        $('cs-result').innerHTML = h;
        $('cs-saveact').hidden = !!j.saved;
        $('cs-tomon').hidden = !j.monitor;
    });
    $('cs-savenow').addEventListener('click', function () {
        $('cs-savenow').disabled = true;
        $('cs-savemsg').textContent = 'Saving…';
        startJob('save', {}, function (v) {
            $('cs-savenow').disabled = false;
            var ok = v && v.job && v.job.saved;
            $('cs-savemsg').textContent = ok ? 'Saved. The switch keeps this after a restart.' : (v && v.job && v.job.error) || 'The switch did not confirm the save.';
            if (ok) { $('cs-savenow').hidden = true; if ($('cs-savedline')) $('cs-savedline').innerHTML = savedLine(true); }
        });
    });
    $('cs-close').addEventListener('click', function () { endSession(); S.go('how'); });

    // Leaving the page frees the console cable.
    window.addEventListener('pagehide', function () { if (W.id && navigator.sendBeacon) navigator.sendBeacon('/api/cisco-setup/session/' + W.id + '/close'); });

    // ---------------- Arabic ----------------
    var AR = {
        'Set up a Cisco switch': 'إعداد سويچ Cisco',
        'Read a Cisco switch\'s settings and set its address and DHCP protection. TowerDesk shows every command before anything is typed on the switch.': 'اقرأ إعدادات سويچ Cisco واضبط عنوانه وحماية DHCP. يعرض TowerDesk كل أمر قبل أن يُكتب أي شيء على السويچ.',
        'How it is connected': 'كيف هو متصل', 'Connect': 'اتصال', 'What it has now': 'ما فيه الآن', 'Choose': 'اختر', 'Preview and apply': 'معاينة وتطبيق',
        'How is the switch connected to this computer?': 'كيف يتصل السويچ بهذا الحاسوب؟',
        'TowerDesk is talking to the switch. It shows what the switch is doing at each moment.': 'TowerDesk يتحدث مع السويچ، ويعرض ما يفعله السويچ في كل لحظة.',
        'This is how the switch is set up now. Nothing has been changed.': 'هذه إعدادات السويچ الحالية. لم يتغير شيء.',
        'Choose the upstream ports and the switch\'s address.': 'اختر منافذ الصعود (upstream) وعنوان السويچ.',
        'These are the exact lines TowerDesk will type. Nothing has been typed yet.': 'هذه الأسطر نفسها التي سيكتبها TowerDesk. لم يُكتب شيء بعد.',
        'Finished.': 'انتهى.',
        'Next: read its settings': 'التالي: اقرأ إعداداته', 'Next: choose': 'التالي: اختر', 'Preview': 'معاينة', 'Apply to the switch': 'طبّق على السويچ',
        'Over the network': 'عبر الشبكة', 'It already has an IP address that this computer can reach.': 'له عنوان IP يصل إليه هذا الحاسوب.',
        'By console cable': 'بكيبل الكونسول', 'It has no IP address yet, or you do not know it. Plug the console cable into this computer.': 'ليس له عنوان IP بعد، أو لا تعرفه. صِل كيبل الكونسول بهذا الحاسوب.',
        'Switch address': 'عنوان السويچ', 'Way in': 'طريقة الدخول', 'Most switches have SSH. Older ones only have Telnet.': 'أغلب السويچات فيها SSH. القديمة فيها Telnet فقط.',
        'Port': 'المنفذ', '(optional)': '(اختياري)', 'Empty means the usual port.': 'الفراغ يعني المنفذ المعتاد.',
        'COM port': 'منفذ COM', 'Speed': 'السرعة', 'Cisco switches use 9600 unless someone changed it.': 'سويچات Cisco تستخدم 9600 ما لم يغيّرها أحد.',
        'Refresh the list': 'حدّث القائمة', 'The cable is not in the list': 'الكيبل ليس في القائمة',
        'Plug the USB console cable into this computer and wait a few seconds. Then press': 'صِل كيبل الكونسول USB بهذا الحاسوب وانتظر بضع ثوانٍ. ثم اضغط',
        'The other end goes into the switch\'s': 'الطرف الآخر يدخل في منفذ', 'CONSOLE': 'CONSOLE', 'port (not a numbered port).': 'في السويچ (ليس منفذاً مرقّماً).',
        'Some cables need a driver from the cable maker. After it is installed, Windows shows the cable as a COM port.': 'بعض الكيبلات تحتاج تعريفاً من صانعها. بعد تثبيته يظهر الكيبل في Windows كمنفذ COM.',
        'Looking for cables…': 'جارٍ البحث عن الكيبلات…', 'Choose the cable. A USB cable is often called "USB Serial Port".': 'اختر الكيبل. كيبل USB غالباً اسمه "USB Serial Port".',
        'No COM port found. Plug the cable in, then refresh.': 'لم يُعثر على منفذ COM. صِل الكيبل ثم حدّث.',
        'Choose how the switch is connected.': 'اختر كيف يتصل السويچ.', 'Choose a COM port from the list.': 'اختر منفذ COM من القائمة.', 'Choose a speed from the list.': 'اختر سرعة من القائمة.',
        'The switch address looks like 192.168.1.10.': 'عنوان السويچ يكون مثل 192.168.1.10.', 'A port is a number, like 22.': 'المنفذ رقم، مثل 22.',
        'Connecting…': 'جارٍ الاتصال…', 'Opening the way to the switch.': 'فتح الطريق إلى السويچ.',
        'Waiting for an answer…': 'بانتظار الرد…', 'Pressing Enter on the switch.': 'الضغط على Enter في السويچ.',
        'The switch is talking': 'السويچ يكتب', 'Waiting for its prompt.': 'بانتظار سطر الأوامر.',
        'The switch is starting': 'السويچ يقلع', 'This takes 1 to 3 minutes after it is switched on. Wait here; TowerDesk carries on by itself.': 'يستغرق هذا من 1 إلى 3 دقائق بعد التشغيل. انتظر هنا؛ TowerDesk يكمل وحده.',
        'Stopped in the boot loader': 'متوقف في محمّل الإقلاع', 'The switch shows "switch:". It may still be loading its software.': 'السويچ يعرض "switch:". قد يكون ما زال يحمّل نظامه.',
        'Start-up finished': 'انتهى الإقلاع', 'Pressing Enter for you.': 'نضغط Enter عنك.',
        'First-start questions': 'أسئلة التشغيل الأول', 'The switch offers its setup questions. TowerDesk answers no.': 'السويچ يعرض أسئلة الإعداد. TowerDesk يجيب: لا.', 'Stopping auto-install.': 'إيقاف التثبيت التلقائي.',
        'Reading': 'قراءة', 'Showing the next page.': 'عرض الصفحة التالية.',
        'Leaving configuration mode': 'الخروج من وضع الإعداد', 'Going back to the normal prompt.': 'العودة إلى سطر الأوامر العادي.',
        'The switch asks for a login': 'السويچ يطلب تسجيل الدخول', 'Type its username and password below.': 'اكتب اسم المستخدم وكلمة المرور في الأسفل.',
        'The switch asks for a password': 'السويچ يطلب كلمة مرور', 'Type it below.': 'اكتبها في الأسفل.',
        'The switch asks for its enable password': 'السويچ يطلب كلمة مرور enable',
        'Logged in': 'تم الدخول', 'Asking for full access (enable).': 'طلب الصلاحية الكاملة (enable).',
        'Logged in with full access': 'تم الدخول بصلاحية كاملة', 'Getting ready.': 'جارٍ التحضير.',
        'Ready': 'جاهز', 'TowerDesk is logged in with full access. Press Next to read its settings.': 'TowerDesk داخل بصلاحية كاملة. اضغط التالي لقراءة الإعدادات.',
        'It did not work': 'لم ينجح', 'It did not work.': 'لم ينجح.', 'The switch says:': 'السويچ يقول:',
        'Check that the cable is in the switch\'s CONSOLE port.': 'تأكد أن الكيبل في منفذ CONSOLE في السويچ.', 'Check that you chose the right COM port.': 'تأكد أنك اخترت منفذ COM الصحيح.',
        'Try another speed. Most switches use 9600.': 'جرّب سرعة أخرى. أغلب السويچات تستخدم 9600.', 'Check that the switch has power.': 'تأكد أن السويچ فيه كهرباء.',
        'Check the address.': 'تأكد من العنوان.', 'Check that SSH or Telnet is switched on on the switch.': 'تأكد أن SSH أو Telnet مفعّل في السويچ.',
        'The switch did not find its software by itself. A person at the console has to start it (type boot).': 'السويچ لم يجد نظامه وحده. يجب أن يشغّله شخص من الكونسول (بكتابة boot).',
        'The switch did not accept that. Type it again.': 'السويچ لم يقبل ذلك. اكتبه مرة أخرى.',
        'Username': 'اسم المستخدم', 'Password': 'كلمة المرور', 'Enable password': 'كلمة مرور enable',
        'The second password, for changing settings. Often the same as the first.': 'كلمة المرور الثانية، لتغيير الإعدادات. غالباً نفس الأولى.',
        'TowerDesk types these on the switch for this setup only. They are not saved or shown.': 'يكتبها TowerDesk على السويچ لهذا الإعداد فقط. لا تُحفظ ولا تُعرض.',
        'Log in': 'دخول', 'Try again': 'حاول مرة أخرى', 'Log in first.': 'سجّل الدخول أولاً.', 'Wait until the switch is ready.': 'انتظر حتى يجهز السويچ.',
        'Reading the switch…': 'جارٍ قراءة السويچ…', 'Wait, TowerDesk is still reading the switch.': 'انتظر، TowerDesk ما زال يقرأ السويچ.',
        'Model': 'الموديل', 'Software': 'النظام', 'Name': 'الاسم', 'Address (VLAN 1)': 'العنوان (VLAN 1)', 'Gateway': 'البوابة', 'DHCP snooping': 'DHCP snooping',
        'Trusted ports': 'المنافذ الموثوقة', 'Ports connected': 'المنافذ المتصلة', 'Ports': 'المنافذ', 'Not set': 'غير مضبوط', 'Not known': 'غير معروف',
        'From DHCP': 'من DHCP', 'This switch does not have it': 'هذا السويچ لا يدعمه', 'None': 'لا شيء', 'On': 'يعمل', 'Off': 'متوقف',
        'Connected': 'متصل', 'Not connected': 'غير متصل', 'Switched off': 'مطفأ', 'Blocked by an error': 'محظور بسبب خطأ', 'Not active': 'غير نشط',
        'Upstream ports': 'منافذ الصعود (upstream)',
        'The ports that go to your router or the rest of the network. DHCP answers are trusted only on these. Customers are on all the others.': 'المنافذ التي تذهب إلى الراوتر أو بقية الشبكة. ردود DHCP موثوقة عليها فقط. المشتركون على كل المنافذ الأخرى.',
        'Quick choice': 'اختيار سريع', 'Last 2': 'آخر 2', 'Last 4': 'آخر 4',
        'Management address': 'عنوان الإدارة', 'The switch\'s own address on VLAN 1, so TowerDesk can reach it. All ports stay on VLAN 1.': 'عنوان السويچ نفسه على VLAN 1 حتى يصل إليه TowerDesk. كل المنافذ تبقى على VLAN 1.',
        'Address': 'العنوان', 'Mask': 'القناع', 'Usually your router.': 'عادةً الراوتر.',
        'Monitoring': 'المراقبة', 'Also add it to TowerDesk\'s monitoring': 'أضفه أيضاً إلى مراقبة TowerDesk',
        'Adds a read-only SNMP community with a random name, then adds the switch to Monitoring with it. The name is kept by TowerDesk and never shown.': 'يضيف SNMP community للقراءة فقط باسم عشوائي، ثم يضيف السويچ إلى المراقبة به. يحتفظ TowerDesk بالاسم ولا يعرضه أبداً.',
        'Check the values marked above.': 'تحقق من القيم المؤشرة في الأعلى.',
        'Choose at least one upstream port (the ports that go to your router).': 'اختر منفذ صعود واحداً على الأقل (المنافذ التي تذهب إلى الراوتر).',
        'Choose ports from the switch\'s own list.': 'اختر منافذ من قائمة السويچ نفسه.', 'Leave at least one port for customers. Not every port can be upstream.': 'اترك منفذاً واحداً على الأقل للمشتركين. لا يمكن أن تكون كل المنافذ للصعود.',
        'The mask looks like 255.255.255.0 (or 24).': 'القناع يكون مثل 255.255.255.0 (أو 24).', 'The address looks like 192.168.1.10.': 'العنوان يكون مثل 192.168.1.10.',
        'That is the network\'s first or last address. Choose another one.': 'هذا أول أو آخر عنوان في الشبكة. اختر غيره.',
        'The gateway looks like 192.168.1.1 (usually your router).': 'البوابة تكون مثل 192.168.1.1 (عادةً الراوتر).', 'The gateway must be in the same network as the address.': 'يجب أن تكون البوابة في نفس شبكة العنوان.',
        'The gateway cannot be the switch\'s own address.': 'لا يمكن أن تكون البوابة عنوان السويچ نفسه.',
        'TowerDesk reaches the switch at this address now. Changing it over the network would cut the connection before it is saved. Keep it, or use the console cable.': 'TowerDesk يصل إلى السويچ على هذا العنوان الآن. تغييره عبر الشبكة يقطع الاتصال قبل الحفظ. أبقِه، أو استخدم كيبل الكونسول.',
        'Writing to devices is switched off.': 'الكتابة على الأجهزة متوقفة.', 'An admin can switch it on in Settings (Device setup). You can still look at the commands.': 'يمكن للمدير تفعيلها من الإعدادات (إعداد الأجهزة). ما زال بإمكانك رؤية الأوامر.',
        'Writing to devices is switched off. An admin can switch it on in Settings (Device setup).': 'الكتابة على الأجهزة متوقفة. يمكن للمدير تفعيلها من الإعدادات (إعداد الأجهزة).',
        'These lines will be typed on the switch, in this order:': 'ستُكتب هذه الأسطر على السويچ بهذا الترتيب:',
        'Save it on the switch (write memory)': 'احفظه في السويچ (write memory)',
        'Without this, the switch forgets the change when it restarts. You can also save after you see the result.': 'بدون هذا ينسى السويچ التغيير عند إعادة التشغيل. يمكنك الحفظ أيضاً بعد رؤية النتيجة.',
        'The gateway changes. If TowerDesk reaches the switch through that gateway, the connection may drop after that line.': 'البوابة ستتغير. إذا كان TowerDesk يصل إلى السويچ عبر تلك البوابة فقد ينقطع الاتصال بعد ذلك السطر.',
        'The SNMP community is shown as •••••••• here. TowerDesk keeps the real name.': 'الـ SNMP community تظهر هنا هكذا ••••••••. يحتفظ TowerDesk بالاسم الحقيقي.',
        'Typing on the switch…': 'جارٍ الكتابة على السويچ…', 'All lines were accepted.': 'قُبلت كل الأسطر.',
        'The switch refused a line. TowerDesk stopped there and typed nothing after it.': 'السويچ رفض سطراً. توقف TowerDesk عنده ولم يكتب شيئاً بعده.',
        'Saved': 'محفوظ', 'The switch keeps this after a restart.': 'السويچ يحتفظ بهذا بعد إعادة التشغيل.', 'Not saved yet': 'لم يُحفظ بعد',
        'The switch forgets this when it restarts, until it is saved.': 'السويچ ينسى هذا عند إعادة التشغيل ما لم يُحفظ.',
        'Added to Monitoring.': 'أُضيف إلى المراقبة.', 'The switch already in Monitoring now uses SNMP.': 'السويچ الموجود في المراقبة يستخدم SNMP الآن.', 'SNMP answers.': 'SNMP يرد.',
        'SNMP does not answer TowerDesk yet. Check that this computer can reach the new address.': 'SNMP لا يرد على TowerDesk بعد. تأكد أن هذا الحاسوب يصل إلى العنوان الجديد.',
        'Save it on the switch now': 'احفظه في السويچ الآن', 'Saving…': 'جارٍ الحفظ…', 'Saved. The switch keeps this after a restart.': 'تم الحفظ. السويچ يحتفظ بهذا بعد إعادة التشغيل.',
        'Open Monitoring': 'افتح المراقبة', 'Finish and disconnect': 'إنهاء وقطع الاتصال',
        'TowerDesk did not answer. Is it still running?': 'TowerDesk لم يرد. هل ما زال يعمل؟',
        // Messages from the server
        'The switch does not answer.': 'السويچ لا يرد.', 'The switch stopped in its boot loader (switch: prompt).': 'السويچ توقف في محمّل الإقلاع (switch:).',
        'The switch did not finish starting in time.': 'السويچ لم ينهِ الإقلاع في الوقت المحدد.',
        'This switch has no enable password, so it does not allow "enable" over the network.': 'هذا السويچ ليس فيه كلمة مرور enable، لذلك لا يسمح بـ "enable" عبر الشبكة.',
        'The connection to the switch closed.': 'أُغلق الاتصال بالسويچ.', 'The switch stopped answering.': 'توقف السويچ عن الرد.',
        'The switch refused that username and password.': 'السويچ رفض اسم المستخدم وكلمة المرور.',
        'The COM port is in use by another program (PuTTY or another TowerDesk window?). Close it and try again.': 'منفذ COM مستخدم من برنامج آخر (PuTTY أو نافذة TowerDesk أخرى؟). أغلقه وحاول مرة أخرى.',
        'The COM port is not there any more. Unplug the cable, plug it in again, then refresh the list.': 'منفذ COM لم يعد موجوداً. افصل الكيبل وصِله مرة أخرى، ثم حدّث القائمة.',
        'TowerDesk could not open the COM port.': 'لم يستطع TowerDesk فتح منفذ COM.', 'Windows did not open the COM port in time.': 'لم يفتح Windows منفذ COM في الوقت المحدد.',
        'The cable does not accept that speed. Try 9600.': 'الكيبل لا يقبل هذه السرعة. جرّب 9600.', 'A console cable works only on Windows.': 'كيبل الكونسول يعمل على Windows فقط.',
        'TowerDesk could not start Windows PowerShell.': 'لم يستطع TowerDesk تشغيل Windows PowerShell.',
        'This setup has ended. Start again from step 1.': 'انتهى هذا الإعداد. ابدأ من الخطوة 1.', 'Wait, TowerDesk is still talking to the switch.': 'انتظر، TowerDesk ما زال يتحدث مع السويچ.',
        'The switch is not connected any more. Go back to step 2 and connect again.': 'السويچ لم يعد متصلاً. ارجع إلى الخطوة 2 واتصل مرة أخرى.',
        'Read the switch first (step 3).': 'اقرأ السويچ أولاً (الخطوة 3).', 'Check the values on step 4.': 'تحقق من القيم في الخطوة 4.',
        'The switch did not list its ports.': 'السويچ لم يعرض منافذه.', 'The switch did not confirm the save.': 'السويچ لم يؤكد الحفظ.',
        'The switch did not finish saving in time.': 'السويچ لم ينهِ الحفظ في الوقت المحدد.', 'The switch did not go into configuration mode.': 'السويچ لم يدخل وضع الإعداد.',
        'The switch is not at its # prompt.': 'السويچ ليس عند سطر # .',
        'Logins may use letters, numbers and symbols, up to 64, with no line breaks.': 'بيانات الدخول حروف وأرقام ورموز، حتى 64، بدون أسطر جديدة.'
    };
    window.TowerDesk.addArabic(AR);

    choose('');
    S.render();
})();
