#!/usr/bin/env node
/* Build a release body from the changelog entry for the version being cut.
 *
 * Until 2026-12-22 the desktop release carried its notes as a literal typed into the workflow, and
 * CHANGELOG.md carried a second copy in a different form. 2.2.81 went out on Android with its notes
 * only in the GitHub release body, so the changelog gate - which reads CHANGELOG.md - saw a release
 * with no notes and a version with no entry, while the release page showed both. Two sources for one
 * fact is how a version gets spent on nothing.
 *
 * So the body is generated: the entry for the version, then the release-mechanics footer that is not
 * notes (what was built, what is unsigned, what is not tested). The workflow refuses to publish when
 * the entry is missing, because an empty body on a release page reads as "nothing changed".
 *
 *   node tools/release/release-body.mjs --version 2.2.81 [--out body.md]
 *   node tools/release/release-body.mjs --self-test
 *
 * Exit: 0 written, 1 the changelog has no entry for that version, 3 the changelog could not be read.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const args = process.argv.slice(2);
const val = (name, dflt) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : dflt; };

if (args.includes('--self-test')) {
  const tmp = fs.mkdtempSync('/tmp/release-body-');
  const cl = path.join(tmp, 'CHANGELOG.md');
  fs.writeFileSync(cl, '# Changelog\n\n## 9.9.9 - 2026-01-01\n- A line. // سطر.\n- Another. // تاني.\n## 9.9.8 - 2026-01-01\n- Old. // قديم.\n');
  const entry = extract(fs.readFileSync(cl, 'utf8'), '9.9.9');
  const okEntry = entry.includes('A line.') && entry.includes('سطر.') && !entry.includes('Old.');
  const refuses = extract(fs.readFileSync(cl, 'utf8'), '9.9.7') === null;
  console.log('self-test: entry carries both languages %s; a version with no entry refuses %s', okEntry, refuses);
  if (!okEntry || !refuses) { console.log('FAIL: the generator cannot do the one thing it is for'); process.exit(1); }
  console.log('PASS');
  process.exit(0);
}

function extract(text, version) {
  const lines = text.split('\n');
  const head = new RegExp('^##\\s+' + version.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(\\s|$)');
  const start = lines.findIndex(l => head.test(l));
  if (start < 0) return null;
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) break;
    out.push(lines[i]);
  }
  return out.join('\n').trim();
}

const version = val('--version');
if (!version) { console.error('usage: release-body.mjs --version <v> [--out file]'); process.exit(2); }
const changelog = path.join(root, val('--changelog', 'sentrix-desk-src/CHANGELOG.md'));
let text;
try { text = fs.readFileSync(changelog, 'utf8'); }
catch { console.error('COULD-NOT-RUN: %s could not be read, so the body was not built', changelog); process.exit(3); }

const entry = extract(text, version);
if (entry === null) {
  console.error('REFUSED: CHANGELOG.md has no entry for %s. Add one before releasing; a release page with no notes reads as "nothing changed".', version);
  process.exit(1);
}

/* Each changelog line is "English // Arabic". The release page shows them as a pair rather than one
   long line, so the Arabic is not pushed off the edge of a phone. */
const bullets = entry.split('\n').map(l => l.replace(/^-\s*/, '').trim()).filter(Boolean);
const notes = bullets.map(b => {
  const k = b.indexOf(' // ');
  return k < 0 ? '- ' + b : '- ' + b.slice(0, k).trim() + '\n  ' + b.slice(k + 4).trim();
}).join('\n');

const footerPath = path.join(root, val('--footer', 'tools/release/ident-desktop-release-footer.md'));
let footer = '';
try { footer = fs.readFileSync(footerPath, 'utf8').trim().replace(/\{\{version\}\}/g, version); } catch { footer = ''; }

const body = '## What is new in ' + version + '\n' + notes + (footer ? '\n\n---\n\n' + footer : '') + '\n';
const out = val('--out');
if (out) { fs.writeFileSync(out, body); console.log('wrote %s: %d bytes, from the changelog entry for %s', out, Buffer.byteLength(body), version); }
else process.stdout.write(body);
