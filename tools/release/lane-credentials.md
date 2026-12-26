# Which credential a lane reads, and the one line that proves it

Written 2026-12-25, after two lanes spent an hour on dead credentials in two different shapes: one
holding a token that had been revoked that afternoon, and one whose `git fetch` worked because the
repository was public, so its token was never used at all.

**There are two GitHub credentials in this fleet. If a lane is reading anything else, it is reading a
retired value.**

| credential | who reads it | where it lives | what it can do |
| --- | --- | --- | --- |
| `GitHub token (instinct land lane)` | every lane that works from a shell: push lane, Lucid, ORION, library site and secrets, the hourly repository checks | vault item, materialised with `tools vault write-file` | Contents, Workflows and Actions read and write on eight repositories: aethon-desktop, orion-os, orion-web, maktab-library, almahdy, site-datum, majlis, nur-web. Metadata read. Expires 2027-01-24 |
| `RELEASE_TOKEN` | nothing new. The workflows that publish from Actions use it today and move to a minted app token | `aethon-desktop` Actions secrets only - never a vault item, never a file | the fleet publisher, all repositories |

Everything else in the vault whose name contains a token is a **pointer or a retired value**: the
`RETIRED 2026-12-24` item, `github pat aethon ci agent, from the site lane`, the per-product release
tokens. Reading one of those gives Bad credentials, and it will keep doing so.

## The one line, before the work

```bash
tools vault write-file --name 'GitHub token (instinct land lane)' --key password --return-channel app_chat
bash tools/ci/vault-file-check.sh <the path it printed>
bash tools/ci/credential-preflight.sh --repo aethongroup/<the repo you will write to> \
     --expect-login aethongroup --token-file <the same path>
```

Add `--need read` for a lane that only reads, and `--probe-write` when the repository is public - a
public repository answers `push:true` in metadata for a token that cannot write at all, and only a
dry-run push settles it.

Run it **before** the work, not at the push. A lane that discovers its credential is dead after it has
done the work has wasted the work.

## Two traps this file exists to stop

- **`git fetch` on a public repository proves nothing.** `aethon-desktop`, `orion-os`, `orion-web`,
  `redline-downloads`, `eon`, `datum-legal`, `datum-hub`, `majlis-desktop` and `.github` are public, so
  git clones and fetches them with no credential at all. A lane that says "git works, so the token is
  fine" is describing anonymous access. The API call is the one that uses the token.
- **A dead token in a clone's remote URL makes a writable machine look read-only.** Measured 2026-12-26:
  a lane ran `git push`, read "Invalid username or token. Password authentication is not supported for Git
  operations", concluded it had no write credential and told main it could not publish - while the item in
  the table above had Contents write the whole time. The URL carried the retired token, and the reads that
  worked were anonymous, because the repository is public. The refusal names the URL's token and says
  nothing about the lane's grant: run `credential-preflight.sh --probe-write` with the table's item before
  reporting that a machine cannot push.
- **A path from `write-file` is a claim, not a fact.** The vault materialises into the shell box, not
  the box the tools CLI runs in. `vault-file-check.sh` turns the path into a fact before anything
  depends on it.

## If the check fails

- `COULD-NOT-RUN: ... Bad credentials` - the value is retired. Re-read `GitHub token (instinct land lane)`;
  if that is the item you already read, tell main rather than trying other items.
- `COULD-NOT-RUN: nothing at <path>` - wrong box, or a path kept from an earlier call. Call write-file
  again in this run.
- `FAIL: the credential belongs to '<other>', not 'aethongroup'` - right kind of credential, wrong
  account. Stop; do not publish.
- `FAIL: ... 404` on a private repository - that repository is outside the grant. Ask main to add it;
  do not widen anything yourself.
