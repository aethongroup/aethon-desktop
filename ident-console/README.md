# ident-console

The console that runs at https://sentrix.aethongroup.workers.dev - the page a stranger lands on from the
IDENT app, and the app itself at `/`.

## Why this repository exists

Until now the console had no source anywhere. The Worker's script was edited by patching the live bytes in
place, and three of those patches failed in three different ways on 2026-12-08: a duplicate function that
Cloudflare rejected, a bundler helper call that does not exist in the page's own script and took the whole
page down, and an anchor that matched the wrong copy. Each one was caught later than it should have been.
This repository is the fix: the page has a tree, a build and a proof.

## What `src/` is, and what it is not

`src/` is the deployed script itself, split at real top-level boundaries - every `function`, `async
function`, `const`, `let`, `var`, `class` and the sourceMappingURL trailer starts a new file. It is **not**
a prettified or refactored tree.

That is deliberate. The live bundle was produced by a bundler whose source map was never stored, so a
reformatted copy could not reproduce the deployed bytes, and a copy that does not reproduce them is one
more thing that drifts. The build's whole job is to prove the tree is the truth:

```
node build.mjs
modules: 13
bytes:   1261166 (provenance 1261166)
sha256:  c5f5d1635d34ef15247d1c65b5f8fd7753293b0bdebd1919dfb588808e1e26e9
PASS: src/ rebuilds the deployed script byte for byte
```

`build.mjs` writes `dist/worker.mjs` only when the bytes and the hash match `provenance.json`.

## Changing the console

1. Edit the module in `src/` that holds the code you are changing. The files are dense - they are the
   shipped bytes - so find the function by name (`grep -n "function latestReleases" src/*.mjs`).
2. `node build.mjs --expect <the sha you intend>` to see the new hash, or plain `node build.mjs` to see
   what the tree currently produces.
3. Deploy `dist/worker.mjs`, then run `tools/render-check.sh https://sentrix.aethongroup.workers.dev`
   against it. A deploy is not done until that passes: it loads the live page in a browser and fails if
   the page's own script threw or its tab row never appeared.
4. Re-baseline `provenance.json` with the new hash and byte count, and add a line to its `history`.

## The render check

`tools/render-check.sh` is the check that would have caught the 2026-12-08 outage in a minute. It hooks
`window.onerror` and `unhandledrejection` into the served page, loads it in headless Chrome, and fails if
anything threw or if `<nav class="tabs">` is not in the rendered DOM. Byte checks, CSP checks and
"the script parses" all passed while the page was dead.

## Correction to a commit message, 2026-12-11

Commit 9b181ac2 says the login API returns 400 when a field is empty. It did not: that part is c8e9e085,
pushed a minute later, because the first patch script stopped on a failed assertion before it reached
`src/011-pwaResponse.mjs`, and the commit message described the whole intended change rather than what
the commit contained. Neither commit is amended. What runs is what shipped: the live worker answers an
empty body with 400 `email is required`, checked by curl and by pressing the login button at 390 wide in
Arabic. The lesson is the same one as the checks in this file: a message, like a version stamp, is not
evidence of behaviour.
