/* Every shell block in every workflow has to be a script bash can parse.
 *
 * On 2026-12-13 a deploy failed with "syntax error: unexpected end of file from `if' command on line 9" - the
 * block had lost its closing `fi` while an ordering guard was being removed. Nothing in CI looked at the shell
 * inside the workflows, so the first thing to notice was the deploy itself, on main, on a release chain. This
 * reads each `run: |` block, dedents it, substitutes the ${{ }} expressions (they are not shell), and asks
 * bash -n. Blocks that declare another shell are skipped and counted, so "checked nothing" cannot look clean.
 *
 * usage: node tools/release/workflow-shell-syntax.mjs [--dir .github/workflows] [--self-test]
 */
import { readdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const argv = process.argv.slice(2);
const dirArg = argv.indexOf('--dir');
const DIR = dirArg >= 0 ? argv[dirArg + 1] : '.github/workflows';
const SELF = argv.includes('--self-test');

/* One workflow's shell blocks: [{step, shell, text}]. Indentation is the structure here - a `run: |` block is
   every following line indented deeper than the `run:` key, and a step starts at the `- ` that opens it. */
export function blocks(file) {
  const lines = readFileSync(file, 'utf8').split('\n');
  const out = [];
  let step = '';
  let shell = 'bash';
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const stepStart = line.match(/^(\s*)- (name:|uses:|run:)/);
    if (stepStart) { step = ''; shell = 'bash'; }
    const nameM = line.match(/^\s*-\s*name:\s*(.+)$/) || line.match(/^\s*name:\s*(.+)$/);
    if (nameM) step = nameM[1].trim().replace(/^['"]|['"]$/g, '');
    const shellM = line.match(/^\s*shell:\s*(\S+)/);
    if (shellM) shell = shellM[1];
    const runM = line.match(/^(\s*)run:\s*\|\s*$/);
    if (!runM) continue;
    const base = runM[1].length;
    const body = [];
    let j = i + 1;
    for (; j < lines.length; j++) {
      const l = lines[j];
      if (l.trim() === '') { body.push(''); continue; }
      const indent = l.match(/^\s*/)[0].length;
      if (indent <= base) break;
      body.push(l.slice(base + 2));
    }
    /* The shell may be declared after the block, inside the same step. */
    let declared = shell;
    for (let k = j; k < Math.min(j + 8, lines.length); k++) {
      const sm = lines[k].match(/^\s*shell:\s*(\S+)/);
      if (sm) { declared = sm[1]; break; }
      if (/^\s*-\s*(name:|uses:)/.test(lines[k])) break;
    }
    out.push({ step, shell: declared, text: body.join('\n') });
    i = j - 1;
  }
  return out;
}

function checkText(text) {
  const substituted = text.replace(/\$\{\{[^}]*\}\}/g, 'X');
  const r = spawnSync('bash', ['-n'], { input: substituted, text: true, encoding: 'utf8' });
  return r.status === 0 ? null : (r.stderr || '').trim().split('\n').slice(0, 3).join(' | ');
}

function run(dir) {
  const files = readdirSync(dir).filter((f) => f.endsWith('.yml') || f.endsWith('.yaml')).sort();
  let checked = 0, skipped = 0;
  const bad = [];
  for (const f of files) {
    for (const b of blocks(join(dir, f))) {
      if (b.shell !== 'bash' && b.shell !== 'sh') { skipped++; continue; }
      checked++;
      const err = checkText(b.text);
      if (err) bad.push({ file: f, step: b.step, err });
    }
  }
  return { files: files.length, checked, skipped, bad };
}

if (SELF) {
  const tmp = mkdtempSync(join(tmpdir(), 'wfshell-'));
  writeFileSync(join(tmp, 'broken.yml'), [
    'jobs:',
    '  a:',
    '    steps:',
    '      - name: a block that lost its fi',
    '        run: |',
    '          set -e',
    '          if [ 1 = 1 ]; then',
    '            echo yes',
    '      - name: a block that is fine',
    '        run: |',
    '          set -e',
    '          if [ 1 = 1 ]; then echo yes; fi',
  ].join('\n'));
  const r = run(tmp);
  const caught = r.bad.length === 1 && /lost its fi/.test(r.bad[0].step);
  const goodPassed = !r.bad.some((b) => /fine/.test(b.step));
  console.log(JSON.stringify({ selfTest: caught && goodPassed, caught, goodPassed, checked: r.checked }));
  process.exit(caught && goodPassed ? 0 : 1);
}

if (process.argv[1] && process.argv[1].endsWith('workflow-shell-syntax.mjs')) {
const r = run(DIR);
console.log(`workflows: ${r.files}, shell blocks checked: ${r.checked}, skipped for another shell: ${r.skipped}`);
for (const b of r.bad) console.log(`FAIL: ${b.file} :: ${b.step || '(unnamed step)'} :: ${b.err}`);
if (r.checked === 0) { console.log('FAIL: no shell block was checked, so this measured nothing'); process.exit(3); }
process.exit(r.bad.length ? 1 : 0);
}
