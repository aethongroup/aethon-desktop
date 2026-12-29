#!/usr/bin/env bash
# The fixture that makes check-status-after-pipe.py fail. A clean run over a clean tree proves nothing; these cases are the ones the
# tool exists to catch, plus the shapes that look like them and must NOT be flagged - because a check that flags a command substitution
# used as an argument would red on correct code and teach people the check is wrong.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
TOOL="$HERE/check-status-after-pipe.py"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
fails=0; n=0
run() { # name wanted-exit file
  n=$((n+1))
  out=$(python3 "$TOOL" "$3" 2>&1); got=$?
  if [ "$got" = "$2" ]; then echo "PASS $1"; else echo "FAIL $1 - exit $got, wanted $2"; echo "$out" | sed 's/^/    /'; fails=$((fails+1)); fi
}

printf '#!/bin/bash\ncmd | grep x; rc=$?\necho $rc\n' > "$T/same-line.sh"
run "same-line pipeline before \$? is a finding" 1 "$T/same-line.sh"

printf '#!/bin/bash\ncmd | grep x\nrc=$?\necho $rc\n' > "$T/next-line.sh"
run "pipeline on the line above the \$? is a finding" 1 "$T/next-line.sh"

printf '#!/bin/bash\nout=$(cmd | grep x); rc=$?\necho $rc\n' > "$T/argument.sh"
run "a pipeline inside a command substitution used as an argument is NOT a finding" 0 "$T/argument.sh"

printf '#!/bin/bash\ncmd\nrc=$?\necho $rc\n' > "$T/plain.sh"
run "a status read after a plain command is NOT a finding" 0 "$T/plain.sh"

printf '#!/bin/bash\nset -euo pipefail\ncmd | grep x; rc=$?\necho $rc\n' > "$T/pipefail.sh"
run "a file that sets pipefail is NOT a finding" 0 "$T/pipefail.sh"

printf '#!/bin/bash\n# no-status-after-pipe: deliberate - grep -c exits 1 on no match and 2 on unreadable input, and this wants grep\nn=$(ps aux | grep -c foo) || rc=$?\necho $rc\n' > "$T/marked.sh"
run "a line marked deliberate is NOT a finding" 0 "$T/marked.sh"

printf '#!/bin/bash\n# no-status-after-pipe: deliberate\ncmd | grep x\nrc=$?\necho $rc\n' > "$T/marked-next.sh"
run "a marker on the line above covers the status read below it" 0 "$T/marked-next.sh"

printf '#!/bin/bash\ncmd | grep x\nrc=$?\n' > "$T/bad.sh"; chmod 000 "$T/bad.sh"
if [ "$(id -u)" = "0" ]; then
  echo "SKIP unreadable file is not testable as root"
else
  run "an unreadable file is COULD-NOT-RUN, not a pass" 3 "$T/bad.sh"
fi
chmod 644 "$T/bad.sh" 2>/dev/null || true

echo
if [ "$fails" -eq 0 ]; then echo "check-status-after-pipe fixture: all $n cases behaved"; else echo "check-status-after-pipe fixture: $fails of $n case(s) failed"; fi
exit "$fails"
