# Environments: migration plan

Status: PARTLY EXECUTED on 2026-12-11. Section 0 records what was done and where the rest of this document is now
out of date. Written 2026-12-11 around 00:40 EET, after the audit of this repository's 29 secrets. Every number in
sections 1 to 8 was measured through the GitHub API or read out of the workflow files at that time; nothing is
estimated.

## 0. What was executed, and where this plan is now wrong

Measured on the evening of 2026-12-11:

- **One environment exists, called `signing`**, not the two this plan proposed. Its deployment branch policy
  allows `main` only, it has no required reviewers, and it holds 21 secrets verified name for name against the
  repository's signing names, with none missing and none extra. `CF_API_TOKEN` was not moved, so the
  `cloudflare-deploy` environment in section 4 was never created.
- **13 jobs declare `environment: signing`**: the eleven build workflows listed in section 5, plus
  `keystore-check.yml` and `keyid.yml`. The repository now holds 33 secrets and 426 workflow files. Section 1's
  numbers are the ones measured at 00:40 and are left as written.
- **The repository-level copies were kept**, so section 6 step 4 is not done and should not be. A secret value
  cannot be read back, so a keystore lost that way is a product re-keyed and every installed copy handed over
  again. The forgetting case is covered by a push gate instead, `tools/ci/lint-keystore-environment.py`, which
  refuses a job that names a keystore secret without declaring the environment. It reads 13 jobs, all 13
  declaring, none carried.
- **The environment is proved.** `keystore-check.yml` run 48800642692 declares the environment and does nothing
  but decode `FORGE_KEYSTORE_B64`; it read keystore sha256 `cc14c8ae...` and certificate
  `FA:3E:A5:0E:...:4E:76`, the same values `tools/release/SIGNING-KEY.md` records for the shipping key.
- **A lane proved it signs from the environment.** ALMAHDY run 48798379080 declared it and produced an APK with
  `V2 Signer: certificate DN: CN=AlMahdy, O=Al-Mahdy Yard, L=Cairo, C=EG`, v1 and v2 both verified. Its gate
  then stopped with exit 3 and named four rows this machine could not measure, rather than failing the product.

### The one consequence a lane will hit and not expect

The branch policy is real, so **a dispatch from any branch other than `main` fails at job setup** with
`Branch <name> is not allowed to deploy to signing due to environment protection rules`. That message appears in
the check-run annotations and not in the run's log, so the run reads as a mystery to whoever hits it. It is the
policy working: a branch can edit its own workflow, so accepting a branch means accepting that branch's copy of
the signing step. Dispatch from `main`.

## 1. Measured state

- 29 repository secrets on `aethongroup/aethon-desktop`, every one read by at least one workflow.
- 0 environments (`GET /environments` -> `total_count: 0`).
- 1 collaborator: `aethongroup`, role admin. No teams, no other accounts.
- No branch protection rule (`GET /branches/main/protection` -> 404) and, until 2026-12-11 00:33, no ruleset.
- Since 2026-12-11 00:33 there is ruleset 29236781 on the default branch: `deletion`, `non_fast_forward`,
  `required_linear_history`, no bypass actors. It stops history being rewritten or deleted. It does not stop a
  push that adds or changes a workflow file.
- Since 2026-12-11 03:42Z there is one repository secret on `aethongroup/orion-web`: `CF_API_TOKEN`, the same
  Pages deploy token as this repository's, set as that repository's own secret rather than borrowed. Two
  facts to keep with it: it is a **second copy of one credential**, so rotating the Pages token now means
  rotating it in two repositories, and a rotation that misses orion-web shows up as a red ship there rather
  than as a silent failure; and it is justified rather than convenient, because a workflow cannot read
  another repository's secret and ORION now ships from its own tree (`deploy-triggers.md`). The
  alternative was the dispatch-only publisher in this repository that nobody exercised, which is the thing
  the change removed.
- Fork pull requests receive no secrets. So the exposure is not "a stranger opens a PR and reads them". It is
  that every job in this repository runs with the authority of the one account that owns every private repo, so
  a bad commit on main, or one leaked write-capable token, reaches all 29 at once.

### Required status checks on main: deliberately off

Measured 2026-12-11 03:40 EET: `GET /branches/main/protection` answers 404, and ruleset 29236781 carries
`deletion`, `non_fast_forward` and `required_linear_history` only. No required status check exists on main.

Ruling, the account owner, 11 Dec 2026 03:35 EET: it stays that way, and this is a decision rather than an
oversight. Required checks on a branch force a pull-request flow, because a push to a branch that requires
checks is refused; every lane here pushes straight to main after a rebase, so turning them on at once would
stop every lane at once. It would also enforce in the wrong place: the enforcement that matters is at the
deploy, where a gate that refuses has already been proven, and a bad commit that cannot reach production is
a bounded problem while a broken push flow is not.

So: gates are authoritative on the deploy path, main stays pushable, and linear history stays enforced.
Revisit when the fleet moves to pull requests. That is a workflow change rather than a ruleset edit, and it
needs its own decision.

## 2. What an environment buys, and what it does not

Buys: a secret stored on an environment is readable only by a job that declares `environment: <name>`. A
workflow that never needed `CF_API_TOKEN` stops being able to read it by accident, and the readable set for each
job becomes a line of YAML a reviewer can see.

Does not buy: a boundary against a push to main. Any commit can add `environment: <name>` to a job and read the
same secret. A real boundary needs required reviewers on the environment, which means a person approves every
deploy, and that would stop the unattended publishes this repository exists to run. So this plan reduces
accidental exposure and makes the surface legible. It does not close the push path, and nothing in it should be
described as if it did.

## 3. Scope

Moves: `CF_API_TOKEN` (the Cloudflare key that can deploy every site and rewrite worker secrets) and the 24
signing secrets for 7 products (a leaked signing key signs apps as that product).

Does not move: the read tokens (`EON_READ_TOKEN`, `GH_DL_TOKEN`). Two jobs, narrow purpose, not worth the churn.
`RELEASE_TOKEN` also stays for now: it is the publish token for nine products' paths, and moving it means either
nine copies of one value on nine environments or nine separate tokens. That is a decision about how publishing
should be split, not a mechanical migration, and it should be taken on its own.

## 4. Proposed environments

> Built instead: one environment, `signing`, holding the 21 signing secrets. `CF_API_TOKEN` was not moved and no
> `cloudflare-deploy` environment exists; see section 0.

Two environments, because no job in this repo needs a Cloudflare key and a signing key at the same time:

- `cloudflare-deploy`: `CF_API_TOKEN`. Consumers: the 13 workflows in section 5.
- `android-signing`: the 24 keystore secrets. Consumers: the 11 build workflows in section 5.

### Migration blocker: nine names referenced by workflows, none of them repository-level

Six are primary and two are fallbacks: `PRISM_KEYSTORE_BASE64`, `PRISM_KEYSTORE_PASSWORD`, `PRISM_KEY_ALIAS`,
`PRISM_KEY_PASSWORD` (read by `prism-build-android.yml`), plus `FORGE_KEYSTORE_BASE64` (the fallback in
`forge-android.yml`) and `CF_ACCOUNT_ID` (read by `console-drift.yml`).

`AH_KEYSTORE_B64`, `AH_KEYSTORE_PASSWORD` and `AH_KEY_ALIAS` were on this list and are not any more:
`alhayat-android-publish.yml` was deleted on 2026-12-11 (2392fa1a2). Al-Hayat's Android builds from
`bench-alhayat`'s `alhayat-apk.yml` and publishes from its `release.yml`, so no workflow in this repository
reads an `AH_` name and there is nothing here for the owner to create.

They are either org-level secrets or absent, and this cannot be settled from here: `GET
/orgs/aethongroup/actions/secrets` answers 404 to this account's token, which has `repo, workflow` and no
`admin:org`. It is a blocker rather than a task because of one property of org-level secrets: they cannot be
scoped to an environment. A workflow that depends on one cannot be migrated until the value exists as a
repository-level environment secret, and only the account owner can put it there.

This is a fact about what the owner has to do, not work for this lane.
Org-level secrets cannot be scoped to an environment, so any workflow that depends on one cannot be migrated
until that value exists as a repository-level environment secret. Each of those workflows guards the absence
loudly (`prism-build-android.yml` prints whether the value is set; `forge-android.yml` falls back from
`FORGE_KEYSTORE_B64` to `FORGE_KEYSTORE_BASE64`), so the absence is visible rather than silent. It still has
to be resolved before those jobs can move.

## 5. Per workflow

`environment today` is the environment the job actually declares, as measured rather than as remembered.
That sentence used to read "none for every row: no workflow in this repository declares one", which was true
when it was written and stopped being true when the signing environments landed. Measured 2026-12-11 with
`tools/ci/lint-keystore-environment.py`: 13 jobs read a signing keystore, all 13 declare
`environment: signing`, and 0 are carried with a reason (426 workflow files read). If this line and the lint
ever disagree again, the lint is the measurement and this line is the thing that has not been re-read.

### Cloudflare key consumers

| workflow | trigger | what it does with the key | change | what breaks if the secret is only on the environment | rollback |
|---|---|---|---|---|---|
| console-drift.yml | push, schedule, dispatch | reads the deployed console, compares with the repo | add `environment: cloudflare-deploy` | a push-triggered run that does not declare it cannot read the key and reports drift it cannot check | remove the `environment:` line |
| cortex-web-deploy.yml | push, dispatch | Pages deploy of the CORTEX site | same | the push deploy fails at the deploy step | same |
| datumhq-deploy.yml | dispatch | checkout private datumhq with `RELEASE_TOKEN`, deploy with the key | same (key only; `RELEASE_TOKEN` stays repo-level) | deploy fails; the checkout still works | same |
| dl-route-watch.yml | push, release, schedule, dispatch | reads route state from the Cloudflare API | same | the watch cannot read routes | same |
| dl-worker-deploy.yml | dispatch | deploys the router worker and re-puts its `GH_TOKEN` | same | the deploy fails before it writes anything | same |
| dl-worker-push-deploy.yml | push, dispatch | deploys the router on push, then proves it | same | push deploys stop | same |
| dl-worker-readback.yml | dispatch | fetches the deployed worker script and compares with the tree | same | the readback cannot fetch | same |
| dl-worker-token.yml | dispatch | puts `GH_TOKEN` on both worker hostnames | same | the rotation step fails | same |
| downloads-page.yml | release, schedule, dispatch | builds the download page and update feeds, deploys | same | the page stops updating on release | same |
| ident-console-deploy.yml | dispatch | builds and deploys the IDENT console | same | deploy fails | same |
| lucid-web-deploy.yml | dispatch | LUCID site deploy and publish | same | deploy fails | same |
| ~~orion-web-ship.yml~~ | — | removed 2026-12-11: ORION ships from aethongroup/orion-web's own push workflow now (deploy-triggers.md) | n/a | n/a | git revert |
| prism-web-deploy.yml | dispatch | PRISM site deploy | same | deploy fails | same |

Five of these run on `push` or `schedule`: `console-drift.yml`, `cortex-web-deploy.yml`, `dl-route-watch.yml`,
`dl-worker-push-deploy.yml`, `downloads-page.yml`. Those are the rows where an environment is most useful and
also the rows where a mistake is quiet, because a scheduled job that cannot read its secret still runs and still
reports. Of the five, only `console-drift.yml` guards today (`if [ -z "$CF_API_TOKEN" ]` at line 30); the other
four do not check the token before using it. So each of those four should gain an explicit
`if [ -z "$TOKEN" ]; then exit 1; fi` guard in the same commit that adds the environment, so a missing secret is
a red run and not a green run that checked nothing.

### Signing key consumers

| workflow | product(s) | secrets read | change | rollback |
|---|---|---|---|---|
| forge-android.yml | FORGE | FORGE_KEYSTORE_B64 (falls back to FORGE_KEYSTORE_BASE64), FORGE_KEYSTORE_PASSWORD, FORGE_KEY_ALIAS | add `environment: android-signing` | remove the line |
| cortex-android-build.yml | CORTEX | FORGE_* keystore | same | same |
| eon-android-build.yml | EON | FORGE_* keystore | same | same |
| prism-build-android.yml | PRISM | FORGE_*, LUCID_*, PRISM_* keystores | same | same |
| lucid-build-android.yml | LUCID | LUCID_* keystore | same | same |
| nur-android.yml | NUR | MISHKAT_* keystore | same | same |
| orion-android.yml | ORION | ORION_* keystore | same | same |
| ident-android.yml | IDENT | SENTRIX_* keystore | same | same |
| sentrix-android-src-gate.yml | SENTRIX | SENTRIX_* keystore | same | same |
| stash-build.yml | STASH | STASH_* keystore | same | same |
| keystore-check.yml, keyid.yml | (checks only) | several keystores | same | same |

All eleven are `workflow_dispatch`, so a broken signing path cannot fail on its own at 3am; it fails when
someone dispatches it, in front of them. `forge-android.yml` reads the produced certificate back with
`apksigner` and fails the run if it is not the expected one (lines 282-289), so a job that could not read its
keystore goes red instead of publishing an APK signed with the wrong key. Keep that assertion, and confirm the
other builds assert their certificate too before their `environment:` line is added: it is the reason this
migration is safe to attempt on a signing path at all.

## 6. Sequencing that needs no downtime

The order matters because of one hard fact: **nobody can read a secret's value back out of GitHub, and no tool
here can copy one from a repo secret to an environment secret.** Every value has to be written again by whoever
holds it. So the migration must be arranged so that no moment depends on a value being copied at cut-over.

1. Create the two environments (no secrets, no protection rules). Nothing reads them yet.
2. Write the environment secrets. Each value is entered once, by whoever holds it. Until this step is done for a
   given secret, nothing else can proceed for that secret.
3. Add `environment: <name>` to one workflow. Dispatch it. Read the run.
4. Only after that run is green: delete the repository-level copy of the secrets that workflow alone reads. If a
   second workflow still reads the same secret at repository level, it keeps working, which is why step 4 is per
   secret and not per workflow.
5. Repeat 3 and 4 per workflow.

Step 4 was declined on 11 Dec and is not to be done: the repository copies stay, and the protection against a job
that forgets the declaration is a push gate rather than a deletion (section 0). That makes the whole sequence
reversible, which is the property this plan wanted and could not get from step 4.

Rollback at any point before step 4 is a one-line commit removing the `environment:` declaration: the
repository-level secret is still there, so the job reads it again and nothing was lost. After step 4, rollback
means writing the value back, so step 4 is the only irreversible step and it should be the last thing done for a
secret, on a night when someone can watch the next scheduled run.

## 7. Rotation procedure, and the three places a token lives

This is not a footnote to the migration: a rotation that stops at GitHub has not rotated anything.

For the router token (`GH_DL_TOKEN`, formerly `DL_ROUTER_GH_TOKEN`) the same value lives in three places:

1. the repository secret `GH_DL_TOKEN`;
2. the Cloudflare worker secret `GH_TOKEN` on `aethon-dl`, written by `dl-worker-deploy.yml` and
   `dl-worker-token.yml`;
3. the Cloudflare worker secret `GH_TOKEN` on `datum-dl`, written by `dl-worker-token.yml`.

Deleting or replacing (1) leaves (2) and (3) serving the old value, and the router keeps answering from the old
token until something re-puts it. The correct rotation is: write the new value to (1), then dispatch
`dl-worker-token.yml`, which puts the new value on both hostnames and then proves it by asking each hostname a
question that can only be answered from GitHub. Only then is the old token dead. If the old token is revoked
before that dispatch runs, the router answers 403 and serves its cache until the dispatch lands.

Any future token that a worker holds follows the same shape: find every place the value was copied to before
calling the rotation done.

## 8. Decisions this plan needs, and from whom

- Whether to migrate at all tonight's evidence says yes for the Cloudflare key and the signing keys. It changes
  no behaviour and it makes the readable set explicit. It does not close the push path (section 2).
- The seven secrets that are not repository-level (section 4) need a decision: are they org-level, and if so do
  they move to a repository environment secret, which means the value has to be re-entered for this repository
  alone?
- `RELEASE_TOKEN` stays out of this plan by decision. If publishing is ever split per product, that is its own
  plan.
- The signing-key question is separate and user-visible: FORGE's keystore signs four products (CORTEX, EON,
  FORGE, PRISM). Splitting it changes the signing key, and an installed app signed with the old key cannot
  update in place; it needs a reinstall. That is a decision with a cost to the person using the app, so it is not
  part of a secrets migration.
