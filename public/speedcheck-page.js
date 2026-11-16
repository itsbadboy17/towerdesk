// Speed check page: choose laptop or router, press Start, read each path's tile and the verdict, copy or send the
// result. Earlier checks show every path side by side. Settings (expected speeds, and the main router and test account
// used only by router checks) live in a pop-up. The test account's password is sent once and never comes back.
(function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var esc = window.TowerDesk.fmt.esc;
    var SM = window.TowerDesk.speedcheckModel, MSG = window.TowerDesk.messages;
    var state = { mode: 'laptop', data: null, running: false, timer: null, lastText: '', back: null };
    var STATE_TEXT = { ok: 'Full speed', low: 'Too slow', 'below-others': 'Far below the others', unconfirmed: 'Path not confirmed', failed: 'Could not download', skipped: 'Not set', measured: 'Measured' };
    var TONE = { ok: 'ok', low: 'bad', 'below-others': 'bad', unconfirmed: 'warn', failed: 'warn', skipped: 'none', measured: 'none' };
    var VERDICT_TEXT = { 'provider-ok': 'Provider side fine', 'provider-low': 'Provider side slow', unclear: 'Not every path checked', unjudged: 'Measured, not judged' };

    function api(method, url, body) {
        return fetch(url, { method: method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
            .then(function (r) { return r.json().then(function (j) { j.httpStatus = r.status; return j; }); });
    }
    function say(id, text, bad) { var el = $(id); if (el) { el.textContent = text || ''; el.className = bad ? 'live-error' : 'muted'; } }
    function num(v) { return '<bdi dir="ltr">' + esc(v) + '</bdi>'; }
    function lang() { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; }
    function paths() { return (state.data && state.data.paths) || SM.DEFAULT_PATHS; }

    // ---------- the five tiles ----------
    function tilesHtml(run) {
        var v = run ? SM.verdict(run.paths, run.results) : null;
        var byKey = {}; ((run && run.results) || []).forEach(function (r) { byKey[r.key] = r; });
        return paths().map(function (p) {
            var row = v ? v.rows.filter(function (r) { return r.key === p.key; })[0] : null;
            var res = byKey[p.key] || {};
            var tone = row ? TONE[row.state] : (p.url ? 'wait' : 'none');
            var value = row && row.mbps !== null ? num(row.mbps) + '<span class="sc-unit">Mb/s</span>' : (row ? '–' : (p.url ? '<span class="spin" aria-hidden="true"></span>' : '–'));
            var expected = row ? row.expected : p.expectedMbps;
            var pct = row && row.mbps !== null && expected ? Math.min(100, Math.round(row.mbps / expected * 100)) : null;
            var from = res.ip ? num(res.ip) + (res.rdns ? ' · ' + esc(res.rdns) : '') : (res.host ? esc(res.host) : '');
            return '<div class="sc-tile ' + tone + '">' +
                '<div class="sc-tile-head"><span class="sc-tile-name">' + (tone === 'ok' ? CHECK : '') + esc(p.name) + '</span>' + (row ? '<span class="sc-chip ' + tone + '">' + esc(STATE_TEXT[row.state]) + '</span>' : (!p.url ? '<span class="sc-chip none">' + esc(STATE_TEXT.skipped) + '</span>' : '')) + '</div>' +
                '<div class="sc-tile-value">' + value + '</div>' +
                '<div class="sc-bar"' + (pct === null ? ' hidden' : '') + '><span style="width:' + (pct || 0) + '%"></span></div>' +
                '<div class="sc-tile-sub">' + (expected ? '<span>of</span> ' + num(SM.roundMbps(expected) + ' Mb/s') + ' <span>expected</span>' : esc(p.about || '')) + '</div>' +
                (row && row.note && row.state !== 'ok' ? '<div class="sc-tile-note">' + esc(row.note) + '</div>' : '') +
                (from ? '<div class="sc-tile-from" title="Where the file came from">' + from + (res.proof === true ? ' · in its address list' : '') + '</div>' : '') +
                '</div>';
        }).join('');
    }
    // While a check runs: one path at a time. Waiting -> Testing (animated) -> green check with its speed.
    var STEP_TEXT = { waiting: 'Waiting', running: 'Testing…', done: 'Done', failed: 'Could not download', skipped: 'Not set' };
    var CHECK = '<svg class="sc-check" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9"/><path d="M5.5 10.5l3 3 6-6.5"/></svg>';
    function progressTiles(prog) {
        var by = {}; ((prog && prog.steps) || []).forEach(function (s) { by[s.key] = s; });
        return paths().map(function (p) {
            var s = by[p.key] || { state: p.url ? 'waiting' : 'skipped', mbps: null };
            var value = s.state === 'done' && s.mbps !== null ? num(s.mbps) + '<span class="sc-unit">Mb/s</span>'
                : s.state === 'running' ? '<span class="sc-dots" aria-hidden="true"><i></i><i></i><i></i></span>' : '–';
            return '<div class="sc-tile step-' + s.state + '" aria-busy="' + (s.state === 'running') + '">' +
                '<div class="sc-tile-head"><span class="sc-tile-name">' + (s.state === 'done' ? CHECK : '') + esc(p.name) + '</span><span class="sc-chip st-' + s.state + '">' + esc(STEP_TEXT[s.state]) + '</span></div>' +
                '<div class="sc-tile-value">' + value + '</div>' +
                '<div class="sc-bar' + (s.state === 'running' ? ' sc-bar-run' : '') + '"' + (s.state === 'running' || s.state === 'done' ? '' : ' hidden') + '><span style="width:' + (s.state === 'done' ? 100 : 0) + '%"></span></div>' +
                '<div class="sc-tile-sub">' + esc(p.about || '') + '</div></div>';
        }).join('');
    }
    function poll() {
        api('GET', '/api/speedcheck/progress').then(function (prog) {
            if (!state.running || !prog || !prog.steps || !prog.steps.length) return;
            window.TowerDesk.setHtml($('sc-tiles'), progressTiles(prog));
            state.phase = prog.phase || '';
        }).catch(function () {});
    }
    function resultHtml(run) {
        var v = SM.verdict(run.paths, run.results), h = '';
        if (run.mode === 'laptop' && !run.onPppoe) h += '<p class="pv-off">This computer was not on a PPPoE connection, so the result includes your whole office network, not only the provider. Dial the PPPoE test account and check again.</p>';
        h += '<p class="sc-verdict ' + v.overall + '">' + esc(v.sentence) + '</p>';
        state.lastText = SM.reportText(run, lang());
        h += '<div class="form-actions"><button type="button" class="btn-secondary btn-sm" data-sc-copy>Copy text</button><a class="btn-secondary btn-sm" target="_blank" rel="noopener" href="' + esc(MSG.waShare(state.lastText)) + '">Send by WhatsApp</a><span class="muted" id="sc-copy-msg" role="status"></span></div>';
        return h;
    }
    function showRun(run) { $('sc-tiles').innerHTML = tilesHtml(run); $('sc-result').innerHTML = resultHtml(run); }

    // ---------- earlier checks: one column per path ----------
    function renderHistory(list) {
        var ps = paths();
        $('sc-history-head').innerHTML = '<tr><th>When</th><th>From</th>' + ps.map(function (p) { return '<th class="num">' + esc(p.name) + '</th>'; }).join('') + '<th>Result</th></tr>';
        if (!list.length) { $('sc-history').innerHTML = '<tr><td colspan="' + (ps.length + 3) + '" class="muted">No checks yet.</td></tr>'; return; }
        $('sc-history').innerHTML = list.map(function (run, i) {
            var v = SM.verdict(run.paths, run.results), by = {};
            v.rows.forEach(function (r) { by[r.key] = r; });
            return '<tr class="sc-hrow" data-sc-run="' + i + '" tabindex="0"><td>' + num(new Date(run.at).toLocaleString()) + '</td><td>' + esc(run.mode === 'router' ? 'Main router' : 'This computer') + '</td>' +
                ps.map(function (p) { var r = by[p.key]; return '<td class="num"><span class="sc-val ' + (r ? TONE[r.state] : 'none') + '">' + (r && r.mbps !== null ? num(r.mbps) : '–') + '</span></td>'; }).join('') +
                '<td><span class="sc-chip ' + ({ 'provider-ok': 'ok', 'provider-low': 'bad' })[v.overall] + '">' + esc(VERDICT_TEXT[v.overall]) + '</span></td></tr>';
        }).join('');
    }

    // ---------- settings pop-up ----------
    function renderSettings(d) {
        $('sc-paths').innerHTML = d.paths.map(function (p) {
            var def = SM.DEFAULT_PATHS.filter(function (x) { return x.key === p.key; })[0];
            return '<div class="sc-path" data-key="' + esc(p.key) + '"><div class="sc-path-name"><strong>' + esc(p.name) + '</strong><span class="muted">' + esc(p.about || '') + '</span></div>' +
                '<label class="sc-f sc-f-url"><span>Test file' + (def && def.url ? ' <button type="button" class="link-btn sc-def" data-sc-default="' + esc(def.url) + '"' + (p.url === def.url ? ' hidden' : '') + '>Use the suggested file</button>' : '') + '</span><input type="text" class="sc-url" value="' + esc(p.url) + '" placeholder="Not set: ask your provider for a file on this path" autocomplete="off"></label>' +
                '<label class="sc-f sc-f-exp"><span>Expected Mb/s</span><input type="number" class="sc-exp" min="0.1" max="10000" step="0.1" value="' + esc(p.expectedMbps == null ? '' : p.expectedMbps) + '"></label>' +
                '<label class="sc-f sc-f-list"><span>Address list</span><input type="text" class="sc-list" placeholder="' + esc(p.name) + '" value="' + esc(p.addressList || '') + '" autocomplete="off"></label>' +
                '<span class="live-error sc-err" data-err="' + esc(p.key) + '"></span></div>';
        }).join('');
        $('sc-user').value = d.accountUser || '';
        $('sc-pass').value = ''; $('sc-pass').placeholder = d.hasAccount ? '•••••••• saved' : '';
        $('sc-port').value = d.port || '';
        api('GET', '/api/devices').then(function (list) {
            var mts = (Array.isArray(list) ? list : []).filter(function (x) { return /^mikrotik/.test(x.method || ''); });
            $('sc-router').innerHTML = '<option value="">Choose…</option>' + mts.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === d.routerId ? ' selected' : '') + '>' + esc(x.name) + ' (' + esc(x.ip) + ')</option>'; }).join('');
        }).catch(function () {});
    }
    function openSettings() {
        if (!state.data) return;
        renderSettings(state.data);
        state.back = document.activeElement;
        $('sc-settings').hidden = false; $('sc-settings').style.display = 'flex';
        say('sc-save-msg', '');
        var first = $('sc-settings').querySelector('input'); if (first) first.focus();
    }
    function closeSettings() {
        $('sc-settings').hidden = true; $('sc-settings').style.display = '';
        if (state.back && state.back.focus) state.back.focus();
    }
    function save() {
        var list = Array.prototype.map.call(document.querySelectorAll('#sc-paths .sc-path'), function (row) {
            return { key: row.dataset.key, url: row.querySelector('.sc-url').value.trim(), expectedMbps: row.querySelector('.sc-exp').value, addressList: row.querySelector('.sc-list').value.trim() };
        });
        Array.prototype.forEach.call(document.querySelectorAll('#sc-settings .live-error'), function (e) { e.textContent = ''; });
        say('sc-save-msg', 'Saving…');
        api('POST', '/api/speedcheck/settings', { paths: list, accountUser: $('sc-user').value.trim(), accountPassword: $('sc-pass').value, routerId: $('sc-router').value, port: $('sc-port').value.trim() }).then(function (r) {
            if (!r.ok) {
                Object.keys(r.errors || {}).forEach(function (k) { var e = document.querySelector('[data-err="' + k + '"]') || $('sc-' + (k === 'accountUser' ? 'user' : k) + '-e'); if (e) e.textContent = r.errors[k]; });
                say('sc-save-msg', r.error || 'Check the highlighted fields.', true); return;
            }
            closeSettings();
            load().then(function () { if (state.mode === 'router') showPlan(); });
        }).catch(function () { say('sc-save-msg', 'Could not reach TowerDesk.', true); });
    }

    function load() {
        return api('GET', '/api/speedcheck').then(function (d) {
            state.data = d;
            $('sc-pppoe').textContent = d.pppoe && d.pppoe.active ? 'This computer is on PPPoE (' + d.pppoe.name + ')' : 'This computer is not on a PPPoE connection';
            renderHistory(d.history || []);
            if (!state.running && !$('sc-result').innerHTML) $('sc-tiles').innerHTML = (d.history && d.history[0]) ? tilesHtml(d.history[0]) : '';
            if (d.history && d.history[0] && !$('sc-result').innerHTML && !state.running) $('sc-result').innerHTML = '<p class="muted sc-last"><span>Last check:</span> ' + num(new Date(d.history[0].at).toLocaleString()) + '</p>';
            $('sc-open-settings').hidden = !!(window.TowerDesk.role && window.TowerDesk.role !== 'admin');
        });
    }

    function showPlan() {
        var box = $('sc-router-plan');
        box.hidden = state.mode !== 'router';
        if (box.hidden) return;
        box.innerHTML = '<p class="muted">Reading the main router…</p>';
        api('GET', '/api/speedcheck/plan/router').then(function (p) {
            if (!p.ok) { box.innerHTML = '<p class="live-error" role="alert">' + esc(p.error) + '</p>'; return; }
            box.innerHTML = '<div class="sc-safe"><strong><span>Runs in safe mode on</span> <bdi>' + esc(p.router.name) + '</bdi>.</strong> <span>A PPPoE test session can upset a master, slave or other configuration. TowerDesk makes the change in RouterOS safe mode and never saves it: when the test ends it is undone, and if the router loses contact with TowerDesk during the test, RouterOS undoes it by itself.</span></div>' +
                '<details><summary>What is added for about a minute (RouterOS ' + esc(p.version) + ')</summary><pre class="pv-cmd">' + esc(p.commands.map(function (c) { return c.cmd; }).join('\n')) + '</pre></details>' +
                (p.writeOn ? '' : '<p class="pv-off">Writing to routers is switched off. An admin can switch it on in Settings (Device setup).</p>');
        }).catch(function () { box.innerHTML = '<p class="live-error">Could not reach TowerDesk.</p>'; });
    }

    function start() {
        if (state.running) return;
        state.running = true;
        var btn = $('sc-start'); btn.disabled = true;
        var n = paths().filter(function (p) { return p.url; }).length, t0 = Date.now();
        $('sc-result').innerHTML = '';
        state.phase = '';
        $('sc-tiles').innerHTML = progressTiles(null);
        var tick = function () {
            if (state.phase) say('sc-msg', state.phase);
            else say('sc-msg', 'Checking ' + n + ' paths, about ' + (n * 9 + (state.mode === 'router' ? 15 : 0)) + ' seconds… ' + Math.round((Date.now() - t0) / 1000) + ' s');
            poll();
        };
        tick(); state.timer = setInterval(tick, 700);
        api('POST', '/api/speedcheck/run/' + state.mode).then(function (j) {
            if (!j.ok) { $('sc-tiles').innerHTML = ''; say('sc-msg', '', false); $('sc-result').innerHTML = '<p class="' + (j.lost ? 'sc-lost' : 'live-error') + '" role="alert">' + esc(j.error || 'The speed check failed.') + '</p>'; return; }
            say('sc-msg', 'Done.');
            showRun(j.run);
            load();
        }).catch(function () { say('sc-msg', 'Could not reach TowerDesk.', true); })
          .then(function () { clearInterval(state.timer); state.running = false; btn.disabled = false; });
    }

    document.addEventListener('change', function (e) {
        if (e.target.name !== 'sc-mode') return;
        state.mode = e.target.value;
        Array.prototype.forEach.call(document.querySelectorAll('.sc-seg-item'), function (c) { c.classList.toggle('on', c.querySelector('input').checked); });
        showPlan();
    });
    document.addEventListener('click', function (e) {
        if (e.target.id === 'sc-start') start();
        else if (e.target.id === 'sc-open-settings') openSettings();
        else if (e.target.id === 'sc-save') save();
        else if (e.target.closest('[data-sc-default]')) {
            var b = e.target.closest('[data-sc-default]'), inp = b.closest('.sc-path').querySelector('.sc-url');
            e.preventDefault(); inp.value = b.dataset.scDefault; b.hidden = true; inp.focus();
        }
        else if (e.target.closest('[data-sc-close]') || e.target.id === 'sc-settings') closeSettings();
        else if (e.target.closest('[data-sc-copy]')) {
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(state.lastText || '').then(function () { say('sc-copy-msg', 'Copied.'); }, function () { say('sc-copy-msg', 'Could not copy.', true); });
        } else {
            var row = e.target.closest('[data-sc-run]');
            var run = row && state.data && state.data.history[Number(row.dataset.scRun)];
            if (run) { showRun(run); $('sc-tiles').scrollIntoView({ block: 'nearest' }); }
        }
    });
    document.addEventListener('keydown', function (e) {
        if (!$('sc-settings').hidden && e.key === 'Escape') { closeSettings(); return; }
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.sc-hrow')) { e.preventDefault(); e.target.click(); }
    });
    load();
})();
