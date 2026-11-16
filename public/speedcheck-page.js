// Speed check page: choose laptop or router, press Start, read each path's speed and the verdict, copy or send the
// result. Settings (expected speeds, test account, main router) are saved by an admin. The test account's password
// is sent to the server once and never comes back.
(function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var esc = window.TowerDesk.fmt.esc;
    var SM = window.TowerDesk.speedcheckModel, MSG = window.TowerDesk.messages;
    var state = { mode: 'laptop', data: null, running: false, timer: null };
    var STATE_TEXT = { ok: 'Full speed', low: 'Too slow', 'below-others': 'Far below the others', unconfirmed: 'Path not confirmed', failed: 'Could not download', skipped: 'Not set', measured: 'Measured' };
    var STATE_CLASS = { ok: 'ok', low: 'bad', 'below-others': 'bad', unconfirmed: 'warn', failed: 'warn', skipped: 'none', measured: 'none' };

    function api(method, url, body) {
        return fetch(url, { method: method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
            .then(function (r) { return r.json().then(function (j) { j.httpStatus = r.status; return j; }); });
    }
    function say(id, text, bad) { var el = $(id); if (el) { el.textContent = text || ''; el.className = bad ? 'live-error' : 'muted'; } }
    function num(v) { return '<bdi dir="ltr" class="mono">' + esc(v) + '</bdi>'; }
    function lang() { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; }

    function resultHtml(run) {
        var v = SM.verdict(run.paths, run.results);
        var byKey = {}; run.results.forEach(function (r) { byKey[r.key] = r; });
        var h = '';
        if (run.mode === 'laptop' && !run.onPppoe) h += '<p class="pv-off">This computer was not on a PPPoE connection, so the result includes your whole office network, not only the provider. Dial the PPPoE test account and check again.</p>';
        h += '<div class="table-wrap"><table class="sc-table"><thead><tr><th>Path</th><th class="num">Measured</th><th class="num">Should get</th><th>Verdict</th><th>Came from</th></tr></thead><tbody>' + v.rows.map(function (r) {
            var res = byKey[r.key] || {};
            var from = res.ip ? num(res.ip) + (res.rdns ? '<span class="muted sc-from">' + esc(res.rdns) + '</span>' : '') : (res.host ? '<span class="muted">' + esc(res.host) + '</span>' : '<span class="muted">–</span>');
            if (res.proof === true) from += '<span class="sc-proof ok">in its address list</span>';
            return '<tr class="sc-' + r.state + '"><td><strong>' + esc(r.name) + '</strong></td>' +
                '<td class="num">' + (r.mbps === null ? '<span class="muted">–</span>' : num(r.mbps + ' Mb/s')) + '</td>' +
                '<td class="num">' + (r.expected ? num(SM.roundMbps(r.expected) + ' Mb/s') : '<span class="muted">not set</span>') + '</td>' +
                '<td><span class="status-badge ' + ({ ok: 'healthy', bad: 'critical', warn: 'warning', none: '' })[STATE_CLASS[r.state]] + '">● ' + esc(STATE_TEXT[r.state]) + '</span>' + (r.note && r.state !== 'ok' ? '<span class="muted sc-from">' + esc(r.note) + '</span>' : '') + '</td>' +
                '<td>' + from + '</td></tr>';
        }).join('') + '</tbody></table></div>';
        h += '<p class="sc-verdict ' + v.overall + '">' + esc(v.sentence) + '</p>';
        var text = SM.reportText(run, lang());
        h += '<div class="form-actions"><button type="button" class="btn-secondary btn-sm" data-sc-copy>Copy text</button><a class="btn-secondary btn-sm" target="_blank" rel="noopener" href="' + esc(MSG.waShare(text)) + '">Send by WhatsApp</a><span class="muted" id="sc-copy-msg" role="status"></span></div>';
        state.lastText = text;
        return h;
    }

    function renderHistory(list) {
        if (!list.length) { $('sc-history').innerHTML = '<p class="muted">No checks yet.</p>'; return; }
        $('sc-history').innerHTML = '<div class="table-wrap"><table><thead><tr><th>When</th><th>From</th><th>Result</th><th class="num">Slowest path</th></tr></thead><tbody>' + list.map(function (run, i) {
            var v = SM.verdict(run.paths, run.results);
            var ok = v.rows.filter(function (r) { return r.mbps !== null; }).sort(function (a, b) { return a.mbps - b.mbps; })[0];
            return '<tr><td>' + num(new Date(run.at).toLocaleString()) + '</td><td>' + esc(run.mode === 'router' ? 'Main router' : 'This computer') + '</td>' +
                '<td><button type="button" class="name-btn" data-sc-run="' + i + '">' + esc({ 'provider-ok': 'Provider side fine', 'provider-low': 'Provider side slow', unclear: 'Not every path checked', unjudged: 'Measured, not judged' }[v.overall]) + '</button></td>' +
                '<td class="num">' + (ok ? esc(ok.name) + ' ' + num(ok.mbps + ' Mb/s') : '–') + '</td></tr>';
        }).join('') + '</tbody></table></div>';
    }

    function renderSettings(d) {
        $('sc-paths').innerHTML = d.paths.map(function (p) {
            return '<tr data-key="' + esc(p.key) + '"><td><strong>' + esc(p.name) + '</strong><span class="muted sc-from">' + esc(p.about || '') + '</span></td>' +
                '<td><input type="text" class="sc-url" aria-label="' + esc(p.name) + ' test file address" value="' + esc(p.url) + '" placeholder="Not set yet: ask your provider for a file on this path" autocomplete="off"></td>' +
                '<td><input type="number" class="sc-exp" aria-label="' + esc(p.name) + ' expected Mb/s" min="0.1" max="10000" step="0.1" value="' + esc(p.expectedMbps == null ? '' : p.expectedMbps) + '"></td>' +
                '<td><input type="text" class="sc-list" aria-label="' + esc(p.name) + ' address list" placeholder="' + esc(p.name) + '" value="' + esc(p.addressList || '') + '" autocomplete="off"><span class="live-error sc-err" data-err="' + esc(p.key) + '"></span></td></tr>';
        }).join('');
        $('sc-user').value = d.accountUser || '';
        $('sc-pass').placeholder = d.hasAccount ? '•••••••• saved' : '';
        $('sc-port').value = d.port || '';
        api('GET', '/api/devices').then(function (list) {
            var mts = (Array.isArray(list) ? list : []).filter(function (x) { return /^mikrotik/.test(x.method || ''); });
            $('sc-router').innerHTML = '<option value="">Choose…</option>' + mts.map(function (x) { return '<option value="' + esc(x.id) + '"' + (x.id === d.routerId ? ' selected' : '') + '>' + esc(x.name) + ' (' + esc(x.ip) + ')</option>'; }).join('');
        }).catch(function () {});
    }

    function load() {
        return api('GET', '/api/speedcheck').then(function (d) {
            state.data = d;
            $('sc-pppoe').textContent = d.pppoe && d.pppoe.active ? 'This computer is on PPPoE (' + d.pppoe.name + ')' : 'This computer is not on a PPPoE connection';
            renderHistory(d.history || []);
            renderSettings(d);
            if (window.TowerDesk.role && window.TowerDesk.role !== 'admin') $('sc-settings-card').hidden = true;
        });
    }

    function showPlan() {
        var box = $('sc-router-plan');
        box.hidden = state.mode !== 'router';
        if (box.hidden) return;
        box.innerHTML = '<p class="muted">Reading the main router…</p>';
        api('GET', '/api/speedcheck/plan/router').then(function (p) {
            if (!p.ok) { box.innerHTML = '<p class="live-error" role="alert">' + esc(p.error) + '</p>'; return; }
            box.innerHTML = '<details><summary>What TowerDesk adds on ' + esc(p.router.name) + ' for about a minute (RouterOS ' + p.version + ')</summary>' +
                '<pre class="pv-cmd">' + esc(p.commands.map(function (c) { return c.cmd; }).join('\n')) + '</pre><p class="muted">Afterwards, and also if anything goes wrong, it removes everything marked “' + esc(SM.COMMENT) + '”.</p></details>' +
                (p.writeOn ? '' : '<p class="pv-off">Writing to routers is <strong>switched off</strong>. An admin can switch it on in Settings (Device setup).</p>');
        }).catch(function () { box.innerHTML = '<p class="live-error">Could not reach TowerDesk.</p>'; });
    }

    function start() {
        if (state.running) return;
        state.running = true;
        var btn = $('sc-start'); btn.disabled = true;
        var n = (state.data && state.data.paths.length) || 5, t0 = Date.now();
        var tick = function () { var s = Math.round((Date.now() - t0) / 1000); say('sc-msg', 'Checking ' + n + ' paths, about ' + (n * 9) + ' seconds… ' + s + ' s'); };
        tick(); state.timer = setInterval(tick, 1000);
        $('sc-result').innerHTML = '';
        api('POST', '/api/speedcheck/run/' + state.mode).then(function (j) {
            if (!j.ok) { say('sc-msg', j.error || 'The speed check failed.', true); return; }
            say('sc-msg', 'Done.');
            $('sc-result').innerHTML = resultHtml(j.run);
            load();
        }).catch(function () { say('sc-msg', 'Could not reach TowerDesk.', true); })
          .then(function () { clearInterval(state.timer); state.running = false; btn.disabled = false; });
    }

    function save() {
        var paths = Array.prototype.map.call(document.querySelectorAll('#sc-paths tr'), function (tr) {
            return { key: tr.dataset.key, url: tr.querySelector('.sc-url').value.trim(), expectedMbps: tr.querySelector('.sc-exp').value, addressList: tr.querySelector('.sc-list').value.trim() };
        });
        Array.prototype.forEach.call(document.querySelectorAll('#sc-settings-card .live-error'), function (e) { e.textContent = ''; });
        say('sc-save-msg', 'Saving…');
        api('POST', '/api/speedcheck/settings', { paths: paths, accountUser: $('sc-user').value.trim(), accountPassword: $('sc-pass').value, routerId: $('sc-router').value, port: $('sc-port').value.trim() }).then(function (r) {
            if (!r.ok) {
                Object.keys(r.errors || {}).forEach(function (k) { var e = document.querySelector('[data-err="' + k + '"]') || $('sc-' + (k === 'accountUser' ? 'user' : k) + '-e'); if (e) e.textContent = r.errors[k]; });
                say('sc-save-msg', r.error || 'Check the highlighted fields.', true); return;
            }
            $('sc-pass').value = '';
            say('sc-save-msg', 'Saved.');
            load(); if (state.mode === 'router') showPlan();
        }).catch(function () { say('sc-save-msg', 'Could not reach TowerDesk.', true); });
    }

    document.addEventListener('change', function (e) {
        if (e.target.name !== 'sc-mode') return;
        state.mode = e.target.value;
        Array.prototype.forEach.call(document.querySelectorAll('.sc-modes .pv-card'), function (c) { c.classList.toggle('on', c.querySelector('input').checked); });
        showPlan();
    });
    document.addEventListener('click', function (e) {
        if (e.target.id === 'sc-start') start();
        else if (e.target.id === 'sc-save') save();
        else if (e.target.closest('[data-sc-copy]')) {
            var done = function () { say('sc-copy-msg', 'Copied.'); };
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(state.lastText || '').then(done, function () { say('sc-copy-msg', 'Could not copy.', true); });
        } else if (e.target.closest('[data-sc-run]')) {
            var run = state.data && state.data.history[Number(e.target.closest('[data-sc-run]').dataset.scRun)];
            if (run) { $('sc-result').innerHTML = resultHtml(run); $('sc-result').scrollIntoView({ block: 'nearest' }); }
        }
    });
    load();
})();
