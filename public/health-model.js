/* TowerDesk: what a device's power supplies and temperature mean for the pages (Monitoring card,
   "Needs attention", Overview status board). Pure functions over `device.health` from the monitor
   snapshot (src/health.js describe()). A device without health data gives nothing.
   Fixed words sit in their own <span> and numbers in <bdi dir="ltr"> so the Arabic pages read well. */
(function (root, factory) {
    var api = factory();
    if (typeof module === 'object' && module.exports) module.exports = api;
    else { root.TowerDesk = root.TowerDesk || {}; root.TowerDesk.healthModel = api; }
}(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    function esc(v) {
        return String(v === undefined || v === null ? '' : v).replace(/[&<>"']/g, function (c) {
            return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
        });
    }
    function ltr(v) { return '<bdi dir="ltr">' + esc(v) + '</bdi>'; }
    function word(t) { return '<span>' + esc(t) + '</span>'; }

    // The main concerns: [{ sev: 'warning'|'critical', kind: 'psu'|'temperature', text, html }].
    // Only confirmed levels (two readings in a row) count, so a single odd reading raises nothing.
    function concerns(h) {
        var out = [];
        if (!h) return out;
        if ((h.psuLevel === 'warning' || h.psuLevel === 'critical') && h.psuTotal) {
            if (h.psuUp === 0) {
                out.push({ sev: 'critical', kind: 'psu', text: 'No power supply is up (0 of ' + h.psuTotal + ')',
                    html: word('No power supply is up') + ' ' + ltr('0/' + h.psuTotal) });
            } else {
                var names = (h.psuDown || []).join(', ') || 'A power supply';
                out.push({ sev: h.psuLevel, kind: 'psu', text: names + ' down',
                    html: ltr(names) + ' ' + word('is down') });
            }
        }
        if ((h.tempLevel === 'warning' || h.tempLevel === 'critical') && h.temp != null && h.limits) {
            var lim = h.tempLevel === 'critical' ? h.limits.tempCrit : h.limits.tempWarn;
            out.push({ sev: h.tempLevel, kind: 'temperature', text: h.temp + ' °C, over ' + lim + ' °C limit',
                html: ltr(h.temp + ' °C') + word(', over the limit of') + ' ' + ltr(lim + ' °C') });
        }
        return out.sort(function (a, b) { return (a.sev === 'critical' ? 0 : 1) - (b.sev === 'critical' ? 0 : 1); });
    }

    // Colour class for a level: '' when fine.
    function tone(level) { return level === 'critical' ? 'bad' : level === 'warning' ? 'warn' : ''; }

    // Readings for the device card: [{ key, label, text, html, tone, title }]. Empty when nothing is reported.
    function tiles(h) {
        var out = [];
        if (!h) return out;
        if (h.psuTotal) {
            var down = h.psuTotal - h.psuUp;
            out.push({ key: 'power', label: 'Power', text: h.psuUp + ' of ' + h.psuTotal + ' up',
                html: ltr(h.psuUp) + ' ' + word('of') + ' ' + ltr(h.psuTotal) + ' ' + word('up'),
                tone: down ? (h.psuUp === 0 ? 'bad' : 'warn') : 'ok',
                title: down ? (h.psuDown || []).join(', ') + ' down' : 'All power supplies up' });
        }
        if (h.temp != null) {
            var t = h.tempTone || h.tempLevel;
            out.push({ key: 'temperature', label: 'Temperature', text: h.temp + ' °C', html: ltr(h.temp + ' °C'),
                tone: tone(t),
                title: (h.temps || []).map(function (x) { return x.name + ' ' + x.c + ' °C'; }).join(' · ') +
                    (h.limits ? ' (warning at ' + h.limits.tempWarn + ' °C, critical at ' + h.limits.tempCrit + ' °C)' : '') });
        }
        return out;
    }

    // Every fixed word above, for TowerDesk.addArabic (the pages call it; i18n.js is not edited).
    var AR = {
        'Power': 'الطاقة',
        'Temperature': 'الحرارة',
        'up': 'تعمل',
        'is down': 'متوقف',
        'No power supply is up': 'لا يعمل أي مزوّد طاقة',
        ', over the limit of': '، فوق الحد',
        'All power supplies up': 'كل مزوّدات الطاقة تعمل'
    };

    return { concerns: concerns, tiles: tiles, tone: tone, AR: AR };
}));
