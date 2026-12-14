# The setup kit: what consumes it, what is proven, and the two gaps

Measured 11 December 2026 against `aethon-desktop` at main. Nothing here is a plan to migrate anything;
it is the state of the thing, so the next person does not have to re-derive it from 84 workflow files.

## What the kit is

A C# WebView2 setup host plus a wizard UI that wraps an NSIS payload into a `Setup.exe`, published as
releases `setup-kit-v2` … `setup-kit-v9` in this repository. A separate, **draft** release called
`build-sources` holds the older `aethon-setup-kit-v3.tgz` and `aethon-setup-kit-v4.tgz`.

## Who consumes it

83 active workflows, all of them in this repository. A grep of the other 29 repositories in the org for
`kit-v`, `setup-kit`, `KIT-NOTES`, `SetupHost` and `aethon-setup-kit` returns nothing, so this is not a
shared library across products: it is one repository's build input.

- **48** fetch by release asset id written into the URL: 41 on `setup-kit-v2`'s `kit.tgz`
  (839052604), 6 on the draft `build-sources`' `aethon-setup-kit-v3.tgz` (824802027), 1 on `kit-v6`
  (855079840, `ident-desktop-release.yml`). `kit-check.yml` used to be the 49th, pinned to `kit-v4`
  (855070575) - a kit that belongs to no release and is older than the one that ships. On 2026-12-14 it was
  moved to `tools/release/setup-kit-shipped.json`, which names `setup-kit-v9` / `kit-v9.tgz` and its sha256,
  and fetches from the public release download instead of `api.github.com`.
- **2** pin the asset id in a workflow env rather than a URL: `kit-v9` (863448804) in
  `sentrix-desk-2216.yml` (IDENT's current builder) and `cortex-desk-584.yml`.
- **32** fetch from Google Drive, across 22 distinct file ids, unversioned.

Kits with no consumer at all: **v5, v7, v8**, and the published `setup-kit-v3` asset (855001016).

A grep for the asset id alone undercounts: v9 was invisible to it until the env pin was read.

## What is proven about the installers

- Every published Windows installer survived twenty true first installs: run 48730937049,
  06:46–07:19Z on 11 December, ten installers — forge, eon, lucid, ident, prism, cortex, redline, nur,
  alhayat, orion — ending "every published Windows installer survived every first install".
- **No shipped Windows installer is built from a Drive kit.** The current builder of each is
  electron-builder or makensis and references no kit: `forge-desktop2`, `eon-desktop`,
  `lucid-build-win`, `prism-build-desktop`, `cortex-desk-publish`, `nur-desktop`, `orion-desktop`,
  `alhayat-desktop`. The only shipped product built from the kit is IDENT, by `sentrix-desk-2216.yml`.
- The Drive files are therefore a **reproducibility** gap, not an install gap.

## Gap 1 — reproducibility

- 32 workflows fetch an unversioned Drive file. Eight of the 22 ids were hashed: one is byte-identical
  to the draft `build-sources` v3 asset; the rest match no released kit sha — the 16 KB ones carry only
  `host/` and `ui/`, and one 297 KB file is not a kit at all but a FORGE web payload
  (`./app/index.html`, icons). A re-cut from those files cannot be shown to be the same builder as what
  shipped.
- Six workflows depend on an asset inside a **draft** release. That is not a fetch problem: two runs on
  3 December (`styled-eon-191` job 143934574925 at 01:36Z, `prism-desk-1043` job 143946814577 at 02:04Z)
  fetched asset 824802027 with the workflow's own read-only token 56 and 84 minutes after
  `build-sources` was created as a draft, and built `AethonSetup.exe` from it. But a draft asset is
  invisible in the UI and can be replaced without a release event, so what those six build is not
  pinned to anything a person can see.

## Gap 2 — rate-limit fragility

51 of the 83 fetch their kit through `api.github.com` with the workflow's own token. Every one of them
fails when the installation's hourly API quota is exhausted, and until now the failure said nothing:

- `kit-check.yml` went red at 06:46 and 07:24 on 11 December with `curl -f`'s exit 22 and no reason —
  a 403, a 404 and a broken handshake all read the same. Fixed in f3cf0da32: the code is taken from
  `-w`, printed with the byte count, a transport failure is 000 and distinct from any HTTP answer, and
  the first 400 bytes of the body are printed on a refusal.
- `kit-asset-reachability.yml` (dispatch-only, `contents: read`, three outcomes) got HTTP 403
  "API rate limit exceeded for installation" for a **published** control at 07:38Z, and reported
  COULD-NOT-RUN rather than blaming the draft asset it was asked about.

So the kit is a shared failure point: 51 builds stop together when the quota runs out, for a reason
that is not about the kit.

## The mitigation that needs no mirror

The download worker already serves the kits. `https://aethon-dl.aethongroup.workers.dev/gh/aethongroup/aethon-desktop/<tag>/<file>`
returns the asset byte-exact — verified for `setup-kit-v2`, `kit-v4` and `kit-v9`, each sha256 equal to
the release asset — needs no token, and does not consume the API quota. The fix is a URL change plus a
sha pin, not new storage.

One exception: the draft `build-sources` asset answers 404 through the worker, because a draft release is
not public at all. Those six need the release published before any of this reaches them.

The sha256 for v2–v6 is already recorded in `tools/release/asset-baseline.json`.

## The shape to migrate to

IDENT's builder, `sentrix-desk-2216.yml`, is the reference:

- the kit asset id and its sha256 are pinned in the workflow;
- a staleness check compares the pin against the head of the kit line and refuses a stale pin **by
  name**, because a stale pin cannot report itself;
- content assertions on what the kit holds (`autoFail` in `ui/wizard.js`, `UiFailed` in
  `host/SetupForm.cs`) so a wrong kit cannot pass as the right one.

## Not doing now

No migration. Nothing shipped is broken: the installers are measured and the kits that built them are
reachable. The 83-workflow migration is a project for later, and it is an improvement to provenance
rather than a rescue.
