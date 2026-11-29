// Location of TowerDesk's private data (login hashes, encryption key, saved devices).
// TOWERDESK_DATA_DIR overrides it, e.g. for tests.
const fs = require('fs');
const path = require('path');

function dataDir() {
  return process.env.TOWERDESK_DATA_DIR || path.join(__dirname, '..', 'data');
}

// Save JSON safely: write a temporary file, then rename it over the old one. A power cut leaves the old file or
// the new one, never half of one. Private to this user (the data folder holds passwords and keys).
function writeJson(file, data, compact) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, compact ? JSON.stringify(data) : JSON.stringify(data, null, 2), { mode: 0o600 });
  fs.renameSync(tmp, file);
}

module.exports = { dataDir, writeJson };
