# CORTEX v5.17 — Build and deployment checklist

1. Install the locked dependencies: `npm ci`.
2. Regenerate the production bundle: `npm run build`.
3. Run the source checks: `node scripts/test-v513.mjs`, `node scripts/test-v514.mjs`, `node scripts/test-v515.mjs`, `node scripts/test-v516.mjs`, and `node scripts/test-v517.mjs`.
4. Verify process transitions in a real browser: open two apps, switch focus, minimize/restore, close, and force a renderer exception.
5. Confirm cooperative suspend/resume hooks do not claim to pause JavaScript execution.
6. Test Android/native-shell behavior separately. This manager does not create OS processes or enforce CPU/memory quotas.
7. Verify service-worker cache update and offline reload after deployment.

The checked-in `public/app.js` is not guaranteed to include v5.17 source changes until step 2 completes.
