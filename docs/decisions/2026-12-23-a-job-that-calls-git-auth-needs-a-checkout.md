# A job that calls `tools/release/git-auth.sh` has to check this repository out first

The switch of 2026-12-22 moved every clone and push off a token in the URL and onto
`tools/release/git-auth.sh`, which builds an Authorization header and hands it to git. The helper lives in
this repository, so a job that calls it needs this repository in its workspace. Two jobs that called it did
not have one, and both failed in the same way: the check never ran.

- `.github/workflows/token-reach-probe.yml`, fixed 2026-12-23 in `cb373a0`. Every probe job died at exit
  127, "No such file or directory", before it made a single request, so the workflow could not report a
  refusal at all. It also had a second fault: `shell: bash` runs as `bash -e`, so the `out=$(...)` line
  aborted the script at git's 128 before the RESULT line could print (`1f05b07`).
- `.github/workflows/eon-checks.yml`, fixed 2026-12-23 in `4b73da1`. The daily EON check failed in two
  seconds with "bash: /home/runner/work/aethon-desktop/aethon-desktop/tools/release/git-auth.sh: No such
  file or directory", so the check that exists to prove the EON tree is readable was proving nothing.

The rule: a job whose steps call `tools/release/git-auth.sh` needs `actions/checkout@v4` with
`sparse-checkout: tools/release` and `persist-credentials: false` before the step that calls it.
`persist-credentials: false` is not optional. Checkout leaves its own Authorization header in `.git/config`,
the helper adds a second, and GitHub answers "remote: Duplicate header: Authorization" with HTTP 400. That
is how the first fix to the probe broke all 24 of its jobs (`cb373a0` then `cfb1795`).

A scan of the ten busiest callers on 2026-12-23 (lang-claims, i18n-fleet-sweep, datum-oauth-single-source,
i18n-route-fill, orion-android, prism-desk-1040, eon-web-manifest-follows-the-host, forge-web-release,
cortex-desk-512, prism-desk-1037) found a checkout in each workflow, but that scan counted per workflow,
not per job. A job-level pass over the remaining callers is the follow-up; the failure to look for is exit
127 with the helper's path in the log, not a credential error.
