# Bindings the worker needs, and the rules that cost a morning to learn

The store's worker (`_worker.js`) reads **two** bindings. A project missing either one answers
`500 {"error":"no-db"}` on every `/api/` route, which reads like "no database" but can mean
"no session store". Check both before concluding anything about the data.

| Binding | Kind | What it is for |
| --- | --- | --- |
| `LEDGER` | D1 database | the store's own state: `doc(k,j)` and `meta(k,v)` tables |
| `DB` | KV namespace | login session tokens: `env.DB.put('s:'+tk, userId)`, read back on every request |

`env.DB` is not the D1 database. The name is old and it is a KV namespace.

## Setting them on a Pages project

Through the Pages API, `PATCH /accounts/{account}/pages/projects/{project}` with a
`deployment_configs` body. Four rules, each of which fails in a way that does not name itself:

1. **Send the whole config object for the environment, merged - never a fragment.** A body that
   carries only `d1_databases` is accepted, reads back correctly once, and then the next deploy
   goes out without it. Merge into what `GET` the project returned.
2. **`fail_open` must be identical on `production` and `preview`.** If it is not, the API refuses
   with `8000066 "You must set the fail_open property value equally for production and preview
   environments"`. Set it explicitly on both. Measured 2026-12-10: both environments read `true`,
   which is not what this line said when it was written (`false`, on the argument that a D1 outage
   should be an error the app can show rather than a silently empty ledger). The value is recorded
   here as what is set, not as what it should be - if `false` is wanted, it is a deliberate change to
   both environments together, and this line changes with it.
3. **KV takes `namespace_id`, not `id`.** `{"DB":{"id":"..."}}` fails with
   `8000022 "Invalid KV namespace ID ()"` - note the empty parentheses: it read no id at all.
4. **A `wrangler pages deploy` does not wipe the project's config.** It was proved the other way
   round on 2026-12-10: the wipe was a fragment PATCH from rule 1, not wrangler. With a complete
   merged config, a normal deploy keeps the bindings and the worker sees them.

## What "it works" looks like

After a deploy, both of these have to be true in the same run - bytes and data:

- `curl -s $SITE/ | md5sum` equals the `index.html` you deployed
- `curl -s $SITE/api/enr` answers `{"until":<a number>}` and not `{"error":"no-db"}`

## Staging

`almahdy-staging.pages.dev` exists for exactly this: a page change is proved there before the
yard's own store is touched. It has its own database (`almahdy-staging-db`) and its own KV
(`almahdy-staging-kv`), and nothing in it is the yard's live data.
