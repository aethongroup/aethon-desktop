# Caching does not move the Workers request meter

Written 2026-12-13, after a day spent trying to keep the account under its free allowance. Read this
before proposing a cache for the download router, because two obvious versions of that plan do not
work and both look like they do.

## What was tried, and what it measured

The router answered `/version/...` with `cache-control: public, max-age=60`. A second request three
seconds later carried **no `cf-cache-status` header at all** - the response never entered the cache
layer. `max-age` is an instruction to browsers; the CDN layer reads `Cloudflare-CDN-Cache-Control`.

So that header was added (`s-maxage=60`) on `/version`, `/sha256` and `/versions.json`, deployed, and
confirmed present on both worker hosts. Two requests two seconds apart: **the header is there on
both, and `cf-cache-status` is still on neither.** A Worker-generated response does not enter the
CDN cache on the strength of a header.

## The two things that follow

1. **A `caches.default` hit still counts as an invocation.** The request has already reached the
   Worker; the cache saves CPU and upstream subrequests, not allowance. Any plan whose saving is
   "serve it from the cache inside the Worker" saves nothing on this meter.
2. **Only the static layer is unmetered.** On Pages, a static file served from the deployment does
   not invoke a Function and does not count. That is why `/versions.json` costs nothing when it is
   served as a file - and why it costs an invocation when something intercepts it first.

## Why `datum-dl.pages.dev` was paying for everything

The Pages project is in **advanced mode**: `downloads-page.yml` copies `mirror/_worker.js` into the
deployed directory, and advanced mode routes every request to that Worker. The generated
`_redirects` and the generated `/version/*.json` files are both on disk and both bypassed.

The measurement that proves it: `/version/prism/android.json` - a path the generator writes as a real
file, with a rule pointing at it - answers the **router's own JSON 404**, not the file.

So every poll of every metadata route was a Function invocation even when the answer was already a
file on disk. The fix is to stop the project being advanced-mode and let the static layer serve what
is already static; the routes that genuinely need code (see `ROUTES-WORKER-ONLY.md`) stay on the
Worker host.

## The mistake this note exists to prevent

A change that adds a header looks finished, because the header is visible in `curl -I`. It is not
finished until the number that pays for it moves. Check `cf-cache-status` on a second request, and
check the invocation count in the account's analytics - not the response.
