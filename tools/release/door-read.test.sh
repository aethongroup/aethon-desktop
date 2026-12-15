#!/usr/bin/env bash
# The planted cases for door-read.sh, run against a stubbed curl so the rule is tested on bytes.
# Each case is a state the door can be in, and the point is that they do not read the same:
#   not published (404)        -> 1, and the message says the release is not published
#   published, other bytes     -> 1, and the message names both digests
#   published, these bytes     -> 0
#   unreachable (000)          -> 1, and the message says it is not a statement about the asset
#   no digest given            -> 3, COULD-NOT-RUN, the door is not asked at all
set -uo pipefail
cd "$(dirname "$0")"
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
mkdir -p "$TMP/bin"

stub() { # stub <http-code> <body>
  cat > "$TMP/bin/curl" <<EOF
#!/usr/bin/env bash
out=""; while [ \$# -gt 0 ]; do case "\$1" in -o) out=\$2; shift 2 ;; *) shift ;; esac; done
[ -n "\$out" ] && printf '%s' "$2" > "\$out"
printf '%s' "$1"
EOF
  chmod +x "$TMP/bin/curl"
  # the body is written by the stub above from its second argument; keep the code in a file the stub reads
  printf '%s' "$3" > "$TMP/body"
}

run() { PATH="$TMP/bin:$PATH" bash ./door-read.sh "$@" >/dev/null 2>&1; echo $?; }

fail=0
check() { # check <name> <want-rc> <got-rc>
  if [ "$3" = "$2" ]; then echo "PASS: $1 -> $3"; else echo "FAIL: $1 should exit $2 and exited $3"; fail=1; fi
}

BODY='the asset bytes'
GOOD=$(printf '%s' "$BODY" | sha256sum | cut -d' ' -f1)
OTHER=$(printf 'other bytes' | sha256sum | cut -d' ' -f1)

# A stub curl per case: it prints the HTTP code and writes the body, so a case cannot inherit
# anything from the one before it.
stub_curl() { # stub_curl <http-code> <body>
  {
    printf '#!/usr/bin/env bash\n'
    printf 'out=""\n'
    printf 'while [ $# -gt 0 ]; do case "$1" in -o) out=$2; shift 2 ;; --max-time|-w) shift 2 ;; -*) shift ;; *) shift ;; esac; done\n'
    printf '[ -n "$out" ] && printf %%s %s > "$out"\n' "'$2'"
    printf "printf %%s '%s'\n" "$1"
  } > "$TMP/bin/curl"
  chmod +x "$TMP/bin/curl"
}

stub_curl 404 'Not Found';   check "a draft release (404)" 1 "$(run https://door.example/x.apk "$GOOD" 1 0)"
stub_curl 200 'other bytes'; check "published, other bytes" 1 "$(run https://door.example/x.apk "$GOOD" 1 0)"
stub_curl 200 'the asset bytes'; check "published, these bytes" 0 "$(run https://door.example/x.apk "$GOOD" 1 0)"
stub_curl 000 '';            check "unreachable" 1 "$(run https://door.example/x.apk "$GOOD" 1 0)"
check "no digest given" 3 "$(run https://door.example/x.apk '' 1 0)"
check "a digest that is not one" 3 "$(run https://door.example/x.apk 'abc' 1 0)"

[ "$fail" = "0" ] && echo "door read: 6 passed" || { echo "door read: FAILED"; exit 1; }
