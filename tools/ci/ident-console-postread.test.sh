#!/usr/bin/env bash
# Drive the post-deploy read loop in .github/workflows/ident-console-deploy.yml against a fake host.
#
# The loop is the step that decides whether a deploy landed. It used to fetch into the pre-deploy read's own
# path with the failure swallowed, so a failed fetch compared whatever the earlier read had left there. The
# text is extracted from the workflow rather than copied, so this cannot pass against a version of the loop
# that is not the one that ships.
set -uo pipefail
root=$(cd "$(dirname "$0")/../.." && pwd)
wf="$root/.github/workflows/ident-console-deploy.yml"
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
fail=0

python3 - "$wf" "$work/loop.sh" <<'PY'
import sys
s=open(sys.argv[1],encoding='utf-8').read()
i=s.index('          WAIT="${PAGE_WAIT_SECONDS:-180}"')
j=s.index('\n          done\n', i)+len('\n          done\n')
lines=[l[10:] if l.startswith('          ') else l for l in s[i:j].splitlines()]
open(sys.argv[2],'w',encoding='utf-8').write('set -euo pipefail\nSITE=https://example.test\n'+'\n'.join(lines)+'\n')
PY

mkdir -p "$work/bin"
cat > "$work/bin/curl" <<'CURL'
#!/usr/bin/env bash
out=''
while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2;; -w|-m) shift 2;; *) shift;; esac; done
case "${MODE:-declared}" in
  declared) printf 'GOOD' > "$out"; printf '200';;
  stale)    printf 'STALE' > "$out"; printf '200';;
  fail)     rm -f "$out"; exit 7;;
esac
CURL
cat > "$work/bin/node" <<'NODE'
#!/usr/bin/env bash
if grep -q GOOD "$2" 2>/dev/null; then echo "page matches the declared digest"; exit 0; fi
echo "the page does not match the declared digest"; exit 1
NODE
chmod +x "$work/bin/curl" "$work/bin/node"
echo deadbeef > /tmp/declared-page-sha.txt

case_run() { # name, mode, expected-exit, expected-substring
  local name=$1 mode=$2 want=$3 want_text=$4 out rc
  out=$(cd "$work" && PATH="$work/bin:$PATH" MODE="$mode" PAGE_WAIT_SECONDS=0 bash loop.sh 2>&1); rc=$?
  if [ "$rc" != "$want" ]; then
    echo "FAIL: $name exited $rc, wanted $want"; printf '%s\n' "$out"; fail=1; return
  fi
  if ! printf '%s' "$out" | grep -qF -- "$want_text"; then
    echo "FAIL: $name did not say '$want_text'"; printf '%s\n' "$out"; fail=1; return
  fi
  echo "ok: $name"
}

case_run "the declared page" declared 0 "carries the declared digest"
case_run "stale bytes are a mismatch" stale 1 "carried bytes other than the page this commit declares"
case_run "a failed fetch judges nothing" fail 3 "was not measured"

# the defect this loop had: stale bytes already sitting at the post-deploy path, and every fetch failing
printf 'STALE' > /tmp/served-page-after.html
case_run "a failed fetch cannot inherit the bytes at its path" fail 3 "was not measured"
rm -f /tmp/served-page-after.html

printf 'PRE' > /tmp/served-page.html
(cd "$work" && PATH="$work/bin:$PATH" MODE=fail PAGE_WAIT_SECONDS=0 bash loop.sh >/dev/null 2>&1)
if [ "$(cat /tmp/served-page.html)" != "PRE" ]; then
  echo "FAIL: the post-deploy loop wrote the pre-deploy read's path"; fail=1
else
  echo "ok: the post-deploy loop leaves the pre-deploy read's path alone"
fi

[ "$fail" -eq 0 ] && echo "PASS: the post-deploy read is a read, a failed fetch is not a mismatch, and the two reads do not share a path"
exit "$fail"
