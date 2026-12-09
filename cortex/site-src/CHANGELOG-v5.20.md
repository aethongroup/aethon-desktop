# CORTEX v5.20 — System Control Center

## Added
- Centralized read-only snapshot across Core, Resources, Kernel, Security, Processes, Memory, Storage and Recovery diagnostics.
- Built-in System Control Center app with subsystem status, active process count, restore-point count and recent core-error count.
- Explicit maintenance actions: refresh diagnostics, create a restore point and prune terminated process history.
- Export of a portable JSON diagnostics backup through the browser download flow.
- Public diagnostic API: `window.__omni.core.system()`, `systemMaintenance(action)` and `createSystemBackup()`.

## Safety boundaries
- The dashboard reports subsystem availability; it does not claim hardware-level health or OS process isolation.
- Maintenance is limited to CORTEX-managed records. It does not terminate browser processes or delete user files.
- Export contains diagnostics only, not credentials or a full-device backup.

## Validation
- `node scripts/test-v520.mjs`
- Prior v5.19 recovery, v5.18 memory, v5.17 process, v5.16 security, v5.15 kernel and v5.13 core suites.
- JavaScript syntax checks and ZIP integrity.

## Build status
Regenerate `public/app.js` with `npm ci` and `npm run build` when dependencies are available. Browser E2E and deployment checks remain required.
