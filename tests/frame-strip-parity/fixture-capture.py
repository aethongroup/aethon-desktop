"""Build an isolated marks capture from the production script, with fixture timing."""
from pathlib import Path
import shutil
import sys

source, fixture, target = map(Path, sys.argv[1:])
target.mkdir(parents=True, exist_ok=True)
shutil.copyfile(source / 'uptime-base.sh', target / 'uptime-base.sh')
s = (source / 'capture.sh').read_text()
needle = '  awk -v u0="$U0" '
lines = [line for line in s.splitlines() if line.startswith(needle)]
assert len(lines) == 1
s = s.replace(lines[0], '''  awk -v u0="$U0" -f "$(dirname "$0")/stamp.awk" /tmp/frames/ts.raw > /tmp/frames/ts.txt || exit 3
  awk -v u0="$U0" 'BEGIN {printf "%.0f\\n", u0*1000}' > /tmp/frames/u0.txt || exit 3
  printf "%s\\n" "$U0" > /tmp/frames/u0.raw || exit 3''')
start = s.index('  ( snap 01 ) &')
end = s.index('  i=0', start)
s = s[:start] + '''  adb shell am start -n "$ACT" > /tmp/amstart.txt 2>&1 || exit 3
  i=0
  until adb logcat -d -s refgate:I 2>/dev/null | grep -q 'firstframe ms='; do
    i=$((i + 1))
    [ "$i" -lt 80 ] || exit 3
    sleep 0.1
  done
  snap 01
''' + s[end:]
(target / 'capture.sh').write_text(s)
shutil.copyfile(fixture / 'stamp.awk', target / 'stamp.awk')
