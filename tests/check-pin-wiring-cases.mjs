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
  // REDLINE's shape: the pin is not an input default and not an accepted-signer.txt - the workflow hands the audit a
  // value it reads from a file beside its own gate. Measured 2026-12-25 on run 51725955260: the guard recognised the
  // instrument in its count and still called the workflow unclassifiable, because its extraction knew only two places
  // a pin lives. Without this case the same regression passes silently, because the guard still refuses.
  {
    name: 'signer-file', file: 'redline-android-release.yml',
    steps: keystore + build
      + step('Audit the artefact before anything is published',
             'WANT_CERT="inputs.expected_cert"\n'
             + '[ -n "$WANT_CERT" ] || WANT_CERT="$(cat redline-android-gate/signer-sha256.txt)"\n'
             + 'bash tools/android/apk-release-audit.sh "$APK" "$WANT_CERT"')
      + publish,
    files: { 'redline-android-gate/signer-sha256.txt': `${P1}\n` },
    want: 'apk-release-audit.sh against redline-android-gate/signer-sha256.txt',
    pass: true,
  },
  // And the other direction: an instrument the guard has never heard of must not be reported as a workflow that does
  // the wrong thing. It is COULD-NOT-RUN with its own code, and it must not print FAIL.
  {
    name: 'unknown-instrument', file: 'eon-android-build.yml',
    steps: keystore + build + step('Check the key', 'keytool -list -keystore k.jks') + publish,
    want: 'COULD-NOT-RUN: eon-android-build signs with keytool',
    not: 'FAIL:',
    code: 3,
  },
];

let failed = 0;
for (const c of CASES) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `pinwiring-${c.name}-`));
  fs.mkdirSync(path.join(dir, '.github', 'workflows'), { recursive: true });
  fs.mkdirSync(path.join(dir, 'tools', 'release'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.github', 'workflows', c.file), workflow({ name: c.name, steps: c.steps }));
  fs.writeFileSync(path.join(dir, 'tools', 'release', 'signing-identity.md'), DOC);
  for (const [rel, body] of Object.entries(c.files || {})) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  }
  // The real script, not a copy: the symlink keeps $0 inside the throwaway tree so its own cd lands there.
  fs.symlinkSync(path.resolve(SCRIPT), path.join(dir, 'tools', 'release', 'check-pin-wiring.sh'));

  let out = '', code = 0;
  try {
    out = execFileSync('bash', [path.join(dir, 'tools', 'release', 'check-pin-wiring.sh')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (e) {
    code = e.status ?? 1;
    out = String(e.stdout || '') + String(e.stderr || '');
  }
  const wantCode = c.code ?? (c.pass ? 0 : 1);
  const said = out.includes(c.want);
  const absent = c.not ? !out.includes(c.not) : true;
  const okCase = code === wantCode && said && absent;
  if (!okCase) failed++;
  console.log(`${okCase ? 'PASS' : 'FAIL'} ${c.name}: exit ${code} (wanted ${wantCode}), ${c.not ? `"${c.not}" ${absent ? 'absent' : 'PRESENT'}` : `refusal ${said ? 'present' : 'MISSING'}`}`);
  if (!okCase) console.log(`  wanted: ${c.want}\n  got:\n${out.split('\n').map((l) => '    ' + l).join('\n')}`);
  fs.rmSync(dir, { recursive: true, force: true });
}

const refusals = CASES.filter((c) => !c.pass && (c.code ?? 1) === 1).length;
console.log(failed ? `\n${failed} case(s) failed`
  : `\nall ${CASES.length} cases behaved: ${refusals} refusals fired, ${CASES.filter((c) => c.code === 3).length} could-not-measure, ${CASES.filter((c) => c.pass).length} passes`);
process.exit(failed ? 1 : 0);
