#!/usr/bin/env bash
# Assert who a GitHub credential is and what it can do, before anything publishes with it.
#
# Why this exists: a revoked or stale credential passes every cheap check. The file exists, it is the
# right length, it starts github_pat_, it is mode 600 - and it is dead. The only thing that separates
# a live credential from a snapshot of one is what the API answers when asked who it is. Run this
# before work that will publish, not at the push, so a dead credential costs a second rather than a
# half-finished release.
#
# It also refuses to be fooled by metadata. A fine-grained token can always READ public repositories,
# and the permissions block in that answer reports the ACCOUNT's role - so on a public repo it says
# push:true even for a token with no write at all. That is why --probe-write exists: a dry-run push to
# a scratch ref is the only answer that means anything for a public repository.
#
# Verdicts, the same three this repository uses elsewhere:
#   0  PASS           the expected account, and it can do what was asked on the named repository
#   1  FAIL           the credential answered, and the answer is wrong: another account, no push,
#                     a repository it cannot see, or a push the server refused
#   3  COULD-NOT-RUN  the credential could not answer at all: absent, revoked, rate-limited, offline
#
# It prints the credential's fingerprint - the first 12 hex characters of sha256 of the value - and
# where the value came from. It never prints the value.
#
# Usage:
#   credential-preflight.sh --repo aethongroup/aethon-desktop --expect-login aethongroup \
#       --token-file "$TOK"                 # a file the vault wrote, or a runner's temp file
#   credential-preflight.sh --repo ... --expect-login ... --token-env REL
#   ... --need read                         # a reader: the repository must be visible, push is not required
#   ... --probe-write                       # prove write with a dry-run push, not with metadata
#   credential-preflight.sh --self-test
#
# Reading the value from a file is deliberate: a value passed as an argument lands in the process table
# and in the shell's history, and a value echoed into a log is a value that has to be rotated.
set -uo pipefail

REPO=""
EXPECT_LOGIN=""
NEED="push"
TOKEN_FILE=""
TOKEN_ENV=""
PROBE_WRITE=0
CURL="${CURL:-curl}"
GIT="${GIT:-git}"
SELF_TEST=0

say()  { printf '%s\n' "$*"; }
pass() { say "PASS: $*"; exit 0; }
fail() { say "FAIL: $*"; exit 1; }
cnr()  { say "COULD-NOT-RUN: $*"; exit 3; }

usage() { sed -n '2,40p' "$0" | sed 's/^# \{0,1\}//'; exit 2; }

fingerprint() { printf '%s' "$1" | sha256sum | cut -c1-12; }

read_token() {
  if [ -n "$TOKEN_FILE" ]; then
    [ -r "$TOKEN_FILE" ] || cnr "no readable token file at $TOKEN_FILE, so nothing could be asked"
    SOURCE="file $TOKEN_FILE"
    TOKEN=$(cat "$TOKEN_FILE")
  elif [ -n "$TOKEN_ENV" ]; then
    eval "TOKEN=\${$TOKEN_ENV:-}"
    SOURCE="environment \$$TOKEN_ENV"
  else
    cnr "no credential was named: pass --token-file or --token-env"
  fi
  [ -n "${TOKEN:-}" ] || cnr "the credential is empty ($SOURCE), so nothing could be asked"
}

http() { # http <path>; sets CODE and BODY in the caller (a command substitution would hide them)
  local out
  if ! out=$("$CURL" -s --max-time 20 -H "Authorization: Bearer ${TOKEN}" \
        -H 'Accept: application/vnd.github+json' \
        -w '\n%{http_code}' "https://api.github.com${1}" 2>/dev/null); then
    CODE="000"; BODY=""; return 1
  fi
  CODE=$(printf '%s' "$out" | tail -n1)
  BODY=$(printf '%s' "$out" | sed '$d')
}

assert_identity() {
  http /user || cnr "api.github.com did not answer, so the credential could not be identified"
  case "$CODE" in
    200) : ;;
    401) cnr "the credential answered 401 Bad credentials - it is revoked or was never valid" ;;
    403) cnr "the credential answered 403 on /user, so it cannot say who it is" ;;
    *)   cnr "the credential answered HTTP $CODE on /user, so it could not be identified" ;;
  esac
  local login
  login=$(printf '%s' "$BODY" | sed -n 's/.*"login"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' | head -1)
  [ -n "$login" ] || cnr "the credential answered 200 on /user with no login in the body"
  [ "$login" = "$EXPECT_LOGIN" ] || fail "the credential belongs to '$login', not '$EXPECT_LOGIN' - right kind of credential, wrong account"
  say "identity: $login (expected $EXPECT_LOGIN)"
}

assert_reach() {
  http "/repos/${REPO}" || cnr "api.github.com did not answer for $REPO"
  case "$CODE" in
    200) : ;;
    401) cnr "the credential answered 401 Bad credentials on $REPO - it is revoked or was never valid" ;;
    403) fail "the credential answered 403 on $REPO: it cannot reach that repository at all" ;;
    404) fail "the credential answered 404 on $REPO: either the repository does not exist or this credential is not scoped to it - both mean it cannot publish here" ;;
    *)   cnr "the credential answered HTTP $CODE on $REPO, which says nothing about push" ;;
  esac
  local private
  private=$(printf '%s' "$BODY" | sed -n 's/.*"private"[[:space:]]*:[[:space:]]*\(true\|false\).*/\1/p' | head -1)
  if [ "$private" = "false" ]; then
    say "note: $REPO is public, so a 200 here proves read and nothing about write - use --probe-write before believing push"
  fi
  if [ "$NEED" = "read" ]; then
    say "read: $REPO is visible to this credential"
    return 0
  fi
  case "$BODY" in
    *'"push":true'*|*'"push": true'*) say "push: true on $REPO (metadata: the account's role, not the token's grant)" ;;
    *'"push":false'*|*'"push": false'*) fail "the credential can see $REPO but cannot push to it" ;;
    *) cnr "the answer for $REPO carried no permissions block, so push could not be read" ;;
  esac
}

probe_write() {
  # A dry-run push is the only proof of write that a public repository cannot fake. The token goes
  # through GIT_ASKPASS from a file, never on the command line, and --dry-run means nothing is created:
  # the server checks the permission and writes no ref.
  local tmp ref ask out rc
  tmp=$(mktemp -d) || cnr "could not make a scratch directory for the probe"
  ref="instinct-probe-$(date -u +%Y%m%d%H%M%S)-$$"
  printf '%s' "$TOKEN" > "$tmp/token"; chmod 600 "$tmp/token"
  ask="$tmp/askpass"
  printf '#!/bin/sh\ncat "$PROBE_TOKEN_FILE"\n' > "$ask"; chmod +x "$ask"
  if ! ( cd "$tmp" && "$GIT" init -q . && "$GIT" -c user.email=preflight@local -c user.name=preflight \
         commit -q --allow-empty -m "credential preflight probe" ) >"$tmp/init.log" 2>&1; then
    say "probe log:"; sed 's/^/  /' "$tmp/init.log"; rm -rf "$tmp"
    cnr "could not build the scratch repository the probe needs"
  fi
  out=$( cd "$tmp" && PROBE_TOKEN_FILE="$tmp/token" GIT_ASKPASS="$ask" GIT_TERMINAL_PROMPT=0 \
        "$GIT" push --dry-run "https://x-access-token@github.com/${REPO}.git" \
        "HEAD:refs/heads/${ref}" 2>&1 ); rc=$?
  printf '%s\n' "$out" | sed 's/^/  /'
  rm -rf "$tmp"
  if [ "$rc" = 0 ]; then
    say "write: the server accepted a dry-run push to $REPO (nothing was created)"
    return 0
  fi
  case "$out" in
    *"Permission to"*|*"403"*|*"denied"*|*"not authorized"*|*"protected branch"*)
      fail "the server refused a dry-run push to $REPO - the credential cannot write there, whatever the metadata said" ;;
    *"Authentication failed"*|*"could not read Username"*|*"Invalid username or password"*)
      cnr "the server would not authenticate the credential for a push to $REPO" ;;
    *) cnr "the dry-run push to $REPO neither succeeded nor was refused in a way this can read" ;;
  esac
}

self_test() {
  local tmp; tmp=$(mktemp -d)
  cat > "$tmp/curl" <<'STUB'
#!/usr/bin/env bash
path="${@: -1}"
case "$SCENARIO:${path#https://api.github.com}" in
  ok:/user)                 printf '{"login":"aethongroup"}\n200' ;;
  ok:/repos/*)              printf '{"full_name":"x","private":true,"permissions":{"push":true}}\n200' ;;
  wronglogin:/user)         printf '{"login":"someone-else"}\n200' ;;
  nopush:/user)             printf '{"login":"aethongroup"}\n200' ;;
  nopush:/repos/*)          printf '{"full_name":"x","private":true,"permissions":{"push":false}}\n200' ;;
  revoked:/user)            printf '{"message":"Bad credentials"}\n401' ;;
  unknown:/user)            printf '{"message":"Server Error"}\n500' ;;
  hidden:/user)             printf '{"login":"aethongroup"}\n200' ;;
  hidden:/repos/*)          printf '{"message":"Not Found"}\n404' ;;
  public:/user)             printf '{"login":"aethongroup"}\n200' ;;
  public:/repos/*)          printf '{"full_name":"x","private":false,"permissions":{"push":true}}\n200' ;;
  *)                        printf '{"message":"unexpected"}\n500' ;;
esac
STUB
  cat > "$tmp/git" <<'GITSTUB'
#!/usr/bin/env bash
case "$*" in
  *"push --dry-run"*)
    case "$GITSCEN" in
      allowed) echo "To https://github.com/x/y.git"; echo " * [new branch]      HEAD -> refs/heads/probe"; exit 0 ;;
      denied)  echo "remote: Permission to aethongroup/x.git denied to aethon-app[bot]."; echo "fatal: unable to access: 403"; exit 128 ;;
      *)       echo "fatal: unable to access: Could not resolve host"; exit 128 ;;
    esac ;;
  *) exit 0 ;;
esac
GITSTUB
  chmod +x "$tmp/curl" "$tmp/git"
  local fails=0
  run() { # run <scenario> <expected-code> <label> [extra args...]
    local sc="$1" want="$2" label="$3"; shift 3
    SCENARIO="$sc" CURL="$tmp/curl" GIT="$tmp/git" SELF=self-test-value \
      bash "$0" --repo aethongroup/aethon-desktop --expect-login aethongroup --token-env SELF "$@" >/dev/null 2>&1
    local rc=$?
    if [ "$rc" = "$want" ]; then say "PASS self-test: $label (exit $rc)"
    else say "FAIL self-test: $label expected $want got $rc"; fails=$((fails+1)); fi
  }
  run ok 0 "a live credential that can push is PASS"
  run wronglogin 1 "another account is FAIL, not a pass"
  run nopush 1 "a credential without push is FAIL"
  run revoked 3 "a revoked credential is COULD-NOT-RUN, never a pass"
  run unknown 3 "an unreadable answer is COULD-NOT-RUN"
  run hidden 1 "a repository it cannot see is FAIL and names both causes"
  run nopush 0 "a reader passes on a repository it cannot push to" --need read
  # the case this mode exists for: metadata says push:true because the repo is public, and the
  # server refuses the write. The probe must be what decides, not the metadata.
  GITSCEN=denied run public 1 "public repo, push:true in metadata, refused by the server, is FAIL" --probe-write
  GITSCEN=allowed run public 0 "public repo, push:true in metadata, accepted by the server, is PASS" --probe-write
  GITSCEN=unreachable run public 3 "a probe that cannot reach the server is COULD-NOT-RUN" --probe-write
  local fp; fp=$(fingerprint self-test-value)
  if [ "$fp" = "$(printf '%s' self-test-value | sha256sum | cut -c1-12)" ] && [ "$fp" != "self-test-value" ]; then
    say "PASS self-test: the fingerprint is the value's hash, not the value"
  else
    say "FAIL self-test: the fingerprint is wrong"; fails=$((fails+1))
  fi
  rm -rf "$tmp"
  if [ "$fails" = 0 ]; then say "self-test: $fails failures, none of them needing the network"; exit 0; fi
  say "self-test: $fails failure(s)"; exit 1
}

while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="${2:-}"; shift 2 ;;
    --expect-login) EXPECT_LOGIN="${2:-}"; shift 2 ;;
    --token-file) TOKEN_FILE="${2:-}"; shift 2 ;;
    --token-env) TOKEN_ENV="${2:-}"; shift 2 ;;
    --need) NEED="${2:-}"; shift 2 ;;
    --probe-write) PROBE_WRITE=1; shift ;;
    --self-test) SELF_TEST=1; shift ;;
    -h|--help) usage ;;
    *) say "unknown argument: $1"; usage ;;
  esac
done

if [ "$SELF_TEST" = 1 ]; then self_test; fi
[ -n "$REPO" ] || cnr "--repo owner/name is required: a credential that cannot be asked about a repository proves nothing"
[ -n "$EXPECT_LOGIN" ] || cnr "--expect-login is required: 'some account' is not an identity check"
case "$NEED" in push|read) : ;; *) cnr "--need must be push or read, not '$NEED'" ;; esac

read_token
say "credential: fingerprint $(fingerprint "$TOKEN"), from $SOURCE"
assert_identity
assert_reach
[ "$PROBE_WRITE" = 1 ] && probe_write
[ "$NEED" = "read" ] && pass "the credential is $EXPECT_LOGIN and can read $REPO (fingerprint $(fingerprint "$TOKEN"))"
pass "the credential is $EXPECT_LOGIN and can push to $REPO (fingerprint $(fingerprint "$TOKEN"))"
