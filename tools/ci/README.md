# tools/ci - and which of these something actually runs

Every script here is either invoked by a workflow or a gate, imported by another script, or **run by hand**.
The third kind is legitimate and was the reason this file exists: on 2026-12-14 `webview-tile-probe.sh` had
measured the thing three releases were arguing about and nothing invoked it, so "the flags were honoured" was
read off a property instead of measured. A script nobody runs is worth more than no script at all - but only
if the next agent can find out it exists and that it is not part of the gate.

The check is mechanical: for every file here, name the workflow or gate that invokes it. Anything with no
invoker and no importer belongs in the list below.

## Run by hand, not by the gate

**`anchor-edit.py`** - edit a file by anchoring on one unique string, and refuse when the anchor is not
unique. Reach for it when a scripted edit has to be safe: on 2026-12-11 an edit anchored on the first
`for i in $(seq 1` in `lucid-build-linux.yml`, which was the devtools-port wait rather than the publish wait,
and the wrong line was edited with no error.

**`check-push-landed.mjs`** - did the push actually change the files I meant to change? `tools/ci` sits
outside one lane's sparse-checkout, so a push that reported success could carry nothing.

**`deploy-guard-content.sh`** - is this push a build-stamp commit, or does it carry a change? The author
check alone was defeated on 2026-12-13 by a lane copying the CI identity out of `tools/commit-build.sh`.

## Invoked by a workflow or a gate

Everything else. `zero-job-runs.py` and `lint-jq-program.py` are wired into `workflow-hygiene.yml`;
`generator_output.py` and `utf8stdio.py` are libraries imported by other linters. If you add a script here,
add its invoker in the same commit, or add it to the list above with one line saying when to reach for it.

## A block that carries any expression must stay small

GitHub caps an expression at 21,000 characters, and a `run:` block that contains even one `${{ ... }}` stops
being a script and becomes an expression for that check. Measured 2026-12-21: `ident-desktop-release.yml` has a
single step whose script is 38,991 characters, and the moment an expression was added inside it every dispatch
of the whole workflow failed with `Exceeded max expression length 21000` - a parse error that names the line
where the block starts, not the expression that pushed it over, so it reads as "this workflow is broken" rather
than "this one step is too big to parameterise".

What to do instead: leave the large block alone and pass what it needs through `env:` at the step, which is not
an expression inside the block. The same rule explains why parameterising a release lane means finding the big
steps first - they are the ones that will refuse the edit.
