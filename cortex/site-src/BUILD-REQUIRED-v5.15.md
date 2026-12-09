# Production build required — v5.15

The v5.15 kernel changes are in source. The committed `public/app.js` remains the previous production bundle because `esbuild` is not installed in this environment.

```sh
npm ci
npm run build
```

After building, verify app launch, focus, close, resource cleanup, and offline reload in a browser before deployment. This source archive alone does not activate v5.15 in the deployed app.
