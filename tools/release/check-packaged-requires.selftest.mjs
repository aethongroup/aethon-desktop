// The check's own verdicts, on the layout that shipped and on the layout that fixes it.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url));
const check = path.join(here, 'check-packaged-requires.mjs');
const t = fs.mkdtempSync(path.join(os.tmpdir(), 'cpr-'));
let bad = 0;
function layout(name, files) { const d = path.join(t, name); fs.mkdirSync(d, { recursive: true }); for (const [f, c] of Object.entries(files)) fs.writeFileSync(path.join(d, f), c); return d; }
const run = (d) => spawnSync('node', [check, d], { encoding: 'utf8' });
// 5.87.3 as shipped: main.js -> updater.cjs -> updatelog.cjs, and updatelog.cjs is not in the package.
const shipped = layout('shipped', { 'main.js': "require('./auth-main').setup(); const u = require('./updater.cjs');", 'auth-main.js': 'exports.setup=()=>{}', 'updater.cjs': "const { createUpdateLog } = require('./updatelog.cjs');" });
let r = run(shipped);
if (r.status === 1 && /MISSING: updater\.cjs requires \.\/updatelog\.cjs/.test(r.stdout)) console.log('self-test ok: the 5.87.3 layout is refused, naming updater.cjs and ./updatelog.cjs');
else { bad++; console.log('self-test FAIL: the shipped layout was not refused for updatelog.cjs (exit ' + r.status + '): ' + r.stdout); }
// The same layout with the file present passes, and says it followed requires.
const fixed = layout('fixed', { 'main.js': "require('./auth-main').setup(); const u = require('./updater.cjs');", 'auth-main.js': 'exports.setup=()=>{}', 'updater.cjs': "const { createUpdateLog } = require('./updatelog.cjs');", 'updatelog.cjs': 'exports.createUpdateLog=()=>{}' });
r = run(fixed);
if (r.status === 0 && /PASS: walked 4 file\(s\).*3 relative require/.test(r.stdout)) console.log('self-test ok: the layout with updatelog.cjs passes and reports what it walked');
else { bad++; console.log('self-test FAIL: the fixed layout (exit ' + r.status + '): ' + r.stdout); }
// A package whose main.js requires nothing relative has checked nothing: refused.
r = run(layout('empty', { 'main.js': 'console.log(1)' }));
if (r.status === 1 && /nothing was checked/.test(r.stdout)) console.log('self-test ok: a walk that followed no require is refused');
else { bad++; console.log('self-test FAIL: an empty walk passed (exit ' + r.status + '): ' + r.stdout); }
// The miss one level deeper than the old check could see is the case above; a miss at main.js level too.
r = run(layout('toplevel', { 'main.js': "require('./gone.js')" }));
if (r.status === 1 && /MISSING: main\.js requires \.\/gone\.js/.test(r.stdout)) console.log('self-test ok: a missing file main.js asks for directly is refused');
else { bad++; console.log('self-test FAIL: top-level miss (exit ' + r.status + '): ' + r.stdout); }
// A require that only appears in a comment is not a require: not reported missing...
r = run(layout('comment', { 'main.js': "/* Usage: const x = require('../../tools/gone.cjs'); */\n// require('./also-gone.js')\nconst u = require('./u.cjs');", 'u.cjs': 'exports.u=1' }));
if (r.status === 0 && /PASS/.test(r.stdout)) console.log('self-test ok: a require inside a comment is not read as a require');
else { bad++; console.log('self-test FAIL: a commented require was reported (exit ' + r.status + '): ' + r.stdout); }
// ...and a real require on a code line after a comment still is.
r = run(layout('aftercomment', { 'main.js': "/* header */\n// note\nconst u = require('./gone.cjs');" }));
if (r.status === 1 && /MISSING: main\.js requires \.\/gone\.cjs/.test(r.stdout)) console.log('self-test ok: a real require after comments is still checked');
else { bad++; console.log('self-test FAIL: comment stripping hid a real require (exit ' + r.status + '): ' + r.stdout); }
// A require inside try { } on its own line cannot stop the app (PRISM's drive-chain self-test): not required.
r = run(layout('guarded', { 'main.js': "const u = require('./u.cjs');\nif (X) { setTimeout(() => { try { require('./tools/not-shipped')(1); } catch (e) {} }, 1) }", 'u.cjs': 'exports.u=1' }));
if (r.status === 0 && /PASS/.test(r.stdout)) console.log('self-test ok: a try-guarded require of a file that is not shipped is not a requirement');
else { bad++; console.log('self-test FAIL: a guarded require was reported (exit ' + r.status + '): ' + r.stdout); }
// ...but the same file required unguarded on the next line is.
r = run(layout('unguarded', { 'main.js': "try { require('./a.cjs') } catch (e) {}\nconst x = require('./tools/not-shipped');", 'a.cjs': '1' }));
if (r.status === 1 && /MISSING: main\.js requires \.\/tools\/not-shipped/.test(r.stdout)) console.log('self-test ok: guarding one line does not hide an unguarded require on the next');
else { bad++; console.log('self-test FAIL: guard hid an unguarded require (exit ' + r.status + '): ' + r.stdout); }
fs.rmSync(t, { recursive: true, force: true });
console.log(bad ? `FAIL self-test: ${bad} case(s)` : 'PASS self-test'); process.exit(bad ? 1 : 0);
