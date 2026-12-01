// Routes for "Set up a Cisco switch" (page /cisco-setup). Mounted by server.js: require('./src/routes-ciscosetup')(app).
// Reading needs nothing switched on; apply and save need the admin's "allow writing" switch (checked in ciscosetup.js).
// Errors are short fixed sentences: they never carry a password or the SNMP community.
const path = require('path');
const cs = require('./ciscosetup');

module.exports = function (app) {
  const send = (res, fn, fallback) => {
    Promise.resolve().then(fn).then((r) => res.json(r)).catch((e) => {
      res.status(e.status && e.status < 500 ? e.status : 200).json({ ok: false, error: String((e && e.message) || fallback).slice(0, 240), errors: e && e.errors });
    });
  };
  const body = (req) => req.body || {};

  app.get('/cisco-setup', (req, res) => res.sendFile(path.join(__dirname, '..', 'public', 'cisco-setup.html')));
  app.get('/api/cisco-setup/ports', (req, res) => send(res, () => cs.ports(), 'Could not list the COM ports'));
  app.post('/api/cisco-setup/connect', (req, res) => send(res, () => cs.start(body(req)), 'Could not connect'));
  app.get('/api/cisco-setup/session/:id', (req, res) => send(res, () => cs.status(req.params.id), 'This setup has ended'));
  app.post('/api/cisco-setup/session/:id/login', (req, res) => send(res, () => cs.login(req.params.id, body(req)), 'Could not log in'));
  app.post('/api/cisco-setup/session/:id/read', (req, res) => send(res, () => cs.read(req.params.id), 'Could not read the switch'));
  app.post('/api/cisco-setup/session/:id/plan', (req, res) => send(res, () => cs.plan(req.params.id, body(req)), 'Could not build the preview'));
  app.post('/api/cisco-setup/session/:id/apply', (req, res) => send(res, () => cs.apply(req.params.id, body(req)), 'Not applied'));
  app.post('/api/cisco-setup/session/:id/save', (req, res) => send(res, () => cs.save(req.params.id), 'Not saved'));
  app.post('/api/cisco-setup/session/:id/close', (req, res) => send(res, () => cs.close(req.params.id), 'Closed'));
};
