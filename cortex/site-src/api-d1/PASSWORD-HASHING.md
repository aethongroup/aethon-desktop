# Password hashing in `cortex-cloud-api`

PBKDF2-HMAC-SHA256 through `crypto.subtle`, a random 16-byte salt per account, and the iteration count stored
per user in `cortex_users.password_iterations` so verification always uses the count the hash was written with.

## The ceiling is the runtime's, not a preference

Cloudflare's hosted runtime refuses PBKDF2 above **100,000** iterations:

    NotSupportedError: Pbkdf2 failed: iteration counts above 100000 are not supported (requested 210000)

`workerd` and `wrangler dev` carry no such cap, so the same call succeeds locally and throws only once deployed.
That is how CORTEX sign-in was broken for every caller while every test in this repository passed: measured
2026-12-17, `POST /v1/auth/session`, `POST /v1/auditor/auth/session` and `POST /v1/auth/register` all answered 500
`server_error`, because each of them hashes a password, and the Worker asked for 210,000.

The limit lives in the runtime's limit enforcer, not in the source, and it is documented by Cloudflare's own docs
work (`cloudflare/cloudflare-docs` PR #35597) and in `cloudflare/workerd` (issue #1346, PR #7550).

## The number, and that it is a trade-off

`ITERATIONS = 100_000`. That is the runtime ceiling. OWASP recommends 600,000 for PBKDF2-HMAC-SHA256, so this is
roughly one sixth of the recommended work factor. It was chosen on 2026-12-17 to restore sign-in, deliberately, and
it is recorded here so the next person reads a decision rather than a number that looks arbitrary.

Not chosen: a pure-JS PBKDF2 inside the Worker. It costs roughly 1.6 to 1.9 seconds per hash, which runs into the
CPU budget and turns a login route into a timeout under load - a worse failure than a weaker KDF, and one that
appears only when the site is busy.

## What carries the risk instead

With the work factor reduced, these are load-bearing. If one stops working, the reduced KDF cost is the only thing
left between an attacker and a stolen hash.

- **`cortex_login_attempts`** is the durable control: 8 failed attempts per email+IP inside 15 minutes, then
  `login_temporarily_blocked` with `retryAfterSeconds`. It is the reason a slow online guessing attack is
  impractical even at 100,000 iterations. It is a table, so it has to exist and be written to; the deep health
  check reads it on every `GET /health?deep=1` for exactly that reason.
- **The in-memory `limited()` counter** is a burst damper, not a control: it is per isolate and per minute, so it
  neither persists nor spans the fleet.
- **MFA** (TOTP plus one-time recovery codes) is the second factor where it is enabled. Its columns on
  `cortex_users` (`mfa_enabled`, `mfa_secret_enc`, `mfa_enabled_at`) are added by migration 0006's `ALTER`
  statements; if those were skipped on an apply, MFA enrolment fails until they are applied.

## What would move this off 100,000

In rough order of how much of the system changes:

1. **A separate hashing service.** A Worker on a plan with a real CPU budget, or a small service off Workers,
   that the API calls. The API keeps the salt and iteration bookkeeping; the service does the derivation.
2. **A WASM KDF** (Argon2id) with its cost measured on the actual plan, not assumed from a benchmark.
3. **Hashing on the client** is not an option and should not be revisited: the password would arrive at the API
   already derived, so the stored value stops being what protects the account - a leaked digest would be directly
   usable to sign in - and the server could not tell a real client's derivation from an attacker replaying one.

Whichever it is, the migration is already possible without locking anyone out: `password_iterations` is stored per
user, verification uses the stored value, so a stronger count can be written on each account's next successful
sign-in rather than in a flag day. Anything stored above 100,000 cannot be verified on Workers at all, so rows at
such a count need a reset path, not a rehash.

## The test that keeps this honest

`scripts/test-password-iterations.mjs` fails when `ITERATIONS` is above 100,000, and its failure message names this
file and the reason. Raising it is not a one-line change; it is the change described above.
