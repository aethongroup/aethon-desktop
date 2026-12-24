# Token blast radius

Every credential that can act beyond the repository it is used from, what it can reach, and what should
replace it. Started 2026-12-16 when \`ORION_OS_DISPATCH_TOKEN\` was added to \`aethongroup/orion-web\`: a
secret that crosses repositories is a blast radius, and one that is not written down is a blast radius
nobody can shrink.

Rule for this file: a credential is named by what it can *do*, not by where it is stored. "Reads one
private repo" and "can push to five" are different entries even when they are the same kind of token.

| secret | lives in | reaches | should become |
| --- | --- | --- | --- |
| \`ORION_OS_DISPATCH_TOKEN\` | **never created, and not going to be** | nothing: it does not exist. It was proposed so \`aethongroup/orion-web\` could dispatch \`aethongroup/orion-os\`'s \`shell-deployed\` workflow, because a workflow's own \`GITHUB_TOKEN\` is scoped to the repository running it and cannot cross repositories - which is why every orion-web deploy printed "could not dispatch" and the ORION image pin drifted | nothing to replace. The cross-repository dispatch is dropped: orion-os checks its own host on a short schedule (every twenty minutes) and its guard refuses to pin a build the host has already replaced, so the pin is kept current by being checked rather than by being told. No credential is needed for that, and none is held for it |
| \`GH_DL_TOKEN\` | repo secret, \`aethongroup/aethon-desktop\`; installed into the Worker's \`GH_TOKEN\` on both \`aethon-dl\` and \`datum-dl\` | whatever GitHub reads the Worker makes: \`matching-refs\`, \`releases/tags\` and the GraphQL release list, on \`aethon-desktop\` and \`redline-downloads\`. Measured 2026-12-16: a token in this slot that could read \`redline-downloads\` and not \`aethon-desktop\` left every \`/sha256\` route answering 503 \`feed_unreadable\` | a fine-grained PAT with **Contents: read on those two repositories only** - it never writes, and the Worker refuses every other repo by an allow-list in \`worker.js\` |
| \`AETHON_DESKTOP_TOKEN\` | repo secret, \`aethongroup/eon\` | it is meant to create releases in \`aethon-desktop\` from EON's own site deploy. Measured 2026-12-19 02:46Z: **rejected, HTTP 401** - present and meaningless, so the deploy's own pre-flight refuses before building. The same lane says it built and discarded three release files before that pre-flight existed, which is the worse half: a lane trusting this secret produces nothing and says nothing | **repair or remove.** Until it is replaced, EON's site deploy cannot run from its own repository and the deploy goes through the site lane, which holds a working credential. A secret that fails silently is not a fallback, it is a lane that reports success and ships nothing |
| \`FORGE_ORG_READ_TOKEN\` | repo secret, \`aethongroup/aethon-desktop\`; the REDLINE lanes' checkout of the product tree | **measured 2026-12-19 09:08**: reads \`aethon-desktop\` and \`redline-downloads\`, **refused on \`overdrive\`** - the one repository those lanes exist to build. It worked at 03:50 the same morning and failed at 06:33 with "could not read Username for 'https://github.com'", and nothing in this file said what it was supposed to reach, which is how five hours went into asking lanes to guess | **retired 2026-12-24.** \`RELEASE_TOKEN\` reads every repository this one did and \`overdrive\` as well. The silent fallback to \`RELEASE_TOKEN\` is gone from \`.github/workflows/i18n-fleet-sweep.yml\` (the last live one) and from the REDLINE lanes, so a refusal now fails naming the secret instead of stepping over it. \`fleet-credential-probe.yml\` still lists it, which is right: with the secret deleted the probe reports \`NOT-PRESENT\`, a readable verdict rather than a fallback |
| \`GitHub PAT (AETHON CI agent)\` | vault item, read into a sandbox only when a lane needs to push | \`aethon-desktop\` and \`redline-downloads\` contents (it pushed to \`aethon-desktop\` today), and \`admin: true\` on \`orion-web\` as measured 2026-12-16. It cannot write Actions secrets: \`GET /repos/aethongroup/orion-web/actions/secrets\` answers 403 "Resource not accessible by personal access token" | **retired 2026-12-24.** The vault item is now a pointer, not a credential: it names the secret, the token name, the owner and the expiry, and says that a lane which needs to push dispatches a workflow. The live credential is the Actions secret \`RELEASE_TOKEN\` on \`aethon-desktop\` (fine-grained token \`AETHON CI agent 2026-12 rotation\`, expires 2027-12-24). Rotation: \`tools/release/rotation-release-token.md\` |

## How to answer "which secret can reach this repository" in one run

\`token-reach-probe.yml\` takes secret names and repositories as inputs and runs \`git ls-remote\` with each one,
reporting READ-OK, REFUSED or NOT-PRESENT. It never prints a value: the token goes from the secrets context
into git's environment, and git's own output is sanitised before anything is echoed.

 gh workflow run token-reach-probe.yml --repo aethongroup/aethon-desktop \
 -f secrets=RELEASE_TOKEN,FORGE_ORG_READ_TOKEN -f repos=aethongroup/overdrive

Ask it before asking a lane, and ask it about the repository that matters rather than one the credential can
still read - a token narrowed to everything except its purpose passes every other probe.

## A 404 is not a missing tag

`GITHUB_TOKEN` is scoped to the repository that runs the workflow, so a lookup in any other
repository answers 404 - the same answer a tag that does not exist gives. Measured 2026-12-23 in
`dl-worker-push-deploy.yml`: "the by-tag lookup for `orion-v0.9.0-b158` in `aethongroup/orion-os`
answered 404 and the release list this run can see does not carry that tag", and the generation
carried on without `orion-iso/part-1` and `part-2`. A quiet drop, not a red: nothing failed, so
nothing was filed.

The distinction to hold: a 404 from a read that cannot see the repository is a fact about the
credential; a 404 from a read that can see it is a fact about the tag. Only the second is about the
tag. When a step needs another repository's data, check the credential before the data, and when a
generation reports what it held out, that report is the finding rather than a footnote.

## What this file is not

It is not the vault inventory - the vault says what exists and who may read it. This says what each
cross-repo credential can *do*, because that is the question asked when one leaks, rotates or dies.

## Open items

- \`ORION_OS_DISPATCH_TOKEN\` does not exist in \`aethongroup/orion-web\` and is not going to. Decided
 2026-12-16 07:17 EET after the agent that would have created it found it could not: the fine-grained
 token available to that lane holds \`admin: true\` on the repository but not the Secrets permission, so
 \`GET /actions/secrets\` answers 403, and the two routes left were widening a push-capable token to write
 secrets or asking the user for a paste mid-task. Neither is worth it for a pin, so the drift moved to
 the polling side instead: orion-os runs a short schedule of its own and its guard refuses to pin a
 build the host has already replaced. A missing credential with a stated reason is cheaper than a
 present one with a blast radius.
- One copy, one place: when a credential is added here, its value is not stored in a second repository or
 a second secret. A second consumer gets its own fine-grained token, never a copy of the first.
- `dl-worker-push-deploy.yml`'s release-list generation reads releases from repositories other than
 the one running it, on `GITHUB_TOKEN`, which cannot see them - so those parts are held out of the
 generation and the run still reports that it generated. `RELEASE_TOKEN` reads every repository that
 step needs, so the fix is the credential that already exists and not a new one.
