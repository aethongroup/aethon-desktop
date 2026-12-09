# Build required — CORTEX v5.16

The source modules include the v5.16 permission architecture. The bundled `public/app.js` must be regenerated before deployment:

```sh
npm ci
npm run build
```

Before production, connect `window.__omni.core.setPermissionApprovalHandler` to a trusted consent dialog, and ensure each sensitive operation also uses the corresponding browser or Android native permission API. The internal capability registry is not an OS/browser security boundary.
