# Build requirement — CORTEX v5.13

This archive contains the complete v5.13 source tree and the v5.13 service-worker/index version updates.

The production bundle `public/app.js` has NOT been regenerated in this environment because the locked npm dependencies could not be installed (network package retrieval timed out; esbuild is absent). The included `public/app.js` is therefore the previous bundle and does not yet contain the v5.13 Core Runtime changes.

Before deploying, run from the project root:

```bash
npm ci
npm run build
```

Then deploy the generated `public/` directory. Do not deploy the existing `public/app.js` as a v5.13 build before running the build command.
