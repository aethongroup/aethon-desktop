#!/usr/bin/env bash
# The promote step has to be able to fail for each thing it claims to catch, and this proves
# it on the real bytes of the workflow: the body is lifted out of the YAML and run with a
# stubbed npx and curl, so what is tested is the step that ships, not a copy of it.
#
# Five cases, each one a failure the old `| tail -5` could not see:
#   1. a clean deploy answers as data            -> exit 0, PROMOTE OK
#   2. the upload carried no Functions           -> exit 1, names the missing upload line
#   3. wrangler itself failed                    -> exits with wrangler's code, nothing judged
#   4. the deployment answers the shell page     -> exit 1, names the content type
#   5. wrangler printed no address               -> exit 1, says it cannot identify the deployment
set -uo pipefail
cd "$(dirname "$0")/../.."
WF=.github/workflows/almahdy-site-deploy.yml
TMP=$(mktemp -d)
trap 'rm -rf "$TMP"' EXIT

python3 - "$WF" "$TMP/step.sh" <<'PY' || exit 1
import sys, yaml
wf, out = sys.argv[1], sys.argv[2]
doc = yaml.safe_load(open(wf))
steps = [s for j in doc['jobs'].values() for s in j.get('steps', []) if s.get('name') == 'Promote to production']
if len(steps) != 1:
    print(f"FAIL: expected one 'Promote to production' step and found {len(steps)}")
    sys.exit(1)
open(out, 'w').write(steps[0]['run'])
PY
test -s "$TMP/step.sh" || { echo "FAIL: the promote step has no run body"; exit 1; }

mkdir -p "$TMP/bin"
# The step waits 5 s between probes. The test owns the clock, so it does not wait.
printf '#!/usr/bin/env bash\nexit 0\n' > "$TMP/bin/sleep"
chmod +x "$TMP/bin/sleep"
FAILED=0

# run_case <name> <expected-exit> <wrangler-exit> <upload-line 0|1> <address 0|1> <content-type> <expect-text>
run_case() {
  local name=$1 want_rc=$2 wrc=$3 upload=$4 addr=$5 ctype=$6 text=$7
  cat > "$TMP/bin/npx" <<EOF
#!/usr/bin/env bash
echo "✨ Uploading _routes.json"
$([ "$upload" = "1" ] && echo 'echo "✨ Uploading Worker bundle"')
$([ "$addr" = "1" ] && echo 'echo "✨ Deployment complete! Take a peek over at https://5d938f6a.almahdy-store.pages.dev"')
exit $wrc
EOF
  cat > "$TMP/bin/curl" <<EOF
#!/usr/bin/env bash
# -o <file> and -w <fmt> are all the step uses.
out=""; fmt=""
while [ \$# -gt 0 ]; do
  case "\$1" in
    -o) out=\$2; shift 2 ;;
    -w) fmt=\$2; shift 2 ;;
    -s) shift ;;
    *) shift ;;
  esac
done
[ -n "\$out" ] && printf '{"error":"no-db"}' > "\$out"
case "\$fmt" in
  *http_code*) echo 200 ;;
  *content_type*) echo "$ctype" ;;
  *) echo 200 ;;
esac
exit 0
EOF
  chmod +x "$TMP/bin/npx" "$TMP/bin/curl"
  PATH="$TMP/bin:$PATH" PROJ=almahdy-store SITE_SHA=deadbeef TAG=t266-load-price \
    bash "$TMP/step.sh" > "$TMP/out" 2>&1
  local rc=$?
  if [ "$rc" != "$want_rc" ]; then
    echo "FAIL: $name should exit $want_rc and exited $rc"
    sed -n '1,6p' "$TMP/out"
    FAILED=1
    return
  fi
  if ! grep -qF "$text" "$TMP/out"; then
    echo "FAIL: $name exited $rc but never said '$text'"
    sed -n '1,8p' "$TMP/out"
    FAILED=1
    return
  fi
  echo "PASS: $name (exit $rc, said '$text')"
}

run_case "a clean deploy answers as data"        0 0 1 1 application/json "PROMOTE OK"
run_case "an upload with no Functions is refused" 1 0 0 1 application/json "without its Functions"
run_case "wrangler's own failure stops the step"  7 7 0 0 application/json "wrangler exited 7"
run_case "a deployment answering the shell page is refused" 1 0 1 1 text/html "not data"
run_case "no printed address is refused"          1 0 1 0 application/json "no deployment address"

if [ "$FAILED" = "0" ]; then echo "promote step: 5 passed"; else echo "promote step: FAILED"; exit 1; fi
