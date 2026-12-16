# Token blast radius

Every credential that can act beyond the repository it is used from, what it can reach, and what should
replace it. Started 2026-12-16 when `ORION_OS_DISPATCH_TOKEN` was added to `aethongroup/orion-web`: a
secret that crosses repositories is a blast radius, and one that is not written down is a blast radius
nobody can shrink.

Rule for this file: a credential is named by what it can *do*, not by where it is stored. "Reads one
private repo" and "can push to five" are different entries even when they are the same kind of token.

| secret | lives in | reaches | should become |
| --- | --- | --- | --- |
| `ORION_OS_DISPATCH_TOKEN` | repo secret, `aethongroup/orion-web` | dispatches a workflow in `aethongroup/orion-os` (`shell-deployed`), which is the pin that keeps the ORION image current | a fine-grained PAT limited to **Actions: write on `aethongroup/orion-os` and nothing else** |
| `GH_DL_TOKEN` | repo secret, `aethongroup/aethon-desktop`; installed into the Worker's `GH_TOKEN` on both `aethon-dl` and `datum-dl` | whatever GitHub reads the Worker makes: `matching-refs`, `releases/tags` and the GraphQL release list, on `aethon-desktop` and `redline-downloads`. Measured 2026-12-16: a token in this slot that could read `redline-downloads` and not `aethon-desktop` left every `/sha256` route answering 503 `feed_unreadable` | a fine-grained PAT with **Contents: read on those two repositories only** - it never writes, and the Worker refuses every other repo by an allow-list in `worker.js` |
| `GitHub PAT (AETHON CI agent)` | vault item, read into a sandbox only when a lane needs to push | `aethon-desktop` and `redline-downloads` contents (it pushed to `aethon-desktop` today), and `admin: true` on `orion-web` as measured 2026-12-16. It cannot write Actions secrets: `GET /repos/aethongroup/orion-web/actions/secrets` answers 403 "Resource not accessible by personal access token" | split by job: a push token for the repositories a lane pushes to, and nothing with `admin` on a repository that only needs a dispatch |

## What this file is not

It is not the vault inventory - the vault says what exists and who may read it. This says what each
cross-repo credential can *do*, because that is the question asked when one leaks, rotates or dies.

## Open items

- `ORION_OS_DISPATCH_TOKEN` is not set yet (2026-12-16 07:17 EET): the fine-grained token available to
  the agent can read and push the repository but not write its Actions secrets, so the secret has to be
  created by a credential that can - or by hand in the repository settings. Until it exists, the
  dispatch falls back to `secrets.GITHUB_TOKEN`, which cannot cross repositories, and the ORION image pin
  keeps drifting on the tick.
- One copy, one place: the token for `ORION_OS_DISPATCH_TOKEN` must not also be stored in a second
  repository or a second secret. If a second consumer appears, it gets its own fine-grained token, not a
  copy of this one.
