// Routes for the "Is it down?" page. Mounted from server.js with: require('./src/routes-servicecheck')(app);
// The check uses the internet, so it runs only on POST /api/servicecheck/run (the owner's "Check now").
const path = require('path');
const servicecheck = require('./servicecheck');

module.exports = function (app) {
  app.get('/servicecheck', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'servicecheck.html')));
  app.get('/api/servicecheck', (req, res) => res.json(Object.assign({ history: servicecheck.history().slice(0, 50), running: servicecheck.isRunning() }, servicecheck.getSettings())));
  app.post('/api/servicecheck/settings', (req, res) => { const r = servicecheck.setSettings(req.body || {}); res.status(r.ok ? 200 : 400).json(r); });
  app.post('/api/servicecheck/run', async (req, res) => {
    try { res.json({ ok: true, run: await servicecheck.run() }); }
    catch (e) { res.status(e.status || 500).json({ ok: false, error: String(e.message || 'The check failed').slice(0, 200) }); }
  });
};
