# The build id: derived, not typed

Until 2026-12-10 the store's identity was a tag typed by hand into `build.py` - `t231-ground-probe` -
written into `index.html`, `sw.js` and `version.json`. A tag is a label. Two trees with different bytes
under the same tag read identically, so nothing downstream could tell one release from another, and the
payload manifest said `id_derived: false` rather than claim otherwise.

The id is now derived at build time from the tree that was just built.

## What runs, in order

`deploy.sh` does this before anything is uploaded, and stops if any step refuses:

1. **`buildstamp.py --dir /tmp/dist`** derives the id, writes it into `version.json`, derives again and
   refuses if the id moved.
2. **`mkmanifest.py --dir /tmp/dist --tag <tag> --out /tmp/dist-payload`** names the payload: all 25
   deployed files with their sha256, the packed tree, and the id. It refuses a tree whose `version.json`
   carries no id.
3. `wrangler pages deploy` from a directory with no `wrangler.toml` (see `deploy-bindings.md` for why).

## Where the derivation comes from, and the pin

The derivation is the fleet's own: `tools/release/build-id.py` in `aethongroup/aethon-desktop`. This
repository does not carry a copy of it, and it does not fetch the tip of `main` either - a shared tool
that produces an identity must not be a function of somebody else's branch. `buildstamp.py` fetches it
at a **pinned commit** and checks the file's **sha256** before running it:

| | |
| --- | --- |
| pin (commit) | `d688c8f1e03d4755af7d2368854fcb4046d0cf67` |
| sha256 of `build-id.py` at that commit | `a922363aa4f6ebeb652d41f01f5b98d0ce2b2c5b51901a043c3b4ad7696f27df` |
| definition (`ID_DEF`) | 2 |

Both are constants at the top of `buildstamp.py`, and both are written into the manifest beside the id
(`id_pin`, `id_tool_sha256`, `id_def`). Moving the pin is a deliberate edit of that file, in its own
commit, so the day the derivation changes is a day somebody chose.

A mismatch between the pin and the file is a refusal, not a warning: an identity derived from a tool
nobody verified is not an id.

## What the id covers

`build-id.py` hashes every file the site serves - relative path and file sha256, sorted - with three
exclusions:

- files whose basename starts with `_` (`_worker.js`, `_routes.json`, `_headers`): Pages never answers a
  request for those, so a tree pulled back from the live site could never match. They are counted
  separately in `id_server`.
- `version.json`, which is where the id is written. If it were hashed, the id would be hashing the value
  it is about to write.
- the id-bearing fields of `sw.js` and `index.html` **for the products that write the id there**. This
  store does not: the page and the service worker carry the tag, and only `version.json` carries the id.
  That is why this works without touching the shared tool.

The second derivation in `buildstamp.py` is the check on all of that: if writing the id into
`version.json` moved the id, the script exits non-zero and the deploy stops.

## What the id looks like

`version.json` after a build:

```json
{"b": "t231-ground-probe", "id": "vcef9835", "id_def": 2, "id_server": "v115d6ce",
 "id_pin": "d688c8f1e03d4755af7d2368854fcb4046d0cf67", "id_tool_sha256": "a922363a..."}
```

- `b` stays the tag. It is the label the build was given, and `deploy.sh` compares it against the live
  `version.json` after the upload.
- `id` is the identity: a hash of the bytes that were deployed.
- `id_server` is the same idea for the `_`-prefixed host config, so a change to `_worker.js` alone still
  moves an identity.

## What verifies it

`mkmanifest.py` writes `almahdy-payload-manifest.json` with `web_build` = the id, `id_derived: true`,
and the pin beside it; `tools/release/payload-provenance.sh record` reads that manifest and digests it
(`payload_digest`, which moves when a byte of the payload moves). In `aethongroup/aethon-desktop`,
`tools/release/products.json` names the same manifest and asset with `content_addressed: true`.

The honest limit, and it is written in that entry: the fleet's tree checks skip this product because its
tree is not in that repository, so nothing over there re-derives it. What verifies the id is this
deploy, every time - `buildstamp.py` re-derives over the stamped tree and refuses to deploy if the two
disagree.

## Proved on the t231 tree (25 files, 11116451 bytes)

- id `vcef9835`, server id `v115d6ce`.
- writing `vcef9835` into `version.json` left the derivation at `vcef9835` - the id does not hash itself.
- one byte appended to `index.html` moved it to `v43d5e50`.
- two fresh copies through `buildstamp` + `mkmanifest` gave the same id and the same packed sha256
  `712211427f228c5d808e6136e1d0e8948629939cf7c1474430ac629e8d9a5403`.
- a wrong pin sha256 refuses before deriving; a tree with no id refuses to be packed.
- `payload-provenance.sh record`: digest `6163cc25a14c4c75342fd5e220143214ebad87c2a264d4640c80b10b3ec2bc1e`;
  one byte in `404.html` moved both the id (`v5a37cf1`) and the digest
  (`4461e6518374cf5ed40ec393772e63a8489740267405a27e77cb274f733e41b5`).

## Re-deriving by hand

```sh
python3 buildstamp.py --dir /tmp/dist            # derives, stamps, re-derives, refuses if it moved
python3 mkmanifest.py --dir /tmp/dist --tag t231-ground-probe --out /tmp/dist-payload
```

Both are idempotent: a second run over the same tree gives the same id and the same packed sha256.
