// v5.162.45 - tn() picks the form for the count, and a pack missing that form falls back to English.
//
// The six strings this release fixed all had the same shape: a count and a noun that never agreed
// ("Verified 1 event(s)"). Fixing six strings fixes six sentences; tn() is what stops the seventh
// being written, so it is the thing that has to hold. This fixture drives the real module with a
// small pack and asserts the two ways it can be wrong: the form chosen for the count, and what
// happens when the pack only carries one of the two forms.
import assert from 'node:assert/strict';

const PACK = {
  '1 update found.': '1 Aktualisierung gefunden.',
  'updates found.': 'Aktualisierungen gefunden.',
  // Deliberately absent: the singular of this pair, so the fallback path is exercised below.
  'no pack carries this one.': 'kein Pack hat diesen Satz.',
};

globalThis.fetch = async (url) => {
  const body = String(url).endsWith('index.json') ? { languages: [{ code: 'en' }, { code: 'de' }, { code: 'ar' }] } : PACK;
  return { ok: true, status: 200, text: async () => JSON.stringify(body), json: async () => body };
};
globalThis.document = { documentElement: {}, dispatchEvent() {} };
globalThis.CustomEvent = class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } };

const { t, tn, setLang, currentLang } = await import('../src/i18n.js');

let checks = 0;
const ok = (label, fn) => { fn(); checks++; console.log('  ok  ' + label); };

const loaded = await setLang('de', false, true);
assert.equal(loaded, true, 'setLang did not load the test pack');
assert.equal(currentLang(), 'de');

ok('one takes the singular form, and it is the translated one', () => {
  assert.equal(tn(1, '1 update found.', 'updates found.'), PACK['1 update found.']);
  assert.notEqual(tn(1, '1 update found.', 'updates found.'), PACK['updates found.']);
});

ok('two and zero take the plural form, and zero is a plural', () => {
  assert.equal(tn(2, '1 update found.', 'updates found.'), PACK['updates found.']);
  assert.equal(tn(0, '1 update found.', 'updates found.'), PACK['updates found.']);
  assert.equal(tn('1', '1 update found.', 'updates found.'), PACK['1 update found.'], 'a count that arrives as a string still reads as one');
});

ok('a pack without the chosen form answers in English instead of printing nothing', () => {
  assert.equal(tn(2, 'a form no pack has.', 'no pack carries this one.'), PACK['no pack carries this one.']);
  assert.equal(tn(1, 'a form no pack has.', 'no pack carries this one.'), 'a form no pack has.');
  assert.equal(tn(1, 'a form no pack has.', 'no pack carries this one.').includes('('), false);
});

ok('the rule holds without a pack at all, which is the English page', async () => {
  await setLang('en', false, true);
  assert.equal(tn(1, 'one thing', 'many things'), 'one thing');
  assert.equal(tn(3, 'one thing', 'many things'), 'many things');
});

console.log(`v5.162.45 tn() tests: ${checks} groups passed`);
