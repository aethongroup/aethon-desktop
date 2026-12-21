'use strict';
/* The migration's own planted cases, so "nobody loses their state when the app changes its name" is a fact
 * with a unit behind it rather than a sentence in a comment. Run: node test-userdata-migration.js
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { migrate } = require('./migrate-userdata');

let fails = 0, cases = 0;
const ok = (cond, what, detail) => {
  cases++;
  if (cond) { console.log('PASS: ' + what); return; }
  fails++;
  console.log('FAIL: ' + what + (detail ? ' - ' + detail : ''));
};
const fresh = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sx-migrate-'));
const write = (dir, name, body) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, name), body); };
const read = (dir, name) => { try { return fs.readFileSync(path.join(dir, name), 'utf8'); } catch (e) { return null; } };

// 1. nothing to migrate
{
  const appData = fresh();
  const r = migrate({ appData });
  ok(r.status === 'nothing-to-migrate', 'a machine that never ran the old name is left alone', r.status);
  ok(!fs.existsSync(path.join(appData, 'Sentrix')), 'and no directory is created for it');
}
// 2. the real case: state written under IDENT is carried forward
{
  const appData = fresh();
  const old = path.join(appData, 'IDENT');
  write(path.join(old, 'data'), 'workflows.json', '{"workflows":[{"id":"w1"}]}');
  write(old, 'settings.json', '{"theme":"dark"}');
  const r = migrate({ appData });
  ok(r.status === 'migrated', 'an IDENT directory is migrated', r.status);
  ok(read(path.join(appData, 'Sentrix', 'settings.json'), '') === '{"theme":"dark"}', 'the settings survive the move');
  ok(read(path.join(appData, 'Sentrix', 'data', 'workflows.json'), '') === '{"workflows":[{"id":"w1"}]}', 'the data directory survives the move');
  ok(read(path.join(appData, 'Sentrix'), 'migrated-from-ident.json') !== null, 'a marker records where it came from');
  ok(fs.existsSync(path.join(old, 'settings.json')), 'the old directory is left where it was, so nothing is lost if this is wrong');
  ok(fs.readdirSync(appData).every((n) => !n.includes('.migrating-')), 'no half-copied temporary directory is left behind');
}
// 3. running twice does not overwrite live state
{
  const appData = fresh();
  write(path.join(appData, 'IDENT'), 'settings.json', 'old');
  migrate({ appData });
  write(path.join(appData, 'Sentrix'), 'settings.json', 'newer');
  const r = migrate({ appData });
  ok(r.status === 'new-name-already-present', 'a second run does not migrate again', r.status);
  ok(read(path.join(appData, 'Sentrix', 'settings.json'), '') === 'newer', 'and never overwrites state the app has written since');
}
// 4. same name is a no-op
{
  const appData = fresh();
  write(path.join(appData, 'Sentrix'), 'settings.json', 'x');
  const r = migrate({ appData, from: 'Sentrix', to: 'Sentrix' });
  ok(r.status === 'same-name', 'a build that is not renamed does nothing at all', r.status);
}
console.log(fails ? 'SELF-TEST FAIL: ' + fails + ' of ' + cases + ' case(s)' : 'selftest passed: ' + cases + ' cases, none of them needing the app or the network');
process.exit(fails ? 1 : 0);
