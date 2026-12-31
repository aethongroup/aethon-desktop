#!/usr/bin/env bash
# Every exit 2 in tools/release must print why it refused, or the step that called it is red with a number.
#
# 2 is this family's usage code: the tool was called with an argument it refuses. The runner does not carry
# the child's last sentence into the annotation - it prints "Process completed with exit code 2" - so a
# silent 2 leaves a reader at 2am unable to tell a usage refusal from a broken release. Measured
# 2026-12-31: two legs of the LUCID 1.10.187 cut ended exactly that way.
#
# The rule is deliberately loose about the shape and strict about the fact: an exit 2 line must have an
# echo, printf, say or usage line on it, or within the three lines above it (a case arm often prints, then
# exits). Anything else is a finding, named with file and line.
#
# usage: tools/release/exit-2-says-why.sh [--dir tools/release] [--self-test]
# exit:  0 every exit 2 says why. 1 at least one does not. 3 nothing could be measured.
set -uo pipefail

if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/bad" "$st/good"
  printf '#!/usr/bin/env bash\n[ -n "$1" ] || exit 2\n' > "$st/bad/silent.sh"
  printf '#!/usr/bin/env bash\n[ -n "$1" ] || { echo "usage: needs an argument"; exit 2; }\n' > "$st/good/loud.sh"
  printf '#!/usr/bin/env bash\ncase "$1" in\n  "") echo "FAIL: empty argument"; exit 2 ;;\nesac\n' > "$st/good/case.sh"
  rc=0
  bash "$0" --dir "$st/bad" >/dev/null 2>&1 || rc=$?
  [ "$rc" = 1 ] || { echo "self-test FAIL: a silent exit 2 was not caught (exit $rc)"; exit 1; }
  rc=0
  bash "$0" --dir "$st/good" >/dev/null 2>&1 || rc=$?
  [ "$rc" = 0 ] || { echo "self-test FAIL: a loud exit 2 was refused (exit $rc)"; exit 1; }
  # and the rule must depend on the message: delete it and the good case goes red
  printf '#!/usr/bin/env bash\n[ -n "$1" ] || exit 2\n' > "$st/good/loud.sh"
  rc=0
  bash "$0" --dir "$st/good" >/dev/null 2>&1 || rc=$?
  [ "$rc" = 1 ] || { echo "self-test FAIL: removing the message did not turn the case red (exit $rc)"; exit 1; }
  echo "self-test passed: a silent exit 2 is caught, a message on the line or in the case arm above satisfies it, and deleting the message turns it red again"
  exit 0
fi

dir=tools/release
while [ $# -gt 0 ]; do
  case "$1" in
    --dir) dir="${2:-}"; shift 2 ;;
    *) echo "CALLED WRONG (exit 2): unknown argument '$1'; expected --dir <path> or --self-test" >&2; exit 2 ;;
  esac
done
[ -d "$dir" ] || { echo "COULD-NOT-RUN: $dir is not a directory, so nothing was read"; exit 3; }
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3, so the scan could not run"; exit 3; }

python3 - "$dir" <<'PY'
import glob, os, re, sys
d = sys.argv[1]
files = sorted(glob.glob(os.path.join(d, '*.sh')))
if not files:
    print("COULD-NOT-RUN: no shell scripts under %s, so nothing was read" % d); sys.exit(3)
bad = []
total = 0
for f in files:
    if os.path.basename(f) == 'exit-2-says-why.sh':
        continue
    lines = open(f, encoding='utf-8', errors='replace').read().split('\n')
    for i, l in enumerate(lines):
        if not re.search(r'\bexit 2\b', l) or l.strip().startswith('#'):
            continue
        total += 1
        window = [l] + lines[max(0, i - 3):i]
        if not any(re.search(r'echo|printf|say |usage', w) for w in window):
            bad.append('%s:%d: %s' % (f, i + 1, l.strip()[:100]))
if bad:
    print("FAIL: %d exit 2 line(s) print nothing about what they refused:" % len(bad))
    for b in bad:
        print("  " + b)
    print("A 2 that says nothing reaches the runner as 'Process completed with exit code 2', and a reader cannot tell a usage refusal from a broken release.")
    sys.exit(1)
print("every exit 2 in %s says why: %d line(s) across %d script(s)" % (d, total, len(files)))
PY
