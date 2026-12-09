/* LUCID as a public DATUM OAuth client: authorization code with PKCE, no secret.
 *
 * Loaded before anything else that touches the session. It owns the callback: on /auth?code=... it
 * takes the code out of the URL, exchanges it, and stores the session in the same two keys the rest of
 * the app reads, so no second store appears.
 *
 * Endpoints from the client registration (client_id datum_0bcb0c53b9552345, redirect
 * https://lucid-aethon.pages.dev/auth, scope identify). PKCE S256 is required by the provider: a public
 * client that starts a flow without a challenge is refused, and so is a token exchange with no verifier,
 * both measured by the accounts agent. begin() still refuses to redirect if a URL is ever blanked, so a
 * future change cannot send someone to a guessed path.
 */
(function () {
  var CLIENT_ID = 'datum_0bcb0c53b9552345';
  var REDIRECT = 'https://lucid-aethon.pages.dev/auth';
  var AUTHORIZE = 'https://datumhq.pages.dev/api/auth/oauth/datum/authorize';
  var TOKEN = 'https://datumhq.pages.dev/api/auth/oauth/datum/token';
  var USERINFO = 'https://datumhq.pages.dev/api/auth/oauth/datum/userinfo';
  var K_VERIFIER = 'lucid.pkce.v', K_STATE = 'lucid.pkce.s';

  var unreserved = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~';
  function randomString(n) {
    var out = '', buf = new Uint8Array(n);
    (window.crypto || window.msCrypto).getRandomValues(buf);
    for (var i = 0; i < n; i++) out += unreserved[buf[i] % unreserved.length];
    return out;
  }
  function b64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  /* S256 challenge: base64url of the SHA-256 of the verifier, padding stripped. */
  function challenge(verifier) {
    var data = new TextEncoder().encode(verifier);
    return crypto.subtle.digest('SHA-256', data).then(function (d) { return b64url(new Uint8Array(d)); });
  }

  function begin() {
    if (!AUTHORIZE) return Promise.reject(new Error('authorize url not configured'));
    var verifier = randomString(64), state = randomString(32);
    try { sessionStorage.setItem(K_VERIFIER, verifier); sessionStorage.setItem(K_STATE, state); } catch (e) {}
    return challenge(verifier).then(function (c) {
      var u = AUTHORIZE + (AUTHORIZE.indexOf('?') > -1 ? '&' : '?') +
        'response_type=code' +
        '&scope=' + encodeURIComponent('identify') +
        '&client_id=' + encodeURIComponent(CLIENT_ID) +
        '&redirect_uri=' + encodeURIComponent(REDIRECT) +
        '&state=' + encodeURIComponent(state) +
        '&code_challenge=' + encodeURIComponent(c) +
        '&code_challenge_method=S256';
      location.href = u;
    });
  }

  function clearUrl() {
    try { history.replaceState(null, '', location.pathname); } catch (e) {}
  }

  /* Returns a promise of {ok, email} or {ok:false, error}. Never retries with the same values: a spent
     code and a mismatched state both need a fresh attempt. */
  function finish() {
    var q = new URLSearchParams(location.search);
    var code = q.get('code'), state = q.get('state'), err = q.get('error');
    if (!code && !err) return Promise.resolve({ ok: false, error: 'no code' });
    clearUrl();
    if (err) return Promise.resolve({ ok: false, error: err });
    var verifier = '', want = '';
    try { verifier = sessionStorage.getItem(K_VERIFIER) || ''; want = sessionStorage.getItem(K_STATE) || ''; } catch (e) {}
    if (!verifier || !want || state !== want) return Promise.resolve({ ok: false, error: 'state mismatch' });
    try { sessionStorage.removeItem(K_VERIFIER); sessionStorage.removeItem(K_STATE); } catch (e) {}
    if (!TOKEN) return Promise.resolve({ ok: false, error: 'token url not configured' });
    var body = new URLSearchParams();
    body.set('grant_type', 'authorization_code');
    body.set('code', code);
    body.set('redirect_uri', REDIRECT);
    body.set('client_id', CLIENT_ID);
    body.set('code_verifier', verifier);
    return fetch(TOKEN, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString() })
      .then(function (r) { return r.ok ? r.json() : r.text().then(function (t) { throw new Error('token ' + r.status + ' ' + String(t).slice(0, 120)); }); })
      .then(function (j) {
        var tok = j.access_token || (j.token) || '';
        if (!tok) throw new Error('no access_token');
        try {
          localStorage.setItem('aethon_auth_v1', JSON.stringify({ token: tok, email: j.email || '' }));
          localStorage.setItem('aethon_token', tok);
        } catch (e) {}
        if (!USERINFO) return { ok: true, email: j.email || '' };
        return fetch(USERINFO, { headers: { authorization: 'Bearer ' + tok } })
          .then(function (r) { return r.ok ? r.json() : {}; })
          .then(function (u) {
            var em = (u && (u.email || (u.user && u.user.email))) || j.email || '';
            /* The token response carries no email, so the session is written twice: once with the token
               alone, then again with the identity userinfo returns. A stored blank that looks like an
               identity is a blank the next reader trusts. */
            if (em) { try { localStorage.setItem('aethon_auth_v1', JSON.stringify({ token: tok, email: em })); } catch (e) {} }
            return { ok: true, email: em };
          });
      })
      .catch(function (e) { return { ok: false, error: String(e.message || e) }; });
  }

  /* The desktop shell returns to lucid://auth?code=... through the app's own bridge, which hands the code
     over directly instead of loading the page. Same exchange, same stored verifier; the state is not in
     the native return URL, so it is not compared there - the bridge is inside the app, not a redirect a
     stranger can forge. */
  /* The desktop shell and the Android WebView return to the app's own page instead of loading the
     registered redirect: the shell hands the code over through lucid://auth, the Android component
     (tools/android/signin-return) catches the navigation to the registered URL and calls this. The
     state is compared here as well, against the value this page stored when it started, so a
     navigation carrying someone else's code is refused rather than exchanged. */
  function finishCode(code, state) {
    if (!code) return Promise.resolve({ ok: false, error: 'no code' });
    var verifier = '';
    var want = '';
    try { verifier = sessionStorage.getItem(K_VERIFIER) || ''; want = sessionStorage.getItem(K_STATE) || ''; } catch (e) {}
    if (!verifier) return Promise.resolve({ ok: false, error: 'no verifier' });
    if (want && state && state !== want) return Promise.resolve({ ok: false, error: 'state mismatch' });
    if (!want && state) return Promise.resolve({ ok: false, error: 'state mismatch' });
    try { sessionStorage.removeItem(K_VERIFIER); sessionStorage.removeItem(K_STATE); } catch (e) {}
    if (!TOKEN) return Promise.resolve({ ok: false, error: 'token url not configured' });
    var body = new URLSearchParams();
    body.set('grant_type', 'authorization_code');
    body.set('code', code);
    body.set('redirect_uri', REDIRECT);
    body.set('client_id', CLIENT_ID);
    body.set('code_verifier', verifier);
    return fetch(TOKEN, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: body.toString() })
      .then(function (r) { return r.ok ? r.json() : r.text().then(function (t) { throw new Error('token ' + r.status + ' ' + String(t).slice(0, 120)); }); })
      .then(function (j) {
        var tok = j.access_token || j.token || '';
        if (!tok) throw new Error('no access_token');
        try {
          localStorage.setItem('aethon_auth_v1', JSON.stringify({ token: tok, email: j.email || '' }));
          localStorage.setItem('aethon_token', tok);
        } catch (e) {}
        /* Same second write as finish(): the code exchange names no email, so the identity comes from
           userinfo and goes back into the stored session. Without it the desktop's stored session is a
           token with a blank where the email belongs. */
        if (!USERINFO) return { ok: true, email: j.email || '' };
        return fetch(USERINFO, { headers: { authorization: 'Bearer ' + tok } })
          .then(function (r) { return r.ok ? r.json() : {}; })
          .then(function (u) {
            var em = (u && (u.email || (u.user && u.user.email))) || j.email || '';
            if (em) { try { localStorage.setItem('aethon_auth_v1', JSON.stringify({ token: tok, email: em })); } catch (e) {} }
            /* The app's own page is where the account control lives, and it paints from the session it
               reads when it boots: a code exchanged on a callback page leaves it showing "Sign in". */
            if (location.pathname !== '/') { try { location.replace('/'); } catch (e) {} }
            return { ok: true, email: em };
          });
      })
      .catch(function (e) { return { ok: false, error: String(e.message || e) }; });
  }

  /* Run the callback as soon as this file is parsed, which is before any other script on /auth gets a
     chance to read or spend the code. The result is announced as datum-auth so the shared control and
     the account button repaint from the session this just stored. */
  try {
    if (!window.__datumOAuthNoAuto && /[?&](code|error)=/.test(location.search)) {
      finish().then(function (r) {
        try { window.dispatchEvent(new CustomEvent('datum-auth', { detail: r && r.ok ? { email: r.email } : null })); } catch (e) {}
        if (r && r.ok) {
          /* The shared account control paints from the session it reads when it initialises, and it does
             not listen for datum-auth, so a session stored here is invisible to it: on v866 the button
             still read "Se connecter" fifteen seconds after a successful sign-in, with a valid token in
             storage and userinfo answered. The callback also leaves the browser on /auth, which is not
             where the app lives. Send it to the app, which boots with the session and paints it. */
          if (location.pathname !== '/') { location.replace('/'); return; }
        }
        if (!r || !r.ok) {
          try { console.warn('datum sign-in failed:', r && r.error); } catch (e) {}
          var m = document.getElementById('otacard'); if (m) m.hidden = false;
        }
      });
    }
  } catch (e) {}

  /* The provider answered with an error instead of a code. Nothing to exchange: say so where the gate
     can read it, and let the page stop waiting rather than sit on a spinner. */
  function finishFailed(detail) {
    var why = (detail && (detail.error || detail.error_description)) || 'sign-in failed';
    try { console.warn('datum sign-in failed:', why); } catch (e) {}
    try { window.__datumSigninError = String(why); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('datum-auth', { detail: null })); } catch (e) {}
    return { ok: false, error: String(why) };
  }

  window.DatumOAuth = { begin: begin, finish: finish, finishCode: finishCode, finishFailed: finishFailed, _internals: { randomString: randomString, challenge: challenge, b64url: b64url, clearUrl: clearUrl, K: { verifier: K_VERIFIER, state: K_STATE }, ids: { CLIENT_ID: CLIENT_ID, REDIRECT: REDIRECT, AUTHORIZE: AUTHORIZE, TOKEN: TOKEN, USERINFO: USERINFO } } };
})();
