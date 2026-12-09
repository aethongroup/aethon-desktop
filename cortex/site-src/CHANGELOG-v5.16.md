# CORTEX v5.16 — Security & Permission Architecture

## Added
- App/window-scoped capability grants for notifications, camera, microphone, location, files, clipboard-read and clipboard-write.
- Explicit approval-handler contract; requests fail closed when no approval handler is configured.
- Per-session permission checks, grant, revoke and inventory APIs exposed as `context.permissions` to app renderers.
- App-wide permission revocation helper and bounded 100-entry security audit trail.
- Security diagnostics exposed through `window.__omni.core.security()`.

## Integrated
- Each app window receives its own permission session.
- Permission grants are revoked when the owning Resource Manager scope is disposed.
- Core API exposes diagnostics, app-wide revocation and approval-handler configuration.

## Security boundary
This is an application-level capability policy layer. It does not isolate code running in the shared JavaScript realm, and it does not itself grant or enforce browser/Android OS permissions. Sensitive operations must still invoke the relevant browser/native API and handle its permission result. The approval handler must be connected to a trusted user-consent UI before enabling grants in production.

## Validation
- `node scripts/test-v516.mjs`
- `node scripts/test-v515.mjs`
- `node scripts/test-v514.mjs`
- `node --check` on source JavaScript modules
- ZIP archive integrity check

## Build status
`public/app.js` is not regenerated in this environment unless local `esbuild` is available. Run `npm ci` and `npm run build`, then perform browser and native-shell permission tests before deployment.
