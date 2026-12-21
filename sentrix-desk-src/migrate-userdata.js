'use strict';
/* A product that installs under another product's name is a migration, not a rename.
 *
 * Sentrix's desktop app was built from this tree with productName "IDENT" (appId group.aethon.sentrix, the
 * only field that was ever Sentrix). Every install of it wrote its state under the IDENT name: on Windows
 * %APPDATA%\IDENT, on macOS ~/Library/Application Support/IDENT, on Linux ~/.config/IDENT. Changing the
 * product's name without moving that directory means every existing install comes up empty - settings,
 * folders, models, keys, usage - which a person reads as "the update deleted my data".
 *
 * So the move happens once, before the app reads anything, and it copies rather than renames: the old
 * directory is left exactly where it was, so a migration that goes wrong loses nothing and can be re-run.
 * The copy lands in a temporary sibling and is renamed into place, so a half-copied directory is never
 * mistaken for a migrated one. A marker records where the data came from and when.
 *
 * Not migrated here, and said plainly because a silent half-migration is worse than a known gap: the
 * install folder. NSIS installs per-user under Programs\<productName>, so a renamed build lands in a new
 * folder and the old one stays until it is uninstalled. That is a visible, reversible cost, not data loss.
 */
const fs = require('fs');
const path = require('path');

function migrate({ appData, from = 'IDENT', to = 'Sentrix', log = () => {} }) {
  if (!appData) throw new Error('migrate-userdata: appData path is required');
  const was = path.join(appData, from);
  const now = path.join(appData, to);
  if (from === to) return { status: 'same-name', from: was, to: now };
  if (!fs.existsSync(was)) {
    log('no ' + was + ', so there is nothing to migrate');
    return { status: 'nothing-to-migrate', from: was, to: now };
  }
  if (fs.existsSync(now)) {
    // Both present: the new directory is the truth, because the app has already run under its new name.
    // Touching it here would overwrite live state with an older copy.
    log(now + ' already exists, so the old directory is left untouched');
    return { status: 'new-name-already-present', from: was, to: now };
  }
  const tmp = now + '.migrating-' + process.pid;
  fs.rmSync(tmp, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(now), { recursive: true });
  fs.cpSync(was, tmp, { recursive: true });
  fs.writeFileSync(path.join(tmp, 'migrated-from-ident.json'), JSON.stringify({
    from: was, to: now, at: new Date().toISOString(),
    why: 'the product was called IDENT when this state was written; the app is Sentrix now'
  }, null, 2) + '\n');
  fs.renameSync(tmp, now);
  log('moved ' + was + ' to ' + now + ' (the old directory is still there)');
  return { status: 'migrated', from: was, to: now };
}

module.exports = { migrate };

if (require.main === module) {
  // A person can run this against their own machine to see what it would do; it never deletes anything.
  const { appData } = { appData: process.argv[2] || (process.platform === 'win32' ? process.env.APPDATA : process.platform === 'darwin' ? path.join(process.env.HOME, 'Library', 'Application Support') : path.join(process.env.HOME, '.config')) };
  console.log(JSON.stringify(migrate({ appData, log: (m) => console.error(m) }), null, 2));
}
