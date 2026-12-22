# A new surface's storage: the tenth D1 is the ceiling

The account has ten D1 databases and the platform refuses the eleventh outright:

    POST /accounts/<acc>/d1/database
    {"code":7406,"message":"System limit reached: databases per account (10)"}

Measured 2026-12-22, with the ten listed: kelmo-results, almahdy-staging-db, cortex-cloud-db, lucid-limits-db,
mahdy-ledger, aethon-eon, aethon-auth, omniverse-db, sentrix, aethon-db. There is no queue for a slot and no
purchase that adds one on the plan in use.

So a new surface's tables go on a Durable Object's SQLite, which has no such ceiling and already ships with the
Worker that would use them. A new D1 is a decision, not a default: it costs a database that another product may
need, and freeing one means deleting somebody else's.

## The shape that works

`alhayat-room` is the worked example (commit 4c66913, the المكتب inbox):

- `deploy/src/maktab-db.js` - one class, `MaktabDb`, holding one SQLite database in `ctx.storage.sql`, answering
  `{mode, sql, args}` with `{rows}`, `{row}` or `{meta}`.
- A binding in `wrangler.jsonc` (`MAKTAB_DB`) and a migration `{"tag":"v2","new_sqlite_classes":["MaktabDb"]}`.
  The class must be exported from the Worker's entry module or the deploy fails.
- The queries keep the D1 shape. `worker.mjs` wraps the binding in `prepare(sql).bind(...).all()/.first()/.run()`,
  so `env.DB` still wins where a D1 exists and the object answers where it does not.

## Four things that cost a deploy each

1. **A binding is a namespace, not a stub.** `env.MAKTAB_DB.get(env.MAKTAB_DB.idFromName('name'))` is the object;
   the namespace has no `fetch`. A harness that hands over a stub skips the only line production runs, and the
   live host answers `stub.fetch is not a function` on every data route while the deploy log is green.
2. **Wrangler bundles modules, not `.sql` files.** The schema and any seed are copied into the class as JSON
   strings, and a check in the build (`check-maktab-copy.mjs`) refuses a build where a copy differs from its file.
3. **`ensure()` runs on first use, so seed there and only once.** The المكتب seed is written on first use under a
   var (`AH_MAKTAB_SEED`), because a section switched on with nothing in it draws an empty screen; a real
   deployment sets the var to "0" and starts empty.
4. **A refusal must not read as success.** `json(await handler(...))` stringifies a `Response` into `{}` with
   status 200. Any route that can answer a status of its own has to check `instanceof Response` first.

## Prove it from the public host

A green deploy and a page that loads say nothing about the routes behind it. List every route the surface calls,
call each one on the live host, and report what each answers. The المكتب first deploy was green and five of its
routes were 500.
