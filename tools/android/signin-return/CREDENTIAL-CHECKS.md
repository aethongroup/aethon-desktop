# Checking a provider credential without a user present

Written after a click failed on IDENT with `provider error: The client_id and/or client_secret passed are
incorrect.` and there were four candidate values in play - two OAuth apps, one stored secret - with no way
to tell which was wrong. A person had to watch it fail; that is the expensive way to learn this.

## GitHub: ask the token endpoint, do not ask a browser

    curl -s -X POST -H 'Accept: application/json' \
      -d "client_id=$ID&client_secret=$SECRET&code=0000000000000000000000000000000000000000" \
      https://github.com/login/oauth/access_token

| answer | what it means |
|---|---|
| `bad_verification_code` | **the pair is valid.** The code is the only thing wrong, and it is fake on purpose |
| `incorrect_client_credentials` | the pair is wrong: wrong app, rotated secret, or a secret from the other app |

Run it for every candidate pair. On 15 Dec 2026 this took ten seconds and found the answer the click could
not: the stored secret belonged to the app **"DATUM"** (`Ov23lihVrlUeLREyDCpm`), not to **"DATUM account"**
(`Ov23liMqP59Th0jQwtLo`), and the two differ by one character in the middle.

The same shape works anywhere a client is checked with a code: send a deliberately invalid code and read
which error comes back. A credential error and a code error are different answers, and only one of them is
about the credential.

## What is not proof

- A button that renders is not a working sign-in (CORTEX drew two).
- `providers` being non-empty is not a working sign-in either: it proves the credentials reach the code, not
  that a provider will accept them. The click is what proved the pair wrong.
- A pair that passes this check can still fail at the callback: the redirect URI must be registered on the
  same app as the client ID. Check that on the app's own settings page, not from memory.

## Google, when its turn comes

There is no equivalent one-request check: Google's token endpoint needs a real code too, and its
`invalid_client` covers a wrong secret, a wrong client type and a redirect mismatch. The check there is the
authorize URL itself - open it with the client ID and the registered redirect; a bad client answers
`invalid_client` or `redirect_uri_mismatch` on the consent page before anyone signs in.
