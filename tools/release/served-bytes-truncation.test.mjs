/* The fixture main asked for: a truncated list must be refused, not passed.
   served-bytes.mjs used to stop at twelve pages of a hundred and carry on, so with 1,991 releases it
   compared every route against 1,200 releases and reported on "the list". This plants exactly that shape -
   twelve full pages while the Link header says there are twenty - and requires the reader to refuse. If
   this test ever passes by the reader stopping at page twelve and comparing routes, it is the old defect
   back under a new name, so the assertion is on the refusal and on the page it names. */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'served-bytes-'));
const rel = (i) => ({ tag_name: `prism-desktop-v0.0.${i}`, published_at: '2026-01-01T00:00:00Z', draft: false, prerelease: false, assets: [] });
// pagination-cap-ok: this loop WRITES the fixture's twelve pages rather than reading a listing - the page count is
// the thing the test plants, and the Link header below says there is a thirteenth so the reader must refuse.
for (let page = 1; page <= 12; page++) {
  const batch = Array.from({ length: 100 }, (_, i) => rel((page - 1) * 100 + i));
  fs.writeFileSync(path.join(dir, `page-${page}.json`), JSON.stringify(batch));
}
fs.writeFileSync(path.join(dir, 'link.txt'),
  '<https://api.github.com/repositories/1/releases?per_page=100&page=11>; rel="prev", ' +
  '<https://api.github.com/repositories/1/releases?per_page=100&page=13>; rel="next", ' +
  '<https://api.github.com/repositories/1/releases?per_page=100&page=20>; rel="last"');

const here = path.dirname(new URL(import.meta.url).pathname);
const r = spawnSync(process.execPath, [path.join(here, 'served-bytes.mjs')], {
  env: { ...process.env, SERVED_BYTES_PAGES_DIR: dir, DL_ROUTER: 'https://router.invalid', GITHUB_TOKEN: '' },
  encoding: 'utf8', timeout: 60000,
});
const out = (r.stdout || '') + (r.stderr || '');
const refused = r.status === 3;
const namesPage13 = /page 13 was not there to read/.test(out);
const claimedRoutes = /routes checked|PASS/.test(out);
fs.rmSync(dir, { recursive: true, force: true });
if (!refused) { console.log('FAIL: a truncated list did not refuse - exit ' + r.status); console.log(out.slice(0, 600)); process.exit(1); }
if (!namesPage13) { console.log('FAIL: it refused, but not at the page the API said existed, so it may still have stopped at twelve'); console.log(out.slice(0, 600)); process.exit(1); }
if (claimedRoutes) { console.log('FAIL: it refused and still claimed routes were checked'); process.exit(1); }
console.log('PASS: twelve full pages with twenty promised is a refusal that names page 13, and no route is claimed');
