# Build required — CORTEX v5.23

This archive contains updated source files. `public/app.js` has not been regenerated in this environment.

When dependencies are available, run:

```sh
npm ci
npm run build
```

Then perform browser E2E checks for Developer Studio, manifest creation/export, app-scoped SDK storage, and regression flows. The Developer Platform currently manages metadata and SDK helpers only; it does not execute third-party application code or provide a security sandbox.
