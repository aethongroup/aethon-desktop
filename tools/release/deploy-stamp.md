# One stamp, every page deploy

2026-12-22. A queued run created before a fix deployed over a newer build of the download site, because
nothing in the path could ask which of two trees was later. `deploy-lineage.mjs` answers that question from
the commit graph. It can only answer it if every page deploy says which commit it built from and when it
generated the tree - so this is the shape, and it is the same shape everywhere.

## The file

`build.json`, at the root of the tree being deployed:

```json
{
  "commit": "<40-hex sha of the commit the tree was built from>",
  "generated": "2026-12-22T11:40:44Z",
  "product": "datum-dl",
  "source": "what was built, in one line a person can read"
}
```

Rules that make it usable:

- `commit` is the commit the TREE was built from, not the commit that triggered the run and not the commit
  that deploys it. A queued run builds late from an old commit; that old commit is the answer.
- `generated` is when the tree was generated, UTC, `Z`, second precision. Not when the run started, not when
  the deploy finished.
- Neither field may be absent, and neither may read `unknown`. A stamp that cannot name its commit is refused
  by the guard rather than compared, because provenance that reads "unknown" is how a stale build was served
  in public without anything failing.
- Written where the tree is generated, before the deploy step, so the deploy publishes the stamp it built.
- The same file the guard reads: `refuse-backwards-deploy.mjs <dir> --live <url-to-live-build.json>`. No
  product-specific shape, no adapter, no second reader.

## What each deploy needs to start writing it

| workflow | today | to write the stamp |
| --- | --- | --- |
| downloads-page.yml | `build.json` with `generated` and `commit`; guarded | nothing - it is the reference |
| lucid-web-deploy.yml | guarded | nothing |
| policies-deploy.yml | guarded | nothing |
| forge-site-deploy.yml | `version.json` with `build` and `source_commit`, no time | add `generated` at generation time (and a `commit` alias for `source_commit`), or write `build.json` beside it |
| datum-hub.yml | references `build.json` twelve times, writes no `generated` | write `generated` where the tree is generated |
| alhayat-site-deploy.yml | no stamp | write `build.json`: two lines and a file |
| ident-web-deploy.yml | no stamp | as above |
| majlis-site-publish.yml | no stamp | as above |
| datum-tv-web.yml | no stamp | as above |
| redline-site-deploy.yml | no stamp | as above |
| prism-web-deploy.yml | no `pages deploy` in the file | nothing to guard until it deploys |

A deploy that writes no stamp is not protected, and its absence must not read as protection: the callers
file (`deploy-lineage-callers.md`) lists the guarded ones, and this file is the work to bring the rest up to
the rule.
