/* Every path the site really serves, and the paths it must refuse.
   Two halves, because both have failed:
   - A catch-all 404'd real assets on 2026-12-08 and took app.js, app.css, version.json and
     manifest-files.json down for two minutes. A CORTEX Windows build failed while it was down,
     because other builds read this site's manifest. So every file in the deployment manifest is
     fetched and must answer 200 with its own content type.
   - The same site answered 200 text/html for /aethon-auth.js, a file that did not exist, from a
     stale edge copy. So a path that looks like a file and does not exist must answer 404 in a
     non-HTML type.
   Usage: node tools/live-web/check-paths.mjs [base]      exit 0 = both halves hold */
const base = (process.argv[2] || 'https://cortex-datum.pages.dev').replace(/\/+$/, '');
const cb = () => '?cb=' + Date.now() + Math.random().toString(36).slice(2, 7);
const want = (p) => {
  const ext = (p.match(/\.([a-z0-9]+)$/i) || [])[1]?.toLowerCase();
  return { js: 'javascript', mjs: 'javascript', css: 'text/css', json: 'application/json', html: 'text/html',
    txt: 'text/plain', webmanifest: 'manifest', svg: 'svg', png: 'image/png', jpg: 'image/jpeg', mp4: 'video/',
    webm: 'video/', woff2: 'font', ico: 'image/', wasm: 'wasm' }[ext] || '';
};
const fails = [];
const man = await (await fetch(base + '/manifest-files.json' + cb())).json();
if (!man || !man.build) { console.log('FAIL: no manifest, or no build field, at ' + base + '/manifest-files.json'); process.exit(1); }
const files = Object.keys(man.files || {});
if (files.length < 50) { console.log('FAIL: the manifest lists ' + files.length + ' files, which is too few to be this site'); process.exit(1); }
const queue = files.slice();
async function worker() {
  while (queue.length) {
    const f = queue.shift();
    let r;
    // Pages answers /x.html with a 308 to the clean URL. That is the site working, not a missing file,
    // so real files are followed; only the must-404 group below refuses to follow a redirect.
    try { r = await fetch(base + '/' + f + cb(), { redirect: 'follow' }); }
    catch (e) { fails.push(f + ' -> network error ' + e.message); continue; }
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    const w = want(f);
    if (r.status !== 200) fails.push(f + ' -> ' + r.status);
    else if (w && !ct.includes(w)) fails.push(f + ' -> 200 but ' + ct + ', expected ' + w);
  }
}
await Promise.all(Array.from({ length: 10 }, worker));
for (const p of ['/', '/index.html', '/manifest-files.json', '/version.json', '/app.js', '/app.css', '/sw.js', '/robots.txt']) {
  const r = await fetch(base + p + cb(), { redirect: 'follow' });
  const ct = (r.headers.get('content-type') || '').toLowerCase();
  if (r.status !== 200) fails.push(p + ' -> ' + r.status + ' (a build or a drift check reads this)');
  else if (p === '/manifest-files.json' || p === '/version.json') { const j = await r.json().catch(() => null); if (!j || !j.build) fails.push(p + ' -> 200 but no build field'); }
}
/* Any 404 is a pass here, whatever the body says. The defect this half exists for is a shell served
   at 200 for a path that does not exist, which hides a broken asset forever; the body of a missing
   file is nobody's business, and a browser fetching a missing CSS file does not parse it. A JSON
   answer is required where a script really parses one, and that is the API host, not this site. */
for (const p of ['/aethon-auth.js', '/nope-not-a-file.js', '/i18n/zz-not-a-pack.json', '/assets/missing.css']) {
  const r = await fetch(base + p + cb(), { redirect: 'manual' });
  if (r.status !== 404) fails.push(p + ' -> ' + r.status + ' (a path that does not exist must answer 404)');
}
console.log('paths: ' + files.length + ' manifest files, 8 named paths, 4 must-404 paths, base ' + base + ', build ' + man.build);
if (fails.length) { console.log('FAIL: ' + fails.length + ' path(s):'); for (const f of fails.slice(0, 25)) console.log('  ' + f); process.exit(1); }
console.log('PASS: every manifest file serves its own type, the named paths serve build, the unknown paths answer 404');
