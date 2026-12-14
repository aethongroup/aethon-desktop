// One case per refusal in tools/release/check-pin-wiring.sh, each making that refusal fire.
//
// The script guards the numbers on the site: it refuses a workflow that restores a signing keystore and
// then publishes without checking what it signed against the recorded certificate. Its five refusals had
// no case, so nobody had seen any of them fire - and one of them could not: the "check sits after a
// publish step" refusal compared the first publish step AFTER the check against the check's own line,
// which is always greater, so the branch was unreachable. Writing this file found it.
//
// Each case builds a throwaway tree - .github/workflows/<name>.yml, tools/release/signing-identity.md,
// and a symlink to the REAL script - and runs the real entry point. Nothing here re-implements the
// script's logic; a copy of the logic would pass while the script stayed broken.
//
// Run: node tests/check-pin-wiring-cases.mjs        exit 0 when every refusal fired and every pass passed.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// PIN_WIRING_SCRIPT points the same cases at an older copy of the script, which is how the unreachable
// refusal was seen before the fix: with the previous file the after-publish case cannot fail the script.
const SCRIPT = process.env.PIN_WIRING_SCRIPT || 'tools/release/check-pin-wiring.sh';
const P1 = 'fa3ea50ea74847ac9a012dfff90d55360c59c11c54535726c7fe74ffa3944e76'; // the recorded one
const P2 = '1111111111111111111111111111111111111111111111111111111111111111'; // not the recorded one

const DOC = `# Signing identities across the products

| Product | Route | Version code | Subject | SHA-256 |
| --- | --- | --- | --- | --- |
| PRISM | https://datum-dl.pages.dev/dl/prism/android | 6463190 | CN=Sentrix, O=Aethon Group, C=EG | ${P1} |
`;

const step = (name, run = 'true') => `      - name: ${name}\n        run: ${run}\n`;

function workflow({ name, steps }) {
  return `name: ${name}\n\non:\n  workflow_dispatch:\n\njobs:\n  build:\n    runs-on: ubuntu-latest\n    steps:\n${steps}`;
}

const keystore = step('Restore the keystore', 'echo "$KEYSTORE_BASE64" | base64 -d > k.jks');
const build = step('Build the wrapper', './gradlew assembleRelease');
const publish = step('Upload the APK to the release', 'gh release upload v1 app.apk');
const check = (pin) =>
  step('Verify the APK is signed by the recorded key',
       `bash tools/release/check-signer.sh --apk app.apk --expect "inputs.expect_sha || '${pin}'"`);

const CASES = [
  {
    name: 'two-checks', file: 'prism-android-publish.yml',
    steps: keystore + build + check(P1) + check(P1) + publish,
    want: 'has 2 check-signer blocks, expected at most 1',
  },
  {
    name: 'no-pin', file: 'prism-android-publish.yml',
    steps: keystore + build + publish,
    want: 'restores a keystore and never compares what it signs to a recorded certificate',
  },
  {
    name: 'wrong-pin', file: 'prism-android-publish.yml',
    steps: keystore + build + check(P2) + publish,
    want: `pins ${P2} but tools/release/signing-identity.md records ${P1} for prism`,
  },
  {
    name: 'no-build', file: 'prism-android-publish.yml',
    steps: keystore + check(P1),
    want: 'the check has no build step above it, so there is nothing for it to read',
  },
  {
    name: 'after-publish', file: 'prism-android-publish.yml',
    steps: keystore + build + publish + check(P1),
    want: 'the check sits after a publish step, so it would publish before it checked',
  },
  {
    name: 'good', file: 'prism-android-publish.yml',
    steps: keystore + build + check(P1) + publish,
    want: 'ok: prism-android-publish',
    pass: true,
  },
  {
    name: 'allowed', file: 'keystore-check.yml',
    steps: keystore + build + publish,
    want: 'skip: keystore-check (allowed: it answers a different question)',
    pass: true,
  },
];

let failed = 0;
for (const c of CASES) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `pinwiring-${c.name}-`));
  fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'tools', 'release'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.github', 'workflows', c.file), workflow({ name: c.name, steps: c.steps }));
  fs.writeFileSync(path.join(dir, 'tools', 'release', 'signing-identity.md'), DOC);
  // The real script, not a copy: the symlink keeps $0 inside the throwaway tree so its own cd lands there.
  fs.symlinkSync(path.resolve(SCRIPT), path.join(dir, 'tools', 'release', 'check-pin-wiring.sh'));

  let out = '', code = 0;
  try {
    out = execFileSync('bash', [path.join(dir, 'tools', 'release', 'check-pin-wiring.sh')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    code = e.status ?? 1;
    out = String(e.stdout || '') + String(e.stderr || '');
  }
  const wantCode = c.pass ? 0 : 1;
  const said = out.includes(c.want);
  const okCase = code === wantCode && said;
  if (!okCase) failed++;
  console.log(`${okCase ? 'PASS' : 'FAIL'} ${c.name}: exit ${code} (wanted ${wantCode}), refusal ${said ? 'present' : 'MISSING'}`);
  if (!okCase) console.log(`  wanted: ${c.want}\n  got:\n${out.split('\n').map((l) => '    ' + l).join('\n')}`);
  fs.rmSync(dir, { recursive: true, force: true });
}

console.log(failed ? `\n${failed} case(s) failed` : `\nall ${CASES.length} cases behaved: five refusals fired, the pass passed, the allowed workflow was skipped`);
process.exit(failed ? 1 : 0);
