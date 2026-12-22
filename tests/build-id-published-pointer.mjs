import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { fileURLToPath } from 'node:url';

const reader = fileURLToPath(new URL('../tools/release/read-build-id.mjs', import.meta.url));
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'published-pointer-'));
const put = (f, v) => fs.writeFileSync(path.join(root, f), v);
/* A CALL THE READER DOES NOT UNDERSTAND MUST NOT READ AS A VERDICT ABOUT A POINTER.
   Measured 2026-12-22, run 51120884121: this fixture called stamp-id.mjs with `--published-pointer`, a mode
   that file no longer offered, so every call exited 2 with its usage line. The first assertion printed "2 !== 0"
   and nothing else, and the step name promised a judgement about planted pages and service workers. A reader of
   that red learns a number changed and not which of the two things was planted - the one part that says what is
   wrong. So an exit 2 is named here, once, with the exact arguments and the reader's own sentence.
   The mode lives in tools/release/read-build-id.mjs now: 07d7556eb rewrote stamp-id.mjs into the stamper and
   the reader's modes went with it, and this fixture was the first caller to notice. Keep the naming guard: the
   next rewrite of either file has to say so here rather than through a number. */
const run = (...args) => {
  const r = spawnSync(process.execPath, [reader, ...args], { encoding: 'utf8' });
  if (r.status === 2) {
    const said = (r.stderr || r.stdout || '').trim().split('\n')[0] || 'nothing';
    throw new Error(`${path.basename(reader)} was called as \`${args.join(' ')}\` and answered with exit 2: "${said}". That is the reader refusing the call, not a verdict about a pointer - this fixture is calling an interface the reader does not offer, so nothing below it was judged.`);
  }
  return r;
};
const read = () => run('--product', 'almahdy', '--published-pointer', root);
const id = 't236-quick-entry3';
try {
  put('version.json', JSON.stringify({b: id, id: 'v012abcd'}));
  put('sw.js', `const C='mahdy-${id}';`);
  put('index.html', `<script>const BUILD='${id}';</script>`);
  let r = read();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), id);
  const provenanceReader = fileURLToPath(new URL('../tools/release/build-id.py', import.meta.url));
  const provenance = () => spawnSync('python3', [provenanceReader, 'almahdy', path.join(root, 'version.json')], {encoding: 'utf8'});
  assert.equal(provenance().stdout.trim(), 'v012abcd');
  put('version.json', JSON.stringify({b: id}));
  assert.equal(read().status, 0, 'pre-deploy tree needs a tag, not a deploy-only content id');
  put('version.json', JSON.stringify({b: id, id: 'v012abcd'}));
  put('sw.js', `const C='mahdy-t235-older';`);
  r = read();
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /MISMATCH: sw\.js says "mahdy-t235-older", expected "mahdy-t236-quick-entry3" from version\.json\.b/);
  put('sw.js', `const C='mahdy-${id}';`);
  put('index.html', `<script>const BUILD='t235-older';</script>`);
  r = read();
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /MISMATCH: index\.html says "t235-older"/);
  fs.rmSync(path.join(root, 'sw.js'));
  r = read();
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /sw\.js could not be read/);
  put('index.html', `<script>const BUILD='${id}';</script>`);
  assert.equal(read().status, 3);
  put('version.json', JSON.stringify({id: 'v012abcd'}));
  assert.equal(read().status, 3);
  const print = '0186871e779e';
  const datum = () => run('--product', 'datumhq', '--published-pointer', root);
  put('version.json', JSON.stringify({fingerprint: print, build: print, cache: `datum-site-${print}`}));
  put('sw.js', `const V="datum-site-${print}",SHELL=[];`);
  put('index.html', `<meta name="build" content="${print}">`);
  r = datum();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), print);
  put('sw.js', `const V="foreign-${print}";`);
  r = datum();
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /expected "datum-site-0186871e779e"/);
  put('version.json', JSON.stringify({fingerprint: print, build: '000000000000', cache: `datum-site-${print}`}));
  assert.match(datum().stderr, /version\.json\.build says/);
  put('version.json', JSON.stringify({fingerprint: 't236', build: print}));
  assert.equal(datum().status, 3);
  const build = 'vaff0c99';
  const cortex = () => run('--product', 'cortex', '--published-pointer', root);
  put('version.json', JSON.stringify({build}));
  put('sw.js', `const CACHE = 'cortex-${build}';`);
  put('index.html', `<meta name="build" content="${build}"><script src="app.js?v=5232-6da1d3ef"></script>`);
  put('manifest-files.json', JSON.stringify({build, fingerprint: 'not-the-build-id'}));
  r = cortex();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), build);
  put('manifest-files.json', JSON.stringify({build: 'v0000000'}));
  r = cortex();
  assert.equal(r.status, 1, r.stderr);
  assert.match(r.stderr, /manifest-files\.json\.build says/);
  const forge = 'forge-v1964d28';
  const forgeLocal = () => run('--product', 'forge', '--published-pointer', root);
  put('sw.js', `const C="${forge}";`);
  put('version.json', JSON.stringify({build: forge, deploy: 'v3cbee95'}));
  put('index.html', `<meta name="build" content="${forge}">`);
  r = forgeLocal();
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout.trim(), forge);
  put('version.json', JSON.stringify({build: 'v1964d28'}));
  assert.equal(forgeLocal().status, 1);
  put('version.json', JSON.stringify({build: forge, deploy: 'v3cbee95'}));
  let health = 'v1964d28';
  const server = http.createServer((req, res) => {
    if (req.url === '/api/health') res.end(JSON.stringify({build: health}));
    else if (['/sw.js', '/index.html', '/version.json'].includes(req.url)) res.end(fs.readFileSync(path.join(root, req.url.slice(1))));
    else { res.statusCode = 404; res.end(); }
  });
  await new Promise((resolve, reject) => server.listen(0, '127.0.0.1', resolve).once('error', reject));
  try {
    const {readPublishedPointer} = await import(reader);
    const url = `http://127.0.0.1:${server.address().port}`;
    assert.deepEqual(await readPublishedPointer('forge', url), {code: 0, id: forge});
    health = forge;
    const bad = await readPublishedPointer('forge', url);
    assert.equal(bad.code, 1);
    assert.match(bad.message, /api\/health\.build says "forge-v1964d28", expected "v1964d28"/);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
  put('prism.html', '<meta name="build" content="v123abcd">');
  assert.equal(run('--page', path.join(root, 'prism.html')).stdout.trim(), 'v123abcd');
  assert.equal(run('--cache-name', 'prism-static-v123abcd').stdout.trim(), 'v123abcd');
  console.log('PASS: all four published-pointer contracts, planted mismatches and unmeasured reads; PRISM legacy reads unchanged');
} finally {
  fs.rmSync(root, {recursive: true, force: true});
}
