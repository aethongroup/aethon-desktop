/* The script gate's exclusions are only trustworthy if a fixture shows they do not hide a real finding.
 *
 * Two trees, both Kannada, because Kannada is a script no English word can be written in:
 *   clean:   a legacy-English key, a language name written in its own script, and a declared fallback.
 *            Nothing here is a wrong-script value and the gate must say so - a gate that fails on a
 *            declaration is a gate someone switches off.
 *   dirty:   the same three, plus one plain English string with no declaration. The gate must find that one
 *            and only that one.
 * Run: node tests/prism-i18n-script-gate.mjs
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(new URL('..', import.meta.url).pathname);
const gate = path.join(root, 'tools/release/i18n-script-gate.mjs');
const legacy = JSON.parse(fs.readFileSync(path.join(root, 'tools/release/prism-i18n-legacy-english.json'), 'utf8'));
const legacyKey = (legacy.keys || [])[0];
if (!legacyKey) { console.error('FAIL: the legacy list is empty, so this fixture cannot test it'); process.exit(1); }

const mk = (name, extra) => {
  const app = fs.mkdtempSync(path.join(os.tmpdir(), 'script-gate-' + name + '-'));
  fs.mkdirSync(path.join(app, 'i18n'));
  fs.writeFileSync(path.join(app, 'i18n/index.json'), JSON.stringify({ languages: ['kn'] }));
  const pack = { [legacyKey]: legacyKey, 'Arabic': 'العربية', 'Beta': 'ಬೀಟಾ', ...extra };
  fs.writeFileSync(path.join(app, 'i18n/kn.json'), JSON.stringify(pack, null, 1));
  return app;
};
const run = (app) => {
  try { return { code: 0, out: execFileSync('node', [gate, app, '--gate'], { cwd: root, encoding: 'utf8' }) }; }
  catch (e) { return { code: e.status, out: String(e.stdout || '') + String(e.stderr || '') }; }
};

let pass = 0, fail = 0;
const ok = (n, c) => { if (c) { pass++; console.log('ok: ' + n); } else { fail++; console.log('FAIL: ' + n); } };

const clean = run(mk('clean', {}));
ok('a legacy English key and a language name in its own script are not findings', clean.code === 0);
ok('the clean tree reports zero wrong-script values', /wrong script: 0 value/.test(clean.out));

const dirty = run(mk('dirty', { 'Open your browser settings and come back here.': 'Open your browser settings and come back here.' }));
ok('one undeclared English string in a Kannada pack fails the gate', dirty.code === 1);
ok('and it is the one named', /kn \[Kannada\] "Open your browser settings/.test(dirty.out));
ok('the exclusions are still not reported alongside it', /wrong script: 1 value/.test(dirty.out));

console.log(`${fail ? 'FAIL' : 'PASS'}: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
