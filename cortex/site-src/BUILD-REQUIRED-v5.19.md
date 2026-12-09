# CORTEX v5.19 — Build and deployment gate

This archive contains v5.19 source modules and tests. The production bundle `public/app.js` has not been regenerated in this environment.

Run from the project root when dependencies are available:

```bash
npm ci
npm run build
```

Then validate browser behavior: create/export/import a backup, reject a tampered backup, persist restore points across reloads, restore a safe window layout, and test storage quota failures. The checked-in `public/app.js` must not be treated as containing v5.19 source changes until the build succeeds.
