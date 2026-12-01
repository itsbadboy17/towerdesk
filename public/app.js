/* TowerDesk shared page shell: theme, language/RTL, mobile sidebar drawer, active nav. */
(function () {
    'use strict';

    var root = document.documentElement;

    function readPref(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }
    function writePref(key, value) {
        try { localStorage.setItem(key, value); } catch (e) { /* storage unavailable */ }
    }

    // ----- Theme -----
    function applyTheme(theme) {
        root.setAttribute('data-theme', theme === 'dark' ? 'dark' : 'light');
    }
    applyTheme(readPref('theme'));

    // ----- Design (a testing switch: A is the normal look, B is "Blueprint") -----
    // B lives in its own stylesheet that is only loaded when chosen, so A is never affected. Remembered in
    // this browser (td-design); a ?design=b link forces it for the page.
    var DESIGNS = { a: 'Design A', b: 'Design B' };
    function applyDesign(d) {
        d = DESIGNS[d] ? d : 'a';
        root.setAttribute('data-design', d);
        var link = document.getElementById('td-design-css');
        if (d === 'b' && !link) {
            link = document.createElement('link');
            link.id = 'td-design-css'; link.rel = 'stylesheet'; link.href = '/design-b.css';
            document.head.appendChild(link);
        } else if (d !== 'b' && link) link.remove();
        var cr = document.getElementById('td-cr-css');
        if (d === 'b' && cr) cr.remove();
        else if (d === 'a' && !cr && document.readyState !== 'loading') {
            cr = document.createElement('link'); cr.id = 'td-cr-css'; cr.rel = 'stylesheet'; cr.href = '/control-room.css';
            document.head.appendChild(cr);
        }
        return d;
    }
    var qd = /[?&]design=([ab])\b/.exec(location.search);
    var design = applyDesign(qd ? qd[1] : readPref('td-design'));
    // Design A is the "control room" look: control-room.css on top of app.css. Written while the page head is
    // still being read, so the page is never drawn in the old look first.
    if (design === 'a' && document.readyState === 'loading' && !document.getElementById('td-cr-css')) document.write('<link rel="stylesheet" id="td-cr-css" href="/control-room.css">');
    window.TowerDesk = window.TowerDesk || {};
    window.TowerDesk.design = design;

    // ----- Redrawing without losing the user's place -----
    // The page redraws parts of itself every few seconds. Writing innerHTML replaces every element
    // inside, so the keyboard focus would drop to the page and scrolled boxes would jump back.
    // setHtml() skips the write when the HTML is the same as last time. When it changed, it finds
    // the element that had the focus in the new HTML (by its first data-* attribute, its id or its
    // link) and focuses it again, and puts scrolled boxes back where they were.
    var FOCUSABLE = 'a[href], button, input, select, textarea, summary, [tabindex]';
    function focusKeyIn(box) {
        var a = document.activeElement;
        if (!a || a === box || !box.contains(a)) return null;
        for (var i = 0; i < a.attributes.length; i++) {
            var at = a.attributes[i];
            if (at.name.indexOf('data-') === 0 && at.value) return { name: at.name, value: at.value };
        }
        if (a.id) return { name: 'id', value: a.id };
        if (a.getAttribute('href')) return { name: 'href', value: a.getAttribute('href') };
        return { index: Array.prototype.indexOf.call(box.querySelectorAll(FOCUSABLE), a) };
    }
    function findKeyIn(box, key) {
        if (key.index !== undefined) return key.index < 0 ? null : box.querySelectorAll(FOCUSABLE)[key.index] || null;
        var list = box.querySelectorAll('[' + key.name + ']');
        for (var i = 0; i < list.length; i++) if (list[i].getAttribute(key.name) === key.value) return list[i];
        return null;
    }
    // Scrolled boxes inside are told apart by tag + class and how many came before with the same.
    function scrollMarks(box, put) {
        var count = {}, all = box.getElementsByTagName('*'), marks = [];
        for (var i = 0; i < all.length; i++) {
            var k = all[i].tagName + '.' + all[i].getAttribute('class');
            count[k] = (count[k] || 0) + 1;
            if (put) { var m = put[k + '#' + count[k]]; if (m) { all[i].scrollTop = m.top; all[i].scrollLeft = m.left; } }
            else if (all[i].scrollTop || all[i].scrollLeft) marks.push({ id: k + '#' + count[k], top: all[i].scrollTop, left: all[i].scrollLeft });
        }
        return marks;
    }
    window.TowerDesk.setHtml = function setHtml(box, html) {
        if (!box || box._html === html) return false;
        var key = focusKeyIn(box), marks = scrollMarks(box), top = box.scrollTop, left = box.scrollLeft;
        box.innerHTML = html;
        box._html = html;
        if (marks.length) { var put = {}; marks.forEach(function (m) { put[m.id] = m; }); scrollMarks(box, put); }
        box.scrollTop = top; box.scrollLeft = left;
        if (key) { var again = findKeyIn(box, key); if (again && again.focus) again.focus({ preventScroll: true }); }
        return true;
    };


    // ----- Language / direction -----
    function applyLang(lang) {
        lang = lang === 'ar' ? 'ar' : 'en';
        root.lang = lang;
        root.dir = lang === 'ar' ? 'rtl' : 'ltr';
    }
    applyLang(readPref('lang'));

    // ----- Line-icon set (replaces the emoji that made the UI look templated) -----
    function svgIcon(inner) {
        return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + inner + '</svg>';
    }
    var ICONS = {
        overview: '<rect x="3" y="3" width="7" height="8" rx="1.3"/><rect x="14" y="3" width="7" height="5" rx="1.3"/><rect x="14" y="11" width="7" height="10" rx="1.3"/><rect x="3" y="14" width="7" height="7" rx="1.3"/>',
        monitoring: '<path d="M3 12h3.5l2-6 3.5 13 3-9 1.8 4H21"/>',
        map: '<path d="M9 3 3 5.5v15L9 18l6 3 6-2.5v-15L15 6 9 3Z"/><path d="M9 3v15M15 6v15"/>',
        alerts: '<path d="M10.3 3.9a2 2 0 0 1 3.4 0l7.3 12.7a2 2 0 0 1-1.7 3H4.7a2 2 0 0 1-1.7-3Z"/><path d="M12 9v4M12 17h.01"/>',
        remote: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
        add: '<circle cx="12" cy="12" r="9"/><path d="M8.5 12h7M12 8.5v7"/>',
        users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
        plans: '<path d="M11.1 2.6a2 2 0 0 1 1.8 0l8 4a1 1 0 0 1 0 1.8l-8 4a2 2 0 0 1-1.8 0l-8-4a1 1 0 0 1 0-1.8Z"/><path d="M3 12l8 4a2 2 0 0 0 2 0l8-4M3 17l8 4a2 2 0 0 0 2 0l8-4"/>',
        voucher: '<path d="M3 9a2 2 0 0 0 0 6v2a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2a2 2 0 0 0 0-6V7a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2Z"/><path d="M13 5v2M13 11v2M13 17v2"/>',
        billing: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20"/>',
        invoice: '<path d="M5 2v20l2-1.3L9 22l2-1.3L13 22l2-1.3L17 22l2-1.3V2l-2 1.3L15 2l-2 1.3L11 2 9 3.3 7 2Z"/><path d="M8 8h8M8 12h8M8 16h5"/>',
        ticket: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.1-3.1a6 6 0 0 1-7.8 7.8l-6.3 6.3a2.1 2.1 0 0 1-3-3l6.3-6.3a6 6 0 0 1 7.8-7.8l-3.1 3.1Z"/>',
        bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
        gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1V21a2 2 0 1 1-4 0v-.1A1.6 1.6 0 0 0 7 19.4a1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H1a2 2 0 1 1 0-4h.1A1.6 1.6 0 0 0 2.6 7a1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.6 1.6 0 0 0 9 2.6V2a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 2.7 1.1 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7h.1a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.1 1.6Z"/>',
        logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
        sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
        moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3 7 7 0 0 0 21 12.8Z"/>',
        menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
        pulse: '<circle cx="12" cy="12" r="9"/><path d="M6.5 12h2.5l1.5-3.5 3 7 1.5-3.5h2.5"/>',
        speed: '<path d="M4.5 18a9 9 0 1 1 15 0"/><path d="m12 13 4-5"/><circle cx="12" cy="13" r="1.2"/>',
        search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
        topology: '<rect x="9" y="2.5" width="6" height="5" rx="1.2"/><rect x="2.5" y="16.5" width="6" height="5" rx="1.2"/><rect x="15.5" y="16.5" width="6" height="5" rx="1.2"/><path d="M12 7.5V12M5.5 16.5V12h13v4.5"/>'
    };
    var NAV_ICON = {
        '/': 'overview', '/monitoring': 'monitoring', '/topology': 'topology', '/map': 'map', '/alerts': 'alerts',
        '/remote': 'remote', '/add-device': 'add', '/sas': 'users', '/plans': 'plans',
        '/vouchers': 'voucher', '/billing': 'billing', '/invoices': 'invoice', '/tickets': 'ticket', '/finance': 'billing', '/provision': 'remote', '/cisco-setup': 'remote', '/speedcheck': 'speed', '/servicecheck': 'pulse'
    };
    window.TowerDesk = window.TowerDesk || {};
    window.TowerDesk.icon = function (name) { return ICONS[name] ? svgIcon(ICONS[name]) : ''; };

    // ----- Real data / demo data -----
    // One switch for the whole app. Demo shows a sample tower so features can be tried without
    // touching the real network. It is remembered in this browser (td-demo); a ?demo=1 link
    // forces it on. Pages read window.TowerDesk.demo instead of working it out themselves.
    var DEMO_ON = /[?&]demo(=1|=true|&|$)/.test(location.search) || readPref('td-demo') === '1';
    window.TowerDesk.demo = DEMO_ON;
    if (DEMO_ON) root.setAttribute('data-demo', '1');

    function applyIcons() {
        document.querySelectorAll('.nav-section a').forEach(function (a) {
            var key = NAV_ICON[a.getAttribute('href')];
            var span = a.querySelector('.nav-icon');
            if (key && span) span.innerHTML = svgIcon(ICONS[key]);
        });
        // User-card buttons (Settings / Sign out).
        document.querySelectorAll('.nav-link-btn').forEach(function (b) {
            var span = b.querySelector('.nav-icon');
            if (span) span.innerHTML = svgIcon(/sign out/i.test(b.textContent) ? ICONS.logout : ICONS.gear);
        });
        var bell = document.querySelector('.topbar a[href="/alerts"]');
        if (bell) { bell.innerHTML = svgIcon(ICONS.bell); bell.classList.add('icon-btn'); }
    }

    // ----- The side menu and the top bar, the same on every page -----
    // Pages carry an empty <aside class="sidebar"> and a top bar with only the bell and the avatar; the menu is
    // built here from one list, so a new page is added in one place. Old pages that are no longer in the menu
    // (map, remote, plans, vouchers, billing, invoices, tickets) stay reachable by their address.
    var NAV = [
        { title: 'Network', links: [['/', 'Overview'], ['/monitoring', 'Monitoring'], ['/topology', 'Topology'], ['/alerts', 'Alerts'], ['/speedcheck', 'Speed check'], ['/servicecheck', 'Is it down?'], ['/add-device', 'Add Device'], ['/provision', 'Set up a device'], ['/cisco-setup', 'Set up a Cisco switch']] },
        { title: 'Customers', links: [['/sas', 'SAS'], ['/finance', 'Finance']] }
    ];
    function renderFrame() {
        var side = document.querySelector('aside.sidebar');
        if (side && !side.querySelector('nav')) {
            side.innerHTML = '<div class="brand">Tower<span class="mark">Desk</span></div>' +
                '<nav aria-label="Main">' + NAV.map(function (sec) {
                    return '<div class="nav-section"><h4>' + sec.title + '</h4><ul>' + sec.links.map(function (l) {
                        return '<li><a href="' + l[0] + '"><span class="nav-icon" aria-hidden="true"></span>' + l[1] + '</a></li>';
                    }).join('') + '</ul></div>';
                }).join('') + '</nav>' +
                '<div class="user-card"><div class="user-info"><div class="avatar-sm" aria-hidden="true">TD</div><div><div class="user-name">TowerDesk</div><div class="user-role"></div></div></div>' +
                '<div class="user-actions"><a class="nav-link-btn" href="/settings"><span class="nav-icon" aria-hidden="true"></span>Settings</a>' +
                '<button class="nav-link-btn" type="button"><span class="nav-icon" aria-hidden="true"></span>Sign Out</button></div></div>';
        }
        // The org and plan "dropdowns" in old page markup did nothing: they are not shown.
        var left = document.querySelector('.topbar > .left');
        if (left) left.parentNode.removeChild(left);
    }

    // A page can bring its own Arabic words: TowerDesk.addArabic({ 'English': 'عربي' }). They are kept here until
    // /i18n.js loads (it merges them), or merged straight away if it is already loaded.
    window.TowerDesk.addArabic = function (dict) {
        var x = window.TowerDesk.arExtra = window.TowerDesk.arExtra || {};
        Object.keys(dict || {}).forEach(function (k) { x[k] = dict[k]; });
        if (window.TowerDesk.i18n && window.TowerDesk.i18n.merge) window.TowerDesk.i18n.merge(dict);
    };

    // Arabic interface text lives in /i18n.js and is fetched only when Arabic is chosen.
    function translate() {
        var i18n = window.TowerDesk.i18n;
        if (i18n) { i18n.apply(root.lang); return; }
        if (root.lang !== 'ar' || document.getElementById('td-i18n')) return;
        var s = document.createElement('script');
        s.id = 'td-i18n';
        s.src = '/i18n.js';
        document.head.appendChild(s); // applies itself once loaded
    }

    function init() {
        var body = document.body;
        renderFrame();
        applyIcons();
        var sidebar = document.querySelector('.sidebar');
        var topbar = document.querySelector('.topbar');

        // ----- Active nav link -----
        var path = location.pathname.replace(/\/+$/, '') || '/';
        var aliases = { '/dashboard': '/', '/subscribers': '/sas' };
        var current = aliases[path] || path;
        document.querySelectorAll('.nav-section a').forEach(function (a) {
            var isActive = a.getAttribute('href') === current;
            a.classList.toggle('active', isActive);
            if (isActive) a.setAttribute('aria-current', 'page');
            else a.removeAttribute('aria-current');
        });

        if (topbar) {
            var right = topbar.querySelector('.right');
            if (!right) {
                right = document.createElement('div');
                right.className = 'right';
                topbar.appendChild(right);
            }

            // Language, data, light/dark and design live in Settings (a card with id td-prefs). On other pages they are
            // still built but not shown, so the lab and demo banners below keep working everywhere.
            var prefs = document.getElementById('td-prefs') || document.createElement('div');
            var field = function (label, el) {
                var row = document.createElement('div');
                row.className = 'pref-row';
                row.innerHTML = '<span class="pref-label">' + label + '</span>';
                row.appendChild(el);
                prefs.appendChild(row);
            };

            // Language selector
            var lang = document.createElement('select');
            lang.id = 'language-selector';
            lang.className = 'lang-select';
            lang.setAttribute('aria-label', 'Language');
            lang.innerHTML = '<option value="en">EN</option><option value="ar">AR</option>';
            lang.value = root.lang === 'ar' ? 'ar' : 'en';
            lang.addEventListener('change', function () {
                applyLang(lang.value);
                writePref('lang', lang.value);
                translate();
            });

            // Design switch, right next to the language selector
            var designSel = document.createElement('select');
            designSel.id = 'design-selector';
            designSel.className = 'lang-select design-select';
            designSel.setAttribute('aria-label', 'Design');
            designSel.title = 'Try a different look (for testing)';
            designSel.innerHTML = Object.keys(DESIGNS).map(function (k) { return '<option value="' + k + '">' + DESIGNS[k] + '</option>'; }).join('');
            designSel.value = design;
            designSel.addEventListener('change', function () {
                writePref('td-design', designSel.value);
                applyDesign(designSel.value);
            });

            // Theme toggle
            var themeBtn = document.createElement('button');
            themeBtn.type = 'button';
            themeBtn.className = 'icon-btn theme-toggle';
            var syncThemeBtn = function () {
                var dark = root.getAttribute('data-theme') === 'dark';
                themeBtn.innerHTML = svgIcon(dark ? ICONS.sun : ICONS.moon);
                themeBtn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
                themeBtn.title = themeBtn.getAttribute('aria-label');
            };
            syncThemeBtn();
            themeBtn.addEventListener('click', function () {
                var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
                applyTheme(next);
                writePref('theme', next);
                syncThemeBtn();
            });

            // Real data / Demo data / Lab data, next to the language selector. Real and Demo work as before. Lab data goes to a
            // second TowerDesk (its own data folder, this computer only) that is started when you choose it.
            var modeWrap = document.createElement('div');
            modeWrap.className = 'mode-wrap';
            var demoBtn = document.createElement('button');
            demoBtn.type = 'button';
            demoBtn.id = 'demo-toggle';
            demoBtn.className = 'demo-toggle' + (DEMO_ON ? ' is-demo' : '');
            demoBtn.setAttribute('aria-haspopup', 'true');
            demoBtn.setAttribute('aria-expanded', 'false');
            demoBtn.innerHTML = '<span class="demo-dot" aria-hidden="true"></span><span class="demo-label"></span><span class="mode-caret" aria-hidden="true">▾</span>';
            var MODE_TEXT = { real: 'Real data', demo: 'Demo data', lab: 'Lab data' };
            var MODE_HINT = { real: 'Your real towers and devices.', demo: 'A sample tower for trying the screens. Changes nothing.', lab: 'Your test lab (for example GNS3): its own devices and data, never your real ones.' };
            var curMode = DEMO_ON ? 'demo' : 'real';
            var modeMenu = document.createElement('div');
            modeMenu.className = 'mode-menu'; modeMenu.setAttribute('role', 'menu'); modeMenu.hidden = true;
            function drawMenu(noteText) {
                modeMenu.innerHTML = ['real', 'demo', 'lab'].map(function (m) {
                    return '<button type="button" role="menuitemradio" aria-checked="' + (m === curMode) + '" class="mode-item mode-' + m + (m === curMode ? ' on' : '') + '" data-mode="' + m + '"><span class="mode-name">' + MODE_TEXT[m] + '</span><span class="mode-hint">' + MODE_HINT[m] + '</span></button>';
                }).join('') + '<p class="mode-note" id="mode-note" role="status">' + (noteText || '') + '</p>';
            }
            function setLabel() {
                demoBtn.querySelector('.demo-label').textContent = MODE_TEXT[curMode];
                demoBtn.classList.toggle('is-demo', curMode === 'demo');
                demoBtn.classList.toggle('is-lab', curMode === 'lab');
                demoBtn.title = MODE_HINT[curMode] + ' Click to change.';
                window.TowerDesk.mode = curMode;
                if (translateFn) translateFn();
            }
            var translateFn = null;
            drawMenu(); setLabel();
            modeWrap.appendChild(demoBtn); modeWrap.appendChild(modeMenu);
            field('Data', modeWrap);
            field('Language', lang);
            field('Light or dark', themeBtn);
            field('Design', designSel);
            translateFn = translate;
            function closeMenu() { modeMenu.hidden = true; demoBtn.setAttribute('aria-expanded', 'false'); }
            demoBtn.addEventListener('click', function (e) { e.stopPropagation(); modeMenu.hidden = !modeMenu.hidden; demoBtn.setAttribute('aria-expanded', String(!modeMenu.hidden)); if (!modeMenu.hidden) drawMenu(); if (window.TowerDesk.i18n) window.TowerDesk.i18n.apply(root.lang); });
            document.addEventListener('click', function (e) { if (!modeWrap.contains(e.target)) closeMenu(); });
            document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeMenu(); });
            var labInfo = { isLab: false, mainUrl: null };
            function modeNote(t) { var n = document.getElementById('mode-note'); if (n) n.textContent = t || ''; if (window.TowerDesk.i18n) window.TowerDesk.i18n.apply(root.lang); }
            function toMain(demo) {
                var base = labInfo.mainUrl || 'http://localhost:3000';
                var u = new URL(location.pathname + location.search, base);
                if (demo) u.searchParams.set('demo', '1'); else u.searchParams.delete('demo');
                location.href = u.toString();
            }
            function startLab() {
                modeNote('Starting the lab…');
                fetch('/api/lab/start', { method: 'POST' }).then(function (r) { return r.json(); }).then(function (j) {
                    if (j.error) { modeNote(j.error); return; }
                    var tries = 0;
                    (function wait() {
                        fetch('/api/lab').then(function (r) { return r.json(); }).then(function (st) {
                            if (st.ready) { var u = new URL(location.pathname + location.search, st.url); u.searchParams.delete('demo'); location.href = u.toString(); return; }
                            if (st.blocked) { modeNote(st.blocked); return; }
                            if (++tries > 45) { modeNote('The lab did not start. Check its folder and port in Settings.'); return; }
                            setTimeout(wait, 1000);
                        }).catch(function () { modeNote('Could not reach TowerDesk.'); });
                    })();
                }).catch(function () { modeNote('Could not start the lab.'); });
            }
            modeMenu.addEventListener('click', function (e) {
                var it = e.target.closest('[data-mode]');
                if (!it) return;
                var m = it.dataset.mode;
                if (m === curMode) { closeMenu(); return; }
                if (m === 'lab') { startLab(); return; }
                if (labInfo.isLab) { writePref('td-demo', m === 'demo' ? '1' : '0'); toMain(m === 'demo'); return; }
                writePref('td-demo', m === 'demo' ? '1' : '0');
                var u = new URL(location.href);
                // Demo also says so in the address (a fallback if the browser cannot remember it); Real removes it.
                if (m === 'demo') u.searchParams.set('demo', '1'); else u.searchParams.delete('demo');
                location.replace(u.toString());
            });
            // The lab copy says so on every page, in the button and in a banner (it is a different process, so it tells us itself).
            if (window.fetch) fetch('/api/session').then(function (r) { return r.json(); }).then(function (sess) {
                if (!sess || !sess.lab) return;
                labInfo = { isLab: true, mainUrl: sess.mainUrl };
                curMode = 'lab'; DEMO_ON = false; drawMenu(); setLabel();
                var mainEl2 = document.querySelector('.main');
                if (mainEl2 && !document.querySelector('.lab-banner')) {
                    var lb = document.createElement('div');
                    lb.className = 'lab-banner'; lb.setAttribute('role', 'status');
                    lb.textContent = 'Lab data: your test lab, with its own devices and data. Nothing here touches your real towers.';
                    mainEl2.insertBefore(lb, mainEl2.firstChild);
                    if (window.TowerDesk.i18n) window.TowerDesk.i18n.apply(root.lang);
                }
            });

            // While demo is on, say so on every page so it can never be mistaken for real data.
            // (The header is fixed to the top, so the notice goes first inside the page content.)
            var mainEl = document.querySelector('.main');
            if (DEMO_ON && mainEl) {
                var note = document.createElement('div');
                note.className = 'demo-banner';
                note.setAttribute('role', 'status');
                note.textContent = 'Demo data: a sample tower for testing. Nothing here changes your real devices. Add Device, Alerts and Settings still use your real setup.';
                mainEl.insertBefore(note, mainEl.firstChild);
            }

            // Mobile menu toggle (link to the sidebar so it still works as an anchor)
            if (sidebar) {
                if (!sidebar.id) sidebar.id = 'sidebar';
                var menu = document.createElement('a');
                menu.href = '#' + sidebar.id;
                menu.className = 'menu-btn';
                menu.setAttribute('role', 'button');
                menu.setAttribute('aria-controls', sidebar.id);
                menu.setAttribute('aria-expanded', 'false');
                menu.setAttribute('aria-label', 'Open navigation menu');
                menu.innerHTML = svgIcon(ICONS.menu);
                topbar.insertBefore(menu, topbar.firstChild);

                var backdrop = document.createElement('div');
                backdrop.className = 'sidebar-backdrop';
                body.appendChild(backdrop);

                var setOpen = function (open) {
                    body.classList.toggle('sidebar-open', open);
                    menu.setAttribute('aria-expanded', open ? 'true' : 'false');
                    menu.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
                };
                var toggle = function (e) {
                    e.preventDefault();
                    setOpen(!body.classList.contains('sidebar-open'));
                };
                menu.addEventListener('click', toggle);
                menu.addEventListener('keydown', function (e) {
                    if (e.key === ' ') toggle(e);
                });
                backdrop.addEventListener('click', function () { setOpen(false); });
                document.addEventListener('keydown', function (e) {
                    if (e.key === 'Escape') setOpen(false);
                });
                sidebar.addEventListener('click', function (e) {
                    if (e.target.closest('a')) setOpen(false);
                });
                window.matchMedia('(min-width: 901px)').addEventListener('change', function (mq) {
                    if (mq.matches) setOpen(false);
                });
            }
        }

        // Who is signed in and what they may do. The server enforces it; this only hides what would be refused.
        if (window.fetch) {
            window.TowerDesk.session = fetch('/api/session').then(function (r) { return r.json(); }).then(function (s) {
                var role = s.role || 'admin';
                document.documentElement.setAttribute('data-role', role);
                var hide = function (sel) { Array.prototype.forEach.call(document.querySelectorAll(sel), function (a) { var li = a.closest('li'); (li || a).hidden = true; }); };
                if (role !== 'admin') hide('a[href="/settings"], a[href="/finance"]');
                if (role === 'viewer') hide('a[href="/add-device"], a[href="/provision"]');
                window.TowerDesk.role = role;
                var roleEl = document.querySelector('.user-card .user-role');
                if (roleEl) roleEl.textContent = { admin: 'Admin', tech: 'Technician', viewer: 'Viewer' }[role] || '';
                // Quick search (Ctrl+K) on every page except the sign-in page.
                if (location.pathname !== '/login' && !document.getElementById('td-qs')) { var qs = document.createElement('script'); qs.id = 'td-qs'; qs.src = '/quick-search.js'; document.head.appendChild(qs); }
                return s;
            }).catch(function () { return { role: 'admin' }; });
        }

        // Sign Out (only meaningful once a login has been configured on the server).
        var signOut = Array.prototype.filter.call(document.querySelectorAll('.nav-link-btn'), function (b) {
            return /sign out/i.test(b.textContent);
        })[0];
        if (signOut && window.fetch) {
            fetch('/api/session').then(function (r) { return r.json(); }).then(function (s) {
                if (!s.authRequired) return;
                if (s.user) {
                    var name = document.querySelector('.user-card .user-name');
                    if (name) name.textContent = s.user;
                }
                signOut.addEventListener('click', function () {
                    fetch('/api/logout', { method: 'POST' }).then(function () { location.href = '/login'; });
                });
            }).catch(function () { /* offline or older server */ });
        }

        // Alert bell: live count badge + desktop notification for new alerts.
        var bell = document.querySelector('.topbar a[href="/alerts"]');
        if (bell && window.fetch) {
            var badge = document.createElement('span');
            badge.className = 'bell-badge';
            badge.hidden = true;
            bell.classList.add('has-badge');
            bell.appendChild(badge);
            var notified = {};
            try { notified = JSON.parse(sessionStorage.getItem('td-notified') || '{}'); } catch (e) { notified = {}; }
            var pollAlerts = function () {
                if (document.hidden) return;
                fetch('/api/alerts/summary').then(function (r) { return r.ok ? r.json() : null; }).then(function (s) {
                    if (!s) return;
                    badge.hidden = !s.active;
                    badge.textContent = s.active > 99 ? '99+' : String(s.active);
                    badge.className = 'bell-badge' + (s.critical ? ' critical' : '');
                    var label = s.active ? s.active + ' active alert' + (s.active === 1 ? '' : 's') : 'Alerts';
                    bell.setAttribute('aria-label', label);
                    bell.title = label;
                    var l = s.latest;
                    var fresh = l && Date.now() - new Date(l.openedAt).getTime() < 5 * 60 * 1000;
                    if (fresh && !notified[l.id] && 'Notification' in window && Notification.permission === 'granted') {
                        notified[l.id] = 1;
                        try { sessionStorage.setItem('td-notified', JSON.stringify(notified)); } catch (e) { /* ignore */ }
                        var n = new Notification(l.severity === 'critical' ? 'TowerDesk: device down' : 'TowerDesk alert', { body: l.message, tag: l.id });
                        n.onclick = function () { window.focus(); location.href = '/alerts'; };
                    }
                }).catch(function () { /* offline */ });
            };
            pollAlerts();
            setInterval(pollAlerts, 15000);
        }

        translate();

        // Scrollable table regions must be reachable by keyboard.
        document.querySelectorAll('.table-wrap').forEach(function (wrap) {
            wrap.setAttribute('tabindex', '0');
            wrap.setAttribute('role', 'region');
            var card = wrap.closest('.card');
            var heading = card && card.querySelector('.card-header h2, .card-header h3');
            wrap.setAttribute('aria-label', heading ? heading.textContent.trim() : 'Table');
        });
    }

    // Inline "Are you sure?" next to a button. Native confirm() dialogs are blocked in some
    // embedded browsers, so this stays on the page. Resolves true on Yes, false on No/timeout.
    window.TowerDesk = window.TowerDesk || {};

    // One place that decides a device's real connection state, so every page uses the same words.
    // "Online" (answers ping) is not the same as having live data (a login or SNMP that works):
    //   monitored : Live data      - logged in (or SNMP) and readings are flowing
    //   connected : Starting…      - the login works; the first readings are still arriving
    //   noData    : No live data   - the login worked once but reading it now fails
    //   reachable : Ping only      - answers ping/web, nothing to log in with, so no signal/traffic
    //   failed    : why the login failed: Wrong login / Not answering / Login closed / Login failed
    //   offline   : Offline        - no reply at all
    //   unknown   : Checking…      - not checked yet
    var AUTH_METHODS = { mikrotik: 1, 'mikrotik-ssl': 1, ssh: 1, telnet: 1, snmp: 1, snmp1: 1, tplink: 1, airos: 1, mimosa: 1 };
    // Why a login test failed, in the owner's words. 'auth' is the only one that means a wrong password.
    window.TowerDesk.loginProblem = function (err) {
        err = String(err || '');
        if (/wrong (user|pass)|password|credential|denied|unauthori|authenticat/i.test(err)) return 'auth';
        if (/timed out|timeout|filtered|no reply|no snmp/i.test(err)) return 'timeout';
        if (/refused|closed|disabled/i.test(err)) return 'refused';
        return 'other';
    };
    var PROBLEMS = {
        auth: { label: 'Wrong login', hint: 'The device answered but rejected the saved username/password. Open the device and press Connect to enter the right one.' },
        timeout: { label: 'Not answering', hint: 'Ping works, but the login page did not answer in time. This is not a wrong password: the device may be overloaded, or the link to it is unstable (lost packets).' },
        refused: { label: 'Login closed', hint: 'The device refused the connection: that service is switched off or uses another port.' },
        other: { label: 'Login failed', hint: 'The device answers ping, but the chosen connection method did not work.' }
    };
    window.TowerDesk.connState = function (d) {
        var online = d.online;
        if (online === undefined || online === null) online = d.status ? d.status.online : online;
        var test = d.lastTest || null;
        var auth = !!AUTH_METHODS[d.method];
        var mx = d.metrics;
        // Live data = traffic counters flowing, or (for devices with none) other readings arriving.
        var hasData = !!(mx && !mx.error && ((!mx.waiting && mx.interfaces && mx.interfaces.length) || (mx.lastPoll && (mx.signal != null || mx.stationCount != null || mx.cpu || mx.onuCount != null))));
        if (d.unreachable) return { key: 'unknown', label: 'Unreachable', badge: 'warning', hint: 'Nothing on this device\'s network answers — the VPN may be closed. Its real status is unknown.' };
        if (online === false) return { key: 'offline', label: 'Offline', badge: 'critical', hint: 'No reply to ping or the management port.' };
        if (online === null || online === undefined) return { key: 'unknown', label: 'Checking…', badge: 'warning', hint: 'Not checked yet.' };
        if (test && test.ok === false) {
            var p = PROBLEMS[window.TowerDesk.loginProblem(test.error)];
            return { key: 'failed', label: p.label, badge: 'warning', hint: p.hint + (test.error ? ' (' + test.error + ')' : '') };
        }
        if (auth && (!test || test.ok)) {
            if (hasData) return { key: 'monitored', label: 'Live data', badge: 'healthy', hint: 'Logged in and collecting live data (signal, traffic).' };
            if (mx && mx.error) return { key: 'noData', label: 'No live data', badge: 'warning', hint: mx.error + ' The login worked before, so this is usually a slow or unstable device.' };
            return { key: 'connected', label: 'Starting…', badge: 'healthy', hint: 'Logged in. Waiting for the first readings (about 20 seconds).' };
        }
        return { key: 'reachable', label: 'Ping only', badge: 'info', hint: 'Only answers ping. TowerDesk has no working login for it, so there is no signal or traffic. Open the device and press Connect.' };
    };

    // ----- Shared formatting helpers for newer pages -----
    function esc(v) {
        return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function scaled(v, units, step) {
        if (v === null || v === undefined) return '–';
        var i = 0;
        while (v >= step && i < units.length - 1) { v /= step; i++; }
        return (v < 10 && i ? v.toFixed(2) : v < 100 && i ? v.toFixed(1) : Math.round(v)) + ' ' + units[i];
    }
    window.TowerDesk.fmt = {
        esc: esc,
        bps: function (v) { return scaled(v, ['bps', 'Kbps', 'Mbps', 'Gbps'], 1000); },
        bytes: function (v) { return scaled(v, ['B', 'KB', 'MB', 'GB', 'TB'], 1024); },
        ago: function (iso) {
            if (!iso) return '';
            var s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
            if (s < 60) return s + 's';
            if (s < 3600) return Math.floor(s / 60) + 'm';
            if (s < 86400) return Math.floor(s / 3600) + 'h ' + Math.floor((s % 3600) / 60) + 'm';
            return Math.floor(s / 86400) + 'd ' + Math.floor((s % 86400) / 3600) + 'h';
        }
    };

    // Save a table as a .csv file that opens directly in Excel (UTF-8 with BOM so Arabic names
    // survive). Built in the browser — nothing is sent anywhere.
    window.TowerDesk.exportCsv = function (filename, headers, rows) {
        var cell = function (v) {
            v = v === null || v === undefined ? '' : String(v);
            if (/^[=+\-@]/.test(v)) v = "'" + v; // never let a value be read as a formula
            return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
        };
        var text = [headers].concat(rows).map(function (r) { return r.map(cell).join(','); }).join('\r\n');
        var a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    };

    // Ping / traceroute buttons for a host. Returns HTML; clicks are handled once, page-wide.
    // Ping and traceroute from this PC, shown as a readable result (per-packet bars, a summary and a
    // plain verdict) with the raw text kept under "Technical output". The parsing lives in
    // /nettools-model.js, loaded the first time one of these buttons is used.
    window.TowerDesk.netTools = function (host) {
        if (!host) return '';
        return '<div class="net-tools" data-host="' + esc(host) + '">' +
            '<button type="button" class="btn-secondary btn-sm" data-tool="ping" title="Sends 4 small test packets and shows how many come back and how fast">Ping</button>' +
            '<button type="button" class="btn-secondary btn-sm" data-tool="trace" title="Shows each router between this PC and the device">Traceroute</button>' +
            '<div class="net-tools-out" hidden></div></div>';
    };
    function loadNetModel(cb) {
        if (window.TowerDesk.nettools) return cb(window.TowerDesk.nettools);
        var el = document.createElement('script');
        el.src = '/nettools-model.js';
        el.onload = function () { cb(window.TowerDesk.nettools); };
        el.onerror = function () { cb(null); };
        document.head.appendChild(el);
    }
    function ms1(v) { return v === null || v === undefined ? '–' : (v < 1 ? '<1' : (v < 10 ? String(Math.round(v * 10) / 10) : String(Math.round(v)))) + ' ms'; }
    function rawFold(text) { return '<details class="nt-raw"><summary>Technical output</summary><pre>' + esc(text) + '</pre></details>'; }
    function pingHtml(M, host, text) {
        var r = M.parsePing(text), v = M.pingVerdict(r);
        if (r.error) return '<div class="nt-verdict ' + v.tone + '">' + esc(v.text) + '</div>' + rawFold(text);
        var top = Math.max(20, r.maxMs || 0);
        var chips = '<div class="nt-chips"><span><b>' + r.sent + '</b> sent</span><span><b>' + r.received + '</b> replied</span><span class="' + (r.lost ? 'bad' : '') + '"><b>' + r.lossPct + '%</b> lost</span><span><b>' + ms1(r.avgMs) + '</b> average</span></div>';
        var bars = '<div class="nt-packets" role="img" aria-label="Result of each of the ' + r.sent + ' packets">' + r.replies.map(function (p, i) {
            return '<div class="nt-pk ' + (p.ok ? 'ok' : 'lost') + '"><div class="nt-barwrap"><div class="nt-bar" style="height:' + (p.ok ? Math.max(8, Math.round((p.ms / top) * 100)) : 100) + '%"></div></div><span>' + (p.ok ? esc(ms1(p.ms)) : 'lost') + '</span></div>';
        }).join('') + '</div>';
        return '<div class="nt-title">Ping ' + esc(host) + '</div>' + chips + bars + '<div class="nt-verdict ' + v.tone + '">' + esc(v.text) + '</div>' + rawFold(text);
    }
    function traceHtml(M, host, text) {
        var r = M.parseTrace(text, host), v = M.traceVerdict(r);
        var rows = r.hops.map(function (h) {
            return '<tr class="' + (h.silent ? 'silent' : '') + '"><td>' + h.n + '</td><td class="mono">' + (h.host ? esc(h.host) : '<span class="muted">no answer (some routers never do)</span>') + '</td><td class="mono">' + esc(ms1(h.avgMs)) + '</td></tr>';
        }).join('');
        return '<div class="nt-title">Route to ' + esc(host) + '</div>' + (rows ? '<table class="nt-route"><thead><tr><th>Step</th><th>Router</th><th>Time</th></tr></thead><tbody>' + rows + '</tbody></table>' : '') +
            '<div class="nt-verdict ' + v.tone + '">' + esc(v.text) + '</div>' + rawFold(text);
    }
    document.addEventListener('click', function (e) {
        var btn = e.target.closest && e.target.closest('.net-tools button[data-tool]');
        if (!btn) return;
        var box = btn.closest('.net-tools');
        var out = box.querySelector('.net-tools-out');
        var host = box.dataset.host, tool = btn.dataset.tool;
        out.hidden = false;
        out.innerHTML = '<div class="nt-wait" role="status"><span class="spin" aria-hidden="true"></span> ' + (tool === 'trace' ? 'Tracing the route to ' + esc(host) + '… this can take up to 30 seconds.' : 'Pinging ' + esc(host) + '… sending 4 packets, about 5 seconds.') + '</div>';
        box.querySelectorAll('button').forEach(function (b) { b.disabled = true; });
        fetch('/api/tools/' + tool, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ host: host }) })
            .then(function (r) { return r.json(); })
            .then(function (j) {
                if (!j.output) { out.innerHTML = '<div class="nt-verdict bad">' + esc(j.error || 'No output.') + '</div>'; return; }
                return new Promise(function (resolve) {
                    loadNetModel(function (M) {
                        out.innerHTML = M ? (tool === 'trace' ? traceHtml(M, host, j.output) : pingHtml(M, host, j.output)) : '<pre>' + esc(j.output) + '</pre>';
                        resolve();
                    });
                });
            })
            .catch(function () { out.innerHTML = '<div class="nt-verdict bad">Could not run the command.</div>'; })
            .then(function () { box.querySelectorAll('button').forEach(function (b) { b.disabled = false; }); });
    });

    // "Are you sure?" as a small dialog in the middle of the page. Resolves true or false.
    // o: { title, text (a sentence under the title), yes (button label), no, danger (a removal), returnTo (element) }.
    // Escape, the backdrop and the No button all mean no. Focus starts on No and returns to the button that asked.
    window.TowerDesk.confirm = function (o) {
        o = o || {};
        return new Promise(function (resolve) {
            if (document.getElementById('td-confirm')) { resolve(false); return; } // one question at a time
            var back = o.returnTo || document.activeElement;
            var el = document.createElement('div');
            el.className = 'modal-overlay td-confirm';
            el.id = 'td-confirm';
            el.style.display = 'flex';
            el.innerHTML = '<div class="modal td-confirm-box" role="alertdialog" aria-modal="true" aria-labelledby="td-confirm-title"' + (o.text ? ' aria-describedby="td-confirm-text"' : '') + '>' +
                '<div class="td-confirm-icon' + (o.danger ? ' danger' : '') + '" aria-hidden="true">' + (o.danger ? '!' : '?') + '</div>' +
                '<div class="td-confirm-main"><h3 id="td-confirm-title"></h3>' + (o.text ? '<p class="muted" id="td-confirm-text"></p>' : '') + '</div>' +
                '<div class="td-confirm-actions"><button type="button" class="btn-secondary" data-answer="no"></button>' +
                '<button type="button" class="' + (o.danger ? 'btn-danger' : 'btn-primary') + '" data-answer="yes"></button></div></div>';
            el.querySelector('#td-confirm-title').textContent = o.title || 'Are you sure?';
            if (o.text) el.querySelector('#td-confirm-text').textContent = o.text;
            var no = el.querySelector('[data-answer="no"]'), yes = el.querySelector('[data-answer="yes"]');
            yes.textContent = o.yes || 'Yes';
            no.textContent = o.no || (o.yes ? 'Cancel' : 'No');
            document.body.appendChild(el);
            var done = function (answer) {
                document.removeEventListener('keydown', onKey, true);
                el.remove();
                if (back && back.focus && document.contains(back)) back.focus();
                resolve(answer);
            };
            var onKey = function (e) {
                if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); done(false); }
                else if (e.key === 'Tab') { e.preventDefault(); (document.activeElement === no ? yes : no).focus(); } // only two things to reach
            };
            document.addEventListener('keydown', onKey, true);
            el.addEventListener('click', function (e) {
                var b = e.target.closest('button[data-answer]');
                if (b) done(b.dataset.answer === 'yes');
                else if (e.target === el) done(false);
            });
            no.focus();
        });
    };
    // The older name, used all over the app: inlineConfirm(button, question, { text, yes, danger }).
    window.TowerDesk.inlineConfirm = function (button, question, opts) {
        var o = { title: question, returnTo: button };
        Object.keys(opts || {}).forEach(function (k) { o[k] = opts[k]; });
        return window.TowerDesk.confirm(o);
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
    else init();
})();
