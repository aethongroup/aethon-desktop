# Build and deployment requirements — v5.45

1. Install dependencies with `npm ci`.
2. Generate an ECDSA P-256 key pair in a trusted offline environment.
3. Store the private JWK JSON as Worker secret `REPORT_SIGNING_PRIVATE_JWK`. Never commit it.
4. Set the public JWK JSON as Worker variable `REPORT_SIGNING_PUBLIC_JWK`.
5. Deploy Worker and frontend together. No D1 migration is required.
6. Sign in, run **Verify audit chain**, then **Generate signed audit report**.
7. Verify the signature using the report's public JWK and pin `keyId` through a separate trusted channel.

Generate a key pair locally with Node.js:

```js
const { publicKey, privateKey } = await crypto.subtle.generateKey(
  { name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']
);
console.log('PRIVATE (Worker secret):', JSON.stringify(await crypto.subtle.exportKey('jwk', privateKey)));
console.log('PUBLIC (Worker var):', JSON.stringify(await crypto.subtle.exportKey('jwk', publicKey)));
```

Then configure the private key using `wrangler secret put REPORT_SIGNING_PRIVATE_JWK` and configure the public JWK in `[vars]` as `REPORT_SIGNING_PUBLIC_JWK`. Never commit the private JWK.

The source tests exercise signature generation and verification locally. They do not replace Cloudflare deployment tests or an independent auditor's key-pinning process.

Verify a downloaded report independently:

```bash
node scripts/verify-audit-report.mjs cortex-signed-audit-report.json
```

For signer identity pinning, set `CORTEX_TRUSTED_AUDIT_KEY_ID` to a key ID obtained independently from the report issuer. Without that setting, the script verifies mathematical integrity only and explicitly warns that signer identity is unconfirmed.
