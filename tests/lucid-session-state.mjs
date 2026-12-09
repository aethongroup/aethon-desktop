/* What LUCID's header says about the session, and what it says it from.
 *
 * Measured on 9 December, in a real browser with a real token: a completed DATUM round trip left a valid
 * aethon_token in localStorage - proved valid against /api/auth/oauth/datum/userinfo - and the header still
 * read "Sign in" ("Se connecter" on the French page).
 *
 * Four cases, and the last two are the ones that make the others worth anything:
 *   signed out    no token at all: the control says sign in.
 *   valid token   aethon_token present and the provider answers who it belongs to: signed in.
 *   garbage       aethon_token present and the provider refuses it: sign in, NOT signed in.
 *   round trip    the callback page's own path: /auth?code=... with a stored PKCE verifier, the provider
 *                 answering the exchange, and the page left to do what it does for a real sign-in. This is
 *                 the case that was measured broken, so it is a case here rather than a manual check.
 *
 * The provider is answered by this test, so no real credential is needed and nothing is spent. What is
 * measured is LUCID's read side: whether it asks the provider, whether it sends the token it holds, and
 * whether the control follows the answer.
 *
 *   node tests/lucid-session-state.mjs            (must pass)
 *   node tests/lucid-session-state.mjs --fault    (must fail: the page is made to announce a session it never
 *                                                  verified, and the garbage case has to notice)
 *   node tests/lucid-session-state.mjs --url http://127.0.0.1:8788
 */
import puppeteer from 'puppeteer';

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const fault = args.includes('--fault');
const base = opt('url', 'https://lucid-aethon.pages.dev').replace(/\/$/, '');
const origin = new URL(base).origin;
const EMAIL = 'abdelrhman@example.com';
const VALID = 'test-token-valid';

const browser = await puppeteer.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: 'new',
  args: ['--no-sandbox', '--disable-gpu', '--window-size=412,900'],
});
const page = await browser.newPage();
await page.setViewport({ width: 412, height: 900 });

// mode: 'valid' | 'garbage' | 'roundtrip'
let mode = 'valid';
const seen = { me: [], userinfo: [], token: [] };
const CORS = {
  'access-control-allow-origin': origin,
  'access-control-allow-headers': 'authorization,content-type',
  'access-control-allow-methods': 'GET,POST,OPTIONS',
};
await page.setRequestInterception(true);
page.on('request', (req) => {
  const url = req.url();
  const cors = { ...CORS };
  if (req.method() === 'OPTIONS' && /datumhq\.pages\.dev\/api\//.test(url)) {
    return req.respond({ status: 204, headers: cors, body: '' });
  }
  if (url.includes('/api/auth/me')) {
    seen.me.push(req.headers()['authorization'] || '');
    // The real server answers no_session for an OAuth access token, by design. That refusal is what makes
    // the read side fall through to userinfo, so the test reproduces it rather than smoothing it over.
    return req.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: false, error: 'no_session' }) });
  }
  if (url.includes('/api/auth/oauth/datum/userinfo')) {
    seen.userinfo.push(req.headers()['authorization'] || '');
    if (mode === 'noemail') {
      // The provider confirms the token but carries no address - the shape the live userinfo answer had when
      // this was measured: a sub and a client_id, no email. A session is a session.
      return req.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: true, sub: '7a8ade19fbef7261', client_id: 'datum_0bcb0c53b9552345' }) });
    }
    if (mode === 'garbage') {
      return req.respond({ status: 401, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: false, error: 'invalid_token' }) });
    }
    return req.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: true, sub: '7a8ade19fbef7261', email: EMAIL }) });
  }
  if (url.includes('/api/auth/oauth/datum/token')) {
    seen.token.push(req.postData() || '');
    return req.respond({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ access_token: VALID, token_type: 'Bearer', expires_in: 3600 }) });
  }
  return req.continue();
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const record = (name, ok, detail) => { results.push({ name, ok, detail }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name} - ${detail}`); };

// The account control's own words: the shared script sets aria-label to the account label when signed in and
// to the sign-in label when not, so this reads the state the way the script itself declares it.
const readControl = () => page.evaluate(() => {
  const b = document.getElementById('datumAccountBtn');
  if (!b) return { present: false };
  return { present: true, label: (b.getAttribute('aria-label') || '').trim(), text: (b.textContent || '').trim() };
});
const signedIn = (c) => /DATUM account|حساب DATUM/.test(c.label || '');
const signedOut = (c) => /Sign in|تسجيل الدخول/.test(c.label || '');

async function settle() {
  for (let i = 0; i < 40; i++) {
    const c = await readControl();
    if (c.present && (signedIn(c) || signedOut(c))) return c;
    await sleep(250);
  }
  return await readControl();
}
const settleSignedIn = async () => {
  for (let i = 0; i < 40; i++) {
    const c = await readControl();
    if (c.present && signedIn(c)) return c;
    await sleep(250);
  }
  return await readControl();
};

async function visit(path = '/') {
  await page.goto(base + path + (path.includes('?') ? '&' : '?') + 'cb=' + Date.now(), { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(4000);
}

// 1. signed out -----------------------------------------------------------------------------------------
mode = 'valid';
await visit('/');
await page.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (e) {} });
await page.reload({ waitUntil: 'domcontentloaded' });
await sleep(4000);
let c = await settle();
record('signed out: no token', c.present && signedOut(c), `control says "${c.label}"`);

// 2. a valid token --------------------------------------------------------------------------------------
seen.me.length = 0; seen.userinfo.length = 0;
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('aethon_token', 'test-token-valid');
});
await page.reload({ waitUntil: 'domcontentloaded' });
await sleep(6000);
c = await settle();
record('valid token: signed in', c.present && signedIn(c), `control says "${c.label}" / "${c.text}"`);
const askedWithToken = seen.userinfo.filter((a) => a.includes('test-token-valid'));
record('valid token: the token LUCID holds is the token it asked with', askedWithToken.length > 0,
  seen.userinfo.length ? `${seen.userinfo.length} userinfo request(s), ${askedWithToken.length} carrying the stored token` : 'no userinfo request at all');
const stale = await page.evaluate(() => localStorage.getItem('aethon_auth_v1'));
record('valid token: no second session key is involved', stale === null, `aethon_auth_v1 is ${stale === null ? 'absent' : 'present'}`);

// 3. a garbage token ------------------------------------------------------------------------------------
mode = 'garbage';
seen.userinfo.length = 0;
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('aethon_token', 'garbage-token');
});
if (fault) {
  // The fault: announce a session nobody verified, which is what a control reading the presence of a token
  // instead of its answer does. The garbage case has to go red on this, or the valid case proves nothing.
  await page.evaluate(() => {
    try { window.dispatchEvent(new CustomEvent('datum-auth', { detail: { email: 'fault@example.com' } })); } catch (e) {}
  });
}
await page.reload({ waitUntil: 'domcontentloaded' });
await sleep(6000);
if (fault) {
  await page.evaluate(() => {
    try { window.dispatchEvent(new CustomEvent('datum-auth', { detail: { email: 'fault@example.com' } })); } catch (e) {}
  });
  await sleep(800);
}
c = await settle();
record('garbage token: signed out', c.present && signedOut(c), `control says "${c.label}" / "${c.text}"`);

// 3b. a session the provider confirms without an address ------------------------------------------------
mode = 'noemail';
seen.userinfo.length = 0;
await page.evaluate(() => {
  localStorage.clear();
  localStorage.setItem('aethon_token', 'test-token-valid');
});
await page.reload({ waitUntil: 'domcontentloaded' });
await sleep(6000);
c = await settle();
record('no email in the answer: still signed in', c.present && signedIn(c), `control says "${c.label}" / "${c.text}"`);

// 4. the round trip the callback page runs --------------------------------------------------------------
mode = 'roundtrip';
seen.token.length = 0; seen.userinfo.length = 0;
await visit('/');
await page.evaluate(() => {
  localStorage.clear();
  sessionStorage.setItem('datum_oauth_pending', JSON.stringify({
    v: 'test-verifier-0123456789abcdef', s: 'test-state-abc', o: location.origin, next: '/',
  }));
});
await page.goto(base + '/auth?code=test-code&state=test-state-abc', { waitUntil: 'domcontentloaded', timeout: 60000 });
await sleep(7000);
const after = await settleSignedIn();
const where = await page.evaluate(() => location.pathname);
const stored = await page.evaluate(() => localStorage.getItem('aethon_token'));
record('round trip: the page exchanged the code', seen.token.length > 0, `${seen.token.length} token request(s)`);
record('round trip: the token is stored', stored === VALID, `aethon_token is ${stored === null ? 'absent' : (stored === VALID ? 'the token the provider issued' : 'something else')}`);
record('round trip: the header says signed in afterwards', after.present && signedIn(after),
  `control says "${after.label}" / "${after.text}" on ${where}`);

await browser.close();

const failed = results.filter((r) => !r.ok);
console.log('');
if (fault) {
  if (failed.length === 0) { console.log('FAIL: --fault planted a session nobody verified and every case still passed, so these checks cannot go red'); process.exit(1); }
  console.log(`PASS (fault detected): ${failed.map((f) => f.name).join(', ')} went red as it must`);
  process.exit(0);
}
if (failed.length) { console.log(`FAIL: ${failed.length} of ${results.length} case(s) wrong`); process.exit(1); }
console.log(`PASS: the control follows the session - signed out without a token, signed in with one the provider accepts, signed out with one it refuses, and signed in after the callback page's own round trip (${results.length} checks)`);
