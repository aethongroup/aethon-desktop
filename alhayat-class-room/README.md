# alhayat-class-room

The Worker behind the Al-Hayat classroom: `https://alhayat-class-room.aethongroup.workers.dev`.

This directory is the source of record for a service that had none. Until 2026-12-29 the running code
existed only inside Cloudflare: a code search found zero hits for `CONNACK` and one hit for the worker's
name, and that one was a traffic table. A service nobody can rebuild dies the day it needs one change.

- `index.js` - the deployed bundle, byte for byte (17207 bytes, sha256
  8bd0971e656463b015798ce8d9c2be475fab729231d7097922b6719ed1cf390b). An esbuild output of `src/token.js`,
  `src/room.js` and `src/index.js`; the source map was never uploaded, so this is the bundle and not the
  authored sources.
- `wrangler.jsonc` - the configuration a deploy needs, with the durable object namespace pinned by id so a
  deploy lands on the existing namespace rather than creating a second one.
- `bindings.as-deployed.json` - the live deployment's own settings, read from the Cloudflare API, so the
  config above can be checked against it.
- `ROUTES.md` - the routes the worker serves and what each one does.

`JOIN_SECRET` is a `secret_text` binding. Its value is not retrievable from Cloudflare; set it once with
`wrangler secret put JOIN_SECRET` in this directory, and never in a file.
