import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import worker from '../dist/worker.mjs';

const read = async (url) => JSON.parse(await readFile(new URL(url, import.meta.url), 'utf8'));
const packs = await read('../../sentrix-desk-src/src/ui/i18n-all.json');
const webIndex = await read('../../ident-web/i18n/index.json');
const get = (path) => worker.fetch(new Request(`http://console.test${path}`), {}, {});

const index = await get('/i18n/index.json');
assert.equal(index.status, 200, 'the public index must work without a login or bindings');
assert.match(index.headers.get('content-type'), /^application\/json\b/);
assert.match(index.headers.get('cache-control'), /\bno-cache\b/);
const advertised = await index.json();
assert.deepEqual(advertised, webIndex);
assert.deepEqual(advertised.languages, Object.keys(packs).sort());
const providerKey = 'Continue with {provider}';
for (const code of advertised.languages) {
  const template = packs[code][providerKey];
  assert.equal(typeof template, 'string', `${code}: provider action template is missing`);
  assert.equal(template.split('{provider}').length, 2, `${code}: provider template must include the brand exactly once`);
  const pack = await get(`/i18n/${code}.json`);
  assert.equal(pack.status, 200, `${code} is advertised but did not load`);
  assert.match(pack.headers.get('content-type'), /^application\/json\b/);
  assert.deepEqual(await pack.json(), packs[code], `${code} differs from the canonical pack`);
}
assert.equal((await get('/i18n/not-a-language.json')).status, 404);
console.log(`PASS: ${advertised.languages.length} advertised packs answer anonymously and match the source; an unlisted pack returns 404`);

assert.equal(packs.es[providerKey].replace('{provider}', 'GitHub'), 'Continuar con GitHub');
assert.equal(packs.ja[providerKey].replace('{provider}', 'GitHub'), 'GitHub で続ける');

for (const [locale, pack] of Object.entries(packs)) {
  assert.equal(pack.IDENT, 'IDENT', `${locale}: standalone product name must not be localized`);
  for (const key of Object.keys(pack).filter((k) => /\bIDENT\b/.test(k))) {
    const tokenKey = key.replace(/\bIDENT\b/g, '{product}');
    const template = pack[tokenKey];
    assert.equal(typeof template, 'string', `${locale}: missing named product slot for ${key}`);
    assert.equal(template.split('{product}').length, tokenKey.split('{product}').length, `${locale}: report a lost or duplicated product slot`);
    assert.equal(template.replaceAll('{product}', 'IDENT'), pack[key], `${locale}: corrected legacy copy disagrees with its slot template`);
  }
}
