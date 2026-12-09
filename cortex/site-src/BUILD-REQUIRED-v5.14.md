# Production build required — v5.14

This archive contains the v5.14 source changes. `public/app.js` has not been rebuilt here because `esbuild` is not installed in the available environment.

On a machine with network access:

```sh
npm ci
npm run build
```

Then test the built app in a browser before deployment. Do not deploy this source archive expecting the v5.14 runtime to be active until that build is complete.
