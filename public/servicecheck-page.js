// "Is it down?" page: press Check now, read one tile per service (Working / Slow / Not reachable from here /
// Reported down / Unknown) and the overall line, see earlier checks side by side, and switch services on or off.
// Fixed words sit in their own text nodes so Arabic can replace them; numbers and addresses are in <bdi dir="ltr">.
(function () {
    'use strict';
    var $ = function (id) { return document.getElementById(id); };
    var TD = window.TowerDesk, esc = TD.fmt.esc, SM = TD.servicecheckModel;
    var state = { data: null, running: false, shown: null };

    var STATE_TEXT = { ok: 'Working', slow: 'Slow', unreachable: 'Not reachable from here', reported: 'Reported down', unknown: 'Unknown' };
    var TONE = { ok: 'ok', slow: 'warn', unreachable: 'bad', reported: 'bad', unknown: 'none' };
    var REASON = {
        works: 'Answers from here.',
        'works-one': 'Answers from here. One of its 2 addresses did not.',
        slow: 'Answers, but very slowly.',
        dns: 'Its name could not be found (DNS).',
        timeout: 'No answer within 6 seconds.',
        refused: 'The connection was refused.',
        reset: 'The connection was cut. The line may be blocking it.',
        tls: 'The secure connection failed. The line may be blocking it.',
        nonet: 'No route to it from this PC.',
        error: 'The connection failed.',
        'feed-down': 'Its own status page reports a problem.',
        'feed-down-works': 'Its own status page reports a problem. It still answers from here.',
        'not-checked': 'Not checked: the check ran out of time.'
    };
    var SHORT = { google: 'Google', play: 'Google Play', microsoft: 'Microsoft', cloudflare: 'Cloudflare', pubg: 'PUBG' };
    var CHECK = '<svg class="svc-check" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9"/><path d="M5.5 10.5l3 3 6-6.5"/></svg>';

    TD.addArabic({
        'Is it down?': 'هل الخدمة متوقفة؟',
        'Is it down? - TowerDesk ISP Dashboard': 'هل الخدمة متوقفة؟ - TowerDesk',
        'Customers say YouTube or WhatsApp is not working? Check whether each service answers from this PC right now.': 'يقول المشتركون إن YouTube أو WhatsApp لا يعمل؟ افحص هل تستجيب كل خدمة من هذا الحاسوب الآن.',
        'This uses the internet, only when you press Check now.': 'يستخدم هذا الفحص الإنترنت فقط عندما تضغط "افحص الآن".',
        'Check the services': 'فحص الخدمات',
        'Check now': 'افحص الآن',
        'Checking…': 'جارٍ الفحص…',
        'Checking': 'جارٍ فحص',
        'services. This takes up to 10 seconds.': 'خدمة. يستغرق ذلك حتى 10 ثوانٍ.',
        '"Not reachable from here" means from this PC\'s internet line. It may still work for everyone else.': '"لا يمكن الوصول إليها من هنا" تعني من خط الإنترنت لهذا الحاسوب. قد تعمل عند الآخرين.',
        'Downdetector shows what other people report.': 'يعرض Downdetector ما يبلّغ عنه الناس الآخرون.',
        'Earlier checks': 'الفحوص السابقة',
        'The last 50': 'آخر 50',
        'Services to check': 'الخدمات التي تُفحص',
        'Switch off the ones your customers do not use. Each one is checked on two of its addresses.': 'أطفئ ما لا يستخدمه مشتركوك. تُفحص كل خدمة على عنوانين من عناوينها.',
        'Also reads its status page': 'ويقرأ أيضاً صفحة حالتها',
        'Saved.': 'تم الحفظ.',
        'Not saved.': 'لم يُحفظ.',
        'Switch on at least one service.': 'شغّل خدمة واحدة على الأقل.',
        'Loading…': 'جارٍ التحميل…',
        'No checks yet. Press Check now.': 'لا توجد فحوص بعد. اضغط "افحص الآن".',
        'Last check:': 'آخر فحص:',
        'When': 'الوقت',
        'Result': 'النتيجة',
        'Working': 'تعمل',
        'Slow': 'بطيئة',
        'Not reachable from here': 'لا يمكن الوصول إليها من هنا',
        'Reported down': 'متوقفة حسب صفحتها الرسمية',
        'Unknown': 'غير معروف',
        'Answers from here.': 'تستجيب من هنا.',
        'Answers from here. One of its 2 addresses did not.': 'تستجيب من هنا. أحد عنوانيها لم يستجب.',
        'Answers, but very slowly.': 'تستجيب، لكن ببطء شديد.',
        'Its name could not be found (DNS).': 'تعذّر إيجاد اسمها (DNS).',
        'No answer within 6 seconds.': 'لا رد خلال 6 ثوانٍ.',
        'The connection was refused.': 'رُفض الاتصال.',
        'The connection was cut. The line may be blocking it.': 'انقطع الاتصال. قد يكون الخط يحجبها.',
        'The secure connection failed. The line may be blocking it.': 'فشل الاتصال الآمن. قد يكون الخط يحجبها.',
        'No route to it from this PC.': 'لا يوجد طريق إليها من هذا الحاسوب.',
        'The connection failed.': 'فشل الاتصال.',
        'Its own status page reports a problem.': 'صفحة حالتها الرسمية تبلّغ عن مشكلة.',
        'Its own status page reports a problem. It still answers from here.': 'صفحة حالتها الرسمية تبلّغ عن مشكلة. لكنها ما زالت تستجيب من هنا.',
        'Not checked: the check ran out of time.': 'لم تُفحص: انتهى وقت الفحص.',
        'Status page:': 'صفحة الحالة:',
        'Address': 'العنوان',
        'Details': 'التفاصيل',
        'Downdetector ↗': 'Downdetector ↗',
        'No services are switched on.': 'لا توجد خدمات مشغّلة.',
        'Nothing answers from here. This PC may have no internet right now.': 'لا شيء يستجيب من هنا. قد لا يكون في هذا الحاسوب إنترنت الآن.',
        'All services answer from here.': 'كل الخدمات تستجيب من هنا.',
        'and': 'و',
        'is reported down by its own status page.': 'متوقفة حسب صفحة حالتها الرسمية.',
        'are reported down by their own status pages.': 'متوقفة حسب صفحات حالتها الرسمية.',
        'is not reachable from here.': 'لا يمكن الوصول إليها من هنا.',
        'are not reachable from here.': 'لا يمكن الوصول إليها من هنا.',
        'answers, but very slowly.': 'تستجيب، لكن ببطء شديد.',
        'answer, but very slowly.': 'تستجيب، لكن ببطء شديد.',
        'could not be checked.': 'تعذّر فحصها.',
        'The others work.': 'الباقي يعمل.',
        'Downdetector may show whether it is down for everyone.': 'قد يُظهر Downdetector هل هي متوقفة عند الجميع.',
        'All work': 'الكل يعمل',
        'Nothing answered': 'لا شيء استجاب',
        'None on': 'لا شيء مشغّل',
        'not reachable': 'لا يمكن الوصول',
        'reported down': 'متوقفة رسمياً',
        'slow': 'بطيئة',
        'not checked': 'لم تُفحص',
        'The check failed.': 'فشل الفحص.',
        'A check is already running.': 'يوجد فحص يعمل الآن.',
        'Google search': 'بحث Google',
        'Microsoft / Windows Update': 'Microsoft / تحديثات Windows',
        'Cloudflare (many websites)': 'Cloudflare (مواقع كثيرة)'
    });

    function api(method, url, body) {
        return fetch(url, { method: method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
            .then(function (r) { return r.json().then(function (j) { j.httpStatus = r.status; return j; }); });
    }
    function t(text) { return '<span>' + esc(text) + '</span>'; }
    function num(v) { return '<bdi dir="ltr">' + esc(v) + '</bdi>'; }
    function pad(n) { return String(n).padStart(2, '0'); }
    function when(iso) { var d = new Date(iso); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); }
    function ms(v) { return v == null ? '–' : v < 1000 ? v + ' ms' : (Math.round(v / 100) / 10) + ' s'; }
    function nameOf(key) { var s = SM.byKey(key); return s ? s.name : key; }
    function services() { return (state.data && state.data.services) || SM.SERVICES.map(function (s) { return { key: s.key, name: s.name, hosts: s.hosts, downdetector: s.downdetector, feed: '', on: true }; }); }
    function say(text, bad) { var el = $('svc-msg'); el.innerHTML = text ? t(text) : ''; el.className = bad ? 'live-error' : 'muted'; }

    // ---------- the overall line ----------
    function namesHtml(list) {
        return list.map(function (n, i) { return (i ? (i === list.length - 1 ? ' ' + t('and') + ' ' : ', ') : '') + '<strong class="svc-name">' + esc(n) + '</strong>'; }).join('');
    }
    var LINE = {
        reported: ['is reported down by its own status page.', 'are reported down by their own status pages.'],
        unreachable: ['is not reachable from here.', 'are not reachable from here.'],
        slow: ['answers, but very slowly.', 'answer, but very slowly.'],
        unknown: ['could not be checked.', 'could not be checked.']
    };
    function overallHtml(run) {
        var o = SM.overall(run.results);
        var body;
        if (o.kind === 'none-on') body = t('No services are switched on.');
        else if (o.kind === 'offline') body = t('Nothing answers from here. This PC may have no internet right now.');
        else if (o.kind === 'all-ok') body = CHECK + t('All services answer from here.') + ' <span class="svc-count">(' + num(o.count) + ')</span>';
        else {
            body = o.lines.map(function (l) { return namesHtml(l.names) + ' ' + t(LINE[l.kind][l.names.length === 1 ? 0 : 1]); }).join(' ');
            if (o.others > 0) body += ' ' + t('The others work.');
            if (o.lines.some(function (l) { return l.kind === 'unreachable' || l.kind === 'reported'; })) body += ' ' + t('Downdetector may show whether it is down for everyone.');
        }
        return '<div class="svc-overall ' + o.tone + '">' + body + '</div>';
    }

    // ---------- one tile per service ----------
    function tileHtml(s, r) {
        var info = SM.byKey(s.key) || s;
        if (!r) {
            return '<div class="svc-tile wait"><div class="svc-tile-head"><span class="svc-tile-name">' + esc(s.name) + '</span><span class="svc-chip none"><span class="spin" aria-hidden="true"></span> ' + t('Checking…') + '</span></div>' +
                '<div class="svc-tile-value">–</div></div>';
        }
        var tone = TONE[r.state] || 'none';
        var feed = r.feed && (r.feed.state === 'down' || r.feed.state === 'note') && r.feed.text ? '<div class="svc-tile-feed ' + (r.feed.state === 'down' ? 'bad' : '') + '">' + t('Status page:') + ' <bdi>' + esc(r.feed.text) + '</bdi></div>' : '';
        var hosts = (r.hosts || []).map(function (h) {
            var res = h.status != null ? 'HTTP ' + h.status : (h.error || '–');
            return '<li><bdi dir="ltr" class="mono">' + esc(h.host) + '</bdi> <bdi dir="ltr" class="mono">' + esc(res) + (h.ms != null ? ' · ' + esc(ms(h.ms)) : '') + (h.ip ? ' · ' + esc(h.ip) : '') + '</bdi></li>';
        }).join('');
        return '<div class="svc-tile ' + tone + '">' +
            '<div class="svc-tile-head"><span class="svc-tile-name">' + (tone === 'ok' ? CHECK : '') + esc(s.name) + '</span><span class="svc-chip ' + tone + '">' + esc(STATE_TEXT[r.state] || 'Unknown') + '</span></div>' +
            '<div class="svc-tile-value">' + (r.ms != null ? num(ms(r.ms)) : '–') + '</div>' +
            '<div class="svc-tile-reason">' + t(REASON[r.reason] || REASON.error) + '</div>' + feed +
            (r.ip ? '<div class="svc-tile-from">' + t('Address') + ' ' + num(r.ip) + '</div>' : '') +
            '<div class="svc-tile-foot"><details class="svc-details"><summary>' + esc('Details') + '</summary><ul>' + hosts + '</ul></details>' +
            '<a class="svc-dd" href="' + esc(info.downdetector) + '" target="_blank" rel="noopener noreferrer">' + esc('Downdetector ↗') + '</a></div>' +
            '</div>';
    }
    function drawRun(run) {
        var byKey = {}; ((run && run.results) || []).forEach(function (r) { byKey[r.key] = r; });
        var list = run ? services().filter(function (s) { return byKey[s.key]; }) : services().filter(function (s) { return s.on; });
        TD.setHtml($('svc-tiles'), list.map(function (s) { return tileHtml(s, run ? byKey[s.key] : null); }).join(''));
        TD.setHtml($('svc-overall'), run ? overallHtml(run) : '');
        $('svc-last').innerHTML = run && run.at ? t('Last check:') + ' ' + num(when(run.at)) : '';
    }

    function restore() { if (state.shown) drawRun(state.shown); else TD.setHtml($('svc-tiles'), ''); }

    // ---------- earlier checks ----------
    function summaryHtml(results) {
        var s = SM.summary(results);
        if (s.kind === 'all-ok') return '<span class="svc-val ok">' + esc('All work') + '</span>';
        if (s.kind === 'offline') return '<span class="svc-val bad">' + esc('Nothing answered') + '</span>';
        if (s.kind === 'none-on') return '<span class="svc-val none">' + esc('None on') + '</span>';
        var words = { reported: 'reported down', unreachable: 'not reachable', slow: 'slow', unknown: 'not checked' };
        return s.parts.map(function (p) { return '<span class="svc-val ' + (p.kind === 'slow' ? 'warn' : p.kind === 'unknown' ? 'none' : 'bad') + '">' + num(p.n) + ' ' + t(words[p.kind]) + '</span>'; }).join(' · ');
    }
    function drawHistory() {
        var runs = (state.data && state.data.history) || [];
        var seen = {}; runs.forEach(function (r) { (r.results || []).forEach(function (x) { seen[x.key] = 1; }); });
        var cols = SM.SERVICES.filter(function (s) { return seen[s.key]; });
        $('svc-history-head').innerHTML = runs.length ? '<tr><th>' + esc('When') + '</th>' + cols.map(function (c) { return '<th class="num">' + esc(SHORT[c.key] || c.name) + '</th>'; }).join('') + '<th>' + esc('Result') + '</th></tr>' : '';
        if (!runs.length) { $('svc-history').innerHTML = '<tr><td class="muted">' + esc('No checks yet. Press Check now.') + '</td></tr>'; return; }
        TD.setHtml($('svc-history'), runs.map(function (run) {
            var by = {}; (run.results || []).forEach(function (x) { by[x.key] = x; });
            return '<tr><td class="svc-when">' + num(when(run.at)) + '</td>' + cols.map(function (c) {
                var x = by[c.key];
                if (!x) return '<td class="num muted">–</td>';
                var tone = TONE[x.state] || 'none';
                return '<td class="num" title="' + esc(STATE_TEXT[x.state] || 'Unknown') + '"><span class="svc-dot ' + tone + '" aria-hidden="true"></span>' + num(x.ms != null ? ms(x.ms) : '–') + '<span class="sr-only"> ' + esc(STATE_TEXT[x.state] || 'Unknown') + '</span></td>';
            }).join('') + '<td>' + summaryHtml(run.results) + '</td></tr>';
        }).join(''));
    }

    // ---------- services on / off ----------
    function drawSwitches() {
        TD.setHtml($('svc-switches'), services().map(function (s) {
            return '<label class="svc-switch"><input type="checkbox" data-key="' + esc(s.key) + '"' + (s.on ? ' checked' : '') + '>' +
                '<span class="svc-switch-text"><span class="svc-switch-name">' + esc(s.name) + '</span>' +
                '<bdi dir="ltr" class="svc-switch-hosts mono">' + esc(s.hosts.join(' · ')) + '</bdi>' +
                (s.feed ? '<span class="svc-switch-feed">' + esc('Also reads its status page') + '</span>' : '') + '</span></label>';
        }).join(''));
    }
    $('svc-switches').addEventListener('change', function (e) {
        var box = e.target; if (!box || !box.getAttribute('data-key')) return;
        var on = {}; on[box.getAttribute('data-key')] = box.checked;
        var msg = $('svc-save-msg');
        api('POST', '/api/servicecheck/settings', { on: on }).then(function (j) {
            if (j.ok) { state.data.services = j.settings.services; msg.innerHTML = t('Saved.'); msg.className = 'card-actions muted'; if (!state.running) drawRun(state.shown); }
            else { box.checked = !box.checked; msg.innerHTML = t((j.errors && j.errors.on) || 'Not saved.'); msg.className = 'card-actions live-error'; }
        }).catch(function () { box.checked = !box.checked; msg.innerHTML = t('Not saved.'); msg.className = 'card-actions live-error'; });
    });

    // ---------- Check now ----------
    $('svc-start').addEventListener('click', function () {
        if (state.running) return;
        var n = services().filter(function (s) { return s.on; }).length;
        state.running = true; $('svc-start').disabled = true;
        $('svc-msg').className = 'muted';
        $('svc-msg').innerHTML = t('Checking') + ' ' + num(n) + ' ' + t('services. This takes up to 10 seconds.');
        drawRun(null);
        api('POST', '/api/servicecheck/run').then(function (j) {
            if (!j.ok) { say(j.error || 'The check failed.', true); restore(); return; }
            say('');
            state.shown = j.run;
            state.data.history = [j.run].concat(state.data.history || []).slice(0, 50);
            drawRun(j.run); drawHistory();
        }).catch(function () { say('The check failed.', true); restore(); })
            .then(function () { state.running = false; $('svc-start').disabled = false; });
    });

    api('GET', '/api/servicecheck').then(function (j) {
        state.data = j;
        state.shown = (j.history || [])[0] || null;
        drawSwitches(); drawHistory();
        if (state.shown) drawRun(state.shown); else $('svc-tiles').innerHTML = '';
    }).catch(function () { $('svc-history').innerHTML = '<tr><td class="live-error">' + esc('The check failed.') + '</td></tr>'; });
}());
