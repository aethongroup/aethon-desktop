#!/usr/bin/env bash
# The promote step has to be able to fail for each thing it claims to catch, and this proves it on
# the real bytes of the workflow: the body is lifted out of the YAML and run with a stubbed npx and
# curl, so what is tested is the step that ships, not a copy of it.
#
# Six cases, each one a failure the old `| tail -5` could not see:
#   1. a clean deploy answers as data            -> exit 0, PROMOTE OK
#   2. the upload carried no Functions           -> exit 1, names the missing upload line
#   3. wrangler itself failed                    -> exits with wrangler's code, nothing judged
#   4. production answers /api/health with the shell page -> exit 1, names the content type
#   5. wrangler printed no address               -> exit 1, says it cannot identify the deployment
#   6. production answers 200 JSON that is not the product's health shape -> exit 1, names the body
#
# The probe moved on 2026-12-14 (e7b595a18): the per-deployment host does not serve the Functions, so it
# answered 404 for a deploy that had already moved production. The step now reads the deployment address as
# propagation and demands the product's own health shape of PRODUCTION. This harness follows the step it
# lifts, which is the only reason it exists: after that commit its stub still answered {"error":"no-db"} to a
# probe that now requires {"ok":1}, so the clean case failed and the shell-page mutation no longer matched a
# line in the step. Both are fixed here rather than by loosening the step.
#
# --self-test proves the suite itself: for each of the four refusals in the step, the refusal is
# taken out of the body and the suite must then go red for that case. A case that still passes with
# its refusal removed is a case that proves nothing, which is the defect this whole file exists to
# catch one level up.
#
# Order matters: --self-test is read before anything else looks at the arguments, so it is never
# mistaken for a build id, and no `set -e` is set, because a failing subshell under `set -e` aborts
# the script before its exit code can be read - a suite that cannot report a failure.
set -uo pipefail
cd "$(dirname "$0")/../.."
WF=.github/workflows/almahdy-site-deploy.yml
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

MODE=run
case "${1:-}" in
  --self-test) MODE=self ;;
  '') ;;
  *) echo "usage: $0 [--self-test]"; exit 2 ;;
esac

mkdir -p "$TMP/bin"
# The step waits 5 s between probes. The test owns the clock, so it does not wait.
printf '#!/usr/bin/env bash\nexit 0\n' > "$TMP/bin/sleep"
chmod +x "$TMP/bin/sleep"

extract_step() { # extract_step <out-file> -> 0 when the body was written
  python3 - "$WF" "$1" <<'PY'
import sys, yaml
wf, out = sys.argv[1], sys.argv[2]
doc = yaml.safe_load(open(wf))
steps = [s for j in doc['jobs'].values() for s in j.get('steps', []) if s.get('name') == 'Promote to production']
if len(steps) != 1:
    print(f"FAIL: expected one 'Promote to production' step and found {len(steps)}")
    sys.exit(1)
open(out, 'w').write(steps[0]['run'])
PY
}

# run_suite <step-file> -> prints one line per case, returns 0 only when all five passed.
run_suite() {
  # STEP is deliberately not local: run_case is defined by this function and is called again by the
  # self-test after it returns, and a local would be unbound there under set -u.
  STEP=$1
  local FAILED=0
  test -s "$STEP" || { echo "FAIL: the promote step has no run body"; return 1; }

  run_case() { # run_case <name> <expected-exit> <wrangler-exit> <upload 0|1> <addr 0|1> <ctype> <text> [body]
    local name=$1 want_rc=$2 wrc=$3 upload=$4 addr=$5 ctype=$6 text=$7 rc
    # The health body is an argument now: the step demands the product's own shape, so a stub that answers
    # any JSON is a stub that models a site the step must refuse.
    local body=${8:-'{"ok":1}'}
    cat > "$TMP/bin/npx" <<EOF
#!/usr/bin/env bash
echo "✨ Uploading _routes.json"
$([ "$upload" = "1" ] && echo 'echo "✨ Uploading Worker bundle"')
$([ "$addr" = "1" ] && echo 'echo "✨ Deployment complete! Take a peek over at https://5d938f6a.almahdy-store.pages.dev"')
exit $wrc
EOF
    # The body goes through a file, not through the generated script: an unquoted heredoc pastes the JSON in
    # as shell text, so {"ok":1} became {ok:1} and the clean case failed on a stub that never answered the
    # shape the step asks for. The value the step reads is the bytes the real server would send.
    printf '%s' "$body" > "$TMP/body"
    cat > "$TMP/bin/curl" <<EOF
#!/usr/bin/env bash
out=""; fmt=""
while [ \$# -gt 0 ]; do
  case "\$1" in
    -o) out=\$2; shift 2 ;;
    -w) fmt=\$2; shift 2 ;;
    -s) shift ;;
    *) shift ;;
  esac
done
[ -n "\$out" ] && cat "$TMP/body" > "\$out"
case "\$fmt" in
  *http_code*) echo 200 ;;
  *content_type*) echo "$ctype" ;;
  *) echo 200 ;;
esac
exit 0
EOF
    chmod +x "$TMP/bin/npx" "$TMP/bin/curl"
    PATH="$TMP/bin:$PATH" PROJ=almahdy-store SITE_SHA=deadbeef TAG=t266-load-price BASE="$WF_BASE" \
      bash "$STEP" > "$TMP/out" 2>&1
    rc=$?
    if [ "$rc" != "$want_rc" ]; then
      echo "FAIL: $name should exit $want_rc and exited $rc"
      sed -n '1,6p' "$TMP/out"
      return 1
    fi
    if ! grep -qF "$text" "$TMP/out"; then
      echo "FAIL: $name exited $rc but never said '$text'"
      sed -n '1,8p' "$TMP/out"
      return 1
    fi
    echo "PASS: $name (exit $rc, said '$text')"
    return 0
  }

  run_case "a clean deploy answers as data"        0 0 1 1 application/json "PROMOTE OK" || FAILED=1
  run_case "an upload with no Functions is refused" 1 0 0 1 application/json "without its Functions" || FAILED=1
  run_case "wrangler's own failure stops the step"  7 7 0 0 application/json "wrangler exited 7" || FAILED=1
  run_case "a deployment answering the shell page is refused" 1 0 1 1 text/html "not the product's health shape" '<!doctype html><title>al-Mahdy</title>' || FAILED=1
  run_case "a 200 that is not the product's shape is refused" 1 0 1 1 application/json "an auth error is not a health answer" '{"error":"auth"}' || FAILED=1
  run_case "no printed address is refused"          1 0 1 0 application/json "no deployment address" || FAILED=1

  return "$FAILED"
}

# The production address the step probes is the workflow's own env, not a value this harness invents: a
# stub host here would test a sentence the step does not contain. It became load-bearing when the probe moved
# from the per-deployment host to the alias, and without it the step dies on `set -u` at its first use of BASE.
WF_BASE=$(python3 - "$WF" <<'PYWF'
import sys, yaml
d = yaml.safe_load(open(sys.argv[1]))
print((d.get('env') or {}).get('BASE', ''))
PYWF
)
[ -n "$WF_BASE" ] || { echo "FAIL: the workflow declares no env BASE, so the promote step cannot be run as it ships"; exit 1; }

extract_step "$TMP/step.sh" || exit 1

if [ "$MODE" = "run" ]; then
  run_suite "$TMP/step.sh"
  if [ "$?" = "0" ]; then echo "promote step: 6 passed"; else echo "promote step: FAILED"; exit 1; fi
  exit 0
fi

# ---- --self-test: every refusal is taken out, and the case that proves it must go red ----
SELF_FAILED=0
# EVERY LINE THIS FILE PRINTS BEGINS WITH ITS VERDICT. It used to prefix each line with "self-test:" and, on
# a pass, quote the case's own failure text - so a green line read
#   self-test: wrangler's exit code is refused - the refusal removed, the case went red: FAIL: ...
# and a reader took it for a red. Measured 2026-12-14: run 49186364472's whole suite passed, and the report
# of it was "the harness cannot fail", which cost a wrong conclusion about the instrument and the work.
# A line's first word is what the line means, and the quoted failure text comes after it.
say() { echo "$1"; }

# 1. the suite passes on the real step
if run_suite "$TMP/step.sh" > "$TMP/base" 2>&1; then
  say "PASS: the step as shipped passes all six cases"
else
  say "FAIL: the step as shipped does not pass its own six cases"
  sed -n '1,8p' "$TMP/base"
  SELF_FAILED=1
fi

# 2. each refusal, removed, must take its case down with it
mutate() { # mutate <name> <text-to-remove> <case-name-that-must-fail>
  local name=$1 block=$2 case_name=$3
  python3 - "$TMP/step.sh" "$TMP/mut.sh" "$block" <<'PY'
import sys
src, out, block = sys.argv[1], sys.argv[2], sys.argv[3]
s = open(src).read()
if block not in s:
    print("MISSING")
    sys.exit(3)
open(out, 'w').write(s.replace(block, '', 1))
PY
  if [ "$?" != "0" ]; then
    say "FAIL: $name - the refusal this case proves is no longer in the step, so the case is proving nothing"
    SELF_FAILED=1
    return
  fi
  if run_suite "$TMP/mut.sh" > "$TMP/mut.out" 2>&1; then
    say "FAIL: $name - with the refusal removed the suite still passed, so that case proves nothing"
    SELF_FAILED=1
  elif grep -qF "$case_name" "$TMP/mut.out" && grep -q "^FAIL: $case_name" "$TMP/mut.out"; then
    say "PASS: $name - the refusal removed, the case went red: $(grep -m1 "^FAIL: $case_name" "$TMP/mut.out")"
  else
    say "FAIL: $name - the suite went red but not on '$case_name', so the wrong case is carrying it"
    sed -n '1,6p' "$TMP/mut.out"
    SELF_FAILED=1
  fi
}

mutate "wrangler's exit code is refused" 'if [ "$RC" -ne 0 ]; then
  echo "FAIL: wrangler exited $RC, so the deploy did not complete and nothing below is a reading of a deployment"
  exit "$RC"
fi
' "wrangler's own failure stops the step"

mutate "an upload with no Functions is refused" 'if [ "$UP" = "ABSENT" ]; then
  echo "FAIL: wrangler'"'"'s output carries no '"'"'Uploading Worker bundle'"'"' line, so this deploy published the site without its Functions"
  exit 1
fi
' "an upload with no Functions is refused"

mutate "a deploy with no printed address is refused" 'if [ -z "$ADDR" ]; then
  echo "FAIL: wrangler printed no deployment address, so the deployment it just made cannot be identified or probed"
  exit 1
fi
' "no printed address is refused"

# The two refusals the step gained or moved on 14 Dec are matched by the line that carries them, not by a
# block typed here: the block copy drifted from the step once already, and a mutation that cannot find its
# line reports MISSING and leaves the case proving nothing while the suite still prints a verdict.
mutate_line() { # mutate_line <name> <substring of exactly one line> <case-name-that-must-fail>
  local name=$1 needle=$2 case_name=$3
  python3 - "$TMP/step.sh" "$TMP/mut.sh" "$needle" <<'PYML'
import sys
src, out, needle = sys.argv[1], sys.argv[2], sys.argv[3]
lines = open(src).read().split('\n')
hits = [i for i, l in enumerate(lines) if needle in l]
if len(hits) != 1:
    print('MISSING' if not hits else 'AMBIGUOUS')
    sys.exit(3)
del lines[hits[0]]
open(out, 'w').write('\n'.join(lines))
PYML
  if [ "$?" != "0" ]; then
    say "FAIL: $name - the line this case proves is not in the step exactly once, so the case is proving nothing"
    SELF_FAILED=1
    return
  fi
  if run_suite "$TMP/mut.sh" > "$TMP/mut.out" 2>&1; then
    say "FAIL: $name - with the refusal removed the suite still passed, so that case proves nothing"
    SELF_FAILED=1
  elif grep -q "^FAIL: $case_name" "$TMP/mut.out"; then
    say "PASS: $name - the refusal removed, the case went red: $(grep -m1 "^FAIL: $case_name" "$TMP/mut.out")"
  else
    say "FAIL: $name - the suite went red but not on '$case_name', so the wrong case is carrying it"
    sed -n '1,6p' "$TMP/mut.out"
    SELF_FAILED=1
  fi
}

mutate_line "a deployment answering the shell page is refused" "not the product's health shape - the Functions are not in this upload" "a deployment answering the shell page is refused"

mutate_line "a 200 that is not the product's shape is refused" "an auth error is not a health answer" "a 200 that is not the product's shape is refused"

# 3. the harness itself must fail loudly when a case's expectation is wrong, or a suite that cannot
# report a failure is the same defect it exists to catch. run_case is defined by run_suite, so it is
# available here after the base run.
if run_case "a deliberately wrong expectation" 9 0 1 1 application/json "PROMOTE OK" > "$TMP/wrong" 2>&1; then
  say "FAIL: a case with a wrong expected exit code passed, so this harness cannot report a failure"
  SELF_FAILED=1
else
  say "PASS: a wrong expectation is reported: $(grep -m1 '^FAIL: ' "$TMP/wrong")"
fi

if [ "$SELF_FAILED" = "0" ]; then
  echo "promote step self-test: 7 passed"
  exit 0
fi
echo "promote step self-test: FAILED"
exit 1
