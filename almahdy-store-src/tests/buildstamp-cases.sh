#!/usr/bin/env bash
# One case per way the derivation can stop being an id, each making it go wrong.
#
# The id is derived from the bytes the store serves, with the build label blanked out of them. The blanking
# used to name three fields by attribute, and the label was in more places than that: one payload of 1.0.44
# derived v7db4c46 when it was stamped almahdy-1.0.44 and vf89fb3d when the same bytes were stamped
# almahdy-05b02fac936b. An id that moves with the label it exists to identify cannot tell two builds apart.
#
# These cases plant both directions: the label changing must not move the id, and the content changing must.
# Run: bash tests/buildstamp-cases.sh        exit 0 when every case behaves as its name says.
set -uo pipefail
here=$(cd "$(dirname "$0")/.." && pwd)
# BUILDSTAMP_TOOL points the cases at another copy of the tool, which is how the failure was seen before the
# fix: against the previous buildstamp.py, case 1 cannot pass.
tool="${BUILDSTAMP_TOOL:-$here/buildstamp.py}"
tmp=$(mktemp -d) || exit 1
trap 'rm -rf "$tmp"' EXIT
fails=0

# A tree shaped like the real payload: the label in the meta tag, in five image cache-busters, in the service
# worker's two constants, and in one place no rule ever named - a data attribute inside a script block.
tree() { # $1 dir, $2 label, $3 content marker
  mkdir -p "$1"
  cat > "$1/index.html" <<HTML
<!doctype html><html><head>
<meta name="build" content="$2">
<link rel="icon" type="image/png" href="/favicon-32.png?v=$2">
<link rel="apple-touch-icon" href="/apple-touch-icon.png?v=$2">
</head><body>
<img src="/logo-hdr.png?v=$2" alt=""><img src="/icon-192.png?v=$2" alt=""><img src="/icon-512.png?v=$2" alt="">
<script>const PANEL={stamp:"$2",note:"a place nobody wrote a rule for"}</script>
<p>$3</p></body></html>
HTML
  cat > "$1/sw.js" <<JS
const C='mahdy-$2';
const V='$2';
self.addEventListener('fetch',()=>{});
JS
  printf '{"product":"almahdy","version":"1.0.44","b":"%s"}\n' "$2" > "$1/version.json"
  printf 'console.log("%s");\n' "$3" > "$1/core.js"
}

stamp() { # $1 dir -> id on stdout, or the refusal printed
  # The error goes outside the tree: a file written into the tree between the two derivations is content, and
  # the tool would rightly refuse an id that moved because this script put something there.
  if ! python3 "$tool" --dir "$1" >/dev/null 2>"$tmp/stamp.err"; then
    echo "REFUSED: $(tail -1 "$tmp/stamp.err")"; return 1
  fi
  python3 -c 'import json,sys;print(json.load(open(sys.argv[1]+"/version.json"))["id"])' "$1"
}

check() { # $1 name, $2 wanted, $3 got
  if [ "$2" = "$3" ]; then echo "ok    $1"; else echo "FAIL  $1"; echo "        wanted: $2"; echo "        got:    $3"; fails=$((fails+1)); fi
}

# 1. The property this exists for: one payload, two labels, one id.
tree "$tmp/a" almahdy-1.0.44 "same content"
tree "$tmp/b" almahdy-05b02fac936b "same content"
ia=$(stamp "$tmp/a"); ib=$(stamp "$tmp/b")
check "one payload under two labels derives one id" "$ia" "$ib"

# 2. A label in a place no rule ever named does not move the id either. Case 1 would pass on a rule that
#    happens to cover today's fields; this one puts the label in the script block the tree() above writes.
tree "$tmp/c" almahdy-9.9.9 "same content"
ic=$(stamp "$tmp/c")
check "a label in an unnamed place still derives that same id" "$ia" "$ic"

# 3. The id is not blind: one byte of real content changed, and the id moves.
tree "$tmp/d" almahdy-1.0.44 "different content"
id=$(stamp "$tmp/d")
if [ -n "$id" ] && [ "$id" != "$ia" ]; then echo "ok    a content change moves the id"; else
  echo "FAIL  a content change moves the id"; echo "        wanted: anything but $ia"; echo "        got:    $id"; fails=$((fails+1)); fi

# 4. The stamped document records the definition it was derived under, and says what it blanked.
def=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]+"/version.json"))["id_def"])' "$tmp/a")
check "the document records definition 3" "3" "$def"

# 5. A tree with no label refuses and names the reason, rather than deriving an id beside nothing.
mkdir -p "$tmp/e" && printf '{"product":"almahdy","version":"1.0.44"}\n' > "$tmp/e/version.json"
printf 'x\n' > "$tmp/e/index.html"
out=$(stamp "$tmp/e" 2>&1)
case "$out" in
  REFUSED:*"no build tag"*) echo "ok    a tree with no label is refused by name" ;;
  *) echo "FAIL  a tree with no label is refused by name"; echo "        got: $out"; fails=$((fails+1)) ;;
esac

echo
if [ "$fails" -eq 0 ]; then echo "every case behaved as its name says"; exit 0; fi
echo "$fails case(s) did not"; exit 1
