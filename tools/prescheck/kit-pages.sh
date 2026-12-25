#!/usr/bin/env bash
# THE INSTALLER'S OWN PAGES, MEASURED BEFORE ANY FRAME OF THEM GOES OUT.
#
# Why this file exists. On 2026-12-25 four installer frames went to the owner unmeasured. The check that would
# have stopped them already existed (prescheck.py), already refused, and nothing called it, because the thing
# that sends a look round is a message and not a job. This is the job-shaped half: it takes the kit that
# actually ships, unpacks it, serves the pages out of it, and measures each screen that has a recorded
# direction against that direction. A moved control fails it, and windows-installer-ui-proof.yml's frames job
# waits on it, so the round cannot be uploaded unless this passed.
#
# Two things it will not do:
# - It will not measure a page it could not unpack. A download that answers the wrong sha256, a tar that
#   unpacks to no ui/, a style the kit does not carry: each is COULD-NOT-RUN (exit 3) and never a green.
# - It will not record a direction. A screen with no recorded spec is refused by name and left refused; a spec
#   written to match a picture that was already sent would bless whatever that picture got wrong.
#
# Usage:
#   bash tools/prescheck/kit-pages.sh                 # the shipped kit, every recorded installer screen
#   bash tools/prescheck/kit-pages.sh --selftest      # prove it can fail: one control moved 10px must go red
#   bash tools/prescheck/kit-pages.sh --keep DIR      # keep the unpacked kit in DIR for inspection
#
# Exit: 0 every recorded installer screen measured green; 1 at least one measured red; 2 refused (a screen
# with no recorded direction is listed, not silently skipped); 3 could not run (no kit, no page, no engine).
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
PRES="$HERE/prescheck.py"
KIT_URL=${KIT_URL:-}
SELFTEST=0
KEEP=""
while [ $# -gt 0 ]; do
  case "$1" in
    --selftest) SELFTEST=1; shift ;;
    --keep) KEEP=${2:-}; shift 2 ;;
    --kit-url) KIT_URL=${2:-}; shift 2 ;;
    *) echo "COULD-NOT-RUN: unknown argument $1"; exit 3 ;;
  esac
done

command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: python3 is not on this runner, so nothing here can run"; exit 3; }
[ -f "$PRES" ] || { echo "COULD-NOT-RUN: $PRES is not here, so no screen could be measured"; exit 3; }
CHROME=$(command -v google-chrome || command -v chromium || command -v chromium-browser || true)
[ -n "$CHROME" ] || { echo "COULD-NOT-RUN: no Chrome on this runner, so a page could not be rendered and this is not a pass"; exit 3; }

# THE KIT THIS MEASURES IS THE KIT THAT SHIPS, NAMED BY ITS OWN RECORD. tools/release/setup-kit-shipped.json is
# what kit-check.yml and the release lanes read; reading it here means this gate moves when the shipped kit
# moves, instead of pinning a version that stopped shipping.
REC="$REPO/tools/release/setup-kit-shipped.json"
[ -f "$REC" ] || { echo "COULD-NOT-RUN: $REC is not here, so which kit ships is unknown"; exit 3; }
KIT_REL=$(python3 -c "import json;print(json.load(open('$REC'))['release'])")
KIT_ASSET=$(python3 -c "import json;print(json.load(open('$REC'))['asset'])")
KIT_SHA=$(python3 -c "import json;print(json.load(open('$REC'))['sha256'])")
if [ -z "$KIT_URL" ]; then
  HOST=${DL_WORKER_HOST:-https://datum-dl.aethongroup.workers.dev}
  KIT_URL="$HOST/gh/aethongroup/aethon-desktop/$KIT_REL/$KIT_ASSET"
fi

WORK=$(mktemp -d); trap '[ -n "$KEEP" ] || rm -rf "$WORK"' EXIT
TGZ="$WORK/kit.tgz"
echo "kit: $KIT_REL/$KIT_ASSET"
echo "url: $KIT_URL"
code=$(curl -sS -m 120 -o "$TGZ" -w '%{http_code}' "$KIT_URL" || echo 000)
[ "$code" = "200" ] || { echo "COULD-NOT-RUN: the kit answered HTTP $code, so no page was measured"; exit 3; }
GOT=$(sha256sum "$TGZ" | cut -d' ' -f1)
[ "$GOT" = "$KIT_SHA" ] || { echo "COULD-NOT-RUN: the kit's bytes are $GOT and the record says $KIT_SHA, so the kit was re-cut or the record is stale - nothing below would be measuring what ships"; exit 3; }
echo "sha256: $GOT (matches the record)"
mkdir -p "$WORK/kit"
tar xzf "$TGZ" -C "$WORK/kit" || { echo "COULD-NOT-RUN: the kit did not unpack"; exit 3; }
UI="$WORK/kit/ui"
[ -f "$UI/index.html" ] || { echo "COULD-NOT-RUN: the kit carries no ui/index.html, so there is no page to measure"; exit 3; }
[ -n "$KEEP" ] && { rm -rf "$KEEP"; cp -R "$WORK/kit" "$KEEP"; echo "kept: $KEEP"; }

# A PAGE NEEDS A SERVER: the engine fetches styles/<id>/style.json and template.html, and a file:// page cannot
# fetch its own files. The port is picked from a range and the server's own log decides whether it came up.
PORT=""
for p in 8731 8732 8733 8734; do
  ( cd "$UI" && exec python3 -m http.server "$p" >/dev/null 2>&1 ) &
  SRV=$!
  for _ in 1 2 3 4 5 6 7 8 9 10; do
    if python3 - "$p" <<'PY'
import socket, sys
s = socket.socket()
s.settimeout(0.2)
sys.exit(0 if s.connect_ex(('127.0.0.1', int(sys.argv[1]))) == 0 else 1)
PY
    then PORT=$p; break; fi
    sleep 0.2
  done
  [ -n "$PORT" ] && break
  kill "$SRV" 2>/dev/null
done
[ -n "$PORT" ] || { echo "COULD-NOT-RUN: no local port answered, so the page was never served"; exit 3; }
cleanup() { [ -n "${SRV:-}" ] && kill "$SRV" 2>/dev/null; }
trap 'cleanup; [ -n "$KEEP" ] || rm -rf "$WORK"' EXIT
echo "serving: $UI on 127.0.0.1:$PORT"

# Every row of the manifest whose screen is an installer screen. A row with no spec is REFUSED BY NAME and
# listed - it is not skipped, because a screen nobody recorded a direction for must not pass by being absent.
mapfile -t ROWS < <(python3 - "$REPO/tools/prescheck/screens.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
for row in d['screens']:
    if row['screen'].startswith('installer'):
        print(f"{row['screen']}\t{row.get('spec') or ''}\t{(row.get('why') or row.get('note') or '').replace(chr(9), ' ')}")
PY
)
[ ${#ROWS[@]} -gt 0 ] || { echo "COULD-NOT-RUN: the manifest names no installer screen, so this gate measured nothing"; exit 3; }

measure() { # $1 = style, $2 = spec path, $3 = label; prints the verdict word on stdout
  local style=$1 spec=$2 label=$3 out rc
  # THE PICTURE GOES IN THE WORK DIRECTORY, NOT BESIDE THE SPEC. Without --png, check writes <spec>.json.png
  # next to the spec it measured, so a run of this gate leaves two untracked files inside tools/prescheck/specs -
  # a check that writes into the tree it measures. Measured 2026-12-25: exactly those two appeared after a run.
  out=$(python3 "$PRES" check --page "http://127.0.0.1:$PORT/index.html" --serve-root "$UI" \
        --png "$WORK/$(printf '%s' "$label" | tr '/ ' '__').png" \
        --pre "$(sed "s/__STYLE__/'$style'/" "$HERE/installer-host-mock.js")" --spec "$spec" --json 2>&1); rc=$?
  printf '%s' "$out" | python3 -c "
import json,sys
t=sys.stdin.read()
try:
    d=json.loads(t)
except Exception:
    print('COULD-NOT-RUN'); print(t[:400], file=sys.stderr); raise SystemExit(3)
v=d.get('verdict'); f=d.get('findings') or []
print(v)
for x in f[:6]: print('    ', json.dumps(x, ensure_ascii=False))
" 
  return $rc
}

if [ "$SELFTEST" = "1" ]; then
  # THE GATE HAS TO BE SEEN REFUSING, on the real page and not a fixture page: one control moved ten pixels.
  row=$(printf '%s\n' "${ROWS[@]}" | grep -P '\tspecs/' | head -1)
  screen=$(printf '%s' "$row" | cut -f1); spec=$(printf '%s' "$row" | cut -f2)
  [ -n "$spec" ] || { echo "COULD-NOT-RUN: no installer screen has a recorded direction, so nothing can be proved to refuse"; exit 3; }
  spec="$REPO/tools/prescheck/$spec"
  style=${screen#installer/}
  python3 - "$spec" "$WORK/moved10.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
bx = d['boxes'][0]
bx['y'] = bx['y'] + 10
json.dump(d, open(sys.argv[2], 'w'), ensure_ascii=False)
print('moved %s by 10px' % bx.get('label'))
PY
  v=$(measure "$style" "$WORK/moved10.json" "$screen moved 10px"); rc=$?
  echo "selftest: $screen with one control moved 10px -> $v"
  if [ "$rc" = "0" ]; then echo "FAIL: a control moved 10px and the gate stayed green, so a green here means nothing"; exit 1; fi
  echo "selftest PASS: the gate names the control it caught"
  exit 0
fi

bad=0; refused=0; ran=0
for row in "${ROWS[@]}"; do
  screen=$(printf '%s' "$row" | cut -f1); spec=$(printf '%s' "$row" | cut -f2); why=$(printf '%s' "$row" | cut -f3)
  if [ -z "$spec" ]; then
    case "$why" in
      *"do not go out"*) echo "REFUSED: $screen - ${why:-no recorded direction}" ;;
      *) echo "REFUSED: $screen - ${why:-no recorded direction}, so its pictures do not go out" ;;
    esac
    refused=$((refused + 1)); continue
  fi
  spec="$REPO/tools/prescheck/$spec"
  style=${screen#installer/}
  if [ ! -f "$spec" ]; then
    echo "COULD-NOT-RUN: $screen names $spec, which is not in this tree"
    bad=$((bad + 1)); continue
  fi
  v=$(measure "$style" "$spec" "$screen"); rc=$?
  ran=$((ran + 1))
  echo "$v $screen"
  [ "$rc" = "0" ] || bad=$((bad + 1))
done

echo "measured $ran, refused $refused (no recorded direction), failed $bad"
if [ "$bad" -gt 0 ]; then
  echo "FAIL: $bad installer screen(s) did not measure against their recorded direction. The frames of a screen that does not measure do not go out."
  exit 1
fi
if [ "$refused" -gt 0 ]; then
  echo "REFUSED: $refused installer screen(s) have no recorded direction and are named above. They stay refused until a direction is recorded from a real page."
  exit 2
fi
echo "PASS: every installer screen with a recorded direction measured against it on the shipped kit"
