#!/usr/bin/env node
/* What EON's sign-in return does with the navigation back, decided without a phone and without a password.
 *
 * The Java component is not compiled here (no Android SDK in this environment), so this file does two
 * things and says which is which:
 *
 *   MODEL   applies the decision rule to a table of callback URLs, and checks the call the component
 *           would make carries the code and the state that arrived, byte for byte, including a code
 *           built to break out of a string literal.
 *   LOCK    fails if the shipped source stops matching the rule being modelled: the guards, their
 *           order, the two parameter names, the escaping call. A change to the Java that this file does
 *           not know about is a red run, not a silent divergence.
 *
 * NOT PROVEN HERE: the Android runtime (no build), the shared handler's own exchange (needs a real
 * code), and that the person ends up signed in (needs a password). Those are named, not implied.
 */
import fs from 'node:fs';
import vm from 'node:vm';

const PLUGIN = 'eon-android-src/android/app/src/main/java/com/aethon/capacitor/signin/SigninReturnPlugin.java';
const SHARED = 'tools/android/signin-return/SigninReturnPlugin.java';
const CONFIG = 'eon-android-src/capacitor.config.json';
const ASSETS = 'eon-android-src/android/app/src/main/assets/capacitor.config.json';
const MAIN = 'eon-android-src/android/app/src/main/java/com/aethon/eon/MainActivity.java';
const PAGE = 'eon-android-src/www/index.html';

const src = fs.readFileSync(PLUGIN, 'utf8');
let bad = 0;
const check = (name, ok, detail = '') => { console.log((ok ? 'ok   ' : 'FAIL ') + name + (detail ? '  ' + detail : '')); if (!ok) bad++; };

/* ---- LOCK: the shipped source still implements the rule modelled below ---- */
const locks = [
  ['https only', 'if (!"https".equals(url.getScheme())) return null;'],
  ['host must match the configured redirect host', 'if (!redirectHost.equals(url.getHost())) return null;'],
  ['path must match exactly', 'if (!path.equals(redirectPath)) return null;'],
  ['code is read from the query', 'String code = url.getQueryParameter("code");'],
  ['state is read from the query', 'String state = url.getQueryParameter("state");'],
  ['an error is passed to the page, not swallowed', 'String error = url.getQueryParameter("error");'],
  ['the code is escaped, never concatenated raw', 'JSObject.quote(code)'],
  ['the state is escaped too', 'JSObject.quote(state == null ? "" : state)'],
  ['the callback page is blocked, not loaded', 'return true;'],
  ['a navigation with neither code nor error is left alone', 'return null;'],
];
for (const [name, needle] of locks) check('source: ' + name, src.includes(needle));

/* order matters: scheme, then host, then path, then parameters */
const order = ['url.getScheme()', 'url.getHost()', 'url.getPath()', 'getQueryParameter("code")'].map((s) => src.indexOf(s));
check('source: guards run scheme, host, path, then the query', order.every((n, i) => i === 0 || n > order[i - 1]), order.join(','));
check('plugin is byte-identical to the shared component', fs.readFileSync(PLUGIN, 'utf8') === fs.readFileSync(SHARED, 'utf8'));

/* ---- MODEL: the rule, applied to a table ---- */
const HOST = 'aethon-eon.pages.dev', PATH = '/auth';
function decide(href, configured = true) {
  if (!configured) return { blocked: false, js: null };
  let u; try { u = new URL(href); } catch { return { blocked: false, js: null }; }
  if (u.protocol !== 'https:') return { blocked: false, js: null };
  if (u.hostname !== HOST) return { blocked: false, js: null };
  if (u.pathname !== PATH) return { blocked: false, js: null };
  const code = u.searchParams.get('code');
  const state = u.searchParams.get('state');
  const error = u.searchParams.get('error');
  if (error !== null) return { blocked: true, js: 'window.DatumOAuth&&window.DatumOAuth.finishFailed&&window.DatumOAuth.finishFailed({"error":' + JSON.stringify(error) + '})' };
  if (code) return { blocked: true, js: 'window.DatumOAuth&&window.DatumOAuth.finishCode(' + JSON.stringify(code) + ',' + JSON.stringify(state === null ? '' : state) + ')' };
  return { blocked: false, js: null };
}

/* Run the JS the component would inject, against a page that records what it is handed. */
function drive(js) {
  const seen = { finishCode: [], finishFailed: [] };
  const ctx = { window: null, JSON };
  ctx.window = { DatumOAuth: {
    finishCode: (code, state) => seen.finishCode.push([code, state]),
    finishFailed: (d) => seen.finishFailed.push(d),
  } };
  vm.createContext(ctx);
  vm.runInContext(js, ctx);
  return seen;
}

const cases = [
  ['the registered callback with a code', 'https://aethon-eon.pages.dev/auth?code=abc123&state=st-9', true],
  ['a provider refusal', 'https://aethon-eon.pages.dev/auth?error=access_denied&state=st-9', true],
  ['the same page with no parameters', 'https://aethon-eon.pages.dev/auth', false],
  ['a different path on the callback host', 'https://aethon-eon.pages.dev/auth/index.html?code=abc', false],
  ['a different host', 'https://datumhq.pages.dev/auth?code=abc', false],
  ['plain http', 'http://aethon-eon.pages.dev/auth?code=abc', false],
  ['a host that only ends with ours', 'https://aethon-eon.pages.dev.evil.test/auth?code=abc', false],
  ['the app\'s own page', 'https://localhost/index.html', false],
];
for (const [name, href, wantBlocked] of cases) {
  const d = decide(href);
  check('rule: ' + name + (wantBlocked ? ' -> blocked' : ' -> left alone'), d.blocked === wantBlocked, href);
}

/* The code and state arrive intact, including a code that would break a naive string literal. */
const nasty = ['plain-CODE_1', 'a"b', "a'b", 'a\\b', '</script><img src=x>', 'line\nbreak'];
for (const code of nasty) {
  const href = 'https://aethon-eon.pages.dev/auth?code=' + encodeURIComponent(code) + '&state=' + encodeURIComponent('s"1');
  const d = decide(href);
  let seen;
  try { seen = drive(d.js); } catch (e) { seen = { finishCode: [], err: String(e) }; }
  check('hand-off: ' + JSON.stringify(code) + ' arrives intact',
    seen.finishCode.length === 1 && seen.finishCode[0][0] === code && seen.finishCode[0][1] === 's"1',
    seen.err || JSON.stringify(seen.finishCode));
}

/* A page with no handler must not throw: the component's own guard is what makes that true. */
{
  const ctx = { window: {}, JSON }; vm.createContext(ctx);
  let threw = null;
  try { vm.runInContext(decide('https://aethon-eon.pages.dev/auth?code=x&state=y').js, ctx); } catch (e) { threw = String(e); }
  check('a page with no DatumOAuth is a no-op, not a crash', threw === null, threw || '');
}

/* ---- the app is actually wired: config, registration, and the handler the page needs ---- */
for (const f of [CONFIG, ASSETS]) {
  const c = JSON.parse(fs.readFileSync(f, 'utf8'));
  const nav = (c.server && c.server.allowNavigation) || [];
  check(f + ': sign-in host allowed inside the WebView', nav.includes('datumhq.pages.dev'), JSON.stringify(nav));
  check(f + ': callback host allowed inside the WebView', nav.includes(HOST), JSON.stringify(nav));
}
const main = fs.readFileSync(MAIN, 'utf8');
check('MainActivity configures the redirect it will intercept', main.includes('SigninReturnPlugin.configure("' + HOST + '", "' + PATH + '")'));
check('MainActivity registers the component', main.includes('registerPlugin(com.aethon.capacitor.signin.SigninReturnPlugin.class)'));
check('registration happens before the bridge is built',
  main.indexOf('registerPlugin(com.aethon.capacitor.signin.SigninReturnPlugin.class)') < main.indexOf('super.onCreate(savedInstanceState)'));
const page = fs.readFileSync(PAGE, 'utf8');
const pin = JSON.parse(fs.readFileSync('tools/release/datum-oauth.pin.json', 'utf8'));
check('the app page loads the single pinned handler', page.includes(pin.url + '?v=' + pin.v), pin.url + '?v=' + pin.v);
check('the handler is loaded before the account control that drives it',
  page.indexOf('<script src="' + pin.url + '?v=' + pin.v + '"') < page.indexOf('<script src="https://datumhq.pages.dev/datum-account.js"'));

console.log(bad === 0 ? '\nall checks held' : '\n' + bad + ' check(s) failed');
process.exit(bad === 0 ? 0 : 1);
