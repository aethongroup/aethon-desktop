#!/usr/bin/env bash
# Does every route that needs the Worker's GitHub token still answer?
#
# WHY THIS IS A FILE AND NOT A HEREDOC. On 2026-12-22 the step that asked this question reported
# "FAIL: only 0 of 8 route reads answered 200, so this check cannot tell a working token from a Worker that
# names nothing" - while all eight answers were HTTP 429. The account was over its Workers quota, so nothing
# about the token was measured, and the gate said FAIL. That is a failure borrowed for a read that never
# happened, and the sentence made it worse by pointing at the token.
#
# A rate limit says nothing about a credential. So 429 has its own verdict, and its own words: the host, the
# routes, and the reset, with no claim about the token in either direction. The self-test plants the all-429
# read and fails if that sentence ever comes back as a FAIL or as a statement about the token.
#
# Both routes and both hosts, because they fail differently: /sha256 answered feed_unreadable on 2026-12-16
# while /version still answered from the edge cache, and a check that read one of them would have called half
# an outage a fault.
#
# usage: dl-route-health.sh [--self-test]
#   exit 0  at least four of eight answered 200, and nothing answered 401, 403, 503, 000 or feed_unreadable
#   exit 1  something measured answered in a way that means the Worker cannot read GitHub
#   exit 3  COULD NOT MEASURE: every non-200 answer was 429, so whether the token works was not measured
set -uo pipefail

probe() { # <host> <route> <platform> -> "<code> <text>"
  if [ -n "${DL_PROBE_STUB:-}" ]; then "$DL_PROBE_STUB" "$1" "$2" "$3"; return $?; fi
  local code text
  code=$(curl -sS -m 30 -A 'aethon-dl-route-health/1' -o /tmp/dl-health.out -w '%{http_code}' "https://$1.aethongroup.workers.dev/$2/$3" || echo 000)
  text=$(head -c 200 /tmp/dl-health.out | tr -d '\n')
  printf '%s %s\n' "$code" "$text"
}

run() {
  local bad=0 ok=0 cooling=0 reads=0 hosts_cooling='' last_host=''
  local H P R line CODE TEXT
  for H in aethon-dl datum-dl; do
    for P in ident/android eon/windows; do
      for R in sha256 version; do
        reads=$((reads + 1))
        line=$(probe "$H" "$R" "$P") || line="000 probe failed"
        CODE=${line%% *}
        TEXT=${line#* }
        echo "  $H/$R/$P -> HTTP $CODE $TEXT"
        case "$CODE" in
          429)
            # A rate limit is not a failure of the Worker and says nothing about the token. Counted, not
            # judged, and named with its host so the verdict can say where it happened.
            cooling=$((cooling + 1)); last_host=$H
            case " $hosts_cooling " in *" $H "*) ;; *) hosts_cooling="$hosts_cooling $H" ;; esac
            continue ;;
          401|403|503|000)
            echo "  FAIL: $H/$R/$P answered $CODE - the Worker could not read GitHub for it"; bad=1; continue ;;
        esac
        if grep -q 'feed_unreadable' <<< "$TEXT"; then
          echo "  FAIL: $H/$R/$P says feed_unreadable, the Worker's own name for a GitHub read that was refused"
          bad=1; continue
        fi
        [ "$CODE" = "200" ] && ok=$((ok + 1))
      done
    done
  done

  if [ "$bad" != "0" ]; then
    echo "FAIL: a route that needs the Worker's GitHub token did not answer. That is the shape of the 2026-12-16 outage: token rotated, every /sha256 route 503 feed_unreadable, scheduled run green."
    return 1
  fi
  # EVERY non-200 answer being a 429 is a could-not-measure, and it is not a statement about the token.
  if [ "$ok" -lt 4 ] && [ "$((ok + cooling))" -eq "$reads" ]; then
    echo "COULD NOT MEASURE: ${hosts_cooling# } answered 429 on all $reads route reads, so whether the token works was not measured; the account is rate-limited or over its quota until 00:00 UTC. Nothing here says the token is broken, and nothing here says it works."
    return 3
  fi
  # A host that answered everything with 404 would pass the assertions above, which only know what a failure
  # looks like. Eight reads are asked for; fewer than four answers is not health.
  if [ "$ok" -lt 4 ]; then
    echo "FAIL: only $ok of $reads route reads answered 200, so this check cannot tell a working token from a Worker that names nothing"
    return 1
  fi
  echo "PASS: $ok of $reads route reads answered 200, and none answered 401, 403, 503 or feed_unreadable"
  return 0
}

self_test() {
  local bad=0 total=0 d stub
  d=$(mktemp -d)
  # A stub that answers from a file keyed by "<host>/<route>/<platform> <code>"; anything unlisted is 200.
  stub="$d/stub"; : > "$d/answers"
  cat > "$stub" <<'STUB'
#!/usr/bin/env bash
k="$1/$2/$3"
c=$(awk -v k="$k" '$1==k {print $2}' "$ANSWERS" 2>/dev/null | head -1)
printf '%s %s\n' "${c:-200}" ""
STUB
  chmod +x "$stub"
  case_run() { # <name> <want exit> <answers> <must contain> <must not contain>
    local name=$1 want=$2 answers=$3 must=$4 mustnot=$5 got rc
    total=$((total + 1))
    printf '%s\n' "$answers" > "$d/answers"
    got=$(DL_PROBE_STUB="$stub" ANSWERS="$d/answers" bash "$0" 2>&1); rc=$?
    if [ "$rc" -ne "$want" ] || { [ -n "$must" ] && ! grep -qF -- "$must" <<< "$got"; } || { [ -n "$mustnot" ] && grep -qF -- "$mustnot" <<< "$got"; }; then
      echo "FAIL self-test: $name - exit $rc (wanted $want); got: $(printf '%s' "$got" | tail -1)"
      bad=$((bad + 1))
    fi
  }
  local all429 all200
  all429=$(for h in aethon-dl datum-dl; do for p in ident/android eon/windows; do for r in sha256 version; do echo "$h/$r/$p 429"; done; done; done)
  all200=$(for h in aethon-dl datum-dl; do for p in ident/android eon/windows; do for r in sha256 version; do echo "$h/$r/$p 200"; done; done; done)

  # THE PLANTED CASE. Every answer a 429 is COULD NOT MEASURE (3), it names the host and the reset, and it
  # says nothing about the token - not that it is broken, and not that it works.
  case_run 'all eight answers 429 is COULD NOT MEASURE, naming the host and the reset' 3 "$all429" \
    'COULD NOT MEASURE: aethon-dl datum-dl answered 429 on all 8 route reads' \
    'cannot tell a working token'
  case_run 'and it never claims the token is broken' 3 "$all429" 'Nothing here says the token is broken' ''

  case_run 'eight 200s pass' 0 "$all200" 'PASS: 8 of 8 route reads answered 200' ''
  case_run 'a 503 is still a FAIL about the Worker' 1 \
    "$(printf '%s\n' "$all200" | sed 's|aethon-dl/sha256/ident/android 200|aethon-dl/sha256/ident/android 503|')" \
    'FAIL: a route that needs the Worker'"'"'s GitHub token did not answer' ''
  case_run 'a 404 everywhere is not health' 1 \
    "$(printf '%s\n' "$all200" | sed 's| 200| 404|')" \
    'FAIL: only 0 of 8 route reads answered 200' ''
  case_run 'a few 429s with four 200s still pass' 0 \
    "$(printf '%s\n' "$all200" | sed '1,4s| 200| 429|')" 'PASS: 4 of 8 route reads answered 200' ''
  case_run 'a mix of 429 and a real refusal is a FAIL, not a could-not-measure' 1 \
    "$(printf '%s\n' "$all429" | sed '1s| 429| 503|')" 'FAIL: a route that needs' 'COULD NOT MEASURE'

  rm -rf "$d"
  if [ "$bad" -ne 0 ]; then echo "FAIL self-test: $bad of $total case(s) wrong"; return 1; fi
  echo "PASS self-test: $total cases, including the planted all-429 read - a rate limit is COULD NOT MEASURE, names the host and the reset, and never becomes a statement about the token"
}

if [ "${1:-}" = "--self-test" ]; then self_test; exit $?; fi
run
