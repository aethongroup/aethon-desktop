// The notes-to-self store, judged by running the functions that ship rather than a copy of them.
//
// Two things this must prove, and the second is the one main asked for: a warning nobody has seen fire is a warning
// nobody believes. A device with no crypto.subtle cannot encrypt, and the store must then (a) still keep the note and
// (b) raise the flag the thread turns into a visible sentence. The first version of this code returned early and
// stored nothing - a note that looked saved and was gone on reload - which is why the fallback is tested, not assumed.
import fs from 'node:fs';
import path from 'node:path';

const here = path.dirname(new URL(import.meta.url).pathname);
const src = fs.readFileSync(path.join(here, '..', '..', 'alhayat-room', 'app', 'chat.js'), 'utf8');
const from = src.indexOf('  const SELF_CACHE = "ah.self";');
const to = src.indexOf('  function openSelf() {');
if (from < 0 || to < 0) { console.log('FAIL - the store block is not where this test looks for it; the test is reading nothing'); process.exit(1); }
const block = src.slice(from, to);

let fails = 0;
const ok = (c, m) => { if (c) console.log('ok   ' + m); else { console.log('FAIL ' + m); fails++; } };

function harness({ cryptoAvailable }) {
  const store = {};
  const sandbox = {
    localStorage: { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; }, get key() { return 0; } },
    btoa: (s) => Buffer.from(s, 'binary').toString('base64'),
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    TextEncoder, TextDecoder,
    crypto: cryptoAvailable ? globalThis.crypto : undefined,
    token: () => 'token-aaa',
    myName: () => 'student-a',
    paint: () => {},
    api: async () => ({ ok: false }),
    S: { self: [], selfLoaded: false, selfErr: '', selfBusy: false, selfPlain: false },
  };
  const fn = new Function(...Object.keys(sandbox), block + '; return { cacheSelf, loadSelf, decSelf, selfCacheKey, S, get plain(){ return S.selfPlain } };');
  return { api: fn(...Object.values(sandbox)), store };
}

// 1. With crypto: an envelope, no plaintext, and it comes back.
{
  const h = harness({ cryptoAvailable: true });
  h.api.S.self = [{ id: 'l1', text: 'فكرة https://example.com/p', at: new Date().toISOString(), local: true }];
  h.api.cacheSelf();
  await new Promise((r) => setTimeout(r, 800));
  const blob = h.store[h.api.selfCacheKey()] || '';
  ok(blob.startsWith('v1:'), 'with crypto, the note is stored as an encrypted envelope');
  ok(!blob.includes('example.com') && !blob.includes('فكرة'), 'with crypto, no plaintext is in storage');
  ok(!(h.api.selfCacheKey() + '.plain' in h.store), 'with crypto, the plain fallback is not used');
  const back = await h.api.decSelf(blob);
  ok(back.length === 1 && back[0].text.includes('example.com'), 'with crypto, it decrypts back to the same note');
}

// 2. Without crypto: the note is still kept, plainly, and the flag that shows the warning is set.
{
  const h = harness({ cryptoAvailable: false });
  h.api.S.self = [{ id: 'l2', text: 'نوت من غير تشفير', at: new Date().toISOString(), local: true }];
  h.api.cacheSelf();
  await new Promise((r) => setTimeout(r, 300));
  const plainKey = h.api.selfCacheKey() + '.plain';
  ok(plainKey in h.store, 'without crypto, the note is still written to storage rather than dropped');
  ok((h.store[plainKey] || '').includes('نوت'), 'without crypto, the stored copy is the note itself');
  await h.api.loadSelf();
  ok(h.api.plain === true, 'without crypto, the flag the thread turns into the visible warning is set');
  ok(h.api.S.self.length === 1, 'without crypto, the note loads back');
}

// 3. With crypto and nothing stored: no warning is raised for a device that can encrypt.
{
  const h = harness({ cryptoAvailable: true });
  await h.api.loadSelf();
  ok(h.api.plain === false, 'with crypto and no notes yet, the warning flag stays false');
}

// 4. The sentence the flag produces exists in all three languages.
for (const lang of ['self_plain']) {
  const n = (src.match(new RegExp(lang + ':', 'g')) || []).length;
  ok(n >= 3, 'the plain-storage sentence exists in Arabic, English and French (' + n + ' found)');
}

// 5. THE SEARCH, JUDGED BY RUNNING THE LINES THAT SHIP. "Finding it again is half the feature": a list that can
// only be scrolled stops being a place to put links at about forty notes. The two lines that decide it are sliced
// out of chat.js and run against a sandbox, so this is the shipping predicate and not a copy of it.
function searchHarness() {
  const from = src.indexOf('    const q = String(S.selfQ || "").trim().toLowerCase();');
  const end = src.indexOf('    const notes = shown.map(');
  if (from < 0 || end < 0 || end < from) { console.log('FAIL - the search lines are not where this test looks for them; the test is reading nothing'); process.exit(1); }
  const lines = src.slice(from, end);
  // THE SLICE MUST PROVE IT SLICED SOMETHING. A refactor that moves the boundary makes this slice empty, and an
  // empty predicate answers "nothing matched" to every search - which is exactly what case 5 asserts. So the
  // emptiness a broken slice produces would satisfy the negative case and the whole unit would go green against
  // nothing. These three checks run before the cases and fail loudly if the slice is not the search.
  if (lines.trim().length < 60 || !lines.includes('S.selfQ') || !lines.includes('indexOf(q)')) {
    console.log('FAIL - the search slice found nothing usable in chat.js (' + lines.trim().length + ' characters); the cases below would be proving an empty function, so this unit fails here instead');
    process.exit(1);
  }
  console.log('ok   the search slice carries the predicate (' + lines.trim().split('\n').length + ' lines, ' + lines.trim().length + ' characters)');
  const sandbox = { S: { self: [], selfQ: '' } };
  const fn = new Function('S', lines + '; return shown;');
  return { run: (notes, q) => { sandbox.S.self = notes; sandbox.S.selfQ = q; return fn(sandbox.S); } };
}
{
  const sh = searchHarness();
  const notes = [
    { id: 'n1', text: 'فكرة https://example.com/p', at: new Date().toISOString() },
    { id: 'n2', text: 'prompt for the design lesson', at: new Date().toISOString() },
  ];
  // 3. a search for the note's own text finds it - and finds only it
  const hit = sh.run(notes, 'example.com');
  ok(hit.length === 1 && hit[0].id === 'n1', 'searching for a note\'s own text returns that note');
  ok(sh.run(notes, 'PROMPT').length === 1, 'the search is case-insensitive');
  ok(sh.run(notes, '').length === 2, 'an empty search shows everything rather than nothing');
  // 5. THE NEGATIVE: with the note genuinely absent the search returns nothing, so case 3 cannot pass on a
  //    predicate that always finds something.
  ok(sh.run(notes, 'كلمة-مش-موجودة-خالص').length === 0, 'a search that matches nothing returns nothing');
  ok(sh.run([], 'example.com').length === 0, 'with no notes at all the search returns nothing');
}
// 6. THE SURFACE IS THERE TO TYPE INTO AND TO SEARCH FROM, by the ids the page gives them.
{
  ok(/id="ahSelfSearch"/.test(src), 'the notes thread carries the search input the student types into');
  ok(/id="ahSelfMsg"/.test(src), 'the notes composer carries the field the student types into (#ahSelfMsg)');
  // the warning is not just a flag: the thread prints the sentence when the flag is set, and prints nothing when
  // it is not. Both halves are asserted, because a warning nobody has seen fire is a warning nobody believes.
  ok(/S\.selfPlain \? `<div class="ah-att-err">\$\{t\("self_plain"\)\}<\/div>` : ""/.test(src),
     'the thread turns the plain-storage flag into the visible warning sentence');
}

console.log(fails === 0 ? 'self-notes-store: all cases ok' : 'self-notes-store: ' + fails + ' case(s) failed');
process.exit(fails ? 1 : 0);
