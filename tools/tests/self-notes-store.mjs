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

console.log(fails === 0 ? 'self-notes-store: all cases ok' : 'self-notes-store: ' + fails + ' case(s) failed');
process.exit(fails ? 1 : 0);
