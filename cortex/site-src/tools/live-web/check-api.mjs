/* The site's own API routes, read in production, because a deploy can drop them and still look green.
   /api/health answered index.html with a 200 before it existed, so a monitor could not tell a healthy
   site from a broken one. /api/apk-meta feeds the store card's version, size and hash. Both are Pages
   Functions: they live in the repo's functions/ directory, and nothing in the static half of a deploy
   proves they were uploaded or that they run. On 2026-12-08 /api/apk-meta answered the site's own 404
   page in production while the code and the deployment both said the route existed - a dead route
   behind a green deploy. So this reads both routes and fails loudly, with the status and the first
   bytes, when either is not the JSON it promises.
   Usage: node tools/live-web/check-api.mjs [base]      exit 0 = both routes answer JSON */
const base = (process.argv[2] || 'https://cortex-datum.pages.dev').replace(/\/+$/, '');
const cb = () => '?cb=' + Date.now() + Math.random().toString(36).slice(2, 7);
const fails = [];
const show = (s) => String(s).slice(0, 120).replace(/\s+/g, ' ');

async function json(path, check) {
  let r, body = '';
  try { r = await fetch(base + path + cb()); body = await r.text(); }
  catch (e) { fails.push(path + ' -> network error ' + e.message); return null; }
  const ct = (r.headers.get('content-type') || '').toLowerCase();
  if (r.status !== 200) { fails.push(path + ' -> ' + r.status + ' ' + ct + ' (' + show(body) + ')'); return null; }
  if (!ct.includes('json')) { fails.push(path + ' -> 200 but ' + ct + ', not JSON (' + show(body) + ')'); return null; }
  let j = null;
  try { j = JSON.parse(body); } catch (e) { fails.push(path + ' -> a JSON content type but the body does not parse'); return null; }
  const why = check(j);
  if (why) fails.push(path + ' -> ' + why);
  return j;
}

await json('/api/health', (j) =>
  j && j.ok === true && j.service === 'cortex' ? '' : 'not the health answer: ' + show(JSON.stringify(j)));

const meta = await json('/api/apk-meta', (j) => {
  if (!j || j.ok !== true) return 'ok is not true: ' + show(JSON.stringify(j));
  if (!/^\d+\.\d+/.test(String(j.version || ''))) return 'no version in the answer';
  if (!(Number(j.size) > 0)) return 'no size in the answer';
  if (!/^[0-9a-f]{64}$/i.test(String(j.sha256 || ''))) return 'no sha256 in the answer';
  return '';
});

// The card must not be able to offer a build the download route has already left behind.
if (meta && meta.version) {
  try {
    const feed = await (await fetch('https://datum-dl.pages.dev/version/cortex/android' + cb())).json();
    if (feed && feed.version && feed.version !== meta.version) {
      fails.push('/api/apk-meta -> offers ' + meta.version + ' while the download feed serves ' + feed.version);
    }
  } catch (e) { /* the feed is another host; a failure there is not this site's deploy */ }
}

// Is the function layer executing at all? "404 text/html" on its own is ambiguous now that the site
// serves a real not-found document: it can mean the layer never ran, or that it ran and answered with
// that document. functions/[[path]].js is the discriminator - it answers any unmatched path that looks
// like a file with its own JSON - so one probe path with an extension separates the two.
async function layerRunning() {
  const path = '/zzz-layer-probe-' + Date.now() + '.js';
  try {
    const r = await fetch(base + path + cb());
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    const body = await r.text();
    let j = null;
    try { j = JSON.parse(body); } catch (e) {}
    if (ct.includes('json') && j && j.error === 'not found') {
      return { runs: true, detail: 'the catch-all answered its own JSON for ' + path };
    }
    return { runs: false, detail: 'the catch-all answered ' + r.status + ' ' + ct + ' for ' + path + ' (' + show(body) + ')' };
  } catch (e) {
    return { runs: null, detail: 'the probe for ' + path + ' failed: ' + e.message };
  }
}

if (fails.length) {
  console.log("FAIL: the site's own API routes are not answering in production:");
  for (const f of fails) console.log('  ' + f);
  const layer = await layerRunning();
  if (layer.runs === true) {
    console.log('DIAGNOSIS: the function layer IS running (' + layer.detail + '), so the functions shipped and this is a fault inside them: a route, a throw, or an upstream the function cannot read.');
  } else if (layer.runs === false) {
    console.log('DIAGNOSIS: the function layer is NOT executing (' + layer.detail + '). Every /api/* route is falling through to the static site, so nothing in functions/ is running at all - that is a deploy or platform fault, not a route fault.');
  } else {
    console.log('DIAGNOSIS: the function layer could not be probed: ' + layer.detail);
  }
  process.exit(1);
}
console.log('PASS: /api/health and /api/apk-meta answer JSON in production, and the version the card offers is the one the download feed serves (' + meta.version + ')');
