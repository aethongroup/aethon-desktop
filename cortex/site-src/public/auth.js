/* The OAuth redirect target for CORTEX (public client of the DATUM provider, PKCE only).
   It runs in four steps and every failure says which URL failed and what it returned, because a
   spinner is not an answer: the provider's token route has been missing from production once. */
const CLIENT_ID = 'datum_27d0786c097dcf16';
const REDIRECT_URI = location.origin + '/auth';
const TOKEN_URL = 'https://datumhq.pages.dev/api/auth/oauth/datum/token';
const USERINFO_URL = 'https://datumhq.pages.dev/api/auth/oauth/datum/userinfo';
const K_VERIFIER = 'cortex.pkce.verifier';
const K_STATE = 'cortex.pkce.state';
const K_RETURN = 'cortex.auth.return';
const SESSION_KEY = 'omni.account';

const msg = (t, bad) => { const el = document.getElementById('msg'); el.textContent = t; el.className = bad ? 'bad' : ''; };
const back = () => { let to = '/'; try { to = sessionStorage.getItem(K_RETURN) || '/'; } catch {} try { sessionStorage.removeItem(K_RETURN); } catch {} location.replace(to); };

function b64url(bytes) {
  let s = '';
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function randomVerifier() {
  const a = new Uint8Array(48);
  crypto.getRandomValues(a);
  return b64url(a); // 64 chars, unreserved, inside the 43..128 the spec allows
}
async function challengeFor(verifier) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  return b64url(d);
}
async function describe(res, url) {
  let body = '';
  try { body = (await res.text()).slice(0, 200); } catch {}
  return `${url} returned ${res.status}${res.statusText ? ' ' + res.statusText : ''}${body ? ' — ' + body : ''}`;
}

async function exchange(code, verifier) {
  const form = new URLSearchParams({
    grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI, client_id: CLIENT_ID, code_verifier: verifier,
  });
  let res;
  try { res = await fetch(TOKEN_URL, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: form }); }
  catch (e) { msg('The token endpoint could not be reached: ' + TOKEN_URL + ' (' + e.message + ')', true); return; }
  if (!res.ok) { msg('Sign-in failed at the token step. ' + await describe(res, TOKEN_URL), true); return; }
  let tok;
  try { tok = await res.json(); } catch { msg('The token endpoint answered 200 but not JSON: ' + TOKEN_URL, true); return; }
  if (!tok || !tok.access_token) { msg('The token endpoint answered without an access_token: ' + TOKEN_URL, true); return; }

  msg('Confirming your account…');
  let ui;
  try { ui = await fetch(USERINFO_URL, { headers: { authorization: 'Bearer ' + tok.access_token } }); }
  catch (e) { msg('The userinfo endpoint could not be reached: ' + USERINFO_URL + ' (' + e.message + ')', true); return; }
  if (!ui.ok) { msg('Sign-in failed at the userinfo step. ' + await describe(ui, USERINFO_URL), true); return; }
  /* The account is the identity this session is stored under. A 200 whose body is not an account - the
     app's own HTML shell, a proxy page - is not a session: stop before writing one to the store, because
     the next cold start reads that store and would believe it. */
  let user = null;
  try { const text = await ui.text(); const parsed = JSON.parse(text || '{}'); user = parsed && typeof parsed === 'object' ? parsed : null; } catch { user = null; }
  if (!user || !(user.sub || user.id || user.email)) { msg('The userinfo endpoint answered without an account: ' + USERINFO_URL, true); return; }

  /* The session is stored the way the rest of CORTEX stores state: one JSON value under the omni.
     prefix, plus the store's own change event so any open screen reacts. */
  const session = { user, accessToken: tok.access_token, scope: tok.scope || '', at: Date.now(), expiresIn: tok.expires_in || null };
  try {
    localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    document.dispatchEvent(new CustomEvent('omni:store:account'));
  } catch { msg('Signed in, but this browser refused to store the session.', true); return; }
  msg('Signed in. Returning to CORTEX…');
  setTimeout(back, 400);
}

(async () => {
  const q = new URLSearchParams(location.search);
  const err = q.get('error');
  const code = q.get('code');
  const state = q.get('state');
  // The code comes out of the address bar before anything else runs, so it cannot be copied out of
  // history or a shared screenshot.
  if (err || code || state) { try { history.replaceState(null, '', REDIRECT_URI); } catch {} }

  if (err) {
    msg('The provider refused the sign-in: ' + err + (q.get('error_description') ? ' — ' + q.get('error_description') : ''), true);
    return;
  }
  if (!code) { msg('This page is the sign-in return for CORTEX. There is no code in the link, so there is nothing to finish. Start again from the Sign in button.', true); return; }

  let verifier = '', saved = '';
  try { verifier = sessionStorage.getItem(K_VERIFIER) || ''; saved = sessionStorage.getItem(K_STATE) || ''; } catch {}
  try { sessionStorage.removeItem(K_VERIFIER); sessionStorage.removeItem(K_STATE); } catch {}
  if (!verifier) { msg('This browser has no PKCE verifier for this attempt, so the code cannot be redeemed. Start again from the Sign in button.', true); return; }
  if (!saved || saved !== state) { msg('The state in the link does not match the one this browser started with, so the sign-in was not used. Start again from the Sign in button.', true); return; }
  await exchange(code, verifier);
})();
