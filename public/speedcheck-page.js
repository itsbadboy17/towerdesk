// Speed check page: choose laptop or router, press Start, read each path's tile and the verdict, copy or send the
// result. "Every hour" runs a check at 1:00, 2:00 … while the owner is away; "Hour by hour" shows one day of them.
// Earlier checks show every path side by side. Settings (test files with up to 4 backups each, expected speeds, the
// main router and test account) live in a pop-up. The test account's password is sent once and never comes back.
(function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var esc = window.TowerDesk.fmt.esc;
    var SM = window.TowerDesk.speedcheckModel, MSG = window.TowerDesk.messages;
    var state = { mode: 'laptop', data: null, running: false, timer: null, lastText: '', back: null, phase: '', day: null, shown: [] };
    var STATE_TEXT = { ok: 'Full speed', low: 'Too slow', 'below-others': 'Far below the others', unconfirmed: 'Path not confirmed', failed: 'Could not download', skipped: 'Not set', measured: 'Measured' };
    var TONE = { ok: 'ok', low: 'bad', 'below-others': 'bad', unconfirmed: 'warn', failed: 'warn', skipped: 'none', measured: 'none' };
    var VERDICT_TEXT = { 'provider-ok': 'Provider side fine', 'provider-low': 'Provider side slow', unclear: 'Not every path checked', unjudged: 'Measured, not judged' };
    var CHECK = '<svg class="sc-check" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9"/><path d="M5.5 10.5l3 3 6-6.5"/></svg>';

    function api(method, url, body) {
        return fetch(url, { method: method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
            .then(function (r) { return r.json().then(function (j) { j.httpStatus = r.status; return j; }); });
    }
    function say(id, text, bad) { var el = $(id); if (el) { el.textContent = text || ''; el.className = bad ? 'live-error' : 'muted'; } }
    function num(v) { return '<bdi dir="ltr">' + esc(v) + '</bdi>'; }
    function lang() { return document.documentElement.lang === 'ar' ? 'ar' : 'en'; }
    function paths() { return (state.data && state.data.paths) || SM.DEFAULT_PATHS; }
    function hhmm(d) { d = new Date(d); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
    function fromText(run) { return (run.scheduled ? 'Every hour · ' : '') + (run.mode === 'router' ? 'Main router' : 'This computer'); }

    // ---------- the five tiles ----------
    function outageHtml(o) {
        if (!o || (!o.text && !o.downdetector)) return '';
        var dd = o.downdetector ? ' <a class="sc-dd" href="' + esc(o.downdetector) + '" target="_blank" rel="noopener">Downdetector ↗</a>' : '';
        if (!o.text) return '<div class="sc-tile-out none">' + dd + '</div>';
        return '<div class="sc-tile-out ' + esc(o.state) + '" title="From the service\'s own status page">' + (o.state === 'issue' ? '⚠ ' : o.state === 'ok' ? '✓ ' : '') + '<span>' + esc(o.text) + '</span>' + dd + '</div>';
    }
    function tilesHtml(run) {
        if (run && run.failed) return '';
        var v = run ? SM.verdict(run.paths, run.results) : null;
        var byKey = {}; ((run && run.results) || []).forEach(function (r) { byKey[r.key] = r; });
        var outs = (run && run.outages) || {};
        return paths().map(function (p) {
            var row = v ? v.rows.filter(function (r) { return r.key === p.key; })[0] : null;
            var res = byKey[p.key] || {};
            var tone = row ? TONE[row.state] : 'none';
            var value = row && row.mbps !== null ? num(row.mbps) + '<span class="sc-unit">Mb/s</span>' : '–';
            var expected = row ? row.expected : p.expectedMbps;
            var pct = row && row.mbps !== null && expected ? Math.min(100, Math.round(row.mbps / expected * 100)) : null;
            var from = res.ip ? num(res.ip) + (res.rdns ? ' · ' + esc(res.rdns) : '') : (res.host ? esc(res.host) : '');
            return '<div class="sc-tile ' + tone + '">' +
                '<div class="sc-tile-head"><span class="sc-tile-name">' + (tone === 'ok' ? CHECK : '') + esc(p.name) + '</span>' + (row ? '<span class="sc-chip ' + tone + '">' + esc(STATE_TEXT[row.state]) + '</span>' : (!SM.filesOf(p).length ? '<span class="sc-chip none">' + esc(STATE_TEXT.skipped) + '</span>' : '')) + '</div>' +
                '<div class="sc-tile-value">' + value + '</div>' +
                '<div class="sc-bar"' + (pct === null ? ' hidden' : '') + '><span style="width:' + (pct || 0) + '%"></span></div>' +
                '<div class="sc-tile-sub">' + (expected ? '<span>of</span> ' + num(SM.roundMbps(expected) + ' Mb/s') + ' <span>expected</span>' : esc(p.about || '')) + '</div>' +
                (row && row.note && row.state !== 'ok' ? '<div class="sc-tile-note">' + esc(row.note) + '</div>' : '') +
                (res.file > 0 ? '<div class="sc-tile-note sc-backup-used"><span>Backup</span> ' + num(res.file) + ' <span>used: the main file did not answer.</span></div>' : '') +
                (from ? '<div class="sc-tile-from" title="Where the file came from">' + from + (res.proof === true ? ' · in its address list' : '') + '</div>' : '') +
                outageHtml(outs[p.key]) +
                '</div>';
        }).join('');
    }
    // While a check runs: one path at a time. Waiting -> Testing (animated) -> green check with its speed.
    var STEP_TEXT = { waiting: 'Waiting', running: 'Testing…', done: 'Done', failed: 'Could not download', skipped: 'Not set' };
    function progressTiles(prog) {
        var by = {}; ((prog && prog.steps) || []).forEach(function (s) { by[s.key] = s; });
        return paths().map(function (p) {
            var s = by[p.key] || { state: SM.filesOf(p).length ? 'waiting' : 'skipped', mbps: null };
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
        if (run.failed) return '<p class="' + (run.lost ? 'sc-lost' : 'live-error') + '"><span>The hourly check at</span> ' + num(hhmm(run.at)) + ' <span>did not run:</span> ' + esc(run.error || '') + '</p>';
        var v = SM.verdict(run.paths, run.results), h = '';
        if (run.mode === 'laptop' && !run.onPppoe) h += '<p class="pv-off">This computer was not on a PPPoE connection, so the result includes your whole office network, not only the provider. Dial the PPPoE test account and check again.</p>';
        h += '<p class="sc-verdict ' + v.overall + '">' + esc(v.sentence) + '</p>';
        state.lastText = SM.reportText(run, lang());
        h += '<div class="form-actions"><button type="button" class="btn-secondary btn-sm" data-sc-copy>Copy text</button><a class="btn-secondary btn-sm" target="_blank" rel="noopener" href="' + esc(MSG.waShare(state.lastText)) + '">Send by WhatsApp</a><span class="muted" id="sc-copy-msg" role="status"></span></div>';
        return h;
    }
    function showRun(run) { $('sc-tiles').innerHTML = tilesHtml(run); $('sc-result').innerHTML = resultHtml(run); }

    // ---------- one row per check, one column per path (earlier checks and hour by hour) ----------
    function cellsHtml(run, ps, max) {
        if (run.failed) return ps.map(function () { return '<td class="num"><span class="sc-val none">–</span></td>'; }).join('');
        var by = {}; SM.verdict(run.paths, run.results).rows.forEach(function (r) { by[r.key] = r; });
        return ps.map(function (p) {
            var r = by[p.key], v = r && r.mbps !== null ? r.mbps : null;
            var bar = max && v !== null && max[p.key] ? '<span class="sc-mini" aria-hidden="true"><i style="width:' + Math.max(4, Math.round(v / max[p.key] * 100)) + '%"></i></span>' : '';
            return '<td class="num"><span class="sc-val ' + (r ? TONE[r.state] : 'none') + '">' + (v !== null ? num(v) : '–') + '</span>' + bar + '</td>';
        }).join('');
    }
    function resultCell(run) {
        if (run.failed) return '<td><span class="sc-chip warn" title="' + esc(run.error || '') + '">Did not run</span></td>';
        var v = SM.verdict(run.paths, run.results);
        return '<td><span class="sc-chip ' + ({ 'provider-ok': 'ok', 'provider-low': 'bad' })[v.overall] + '">' + esc(VERDICT_TEXT[v.overall]) + '</span></td>';
    }
    function headHtml(first) { return '<tr><th>' + first + '</th><th>From</th>' + paths().map(function (p) { return '<th class="num">' + esc(p.name) + '</th>'; }).join('') + '<th>Result</th></tr>'; }
    function renderHistory(list) {
        var ps = paths();
        $('sc-history-head').innerHTML = headHtml('When');
        if (!list.length) { $('sc-history').innerHTML = '<tr><td colspan="' + (ps.length + 3) + '" class="muted">No checks yet.</td></tr>'; return; }
        $('sc-history').innerHTML = list.map(function (run, i) {
            return '<tr class="sc-hrow" data-sc-run="h' + i + '" tabindex="0"><td>' + num(new Date(run.at).toLocaleString()) + '</td><td>' + esc(fromText(run)) + '</td>' + cellsHtml(run, ps) + resultCell(run) + '</tr>';
        }).join('');
    }

    // ---------- hour by hour: one day ----------
    function loadDay(date) {
        return api('GET', '/api/speedcheck/day' + (date ? '?date=' + encodeURIComponent(date) : '')).then(function (d) { state.day = d; renderDay(); }).catch(function () {});
    }
    function renderDay() {
        var d = state.day, ps = paths();
        if (!d) return;
        $('sc-day-label').textContent = new Date(d.date + 'T12:00:00').toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
        var i = d.days.indexOf(d.date);
        $('sc-day-prev').disabled = i === -1 ? !d.days.length : i >= d.days.length - 1;
        $('sc-day-next').disabled = i <= 0;
        $('sc-day-head').innerHTML = headHtml('Hour');
        // One row per hour: the hourly check if there is one, else the latest check in that hour.
        var byHour = {};
        d.runs.forEach(function (r) { var h = new Date(r.at).getHours(); if (!byHour[h] || r.scheduled || !byHour[h].scheduled) byHour[h] = r; });
        var hours = Object.keys(byHour).map(Number).sort(function (a, b) { return a - b; });
        if (!hours.length) { $('sc-day-body').innerHTML = '<tr><td colspan="' + (ps.length + 3) + '" class="muted">No checks on this day.</td></tr>'; state.shown = []; return; }
        var max = {};
        hours.forEach(function (h) { (byHour[h].results || []).forEach(function (r) { if (r.ok && r.mbps > (max[r.key] || 0)) max[r.key] = r.mbps; }); });
        var rows = [], lo = hours[0], hi = hours[hours.length - 1];
        state.shown = [];
        for (var h = lo; h <= hi; h++) {
            var run = byHour[h], label = num(String(h).padStart(2, '0') + ':00');
            if (!run) { rows.push('<tr class="sc-gap"><td>' + label + '</td><td colspan="' + (ps.length + 2) + '" class="muted">No check in this hour (the PC was off, asleep, or the hourly check was not on)</td></tr>'); continue; }
            state.shown.push(run);
            rows.push('<tr class="sc-hrow" data-sc-run="d' + (state.shown.length - 1) + '" tabindex="0"><td>' + label + '</td><td>' + esc(fromText(run)) + '</td>' + cellsHtml(run, ps, max) + resultCell(run) + '</tr>');
        }
        $('sc-day-body').innerHTML = rows.join('');
    }

    // ---------- every hour ----------
    function renderHourly() {
        var s = (state.data && state.data.schedule) || { on: false };
        var box = $('sc-hourly');
        if (!s.on) {
            box.className = 'sc-hourly';
            box.innerHTML = '<div class="sc-hourly-text"><strong>Every hour</strong><span class="muted">Leave this PC on and TowerDesk checks by itself at 1:00, 2:00, 3:00… Come back later and read the whole day hour by hour.</span></div>' +
                '<button type="button" class="btn-secondary" id="sc-hourly-start">Check every hour…</button>';
            return;
        }
        var last = s.last ? (s.last.ok ? '<span class="sc-ok">✓</span> ' + num(hhmm(s.last.at)) : '<span class="sc-bad">✗</span> ' + num(hhmm(s.last.at)) + ' · ' + esc(s.last.error || '')) : '';
        box.className = 'sc-hourly on';
        box.innerHTML = '<span class="sc-live" aria-hidden="true"></span><div class="sc-hourly-text"><strong>' + esc(s.mode === 'router' ? 'Checking every hour from the main router' : 'Checking every hour from this computer') + '</strong>' +
            '<span class="muted"><span>Since</span> ' + num(hhmm(s.since)) + ' · <span>next check at</span> ' + num(hhmm(s.next)) + (last ? ' · <span>last:</span> ' + last : '') + '</span>' +
            (s.awake === false ? '<span class="pv-off">Windows may still go to sleep: set Sleep to "Never" in Windows power settings while this runs.</span>' : '') + '</div>' +
            '<button type="button" class="btn-secondary" id="sc-hourly-stop">Stop</button>';
    }
    function hourlyDialog() {
        var mode = state.mode, next = new Date(); next.setMinutes(0, 0, 0); next = new Date(next.getTime() + 3600000);
        var items = mode === 'router'
            ? ['Keep this PC switched on and TowerDesk running. You can close this page.', 'Every hour the main router adds the PPPoE test session in safe mode, checks, and removes it again.', 'Writing to routers must stay switched on.']
            : ['Keep this PC switched on, plugged in, and on the PPPoE test connection.', 'Keep TowerDesk running. You can close this page.', 'On a laptop keep the lid open, or set "When I close the lid" to "Do nothing" in Windows.'];
        $('sc-hourly-body').innerHTML = '<p><strong>' + esc(mode === 'router' ? 'From the main router' : 'From this computer') + '</strong> <span class="muted">(change it with the choice above)</span></p>' +
            '<ul class="sc-checklist">' + items.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
            '<li>TowerDesk stops Windows from going to sleep until you press Stop.</li></ul>' +
            '<p class="muted"><span>First check at</span> ' + num(hhmm(next)) + '<span>. Each result is kept, so you can read the day hour by hour.</span></p>';
        say('sc-hourly-msg', '');
        state.back = document.activeElement;
        $('sc-hourly-dlg').hidden = false; $('sc-hourly-dlg').style.display = 'flex';
        $('sc-hourly-go').focus();
    }
    function closeHourly() { $('sc-hourly-dlg').hidden = true; $('sc-hourly-dlg').style.display = ''; if (state.back && state.back.focus) state.back.focus(); }
    function setHourly(on) {
        return api('POST', '/api/speedcheck/schedule', { on: on, mode: state.mode }).then(function (r) {
            if (!r.ok) { say(on ? 'sc-hourly-msg' : 'sc-msg', r.error || 'Could not change it.', true); return false; }
            state.data.schedule = r.schedule; renderHourly(); return true;
        }).catch(function () { say('sc-hourly-msg', 'Could not reach TowerDesk.', true); return false; });
    }

    // ---------- settings pop-up ----------
    function backupRow(url, n) {
        return '<div class="sc-bk"><input type="text" class="sc-bk-url" value="' + esc(url) + '" placeholder="Backup ' + n + ': another address or IP for this path" aria-label="Backup ' + n + '" autocomplete="off"><button type="button" class="icon-btn sc-bk-del" data-sc-bkdel aria-label="Remove this backup">×</button></div>';
    }
    function renderSettings(d) {
        $('sc-paths').innerHTML = d.paths.map(function (p) {
            var def = SM.DEFAULT_PATHS.filter(function (x) { return x.key === p.key; })[0];
            var bks = p.backups || [];
            return '<div class="sc-path" data-key="' + esc(p.key) + '"><div class="sc-path-name"><strong>' + esc(p.name) + '</strong><span class="muted">' + esc(p.about || '') + '</span></div>' +
                '<div class="sc-f sc-f-url"><div class="sc-f-top"><label for="sc-url-' + esc(p.key) + '">Test file</label>' + (def && def.url ? '<button type="button" class="sc-def" data-sc-default="' + esc(def.url) + '"' + (String(p.url || '').trim() === def.url ? ' hidden' : '') + '>Use the suggested file</button>' : '') + '</div>' +
                '<input type="text" id="sc-url-' + esc(p.key) + '" class="sc-url" value="' + esc(p.url) + '" placeholder="Not set: ask your provider for a file on this path" autocomplete="off">' +
                '<div class="sc-bks">' + bks.map(function (u, i) { return backupRow(u, i + 1); }).join('') + '</div>' +
                '<button type="button" class="sc-def sc-addbk" data-sc-addbk' + (bks.length >= SM.MAX_BACKUPS ? ' hidden' : '') + '>+ Add a backup file</button></div>' +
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
    function renumber(row) {
        var list = row.querySelectorAll('.sc-bk-url');
        Array.prototype.forEach.call(list, function (inp, i) { inp.placeholder = 'Backup ' + (i + 1) + ': another address or IP for this path'; inp.setAttribute('aria-label', 'Backup ' + (i + 1)); });
        row.querySelector('[data-sc-addbk]').hidden = list.length >= SM.MAX_BACKUPS;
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
            return {
                key: row.dataset.key, url: row.querySelector('.sc-url').value.trim(),
                backups: Array.prototype.map.call(row.querySelectorAll('.sc-bk-url'), function (i) { return i.value.trim(); }).filter(Boolean),
                expectedMbps: row.querySelector('.sc-exp').value, addressList: row.querySelector('.sc-list').value.trim()
            };
        });
        Array.prototype.forEach.call(document.querySelectorAll('#sc-settings .live-error'), function (e) { e.textContent = ''; });
        say('sc-save-msg', 'Saving…');
        $('sc-save').disabled = true;
        api('POST', '/api/speedcheck/settings', { paths: list, accountUser: $('sc-user').value.trim(), accountPassword: $('sc-pass').value, routerId: $('sc-router').value, port: $('sc-port').value.trim() }).then(function (r) {
            if (!r.ok) {
                Object.keys(r.errors || {}).forEach(function (k) { var e = document.querySelector('[data-err="' + k + '"]') || $('sc-' + (k === 'accountUser' ? 'user' : k) + '-e'); if (e) e.textContent = r.errors[k]; });
                say('sc-save-msg', r.error || 'Check the highlighted fields.', true); return;
            }
            // Use what the server saved straight away: reopening Settings before the page reloads shows the new values.
            if (r.settings) Object.keys(r.settings).forEach(function (k) { state.data[k] = r.settings[k]; });
            closeSettings();
            load().then(function () { if (state.mode === 'router') showPlan(); });
        }).catch(function () { say('sc-save-msg', 'Could not reach TowerDesk.', true); })
          .then(function () { $('sc-save').disabled = false; });
    }

    function load() {
        return api('GET', '/api/speedcheck').then(function (d) {
            state.data = d;
            $('sc-pppoe').textContent = d.pppoe && d.pppoe.active ? 'This computer is on PPPoE (' + d.pppoe.name + ')' : 'This computer is not on a PPPoE connection';
            renderHistory(d.history || []);
            renderHourly();
            var lastOk = (d.history || []).filter(function (r) { return !r.failed; })[0];
            if (!state.running && !$('sc-result').innerHTML) $('sc-tiles').innerHTML = lastOk ? tilesHtml(lastOk) : '';
            if (lastOk && !$('sc-result').innerHTML && !state.running) $('sc-result').innerHTML = '<p class="muted sc-last"><span>Last check:</span> ' + num(new Date(lastOk.at).toLocaleString()) + '</p>';
            $('sc-open-settings').hidden = !!(window.TowerDesk.role && window.TowerDesk.role !== 'admin');
            loadDay(state.day && state.day.date !== state.day.days[0] ? state.day.date : '');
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
        var n = paths().filter(function (p) { return SM.filesOf(p).length; }).length, t0 = Date.now();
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

    // "Use the suggested file" shows whenever the test file is not the suggested one (cleared or changed), live.
    document.addEventListener('input', function (e) {
        if (!e.target.classList || !e.target.classList.contains('sc-url')) return;
        var b = e.target.closest('.sc-path').querySelector('[data-sc-default]');
        if (b) b.hidden = e.target.value.trim() === b.dataset.scDefault;
    });
    document.addEventListener('change', function (e) {
        if (e.target.name !== 'sc-mode') return;
        state.mode = e.target.value;
        Array.prototype.forEach.call(document.querySelectorAll('.sc-seg-item'), function (c) { c.classList.toggle('on', c.querySelector('input').checked); });
        showPlan();
    });
    document.addEventListener('click', function (e) {
        var t = e.target, row, b;
        if (t.id === 'sc-start') start();
        else if (t.id === 'sc-open-settings') openSettings();
        else if (t.id === 'sc-save') save();
        else if (t.id === 'sc-hourly-start') hourlyDialog();
        else if (t.id === 'sc-hourly-go') { t.disabled = true; setHourly(true).then(function (ok) { t.disabled = false; if (ok) closeHourly(); }); }
        else if (t.id === 'sc-hourly-stop') setHourly(false);
        else if (t.id === 'sc-day-prev' || t.id === 'sc-day-next') {
            var d = state.day, i = d ? d.days.indexOf(d.date) : -1;
            var want = t.id === 'sc-day-prev' ? d.days[i + 1] : d.days[i - 1];
            if (want) loadDay(want);
        }
        else if ((b = t.closest('[data-sc-default]'))) {
            var inp = b.closest('.sc-path').querySelector('.sc-url');
            e.preventDefault(); inp.value = b.dataset.scDefault; b.hidden = true; inp.focus();
        }
        else if ((b = t.closest('[data-sc-addbk]'))) {
            row = b.closest('.sc-path');
            var bks = row.querySelector('.sc-bks');
            if (bks.children.length < SM.MAX_BACKUPS) { bks.insertAdjacentHTML('beforeend', backupRow('', bks.children.length + 1)); bks.lastElementChild.querySelector('input').focus(); }
            renumber(row);
        }
        else if ((b = t.closest('[data-sc-bkdel]'))) { row = b.closest('.sc-path'); b.closest('.sc-bk').remove(); renumber(row); row.querySelector('[data-sc-addbk]').focus(); }
        else if (t.closest('[data-sc-close]') || t.id === 'sc-settings') closeSettings();
        else if (t.closest('[data-sc-hclose]') || t.id === 'sc-hourly-dlg') closeHourly();
        else if (t.closest('[data-sc-copy]')) {
            if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(state.lastText || '').then(function () { say('sc-copy-msg', 'Copied.'); }, function () { say('sc-copy-msg', 'Could not copy.', true); });
        } else if ((row = t.closest('[data-sc-run]'))) {
            var id = row.dataset.scRun, run = id[0] === 'h' ? (state.data.history || [])[Number(id.slice(1))] : state.shown[Number(id.slice(1))];
            if (run) { showRun(run); $('sc-tiles').scrollIntoView({ block: 'nearest' }); }
        }
    });
    document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && !$('sc-settings').hidden) { closeSettings(); return; }
        if (e.key === 'Escape' && !$('sc-hourly-dlg').hidden) { closeHourly(); return; }
        if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.sc-hrow')) { e.preventDefault(); e.target.click(); }
    });
    // The hourly status (last / next check) and the day refresh by themselves while the page is open.
    setInterval(function () { if (!state.running && document.visibilityState === 'visible') load(); }, 60000);
    load();
})();
