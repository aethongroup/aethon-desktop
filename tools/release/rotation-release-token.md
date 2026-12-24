# Rotating the fleet publisher token (`RELEASE_TOKEN`)

One credential publishes for the fleet, and this file is how it gets replaced. Written 2026-12-24, the day
it was done, as the sequence that was actually performed - including the step that went wrong, because that
is the part a tidy procedure usually leaves out and the part that costs an hour at the wrong moment.

## What it is

| | |
| --- | --- |
| Secret name | `RELEASE_TOKEN`, GitHub Actions secret on `aethongroup/aethon-desktop` |
| Token name | `AETHON CI agent 2026-12 rotation` (fine-grained personal access token) |
| Owner | `aethongroup` |
| Repository access | All repositories owned by `aethongroup` |
| Permissions | Actions: read and write. Contents: read and write. Workflows: read and write. Metadata: read (mandatory). |
| Expires | **Friday 2027-12-24**. Same week next year: diarise it in the first week of December 2027. |
| Where the value lives | Only in the Actions secret. No file, no note, no vault item, no message carries it. |

`RELEASE_TOKEN` is the only publisher credential. `FORGE_ORG_READ_TOKEN` was retired on 2026-12-24: it had
answered 401 since 2026-12-21, and the lanes that used it fell back to `RELEASE_TOKEN` silently. The fallback
is gone from `.github/workflows/i18n-fleet-sweep.yml` and the REDLINE lanes, so a refusal now fails loudly and
names the secret instead of quietly using the other one. A credential that fails quietly is worse than a
missing one, because the run still reports success.

## What reads it

- `aethon-desktop` releases, pins, hygiene checks and the i18n sweep.
- The REDLINE android lanes (`redline-android-release`, `redline-android-capture`, `redline-android-lang`),
  which read the `aethongroup/overdrive` product tree with it.
- `pins-follow-releases`, which checks out and pushes with it.

If a lane needs to *push* rather than read, it dispatches a workflow that uses the secret. Nothing copies the
value out of the secret into a sandbox.

## The procedure, as performed on 2026-12-24

1. **Sign in to GitHub as `aethongroup` in a browser session you control.** Settings -> Developer settings ->
   Personal access tokens -> Fine-grained tokens -> Generate new token.
2. **Name it for the rotation, not for the job**: `AETHON CI agent 2026-12 rotation`. GitHub rejects a name
   over 40 characters at submit with no useful message; the previous name was 49 characters and vanished into
   a validation error. Keep the name short and dated, and use the same string in the vault entry and in this
   file, so the three agree when somebody greps for it in a year.
3. **Set the resource owner to `aethongroup`, repository access "All repositories", expiration one year.**
4. **Set exactly these permissions**: Actions read/write, Contents read/write, Workflows read/write. Metadata
   read is added automatically and cannot be removed. Nothing else - no admin, no packages, no organization
   permissions.
5. **Generate, then copy the value immediately.** The value is shown once, on a page that redirects when you
   navigate. On 2026-12-24 the redirect happened before the value could be copied, and the only way back to a
   visible value was **Regenerate token** on the token's own page
   (`https://github.com/settings/personal-access-tokens/<id>`). Regenerating invalidates the previous value,
   which is fine *before* anything has been written with it, and it mails the account a second time - that
   second mail is expected, not a compromise. If you are reading this because two mails arrived three minutes
   apart: that is what it was.
6. **Write the secret.** `aethon-desktop` -> Settings -> Secrets and variables -> Actions -> `RELEASE_TOKEN` ->
   Update. Paste the value. Never write it into a file, a workflow, a commit message or a chat message.
   **Order matters**: the secret must be written *after* the last regeneration. If you regenerate after
   writing, the secret holds a dead value and the proving run will fail with a 401 that looks like a scope
   problem.
7. **Prove it with a run that does real work, not with an echo.** Dispatch
   `.github/workflows/token-reach-probe.yml` with `secrets=RELEASE_TOKEN` and
   `repos=aethon-desktop,redline-downloads,overdrive,orion-web,orion-os`. Every line must read `READ-OK`; the
   workflow exits non-zero on any `REFUSED`. Then dispatch `pins-follow-releases.yml`, which requires the
   secret and checks out with it - a green run there proves the publishing path, not just the read path.
   2026-12-24: probe run `51564293278` green on all five, pins run `51564714352` green.
8. **Only after that**, revoke the credential being replaced, in the same session, and say so with the run
   that proved the new one.
9. **Record it**: the vault entry `GitHub PAT (AETHON CI agent)` is a pointer, not a credential - it names the
   secret, the token name, the owner and the expiry. Update that pointer when the token is rotated, or the next
   person reads a true statement about a token that no longer exists.

## Checking reach without rotating anything

`.github/workflows/token-reach-probe.yml` takes secret names and repositories and runs `git ls-remote` with
each one, reporting `READ-OK`, `REFUSED` or `NOT-PRESENT`. It never prints a value. Dispatch it whenever a
lane reports a 401, and read the verdict lines rather than the run's green tick: the point of the probe is the
line, not the exit code.

`tools/release/token-blast-radius.md` says what each credential can reach and what it should become.

## When the token is refused

A step that says `FAIL: RELEASE_TOKEN answered HTTP 401` or `could not read Username for 'https://github.com'`
means the secret is dead, not that the lane's code is wrong. Rotate with the sequence above. Do not add a
second credential as a fallback: that is exactly the arrangement this file replaced, and it hid a dead token
for a month.
