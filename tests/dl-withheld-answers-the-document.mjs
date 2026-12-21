// /dl answers a withheld platform with the generation's own words.
//
// The rule: /version and /latest already quote the reason the generation recorded for a platform a product
// does not build. /dl answered the same route with a sentence assembled in the worker ("almahdy has no web
// build."), which drops the reason and reads like work nobody has done. On 2026-12-21 the /latest splat on
// the static host landed on /dl, so the reason was thrown away one hop before a person saw it.
//
//   node tests/dl-withheld-answers-the-document.mjs [--worker path]
// Exit 0 all cases landed, 1 a case landed wrong, 3 could not measure.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const SRC = args.includes('--worker') ? args[args.indexOf('--worker') + 1] : 'tools/release/datum-dl-worker/worker.js';
const ORIGIN = 'https://aethon-dl.example.workers.dev';
if (!fs.existsSync(SRC)) { console.log('COULD-NOT-MEASURE the worker source could not be read at ' + SRC); process.exit(3); }

let failures = 0;
const ok = (cond, name, detail) => {
  if (!cond) { failures++; console.log('FAIL  ' + name + ' :: ' + (detail === undefined ? '' : String(detail))); }
  else console.log('pass  ' + name + (detail === undefined ? '' : ' :: ' + String(detail)));
};

const APK = {
  state: 'build', version: '1.0.32', tag: 'almahdy-android-v1.0.32', file: 'Almahdy-Android-1.0.32-release.apk',
  published: '2026-12-20T15:00:00Z', sha256: 'c'.repeat(64),
};
const REASON = 'The yard app is available only for Android.';
const document = {
  products: {
    almahdy: {
      product: 'almahdy',
      platforms: { android: APK },
      unavailable: {
        web: { state: 'withheld', status: 'not_available', code: 'android_only', kind: 'product_decision', reason: REASON,
               fallback: { platform: 'android', file: APK.file, route: '/latest/almahdy/android' } },
        windows: { state: 'withheld', status: 'not_available', code: 'android_only', kind: 'product_decision', reason: REASON },
      },
    },
  },
};

globalThis.fetch = async (input) => {
  const u = new URL(typeof input === 'string' ? input : input.url);
  if (u.pathname.endsWith('/versions.json')) return new Response(JSON.stringify(document), { status: 200, headers: { 'content-type': 'application/json' } });
  return new Response(JSON.stringify({ message: 'upstream must not be asked on this path' }), { status: 403, headers: { 'content-type': 'application/json' } });
};
globalThis.caches = { default: { match: async () => undefined, put: async () => undefined } };

const tmp = path.join(os.tmpdir(), 'dl-withheld-' + process.pid + '.mjs');
fs.writeFileSync(tmp, fs.readFileSync(SRC, 'utf8'));
const worker = (await import('file://' + tmp)).default;
const ask = async (p) => {
  const res = await worker.fetch(new Request(ORIGIN + p), {}, { waitUntil() {} });
  let json = null;
  try { json = JSON.parse(await res.clone().text()); } catch (e) { json = null; }
  return { status: res.status, location: res.headers.get('location'), json, text: JSON.stringify(json || {}) };
};

// 1. A withheld row is answered with the document: the state, the code, the kind and the reason.
for (const os of ['web', 'windows']) {
  const r = await ask('/dl/almahdy/' + os);
  ok(r.status === 404, '/dl/almahdy/' + os + ' is a refusal', r.status);
  ok(r.json && r.json.state === 'withheld', 'and quotes the state the document recorded', r.json && r.json.state);
  ok(r.json && r.json.code === 'android_only', 'and the code the generation gave', r.json && r.json.code);
  ok(r.text.includes(REASON), 'and the reason itself, not a sentence written in the worker', r.text.slice(0, 120));
  ok(!/has no web build|has no windows build/.test(r.text), 'and not the bare "has no <os> build" sentence it used to answer');
}

// 2. A platform with no build and no recorded reason keeps the old answer: the worker repeats no reason it
//    does not have, because "no row" and "we do not offer this, here is why" are different answers.
{
  const r = await ask('/dl/almahdy/linux');
  ok(r.status === 404, '/dl/almahdy/linux is a refusal', r.status);
  ok(r.json && r.json.error === 'not_available', 'and says not_available, as before', r.json && r.json.error);
  ok(/has no linux build\./.test(r.text), 'with the sentence this file still owns, because the document carries no reason for it', r.text.slice(0, 100));
}

// 3. A platform that does have a build is untouched: same 302, same file.
{
  const r = await ask('/dl/almahdy/android');
  ok(r.status === 302, '/dl/almahdy/android still redirects', r.status);
  ok(r.location && r.location.includes(APK.file), 'to the file the document names', r.location);
}

if (failures) { console.log('\nFAILED: ' + failures + ' case(s)'); process.exit(1); }
console.log('\nOK: a withheld platform is answered with the document, a platform with no reason keeps its sentence, and a build row is unchanged');
