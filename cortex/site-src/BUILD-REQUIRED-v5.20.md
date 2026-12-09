# Build required — CORTEX v5.20

Source modules and tests are updated. The production bundle `public/app.js` must be regenerated using:

```sh
npm ci
npm run build
```

Then run browser smoke/E2E checks before deployment. The current archive is a source release, not a verified production build.
