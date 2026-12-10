'use strict';
const os = require('os');
const fs = require('fs');
const path = require('path');

function dataDir() {
  if (process.platform === 'win32') {
    const base = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    return path.join(base, 'Datum', 'Lucid');
  }
  if (process.platform === 'darwin') {
    return path.join(os.homedir(), 'Library', 'Application Support', 'Datum', 'Lucid');
  }
  const base = process.env.XDG_CONFIG_HOME || path.join(os.homedir(), '.config');
  return path.join(base, 'datum', 'lucid');
}

function ensure(dir) {
  try { fs.mkdirSync(dir, { recursive: true }); } catch (_) {}
  return dir;
}

// A diagnostic line, only when LUCID_ISLAND_DEBUG is set. The path is the file
// named in LUCID_ISLAND_DIAG when the verifier supplies one, otherwise
// pipe-diag.log beside the state file. Nothing is written when debug is off.
function diagFile() {
  if (process.env.LUCID_ISLAND_DIAG) return process.env.LUCID_ISLAND_DIAG;
  return path.join(ensure(dataDir()), 'pipe-diag.log');
}

function appendDiag(line) {
  if (!process.env.LUCID_ISLAND_DEBUG) return;
  try {
    fs.appendFileSync(diagFile(), `${new Date().toISOString()} ${line}\n`);
  } catch (_) {}
}

module.exports = {
  dataDir: () => ensure(dataDir()),
  diagFile,
  appendDiag,
  settingsFile: () => path.join(ensure(dataDir()), 'island-settings.json'),
  stateFile: () => path.join(ensure(dataDir()), 'island-state.json'),
  writeState(snapshot) {
    const file = path.join(ensure(dataDir()), 'island-state.json');
    const tmp = file + '.tmp';
    try {
      fs.writeFileSync(tmp, JSON.stringify(snapshot, null, 2));
      fs.renameSync(tmp, file);
    } catch (_) {}
  },
};
