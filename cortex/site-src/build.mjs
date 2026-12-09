import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'fs';
import { createHash } from 'crypto';
import { execFileSync } from 'child_process';

// Every build runs the short-label guard first: an app with a short grid label must have it in all
// 98 languages, or the build stops instead of shipping one language's label to another.
execFileSync(process.execPath, [new URL('./tools/guard-short-labels.mjs', import.meta.url).pathname], { stdio: 'inherit' });
execFileSync(process.execPath, [new URL('./tools/guard-dictionaries.mjs', import.meta.url).pathname], { stdio: 'inherit' });

// Whole strings in the wrong language. A baseline of known faults keeps this honest: it fails
// on anything new and must shrink as files are fixed.
execFileSync(process.execPath, [new URL('./tools/guard-scripts.mjs', import.meta.url).pathname], { stdio: 'inherit' });
execFileSync(process.execPath, [new URL('./tools/guard-untranslated.mjs', import.meta.url).pathname], { stdio: 'inherit' });
execFileSync(process.execPath, [new URL('./tools/guard-funcwords.mjs', import.meta.url).pathname], { stdio: 'inherit' });
execFileSync(process.execPath, [new URL('./tools/guard-asked-keys.mjs', import.meta.url).pathname], { stdio: 'inherit' });
// The picker is generated from the packs on disk, so a language is offered if and only if it has a
// pack. Fails on a promised language with no pack, or a pending language that now has one.
execFileSync(process.execPath, [new URL('./tools/guard-lang-index.mjs', import.meta.url).pathname], { stdio: 'inherit' });

// A screen that names an app the registry does not have throws and renders blank. Proven here so a
// removed or renamed app can never blank a screen again.
execFileSync(process.execPath, [new URL('./tools/guard-app-ids.mjs', import.meta.url).pathname], { stdio: 'inherit' });

/* The opening screen's mark is embedded, not fetched, and must be in sync with the mark file.
   A build that carries a stale or missing mark is a blank dark window on someone's phone, so this
   fails here rather than shipping. */
try {
  execFileSync('node', ['tests/open-mark-embedded.mjs'], { stdio: 'inherit' });
} catch {
  console.error('build stopped: the opening screen mark check failed');
  process.exit(1);
}

await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: 'es2020',
  outfile: 'public/app.js',
  logLevel: 'info',
});

// The build id comes from the commit, not from the clock.
//
// A clock id is a number the build keeps for as long as it runs inside the same minute, and a number
// typed by hand is a number that stays put when the page changes: on 2026-12-09 cortex-datum served a
// changed app.css while version.json and the service worker's cache name both still said 20261209095522.
// The site looked right on the host and every "same build" check agreed with itself about two different
// pages. The id is a hash of the web tree's own bytes (tools/release/build-id.py --from-tree), written
// from that one value into sw.js's cache name, version.json, the page's meta and the manifest.
//
// It is derived in two phases, and the order is the whole point. Everything that can change a file is
// written FIRST, with a placeholder where the id will go; the id is then derived from that settled tree;
// and only the fields that carry the id are replaced. Deriving it before the page was written described a
// tree that no longer existed by the time it was stamped: on 2026-12-09 a one-line change to app.css made
// the build print va99173a and the guard re-derive v0bfa807 from the tree it had just written. It only
// ever looked right on a clean tree, because there the regenerated page is byte-identical to the old one.
//
// A tree that is not its commit cannot be labelled with that commit's id, so the build refuses to run
// on one. The files this build writes are exempt: they are its output, not its input.
const GENERATED = new Set(['public/app.js', 'public/sw.js', 'public/version.json', 'public/manifest-files.json', 'public/index.html']);
const PLACEHOLDER = 'vplaceholder';
const deriveStamp = () => {
  const git = (...a) => execFileSync('git', a, { encoding: 'utf8' }).trim();
  const root = git('rev-parse', '--show-toplevel');
  const dir = git('rev-parse', '--show-prefix').replace(/\/$/, '');
  // Not through git(): trimming the whole output eats the leading space of the first status line, and
  // then the first dirty path is read as if its first character were part of the status.
  const dirty = execFileSync('git', ['-C', root, 'status', '--porcelain', '--', dir || '.'], { encoding: 'utf8' })
    .split('\n').filter(Boolean)
    .map((l) => l.slice(3).trim())
    .map((p) => (dir && p.startsWith(dir + '/') ? p.slice(dir.length + 1) : p))
    .filter((p) => p && !GENERATED.has(p));
  // The refusal exists so a package cannot carry a name for source nobody committed. The id no longer
  // comes from the commit - it is a hash of the bytes - so a test that changes one file on purpose has to
  // be able to build that tree. CORTEX_ALLOW_DIRTY=1 is for that test only, and it says so in the log.
  if (dirty.length && process.env.CORTEX_ALLOW_DIRTY !== '1') {
    console.error('build id: FAIL - this tree is not its commit (' + git('rev-parse', '--short', 'HEAD') + '), so it cannot carry that commit\'s id: ' + dirty.slice(0, 6).join(', ') + (dirty.length > 6 ? ' and ' + (dirty.length - 6) + ' more' : ''));
    process.exit(1);
  }
  if (dirty.length) console.error('build id: WARNING - building a tree that is not its commit (' + dirty.slice(0, 3).join(', ') + '); the id describes the bytes, which is the point');
  const id = execFileSync('python3', [new URL('../../tools/release/build-id.py', import.meta.url).pathname, 'cortex', '--from-tree', 'public'], { encoding: 'utf8' }).trim();
  if (!/^v[0-9a-z]+$/.test(id)) { console.error('build id: FAIL - build-id.py printed ' + JSON.stringify(id)); process.exit(1); }
  return id;
};
writeFileSync('public/sw.js', readFileSync('src/sw.js', 'utf8').replaceAll('__OMNI_BUILD__', PLACEHOLDER));
console.log('built public/app.js + public/sw.js (id written after the page settles)');

/* One field other programs can read, from the same stamp the page and the cache name carry. CORTEX is a
   single-page app that answers unknown paths with itself, so /version.json used to come back as the page:
   a drift check reading .build out of it compared nothing with nothing and looked green. This is a real
   file now, and tools/guard-build-stamp.mjs fails the build if it disagrees with the other three. */
writeFileSync('public/version.json', JSON.stringify({ product: 'cortex', build: PLACEHOLDER }) + '\n');

// Pre-paint theme script: inlined at the top of <body>, hash added to the CSP (no unsafe-inline).
{
  const mainSrc = readFileSync('src/main.js', 'utf8');
  const acc = mainSrc.match(/const THEME_ACCENT = (\{[^}]*\});/)[1];
  const js0 = readFileSync('src/prepaint.js', 'utf8').trim().replace('__ACCENTS__', acc);
  /* The language list comes from the packs on disk, injected at build time, so the pre-paint step can
     resolve a tag to a real code without a fetch and without a second hand-kept list that drifts. */
  const langMap = {};
  for (const c of JSON.parse(readFileSync('public/i18n/index.json', 'utf8')).languages) langMap[c.toLowerCase()] = c;
  const js = js0.replace('__LANGS__', JSON.stringify(langMap));
  let html = readFileSync('public/index.html', 'utf8');
  html = html.replace(/<!--PREPAINT-->[\s\S]*?<!--\/PREPAINT-->/, '<!--PREPAINT--><script>' + js + '</script><!--/PREPAINT-->');
  const hash = (s) => "'sha256-" + createHash('sha256').update(s, 'utf8').digest('base64') + "'";
  // The build label reads this instead of guessing from the ?v= counter: a payload that names a build
  // it is not is a false statement in every report that quotes it.
  html = html.replace(/<meta name="build"[^>]*>\s*/, '');
  html = html.replace('</head>', `<meta name="build" content="${PLACEHOLDER}">\n</head>`);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => hash(m[1]));
  html = html.replace(/script-src [^;]*;/, "script-src 'self' https://datumhq.pages.dev " + scripts.join(' ') + ';');
  /* Cache-bust the shell from the content itself. A deploy that leaves app.js?v= alone leaves
     returning users on the old bundle, and the service worker's cache key strips the query, so this
     counter is the only signal a browser has that the file changed. Deriving it from the file's own
     hash means it changes exactly when the bytes change - not on every rebuild - so the published
     fingerprint still describes the code rather than the moment it was built. */
  // The token is "<counter>-<hash8>" on purpose. The hash changes exactly when the bytes change; the counter
  // is what other programs read. The wrapper's APK build reads the live site's app.js?v= and refuses to ship an
  // APK ahead of it, and a hash-only token ("51d1d3e0") reads as version 51 to anything that takes the leading
  // digits - which is how the live site looked rolled back on 2026-12-08 while it was serving the newest tree.
  // The counter carries forward from index.html and only moves when the hash moves, so a rebuild of the same
  // source keeps both.
  const CACHE_COUNTER_BASE = 5185;
  const tag = (file) => createHash('sha256').update(readFileSync('public/' + file)).digest('hex').slice(0, 8);
  const bump = (prevToken, hash8) => {
    const m = /^(\d+)-([0-9a-f]{8})$/.exec(prevToken || '');
    if (m && m[2] === hash8) return m[1] + '-' + hash8;
    const n = m ? parseInt(m[1], 10) : CACHE_COUNTER_BASE;
    return (n + 1) + '-' + hash8;
  };
  const jsPrev = (/app\.js\?v=([0-9a-z-]+)/.exec(html) || [])[1];
  const cssPrev = (/app\.css\?v=([0-9a-z-]+)/.exec(html) || [])[1];
  const jsV = bump(jsPrev, tag('app.js'));
  const cssV = bump(cssPrev, tag('app.css'));
  html = html.replace(/app\.js\?v=[0-9a-z-]+/g, 'app.js?v=' + jsV).replace(/app\.css\?v=[0-9a-z-]+/g, 'app.css?v=' + cssV);
  writeFileSync('public/index.html', html);
  console.log('csp hashes', scripts.length, '| shell cache keys', jsV, cssV);
}

// The file list the site publishes about itself: every file it serves, with its sha256, written last
// so it covers everything above. The desktop build mirrors the live site from this list and fails if
// a packaged file differs or a served file is missing - parity by construction, not by memory.
  // Everything that can change a file has now been written. Derive the id from that tree, then put it
  // into the fields that carry it. build-id.py blanks exactly those fields, so the guard's re-derivation
  // from the written tree gives the same answer - and any file that is NOT a carrier still moves the id.
  const stamp = deriveStamp();
  for (const f of ['public/sw.js', 'public/index.html', 'public/version.json']) {
    const before = readFileSync(f, 'utf8');
    const after = before.split(PLACEHOLDER).join(stamp);
    if (after === before) { console.error('build id: FAIL - ' + f + ' never carried the placeholder, so the id is not in it'); process.exit(1); }
    writeFileSync(f, after);
  }
  console.log('build id: ' + stamp);

{
  const { readdirSync, statSync } = await import('node:fs');
  const walk = (dir, base = '') => readdirSync(dir).flatMap((name) => {
    const full = dir + '/' + name;
    const rel = base ? base + '/' + name : name;
    return statSync(full).isDirectory() ? walk(full, rel) : [rel];
  });
  /* Control files Pages reads at deploy time rather than serving as content: their bytes on the wire
     are not their bytes on disk, so they are not part of what a package must match. */
  const files = walk('public').filter((f) => f !== 'manifest-files.json' && !/^_/.test(f.split('/').pop())).sort();
  const manifest = {};
  const norm = (f) => {
    let b = readFileSync('public/' + f);
    // The stamp is the build's identity, not its content. Neutralise it before hashing so the
    // fingerprint describes what the code says and not when it was built: without this, every rebuild
    // produces a new fingerprint and nothing can be compared across two builds of the same source.
    if (f === 'index.html' || f === 'sw.js' || f === 'version.json') b = Buffer.from(b.toString('utf8').split(stamp).join('__BUILD__'));
    return b;
  };
  /* The list must describe the bytes a mirror will receive. For the three files that carry the build
     id, the normalised hash is published BESIDE them as `stamped` and labelled, and the fingerprint is
     computed over it. Publishing the normalised hash inside `files` was wrong: a CORTEX Windows build
     compared it against the served bytes and found sw.js, version.json and index.html different from a
     site that was serving exactly what it had built (checked from outside, 2026-12-08 15:48, which
     blocked the Windows 5.85.0 release). files = same bytes, fingerprint = same code. */
  for (const f of files) manifest[f] = createHash('sha256').update(readFileSync('public/' + f)).digest('hex');
  const stamped = {};
  for (const f of files) {
    const n = norm(f);
    if (!n.equals(readFileSync('public/' + f))) stamped[f] = createHash('sha256').update(n).digest('hex');
  }
  // Two numbers, labelled apart, because they answer different questions. The build id says which
  // build this is and changes on every build. The fingerprint says whether two builds contain the same
  // code, and does not change when only the id does. A post-deploy check must compare the served page,
  // the served worker and this manifest against the build id, and may use the fingerprint to prove the
  // bytes are the ones that were built - never to answer "which version is live".
  const fingerprint = createHash('sha256').update(files.map((f) => f + ':' + (stamped[f] || manifest[f])).join('\n')).digest('hex');
  writeFileSync('public/manifest-files.json', JSON.stringify({ build: stamp, fingerprint, count: files.length, files: manifest, stamped }, null, 0) + '\n');
  console.log('build id: ' + stamp);
  console.log('content fingerprint: ' + fingerprint);
  console.log('manifest-files.json: ' + files.length + ' files');
}

execFileSync(process.execPath, [new URL('./tools/guard-build-stamp.mjs', import.meta.url).pathname], { stdio: 'inherit' });
