# Secrets in this repository, and what each one can actually do

Written 2026-12-14, after `SITE_READ_TOKEN` was added. This exists because a secret's name is read far
more often than its value, and a name that promises less than the value can do is trusted by the next
person who reads only the name.

Nothing here records a value. It records what each secret is used for and how far it reaches, and it
says plainly where a name and a reach disagree.

## The one gap, named

**`SITE_READ_TOKEN` can write.** The step that uses it only reads: `alhayat-android-publish.yml`'s
finalize job reads `aethongroup/bench-alhayat` to write and deploy the update pointer before the release
stops being a draft, and it needs `contents:read` there and nothing else. The value stored under this
name on 2026-12-14 is the fleet's CI credential, which can write, because a genuinely read-only
fine-grained token has to be minted from the account owner's own session and cannot be created from an
agent run. The name was chosen for the step's need, not for the value's power.

Consequence to keep in view: anyone reading `SITE_READ_TOKEN` and concluding "that one cannot push" would
be wrong. It can. The day a fine-grained read-only token exists for `aethongroup/bench-alhayat`, it
replaces this value under the same name and no workflow changes.

## The rest, as used

| secret | used by | what it is for |
| --- | --- | --- |
| `RELEASE_TOKEN` | the publishers (alhayat, cortex, forge, eon, ferry, ident, lucid, prism, sentrix, redline, almahdy), `console-*` | creates tags and releases, pushes refs, and reads the private site repository. Broad by design: it is the credential that publishes. |
| `SITE_READ_TOKEN` | `alhayat-android-publish.yml` (finalize) | reads `aethongroup/bench-alhayat` to write the pointer. See the gap above. |
| `ALMAHDY_REPO_TOKEN` | `almahdy-site-deploy.yml` | reads `aethongroup/almahdy` for the store tree. Its workflow says `scope repo`, and it is not used anywhere else. |
| `CLOUDFLARE_API_TOKEN`, `CF_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` | the site deploys (cortex, lucid, prism, almahdy, alhayat, datumhq) | uploads to Pages and reads deployment records. Account-wide on the Cloudflare account the token can see. |
| `GH_DL_TOKEN` | the download worker and router workflows | the worker's own access to the release assets it serves. |
| `EON_READ_TOKEN`, `FORGE_ORG_READ_TOKEN` | `eon-*`, `forge-*` | read access to those repositories where the product tree lives elsewhere. |
| `FERRY_KEYSTORE_B64`, `FERRY_KS_PASS`, `REDLINE_KEYSTORE_B64`, `REDLINE_KEYSTORE_PASSWORD`, `REDLINE_KEY_ALIAS`, `AH_KEYSTORE_*`, `STASH_KEYSTORE_*` | the signing jobs | the product signing keys. Never printed, never echoed, never passed on a command line. |
| `LUCID_QA_ACCOUNT`, `ALMAHDY_FIXTURE_NAME`, `ALMAHDY_FIXTURE_PIN` | the QA and fixture gates | a test account and the fixture's own identity, not production credentials. |

## The rule this file is for

When a step needs less than the fleet already has, the name says what the step needs and this file says
what the value can do. When the two disagree, the disagreement is written here rather than left for
someone to discover by reading a workflow that looks harmless.

## 2026-12-23: `SITE_READ_TOKEN` is dead, and has no readers

`SITE_READ_TOKEN` was rejected at 2026-12-16 07:08:29Z and never recovered; `alhayat-pointer-watch.yml`
carries the switch to `RELEASE_TOKEN` with the runs that show it. A code search across every repository in
the account on 2026-12-23 finds no workflow that reads it: the only remaining mentions are this file, that
comment, and the probe registry. A secret with no reader is not a fallback, it is the next person's
mistake, so its removal from the repository secrets was requested on 2026-12-23. The settings page
answered "You can't perform that action at this time", so the deletion is still outstanding and needs a
session with sudo; the value is dead either way. The gap described above is closed in practice: the job
that named this secret reads `RELEASE_TOKEN`, which the probe proves reads `aethongroup/bench-alhayat`
(run 51218485860, 2026-12-23).

## 2026-12-24: one publisher credential, and everything that says so

`RELEASE_TOKEN` is the fleet's only publisher credential. It holds the fine-grained token "AETHON CI agent
2026-12 rotation", owner `aethongroup`, all repositories, with Actions, Contents and Workflows read/write and
Metadata read, and it expires **Friday 2027-12-24**. The procedure that replaces it - including the step where a
regenerate is needed because the value page redirects - is `tools/release/rotation-release-token.md`.

Four things keep that from being a statement in a lane's head:

- `token-reach-probe.yml` proves it by using it, weekly (Mondays 05:17 UTC) against the five repositories the
  fleet publishes from, and on demand. Every line is a verdict a person can read without opening the code:
  `READ-OK`, `REFUSED`, `INPUT-INVALID`, `UNCLASSIFIED`, or `NOT-PRESENT`. `RELEASE_TOKEN` is the required
  secret, so a missing or refused one fails the run by name rather than passing quietly.
- `tools/ci/credential-probes.json` gives every credential a row with its probe and interval, and the daily
  `fleet-credential-probe` run proves the four scheduled ones and appends the result to
  `tools/ci/credential-ledger.jsonl`. A row that describes a credential by an old state is a defect: the
  retired ones now say retired, and their last ledger entry says so too.
- `tools/ci/credential-copies.mjs` compares each lane's copy of a credential across lanes, and now runs daily
  beside the probes. It keeps the newest row per lane and entry, prints `history` for a row that records a dead
  copy rather than a live lane, and refuses to call one lane a comparison. Its blind spot is written in its
  header: two lanes holding different values of the same length, both authenticating today, read as agreeing.
- Nothing substitutes a credential silently. A step that names one credential and uses another must say so in
  the run: `redline-android-lang.yml` prints `SUBSTITUTED CREDENTIAL: ...` into the job summary when it
  delivers with `RELEASE_TOKEN` because `PRIVATE_EVIDENCE_TOKEN` is absent.

Retired on the same day, so nobody looks for them: `FORGE_ORG_READ_TOKEN` was deleted from the repository
secrets (its last live fallback, in `i18n-fleet-sweep.yml`, was removed first), and the classic personal access
token "GitHub PAT (AETHON CI agent)" is gone from the account entirely - the classic-token page reports none -
with its vault item now a pointer named `GitHub PAT (AETHON CI agent) - RETIRED 2026-12-24: use RELEASE_TOKEN`.
See `tools/release/vault-items.md` for why a retired credential is replaced by something that says what it is
rather than by an empty slot.
