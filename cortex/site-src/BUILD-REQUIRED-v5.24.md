# Build required — CORTEX v5.24

The source and unit tests are updated, but `public/app.js` has not been regenerated in this environment. Install the locked dependencies and build before deploying:

```bash
npm ci
npm run build
```

The App Runtime iframe security policy should also be exercised in a real browser before production release. In particular, verify CSP behavior and MessageChannel lifecycle on the supported desktop and mobile browsers.
