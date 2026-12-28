#!/usr/bin/env node
// Fixtures for asset-spellings.mjs. Each case writes an asset list, runs the real script, and checks the exit code
// and the sentence - because the defect this replaces was a step that ran, exited 3, and took a build leg down with
// no verdict at all.
//
// The two lists named REAL are copied from published releases (aethon-desktop alhayat-room-desktop-v1.5.318 and
// nur-desktop-v0.1.1), so the passing cases are the names a correct cut actually carries, not names invented here.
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

const cases = [
  {
    name: 'a real published release: one spelling, and latest.yml is reported as not compared',
    assets: REAL_ALHAYAT_ROOM, want: 0,
    wantOut: 'PASS',
    wantAlso: ['Al-Hayat.Room', 'latest.yml', 'not compared'],
    wantErr: null,
  },
  {
    name: 'a real published release with no unversioned asset passes too',
    assets: REAL_NUR, want: 0,
    wantOut: 'PASS',
    wantAlso: ['Nur', 'every asset carries a version'],
    wantErr: null,
  },
  {
    name: 'the 2026-12-28 defect: a space where the rest of the release has a dot is refused, with both spellings named',
    assets: DEFECT, want: 1,
    wantOut: null,
    wantErr: 'FAIL: alhayat-room-desktop-v1.5.329 carries 2 spellings',
    wantErrAlso: ['"Al-Hayat Room"', '"Al-Hayat.Room"', 'Al-Hayat Room-1.5.329-windows.sha256'],
  },
  {
    name: 'excluding latest.yml does not switch the check off: an unversioned asset beside a disagreement still fails',
    assets: `latest.yml\nAl-Hayat.Room-1.5.329-x64.exe\nAl Hayat Room-1.5.329-amd64.deb\n`, want: 1,
    wantOut: null,
    wantErr: 'carries 2 spellings',
  },
  {
    name: 'case is part of the spelling',
    assets: `EON-1.12.24-x64.exe\neon-1.12.24-amd64.deb\n`, want: 1,
    wantOut: null,
    wantErr: 'carries 2 spellings',
  },
  {
    name: 'an empty list is could-not-run, not a verdict',
    assets: '\n\n', want: 3,
    wantOut: null,
    wantErr: 'COULD-NOT-RUN',
  },
  {
    name: 'a list with no version anywhere is could-not-run, not a pass',
    assets: 'latest.yml\nSHA256SUMS.txt\n', want: 3,
    wantOut: null,
    wantErr: 'COULD-NOT-RUN',
  },
  {
    name: 'a list that cannot be read is could-not-run',
    assets: null, want: 3,
    wantOut: null,
    wantErr: 'COULD-NOT-RUN',
  },
  {
    name: 'one asset is one spelling',
    assets: 'ORION-0.5.7-x64.exe\n', want: 0,
    wantOut: 'PASS',
    wantErr: null,
  },
];

let pass = 0, fail = 0;
for (const c of cases) {
  const p = join(dir, `assets-${Math.random().toString(36).slice(2)}.txt`);
  if (c.assets !== null) writeFileSync(p, c.assets);
  const r = spawnSync(process.execPath, [script, '--assets', p, '--tag', 'alhayat-room-desktop-v1.5.329'], { encoding: 'utf8' });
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
