#!/usr/bin/env node
// Fixtures for asset-spellings.mjs. Each case writes an asset list, runs the real script, and checks the exit code
// and the sentence - because the defect this replaces was a step that ran, exited 3, and took a build leg down with
// no verdict at all.
//
// The two lists named REAL are copied from published releases (aethon-desktop alhayat-room-desktop-v1.5.318 and
// nur-desktop-v0.1.1), so the passing cases are the names a correct cut actually carries, not names invented here.
//
// THE RULE THESE CASES NOW TEST, changed 2027-01-02 after run 53253210290: the product's spelling is a declared
// fact and every asset must begin with it. The old rule parsed the spelling out of each name by cutting at the
// version, which read "orion-linux-unblock" as a product's name and refused a correct release. So every case here
// declares the product, and two of them exist because the anchor is gone: a helper spelled in the tag's casing
// instead of the product's is refused, and a list with no declared product is could-not-run rather than a pass.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const script = join(here, 'asset-spellings.mjs');
const dir = mkdtempSync(join(tmpdir(), 'asset-spellings-'));

// REAL: every asset on alhayat-room-desktop-v1.5.318. One spelling plus latest.yml, which carries no version.
const REAL_ALHAYAT_ROOM = `Al-Hayat.Room-1.5.318-amd64.deb
Al-Hayat.Room-1.5.318-linux.sha256
Al-Hayat.Room-1.5.318-windows.build.txt
Al-Hayat.Room-1.5.318-windows.sha256
Al-Hayat.Room-1.5.318-x64.exe
Al-Hayat.Room-1.5.318-x86_64.AppImage
Al-Hayat.Room-1.5.318.build-identity-linux.json
Al-Hayat.Room-1.5.318.build-identity-windows.json
latest.yml
`;

// REAL: nur-desktop-v0.1.1, three platforms and no unversioned asset at all.
const REAL_NUR = `Nur-0.1.1-amd64.deb
Nur-0.1.1-arm64.dmg
Nur-0.1.1-linux.sha256
Nur-0.1.1-mac.sha256
Nur-0.1.1-windows.sha256
Nur-0.1.1-x64.dmg
Nur-0.1.1-x64.exe
Nur-0.1.1-x86_64.AppImage
`;

// THE DEFECT, exactly as run 52293641047 carried it: the windows leg wrote a space where every other asset has a dot.
const DEFECT = `Al-Hayat Room-1.5.329-windows.sha256
Al-Hayat.Room-1.5.329-x64.exe
latest.yml
`;

// THE ORION 0.6.94 FAULT, in the six names that caused it: the installers spell the product ORION and the helpers
// were written from the tag, which is lowercase. This list is the release as it really was.
const ORION_AS_IT_WAS = `ORION-0.6.94-x64.exe
ORION-0.6.94-x64.dmg
ORION-0.6.94-x86_64.AppImage
orion-linux-unblock-0.6.94.sh
orion-macos-unblock-0.6.94.command
orion-windows-unblock-0.6.94.cmd
`;

const cases = [
  {
    name: 'a real published release: one spelling, and latest.yml is named as a declared non-product asset',
    assets: REAL_ALHAYAT_ROOM, product: 'Al-Hayat.Room', allow: 'latest.yml', want: 0,
    wantOut: 'PASS',
    wantAlso: ['Al-Hayat.Room', 'latest.yml'],
    wantErr: null,
  },
  {
    name: 'a real published release with no unversioned asset passes too',
    assets: REAL_NUR, product: 'Nur', want: 0,
    wantOut: 'PASS',
    wantAlso: ['Nur'],
    wantErr: null,
  },
  {
    name: 'the 2026-12-28 defect: a space where the rest of the release has a dot is refused and named',
    assets: DEFECT, product: 'Al-Hayat.Room', allow: 'latest.yml', want: 1,
    wantOut: null,
    wantErr: 'do not begin with the product\'s own spelling "Al-Hayat.Room"',
    wantErrAlso: ['Al-Hayat Room-1.5.329-windows.sha256'],
  },
  {
    name: 'the 2027-01-02 defect: a helper in the tag\'s casing is refused even though the installers agree',
    assets: ORION_AS_IT_WAS, product: 'ORION', want: 1,
    wantOut: null,
    wantErr: 'do not begin with the product\'s own spelling "ORION"',
    wantErrAlso: ['orion-linux-unblock-0.6.94.sh', 'orion-windows-unblock-0.6.94.cmd'],
  },
  {
    name: 'the same release passes once the helpers carry the product\'s casing',
    assets: ORION_AS_IT_WAS.replace(/^orion-/gm, 'ORION-'), product: 'ORION', want: 0,
    wantOut: 'PASS',
    wantErr: null,
  },
  {
    name: 'latest.yml is refused when nobody declared it: a declaration is not an inference',
    assets: `Al-Hayat.Room-1.5.329-x64.exe\nlatest.yml\n`, product: 'Al-Hayat.Room', want: 1,
    wantOut: null,
    wantErr: 'latest.yml',
  },
  {
    name: 'case is part of the spelling',
    assets: `EON-1.12.24-x64.exe\neon-1.12.24-amd64.deb\n`, product: 'EON', want: 1,
    wantOut: null,
    wantErr: 'eon-1.12.24-amd64.deb',
  },
  {
    name: 'no declared product is could-not-run, not a pass',
    assets: REAL_NUR, want: 3,
    wantOut: null,
    wantErr: 'does not read the product out of a name',
  },
  {
    name: 'an empty list is could-not-run, not a verdict',
    assets: '\n\n', product: 'Nur', want: 3,
    wantOut: null,
    wantErr: 'COULD-NOT-RUN',
  },
  {
    name: 'a list that cannot be read is could-not-run',
    assets: null, product: 'Nur', want: 3,
    wantOut: null,
    wantErr: 'COULD-NOT-RUN',
  },
  {
    name: 'one asset is one spelling',
    assets: 'ORION-0.5.7-x64.exe\n', product: 'ORION', want: 0,
    wantOut: 'PASS',
    wantErr: null,
  },
];

let pass = 0, fail = 0;
for (const c of cases) {
  const p = join(dir, `assets-${Math.random().toString(36).slice(2)}.txt`);
  if (c.assets !== null) writeFileSync(p, c.assets);
  const args = [script, '--assets', p, '--tag', 'alhayat-room-desktop-v1.5.329'];
  if (c.product) args.push('--product', c.product);
  if (c.allow) args.push('--allow', c.allow);
  const r = spawnSync(process.execPath, args, { encoding: 'utf8' });
  const out = r.stdout || '';
  const err = r.stderr || '';
  const problems = [];
  if (r.status !== c.want) problems.push(`want exit ${c.want}, got ${r.status}`);
  if (c.wantOut !== null && !out.includes(c.wantOut)) problems.push(`stdout did not carry "${c.wantOut}"`);
  if (c.wantOut === null && out.includes('PASS')) problems.push('a refused or unmeasured list still printed PASS');
  if (c.wantErr !== null && !err.includes(c.wantErr)) problems.push(`stderr did not say "${c.wantErr}"`);
  for (const s of c.wantAlso || []) if (!(out + err).includes(s)) problems.push(`output did not name ${JSON.stringify(s)}`);
  for (const s of c.wantErrAlso || []) if (!err.includes(s)) problems.push(`stderr did not name ${JSON.stringify(s)}`);
  if (problems.length) { fail++; console.log(`FAIL ${c.name}: ${problems.join('; ')}\n     stderr: ${err.trim()}`); }
  else { pass++; console.log(`PASS ${c.name}`); }
}
console.log(`self-test: ${pass}/${pass + fail} case(s)`);
process.exit(fail ? 1 : 0);
