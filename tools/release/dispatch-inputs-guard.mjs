#!/usr/bin/env node
/* GitHub accepts at most 25 workflow_dispatch inputs. The 26th does not error at parse time - it answers
   422 to every dispatch, so the caller sees a refusal with no run behind it, and nothing in the tree says
   why. Measured 2026-12-28: desktop-release.yml carried 26 from 0c337a83 (android_follow, added on top of
   carries_android) and every desktop cut failed at dispatch from 08:56 onward. The last one that went
   through was 52261171530.

   So the count is checked where it is caused: a push that adds a 26th input fails here, in the run for that
   push, with the file and the input named - rather than at some later dispatch that reports nothing useful.

   The workflow_call side has no such limit, so only `workflow_dispatch:` blocks are counted.

   Usage:
     node tools/release/dispatch-inputs-guard.mjs .github/workflows
     node tools/release/dispatch-inputs-guard.mjs --self-test
*/
import { readdirSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';

/* AN ARGUMENT THIS SCRIPT DOES NOT KNOW IS REFUSED, NOT IGNORED. On 2026-12-29 a script that took
   --selftest quietly ran its live check for --self-test, the spelling used everywhere else in the tree: a
   misspelling produced a green that read like a passing selftest. Both spellings are accepted here, and any
   other argument that starts with -- stops the script by name. A positional argument is left alone. */
const MODE_ARGV = process.argv.slice(2);
const SELFTEST_FLAG = MODE_ARGV.some((a) => a === '--self-test' || a === '--selftest');
{
  const unknown = MODE_ARGV.find((a) => a.startsWith('--') && a !== '--self-test' && a !== '--selftest');
  if (unknown) {
    console.log(`REFUSED: this script does not take ${JSON.stringify(unknown)}. It accepts --self-test (or --selftest), and nothing else.`);
    process.exit(2);
  }
}

const LIMIT = 25;

/* Count the inputs of every `workflow_dispatch:` block in one workflow file.

   Text, not a YAML parser: the two lints that guard this tree already read workflows as text for the same
   reason (a strict loader is a dependency, and a loader that is not strict hides exactly the shapes that
   break). The indentation is what carries the meaning here - `on:` at 0, `workflow_dispatch:` at 2, `inputs:`
   at 4, each input at 6 - and a file that does not have that shape yields no count rather than a guess. */
export function dispatchInputs(text) {
  const out = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!/^  workflow_dispatch:\s*$/.test(lines[i])) continue;
    let inInputs = false;
    const names = [];
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];
      if (/^  [A-Za-z_]/.test(line)) break;               // the next 2-space key ends this trigger
      if (/^    inputs:\s*$/.test(line)) { inInputs = true; continue; }
      if (/^    [A-Za-z_]/.test(line)) { inInputs = false; continue; }   // e.g. `secrets:` or a sibling key
      if (inInputs) {
        const m = /^      ([A-Za-z0-9_-]+):\s*$/.exec(line);
        if (m) names.push(m[1]);
      }
    }
    out.push({ names });
  }
  return out;
}

function scan(dir) {
  const findings = [];
  const files = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)).sort();
  for (const f of files) {
    const text = readFileSync(join(dir, f), 'utf8');
    for (const block of dispatchInputs(text)) {
      if (block.names.length > LIMIT) findings.push({ file: join(dir, f), count: block.names.length, names: block.names });
    }
  }
  return { files: files.length, findings };
}

if (SELFTEST_FLAG) {
  const dir = mkdtempSync(join(tmpdir(), 'dispatch-inputs-'));
  const make = (n) => {
    const names = Array.from({ length: n }, (_, i) => `input_${i}`);
    return `name: fixture\non:\n  workflow_dispatch:\n    inputs:\n${names.map((x) => `      ${x}:\n        type: string\n`).join('')}  push:\n    branches: [main]\n`;
  };
  let bad = 0;
  const check = (what, got, want) => { if (got !== want) { console.error(`SELFTEST FAIL: ${what}: got ${got}, want ${want}`); bad++; } };
  writeFileSync(join(dir, 'ok25.yml'), make(25));
  writeFileSync(join(dir, 'bad26.yml'), make(26));
  writeFileSync(join(dir, 'no-dispatch.yml'), 'name: x\non:\n  push:\n    branches: [main]\n');
  check('a 25-input dispatch counts 25', dispatchInputs(make(25))[0].names.length, 25);
  check('a 26-input dispatch counts 26', dispatchInputs(make(26))[0].names.length, 26);
  check('a workflow with no dispatch counts nothing', dispatchInputs(readFileSync(join(dir, 'no-dispatch.yml'), 'utf8')).length, 0);
  const atLimit = scan(dir);
  check('25 passes and 26 is the only finding', atLimit.findings.length, 1);
  check('the finding names the file', /bad26\.yml$/.test(atLimit.findings[0].file), true);
  check('the finding carries the count', atLimit.findings[0].count, 26);
  if (bad) process.exit(1);
  console.log('selftest: 25 inputs pass, 26 fail, a workflow with no dispatch is not counted');
  process.exit(0);
}

const dir = process.argv[2] || '.github/workflows';
const { files, findings } = scan(dir);
if (findings.length) {
  for (const f of findings) {
    console.error(`FAIL: ${f.file} carries ${f.count} workflow_dispatch inputs; GitHub accepts ${LIMIT} and answers 422 to every dispatch past that, with no run behind the refusal. Fold two inputs into one value set (desktop-release.yml folded android_follow into carries_android on 2026-12-28) or drop the redundant one. The inputs: ${f.names.join(', ')}`);
  }
  process.exit(1);
}
console.log(`${files} workflow file(s) read; no workflow_dispatch carries more than ${LIMIT} inputs`);
