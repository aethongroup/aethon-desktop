# Porting the new console into the deployed Worker bundle

The deployed script is one esbuild bundle with the console inlined as a template literal
(`var console_default = ` + backtick). `build-port.py` replaces that literal and the service
worker literal in `../deployed/worker.mjs` and writes `/tmp/ported-worker.mjs`.

## What is proven

- The console region is bytes 192,353-351,933 of the baseline (159,579 chars). It must be found
  by its declaration, not by `<!doctype html>`: the bundle has three doctype-bearing literals
  (the console, `var GET_PAGE` for /get at 17,366 chars, and a 1,038-char error page).
- Re-inserting the same bytes reproduces the bundle byte for byte (SHA-256 f106c585...).
- Replacing it moves nothing outside the region: prefix and suffix hashes unchanged.
- The edited bundle parses (`node --check`) and serves the new console at `/` with the picker,
  the three packs and no translate.google.com; `/sw.js` serves the derived cache name.
- In a browser against the served HTML, choosing German and reloading gives lang=de, dir=ltr,
  sx-tl=de and German UI text.

## Why the first deploy was reverted

The Worker sends a Content-Security-Policy with `script-src 'self' 'sha256-Y5ez1303...'` - the
hash of the OLD console's inline script. The new console's inline scripts (five distinct hashes,
plus the injected `window.__SXPACKS` block) do not match it, so every one was blocked: the page
served the new HTML and ran none of its JavaScript. It was live for about 50 seconds and then
reverted to the baseline bytes.

## Next step

The CSP is a third region. Compute a hash for every inline script in the final HTML, put them in
the policy, rebuild until the CSP matches exactly what is served, and re-verify in a browser -
not with curl, which cannot see a blocked script. Only then deploy.
