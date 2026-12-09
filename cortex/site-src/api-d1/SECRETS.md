# cortex-cloud-api secrets

The worker `cortex-cloud-api` holds three secrets. They live **only** in Cloudflare's encrypted
secret store (`wrangler secret put`). They are not in the repo and the signing private key is
deliberately not in the vault: a JWK private key is 176 characters and the vault's password field
caps at 128, so a copy there would have been a truncated, useless key.

| Secret | What it is | If it is lost |
| --- | --- | --- |
| `MFA_ENCRYPTION_KEY` | 32 random bytes, base64url (43 chars). Encrypts TOTP seeds at rest. | Cannot be regenerated: existing MFA enrolments stop decrypting and every user has to re-enrol. A copy is kept in the vault item "CORTEX MFA encryption key (cortex-cloud-api)" for recovery. |
| `REPORT_SIGNING_PRIVATE_JWK` | EC P-256 private JWK. Signs audit report payloads. | Regenerate the pair, `wrangler secret put` both halves, and redeploy. Reports signed with the old key will no longer verify against the published key. |
| `REPORT_SIGNING_PUBLIC_JWK` | EC P-256 public JWK matching the private half. | Same as above: regenerate both together, never one alone. A copy is kept in the vault item "CORTEX report signing public JWK (cortex-cloud-api)". |

Set them with:

    wrangler secret put MFA_ENCRYPTION_KEY -c cortex-wrangler.toml
    wrangler secret put REPORT_SIGNING_PRIVATE_JWK -c cortex-wrangler.toml
    wrangler secret put REPORT_SIGNING_PUBLIC_JWK -c cortex-wrangler.toml

Generate them, do not invent them. The key pair is `crypto.generateKeyPairSync('ec', {namedCurve:
'P-256'})` exported as JWK; the MFA key is `crypto.randomBytes(32).toString('base64url')`.

The D1 database is `cortex-cloud-db` (`9497d0a0-e9a8-488d-b060-95b5e097db8b`), bound as `DB`.
`ALLOWED_ORIGIN` is a plain var, not a secret.
