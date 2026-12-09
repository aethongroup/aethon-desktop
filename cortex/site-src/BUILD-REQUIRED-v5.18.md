# CORTEX v5.18 — Build and deployment gate

This archive contains the v5.18 source modules and tests. The production bundle `public/app.js` has not been regenerated in this environment.

When dependencies are available, run from the project root:

```bash
npm ci
npm run build
```

Then validate in a browser/PWA installation, including offline reload, app open/close, per-app storage persistence, cache eviction, and storage quota failures. The existing `public/app.js` must not be treated as containing the v5.18 source changes until the build succeeds.
