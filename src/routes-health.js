// Routes for the power supply / temperature limits (Settings page). Admin only: '/api/health' is in
// ADMIN_PREFIX in src/auth.js. Mounted in server.js with: require('./src/routes-health')(app);
const health = require('./health');

module.exports = function (app) {
  app.get('/api/health/settings', (req, res) => {
    res.json({ settings: health.settings(), defaults: health.DEFAULTS, hysteresis: health.HYST, confirm: health.CONFIRM });
  });
  app.post('/api/health/settings', (req, res) => {
    const b = req.body || {};
    const r = b.reset ? health.setSettings(health.DEFAULTS) : health.setSettings({ tempWarn: b.tempWarn, tempCrit: b.tempCrit, psuAlerts: b.psuAlerts });
    if (r.error) return res.status(400).json(r);
    res.json(r);
  });
};
