/* The file list has to describe the bytes the site actually serves.
   A CORTEX Windows build mirrors this list and refuses to package a site it cannot verify, so a list
   whose hashes are computed from something other than the served bytes blocks that build - which is
   what happened on 2026-12-08, when sw.js, version.json and index.html were hashed with the build id
   neutralised and a mirror read the difference as three changed files.
   This fetches the list, then every file in it, and compares sha256. index.html is fetched at / because
   Pages answers /index.html with a 308 to the clean URL.
   Usage: node tools/live-web/check-manifest-hashes.mjs [base] */
import { createHash } from 'node:crypto';
/* A tree that is not the live site has the same property to prove: the list it publishes must describe
   its own bytes. --local <dir> checks that with the same hashing rule, so the deployed check and the
   local one cannot drift apart. Without it, a variant tree, a preview, or a build that never deploys
   could carry a list whose hashes are false and nothing would say so - the id deliberately does not
   cover this, because manifest-files.json is excluded from it as a derived file. */
if (process.argv[2] === '--local') {
  const dir = process.argv[3];
  if (!dir) { console.log('FAIL: --local needs a directory'); process.exit(1); }
  const fs = await import('node:fs');
  const path = await import('node:path');
  let manL;
  try { manL = JSON.parse(fs.readFileSync(path.join(dir, 'manifest-files.json'), 'utf8')); }
  catch (e) { console.log('FAIL: cannot read ' + dir + '/manifest-files.json (' + e.message + ')'); process.exit(1); }
  const filesL = Object.keys((manL && manL.files) || {});
  if (!filesL.length) { console.log('FAIL: ' + dir + '/manifest-files.json lists no files'); process.exit(1); }
  const badL = [];
  for (const f of filesL) {
    let b;
    try { b = fs.readFileSync(path.join(dir, f)); } catch { badL.push(f + ' -> missing'); continue; }
    const got = createHash('sha256').update(b).digest('hex');
    if (got !== manL.files[f]) badL.push(f + ' -> on disk ' + got.slice(0, 16) + ', list says ' + manL.files[f].slice(0, 16));
  }
  console.log('local hashes: ' + filesL.length + ' files listed, build ' + manL.build + ', ' + badL.length + ' wrong');
  if (badL.length) {
    for (const b of badL.slice(0, 10)) console.log('  ' + b);
    console.log('FAIL: the file list does not describe the bytes in ' + dir);
    process.exit(1);
  }
  console.log('OK: every hash in the list matches the bytes in ' + dir);
  process.exit(0);
}
const base = (process.argv[2] || 'https://cortex-datum.pages.dev').replace(/\/+$/, '');
const cb = () => '?cb=' + Date.now() + Math.random().toString(36).slice(2, 7);
const man = await (await fetch(base + '/manifest-files.json' + cb())).json();
if (!man || !man.files) { console.log('FAIL: no file list at ' + base + '/manifest-files.json'); process.exit(1); }
const files = Object.keys(man.files);
const fails = [];
const queue = files.slice();
async function worker() {
  while (queue.length) {
    const f = queue.shift();
    const url = base + (f === 'index.html' ? '/' : '/' + f) + cb();
    let r;
    try { r = await fetch(url, { redirect: 'follow' }); } catch (e) { fails.push(f + ' -> network error'); continue; }
    if (r.status !== 200) { fails.push(f + ' -> ' + r.status); continue; }
    const hash = async () => createHash('sha256').update(Buffer.from(await r.arrayBuffer())).digest('hex');
    let got = await hash();
    /* Pages switches its alias per edge location, so a file that changed in this deploy can still be
       served from the previous build at the POP this check happened to hit (measured at 16:03: the new
       icon-512.png hash in the list, the old bytes on the wire, both correct a few seconds later).
       A mismatch is retried before it is called a failure; the retry is bounded, so a real mismatch
       still fails. */
    for (let i = 0; got !== man.files[f] && i < 12; i++) {
      await new Promise((r2) => setTimeout(r2, 5000));
      const again = await fetch(base + (f === 'index.html' ? '/' : '/' + f) + cb(), { redirect: 'follow' });
      if (again.status === 200) got = createHash('sha256').update(Buffer.from(await again.arrayBuffer())).digest('hex');
    }
    if (got !== man.files[f]) fails.push(f + ' -> served ' + got.slice(0, 16) + ', list says ' + man.files[f].slice(0, 16) + ' (after 60s of retries)');
  }
}
await Promise.all(Array.from({ length: 10 }, worker));
console.log('hashes: ' + files.length + ' files listed, build ' + man.build + ', fingerprint ' + String(man.fingerprint).slice(0, 16));
if (fails.length) { console.log('FAIL: ' + fails.length + ' file(s) do not match the list:'); for (const f of fails.slice(0, 20)) console.log('  ' + f); process.exit(1); }
console.log('PASS: every file the list names is served with the hash the list gives for it');
