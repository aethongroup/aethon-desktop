# Build required — CORTEX v5.21

This archive contains updated source modules. The production bundle `public/app.js` must be regenerated after installing dependencies:

```bash
npm ci
npm run build
```

Then run browser-level checks for the Network Manager app and offline/online transitions before deployment.
