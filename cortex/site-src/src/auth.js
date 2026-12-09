// Starts the DATUM sign-in: PKCE, state, and the return path, then leaves for the provider.
const CLIENT_ID = 'datum_27d0786c097dcf16';
const AUTHORIZE = 'https://datumhq.pages.dev/api/auth/oauth/datum/authorize';
const b64url = (bytes) => { let s = ''; for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
export async function startDatumSignIn() {
  const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
  try {
    sessionStorage.setItem('cortex.pkce.verifier', verifier);
    sessionStorage.setItem('cortex.pkce.state', state);
    sessionStorage.setItem('cortex.auth.return', location.pathname + location.search + location.hash);
  } catch (e) { /* storage off: the flow still starts, the return page will say why it cannot finish */ }
  const u = new URL(AUTHORIZE);
  u.searchParams.set('response_type', 'code');
  u.searchParams.set('client_id', CLIENT_ID);
  u.searchParams.set('redirect_uri', location.origin + '/auth');
  u.searchParams.set('code_challenge', b64url(digest));
  u.searchParams.set('code_challenge_method', 'S256');
  u.searchParams.set('state', state);
  location.href = u.toString();
}
