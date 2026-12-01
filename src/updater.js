// Self-updater for the portable build. The operator points TowerDesk at a GitHub repo (or any
// release manifest URL); "Check for updates" compares the published version to this one, and
// "Download & install" stages the new files. Because a running server can't overwrite its own
// locked files on Windows, the update is STAGED here and applied by the launcher on the next
// start (apply-update.cmd), which copies the staged files over the app while leaving data/ alone.
//
// Offline by default: nothing is fetched unless the operator clicks. No personal data is sent —
// only a generic User-Agent, as GitHub's API requires one.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { execFile } = require('child_process');
const { dataDir, writeJson } = require('./paths');
const storage = require('./storage');

const APP_DIR = path.join(__dirname, '..');
const CFG = path.join(dataDir(), 'update.json');
const UPDATES_DIR = path.join(dataDir(), 'updates');
const STAGED_DIR = path.join(UPDATES_DIR, 'staged');
const PENDING = path.join(UPDATES_DIR, 'pending.json');
const UA = 'TowerDesk-Updater';

function currentVersion() {
  try { return require(path.join(APP_DIR, 'package.json')).version || '0.0.0'; } catch (e) { return '0.0.0'; }
}

// ---- Semver-ish compare (numeric major.minor.patch; ignores any pre-release suffix). ----
function parseVer(v) {
  const m = /(\d+)\.(\d+)\.(\d+)/.exec(String(v || ''));
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
}
function isNewer(candidate, base) {
  const a = parseVer(candidate), b = parseVer(base);
  for (let i = 0; i < 3; i++) { if (a[i] > b[i]) return true; if (a[i] < b[i]) return false; }
  return false;
}

// ---- Config (data/update.json): where to look for updates. ----
function loadConfig() {
  try { return JSON.parse(fs.readFileSync(CFG, 'utf8')); } catch (e) { return {}; }
}
// The project's own repository: used when the operator has not set another source, so nobody
// has to type it. Still only contacted when "Check for updates" is pressed.
const DEFAULT_REPO = 'itsbadboy17/towerdesk';
// Public view: the access token is never returned, only whether one is saved.
function getConfig() {
  const c = loadConfig();
  const repo = c.repo || (c.manifestUrl ? '' : DEFAULT_REPO);
  return { repo, manifestUrl: c.manifestUrl || '', channel: c.channel || 'release', hasToken: !!c.token };
}
// A blank token keeps the saved one; clearToken removes it. Stored encrypted at rest.
function setConfig(input) {
  const cur = loadConfig();
  const token = String((input && input.token) || '').trim().slice(0, 400);
  const next = {
    repo: String((input && input.repo) || '').trim().slice(0, 140),
    manifestUrl: String((input && input.manifestUrl) || '').trim().slice(0, 400),
    channel: input && input.channel === 'prerelease' ? 'prerelease' : 'release'
  };
  if (token) next.token = storage.encrypt(token);
  else if (cur.token && !(input && input.clearToken)) next.token = cur.token;
  writeJson(CFG, next);
  return getConfig();
}

// ---- Pure: turn a GitHub release (or a plain manifest) into our update descriptor. ----
// Exposed for tests so the parsing is verified without any network.
function describeRelease(rel) {
  if (!rel || typeof rel !== 'object') return null;
  const tag = rel.tag_name || rel.version || rel.name || '';
  const version = parseVer(tag).join('.');
  // Prefer a .zip release asset; fall back to the source zipball.
  let downloadUrl = rel.downloadUrl || rel.zipUrl || '';
  // On a private repo the browser URL can't be fetched with a token; the asset's API URL can.
  let privateUrl = '';
  if (!downloadUrl && Array.isArray(rel.assets)) {
    const zip = rel.assets.find((a) => a && /\.zip$/i.test(a.name || '') && a.browser_download_url);
    if (zip) { downloadUrl = zip.browser_download_url; privateUrl = zip.url || ''; }
  }
  if (!downloadUrl) downloadUrl = rel.zipball_url || '';
  return {
    version: version,
    tag: tag,
    notes: String(rel.body || rel.notes || '').slice(0, 4000),
    htmlUrl: rel.html_url || rel.url || '',
    downloadUrl: downloadUrl,
    privateUrl: privateUrl || rel.zipball_url || '',
    prerelease: !!rel.prerelease
  };
}

// ---- Private-repo access token. Only ever sent to GitHub's API host over HTTPS, so a manifest
// URL or a caller-supplied download URL can never be used to leak it elsewhere. ----
function savedToken() {
  const c = loadConfig();
  if (!c.token) return '';
  try { return storage.decrypt(c.token) || ''; } catch (e) { return ''; }
}
function isGithubApi(url) {
  try { const u = new URL(url); return u.protocol === 'https:' && u.hostname === 'api.github.com'; } catch (e) { return false; }
}
// Pure (token passed in) so tests can verify where the token would and would not be sent.
function requestHeaders(url, token, accept) {
  const h = { 'User-Agent': UA };
  if (accept) h.Accept = accept;
  if (token && isGithubApi(url)) h.Authorization = 'Bearer ' + token;
  return h;
}
function httpError(status, hasToken) {
  if (status === 401) return 'GitHub rejected the access token (HTTP 401). Check it has not expired.';
  if (status === 404) return hasToken
    ? 'Not found (HTTP 404). Check the repo name, that it has a published release, and that the token can read it.'
    : 'Not found (HTTP 404). If the repo is private, add an access token; otherwise check the name and that a release is published.';
  return 'HTTP ' + status;
}

function httpJson(url) {
  const token = savedToken();
  return fetch(url, { headers: requestHeaders(url, token, 'application/vnd.github+json') })
    .then((r) => { if (!r.ok) throw new Error(httpError(r.status, !!token)); return r.json(); });
}

// ---- Check the configured source for a newer version. Throws on network/config problems. ----
async function check() {
  const cfg = getConfig();
  const current = currentVersion();
  let rel;
  if (cfg.manifestUrl) {
    rel = await httpJson(cfg.manifestUrl);
  } else if (cfg.repo) {
    if (!/^[\w.-]+\/[\w.-]+$/.test(cfg.repo)) throw new Error('Repo must look like "owner/name".');
    if (cfg.channel === 'prerelease') {
      const list = await httpJson('https://api.github.com/repos/' + cfg.repo + '/releases');
      rel = Array.isArray(list) ? list[0] : null;
    } else {
      rel = await httpJson('https://api.github.com/repos/' + cfg.repo + '/releases/latest');
    }
  } else {
    throw new Error('No update source set. Add your GitHub repo (owner/name) first.');
  }
  const d = describeRelease(rel);
  if (!d || !d.version) throw new Error('No published release found.');
  const out = {
    current: current,
    latest: d.version,
    tag: d.tag,
    available: isNewer(d.version, current),
    notes: d.notes,
    htmlUrl: d.htmlUrl,
    downloadUrl: (cfg.hasToken && d.privateUrl) ? d.privateUrl : d.downloadUrl
  };
  found = out.available ? out.downloadUrl : '';
  return out;
}
// The download address of the update the last check found. Install uses only this, never an address a
// request sends, so nobody can make TowerDesk install a file from somewhere else.
let found = '';
function foundUrl() { return found; }

// ---- Staging ----
function pending() {
  try { return JSON.parse(fs.readFileSync(PENDING, 'utf8')); } catch (e) { return null; }
}

function rmrf(p) { try { fs.rmSync(p, { recursive: true, force: true }); } catch (e) { /* ignore */ } }

// Validate an already-extracted update folder and stage it. `srcDir` must contain the new app
// (see the accepted layouts below). Returns the
// staged descriptor. No network — used directly by tests and by stage() after download/extract.
function stageFromDir(srcDir) {
  // Accepted layouts: the app at the root, in one nested folder (GitHub's zipball), or under
  // app\ as in the portable build (app\ or TowerDesk\app\). Only the app is staged from a
  // portable bundle; its node\ runtime and launchers are left alone.
  const dirs = fs.readdirSync(srcDir, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => path.join(srcDir, e.name));
  const candidates = [srcDir, path.join(srcDir, 'app')].concat(dirs, dirs.map((d) => path.join(d, 'app')));
  const root = candidates.find((d) => fs.existsSync(path.join(d, 'package.json')));
  if (!root) throw new Error('Update bundle has no package.json.');
  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  if (pkg.name !== 'towerdesk') throw new Error('Update bundle is not TowerDesk (' + pkg.name + ').');

  rmrf(STAGED_DIR);
  fs.mkdirSync(STAGED_DIR, { recursive: true });
  fs.cpSync(root, STAGED_DIR, { recursive: true });
  // Never let a bundle smuggle in its own data/ over the operator's.
  rmrf(path.join(STAGED_DIR, 'data'));

  const marker = { version: pkg.version || '0.0.0', stagedAt: new Date().toISOString(), applied: false };
  writeJson(PENDING, marker);
  return marker;
}

function extract(zipPath, destDir) {
  // Windows 10+ ships bsdtar as tar.exe, which extracts .zip and .tar.gz with no npm dependency.
  // Ask for it by full path: a different tar earlier on PATH (Git's GNU tar) cannot read .zip
  // and takes "C:" for a remote host.
  const sysTar = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'tar.exe');
  const tar = fs.existsSync(sysTar) ? sysTar : 'tar';
  return new Promise((resolve, reject) => {
    fs.mkdirSync(destDir, { recursive: true });
    execFile(tar, ['-xf', zipPath, '-C', destDir], (err) => (err ? reject(new Error('Could not unpack the update (' + err.message + ').')) : resolve()));
  });
}

// Download a bundle and stage it. Throws on any failure; leaves no half-written pending marker.
async function stage(downloadUrl) {
  if (!downloadUrl) throw new Error('No download URL for this update.');
  fs.mkdirSync(UPDATES_DIR, { recursive: true });
  const zipPath = path.join(UPDATES_DIR, 'download.zip');
  const extractDir = path.join(UPDATES_DIR, 'extract');
  rmrf(extractDir);
  // A release asset's API URL only returns the file when asked for octet-stream.
  const accept = /\/releases\/assets\/\d+$/.test(downloadUrl) ? 'application/octet-stream' : '';
  const token = savedToken();
  const res = await fetch(downloadUrl, { headers: requestHeaders(downloadUrl, token, accept) });
  if (!res.ok) throw new Error('Download failed: ' + httpError(res.status, !!token));
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(zipPath, buf);
  await extract(zipPath, extractDir);
  const marker = stageFromDir(extractDir);
  rmrf(extractDir); rmrf(zipPath);
  return marker;
}

function clearStaged() { rmrf(STAGED_DIR); rmrf(PENDING); }

function status() {
  const p = pending();
  return {
    current: currentVersion(),
    config: getConfig(),
    staged: p ? { version: p.version, stagedAt: p.stagedAt } : null,
    canSelfUpdate: process.platform === 'win32'
  };
}

module.exports = {
  currentVersion, isNewer, parseVer, describeRelease, requestHeaders,
  getConfig, setConfig, check, foundUrl, stage, stageFromDir, pending, clearStaged, status,
  APP_DIR, STAGED_DIR, UPDATES_DIR
};
