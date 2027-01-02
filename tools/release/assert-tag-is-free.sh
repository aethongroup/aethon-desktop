#!/usr/bin/env bash
# Is the tag this dispatch is about to cut really empty?
#
# Why this exists: GitHub's "get a release by tag name" endpoint answers 404 for a DRAFT. Measured
# 2026-12-18: after cancelling a LUCID run I asked that endpoint, got 404, concluded the draft was gone
# and dispatched three legs into a tag that still held all ten of its assets. Every leg then refused -
# correctly - with "already on lucid-desktop-v1.10.73 with different bytes", and the run's own log said
# "release already existed ... so this run created nothing", which no by-tag check could ever have seen.
# A reader that answers 404 for something that exists makes every decision after it wrong, so the
# question is asked the only way that can see a draft: list the releases and look.
#
# Usage: assert-tag-is-free.sh <tag> [--repo owner/name] [--payload-tag T --source-sha S]
#   0 the tag is free: no release with it, draft or published, and no tag ref
#   1 something is there, and it is named - a draft with its asset count, a published release, or a ref
#   3 nothing was measured: the API could not be read, so "free" would be a guess
#   4 ADOPTABLE: a draft with the tag names the payload and the source commit this dispatch is cutting, so
#     it is this publisher's own earlier attempt rather than someone else's bytes.
#
# WHY 4 EXISTS. Measured 2026-12-27: a publisher refused to run because its own previous attempt had left a
# draft behind - "lucid-desktop-v1.10.179 already has a DRAFT release (id 499339111) carrying 9 asset(s), so
# a dispatch now would build into a tag that already holds someone else's bytes". It was not someone else's:
# it was the same version, the same payload and the same source commit. A retry rule that every re-dispatch
# is blocked by its own failure is the worst possible rule for a step whose whole job is to retry, so the
# question "is this draft mine" is asked of the draft's own build-identity, which records the payload tag and
# the source commit it was built from. A draft that disagrees is still refused, and both shas are named.
#
# Fixtures, for the self-test and for a tree with no network: RELEASES_LIST_CMD prints the JSON the
# releases list returns, TAG_REF_CMD prints "yes" or "no" for the ref.
set -uo pipefail

SELF_TEST=no
[ "${1:-}" = "--self-test" ] && SELF_TEST=yes

TAG=${1:-}
[ -n "$TAG" ] || { echo "usage: assert-tag-is-free.sh <tag> [--repo owner/name] | --self-test"; exit 3; }
shift || true
REPO=aethongroup/aethon-desktop
WANT_PAYLOAD=""; WANT_SOURCE=""
while [ $# -gt 0 ]; do case "$1" in
  --repo) REPO=${2:-}; shift 2 ;;
  --payload-tag) WANT_PAYLOAD=${2:-}; shift 2 ;;
  --source-sha) WANT_SOURCE=${2:-}; shift 2 ;;
  *) shift ;;
esac; done

# One page per line, because three pages concatenated are not one JSON document - that mistake answered
# COULD-NOT-RUN on the first live call, which is at least the honest ending for a reader that broke.
# THE PAGE COUNT IS THE LISTING'S, NOT A NUMBER WRITTEN DOWN HERE. This loop used to stop at three pages of a
# hundred and then `return 0` - so a tag that existed beyond the three-hundredth release was reported FREE, with
# a success, which is the one shape of this defect that can publish something wrong instead of merely reporting
# something wrong. Measured 2026-12-24 in the LUCID lane: a publisher counted releases with a twenty-page cap,
# the repository reached 2,002, the scan hit the cap on a full page, and a release that was built and uploaded
# never published. The fix there reads rel="last" out of the Link header and reads to it, falls back to a stated
# backstop when the listing will not say, and ends in COULD-NOT-RUN rather than a partial count when it outruns
# what it announced. This is that shape, and the backstop is 200 pages (20,000 releases) rather than 3.
list_releases() {
  if [ -n "${RELEASES_LIST_CMD:-}" ]; then $RELEASES_LIST_CMD; return; fi
  # The page walk reads a count out of python3 and a body out of curl, so both are asserted here rather than
  # assumed: a missing interpreter would otherwise swallow into "no last page" and the walk would carry on.
  command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: python3 is not on this machine, so the releases listing cannot be read and whether $TAG is free was not measured" >&2; return 3; }
  command -v curl >/dev/null 2>&1 || { echo "COULD-NOT-RUN: curl is not on this machine, so the releases listing cannot be read and whether $TAG is free was not measured" >&2; return 3; }
  local page=1 last="" backstop="${RELEASES_MAX_PAGES:-200}" body hdrs
  while [ "$page" -le "$backstop" ]; do
    hdrs=$(mktemp) || return 1
    body=$(curl -sS -m 30 -D "$hdrs" -H "Authorization: Bearer ${GH_TOKEN:-}" \
      "https://api.github.com/repos/$REPO/releases?per_page=100&page=$page") || { rm -f "$hdrs"; return 1; }
    printf '%s' "$body" | python3 -c 'import json,sys; d=json.load(sys.stdin); sys.exit(0 if isinstance(d,list) else 1)' || { rm -f "$hdrs"; return 1; }
    printf '%s' "$body" | python3 -c 'import json,sys; print(json.dumps(json.load(sys.stdin)))'
    if [ "$page" -eq 1 ]; then
      last=$(python3 - "$hdrs" <<'PYLINK'
import re, sys
try:
    h = open(sys.argv[1], encoding='utf-8', errors='replace').read()
except OSError:
    h = ''
m = re.search(r'[?&]page=(\d+)[^>]*>;\s*rel="last"', h)
print(m.group(1) if m else '')
PYLINK
)
    fi
    if [ -n "$last" ]; then
      # The listing said where it ends. Read to that page and stop, and only then claim the list is complete.
      if [ "$page" -ge "$last" ]; then rm -f "$hdrs"; return 0; fi
    else
      # It said nothing about its length: a short page is the end, a full one is not.
      if ! printf '%s' "$body" | python3 -c 'import json,sys; sys.exit(0 if len(json.load(sys.stdin))>=100 else 1)'; then
        rm -f "$hdrs"; return 0
      fi
    fi
    rm -f "$hdrs"
    page=$((page+1))
  done
  echo "COULD-NOT-RUN: the releases listing for $REPO had not ended after ${backstop} page(s) and never named a last page, so this is a count of part of the releases and not the list - whether $TAG is free was not measured." >&2
  return 3
}

ref_exists() {
  if [ -n "${TAG_REF_CMD:-}" ]; then
    _tr=$($TAG_REF_CMD 2>/dev/null || true)
    [ -n "$_tr" ] || { echo "COULD-NOT-RUN: TAG_REF_CMD answered nothing, so whether the tag exists was not measured"; exit 3; }
    [ "$_tr" = "yes" ]; return
  fi
  local code
  code=$(curl -s -o /dev/null -w '%{http_code}' -m 30 -H "Authorization: Bearer ${GH_TOKEN:-}" \
    "https://api.github.com/repos/$REPO/git/ref/tags/$TAG") || return 2
  case "$code" in
    200) return 0 ;;
    404) return 1 ;;
    *) return 2 ;;
  esac
}

if [ "$SELF_TEST" = yes ]; then
  T=$(mktemp -d); F=0
  ok()  { echo "PASS self-test: $*"; }
  bad() { echo "SELF-TEST FAIL: $*"; F=$((F+1)); }
  run() { # <list-json> <ref yes|no>  -> prints verdict, returns exit
    printf '%s' "$1" > "$T/list.json"
    printf '%s' "$2" > "$T/ref.txt"
    RELEASES_LIST_CMD="cat $T/list.json" TAG_REF_CMD="cat $T/ref.txt" bash "$0" lucid-desktop-v1.10.73 2>&1
  }
  out=$(run '[]' no); rc=$?
  [ "$rc" = 0 ] && ok "no release and no ref is free" || bad "empty repo wanted 0, got $rc: $out"
  # THE CASE THAT FOOLED US: a draft exists, and the by-tag endpoint would answer 404 for it.
  out=$(run '[{"id":487284324,"tag_name":"lucid-desktop-v1.10.73","draft":true,"assets":[{"name":"a"},{"name":"b"}]}]' no); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'draft'; then
    ok "a DRAFT with the tag is refused and named, though the by-tag lookup answers 404 for it"
  else bad "a draft wanted 1 naming it, got $rc: $out"; fi
  out=$(run '[{"id":1,"tag_name":"lucid-desktop-v1.10.73","draft":false,"assets":[]}]' no); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'published'; then ok "a published release with the tag is refused and named"
  else bad "a published release wanted 1, got $rc: $out"; fi
  out=$(run '[]' yes); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'ref'; then ok "a tag ref with no release is refused - a number that is spent is spent"
  else bad "a bare tag ref wanted 1, got $rc: $out"; fi
  out=$(run '[{"id":9,"tag_name":"lucid-desktop-v1.10.72","draft":false,"assets":[]}]' no); rc=$?
  [ "$rc" = 0 ] && ok "another tag's release does not block this one" || bad "a different tag wanted 0, got $rc: $out"
  out=$(printf 'not json' > "$T/bad.json"; RELEASES_LIST_CMD="cat $T/bad.json" TAG_REF_CMD="printf no" bash "$0" lucid-desktop-v1.10.73 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN'; then ok "an unreadable list answers 3, not a verdict"
  else bad "an unreadable list wanted 3, got $rc: $out"; fi
  # THE PAGE WALK ITSELF, AGAINST A FAKE CURL. The six cases above feed the listing through RELEASES_LIST_CMD,
  # so none of them ever reaches the walk - which is exactly why the walk's ending was unproved when the bound
  # moved from a written-down three pages to the listing's own last page. These two drive it.
  FAKE="$T/bin"; mkdir -p "$FAKE"
  cat > "$FAKE/curl" <<'FAKECURL'
#!/usr/bin/env bash
# A full page every time, and a Link header when LINK_LAST names the last page.
page=1; hdr=""; prev=""
for a in "$@"; do
  case "$a" in *page=*) page="${a##*page=}" ;; esac
  [ "$prev" = "-D" ] && hdr="$a"
  prev="$a"
done
if [ -n "${LINK_LAST:-}" ] && [ -n "$hdr" ]; then
  printf 'HTTP/1.1 200 OK\nlink: <https://api.github.com/repos/x/y/releases?per_page=100&page=%s>; rel="last"\n\n' "$LINK_LAST" > "$hdr"
fi
[ -n "${FAKE_LOG:-}" ] && echo "$page" >> "$FAKE_LOG"
python3 -c 'import json,sys
n=int(sys.argv[1])
print(json.dumps([{"id": (n-1)*100+i, "tag_name": "r%d" % ((n-1)*100+i), "draft": False, "assets": []} for i in range(100)]))' "$page"
FAKECURL
  chmod +x "$FAKE/curl"
  # 1. the listing names its last page: the walk reads exactly those pages and can say the list is complete
  : > "$T/pages"
  out=$(PATH="$FAKE:$PATH" FAKE_LOG="$T/pages" LINK_LAST=2 TAG_REF_CMD="printf no" bash "$0" lucid-desktop-v1.10.73 2>&1); rc=$?
  pages=$(wc -l < "$T/pages" | tr -d ' ')
  if [ "$rc" = 0 ] && [ "$pages" = 2 ]; then ok "a listing that names page 2 is read to page 2 and the tag is free"
  else bad "a listing naming its last page wanted 0 over 2 pages, got rc=$rc over $pages: $out"; fi
  # 2. the listing never ends and never says where it ends: that is COULD-NOT-RUN, never a free tag
  : > "$T/pages"
  out=$(PATH="$FAKE:$PATH" FAKE_LOG="$T/pages" RELEASES_MAX_PAGES=3 TAG_REF_CMD="printf no" bash "$0" lucid-desktop-v1.10.73 2>&1); rc=$?
  if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN'; then
    ok "a listing that never names its last page answers COULD-NOT-RUN, not a free tag"
  else bad "an endless listing wanted 3 with COULD-NOT-RUN, got rc=$rc: $out"; fi
  rm -rf "$T"
  # THE THIRD ANSWER, BOTH WAYS. A draft whose identity names this dispatch's payload and commit is adopted;
  # a draft that names anything else is refused and both shas are printed, because the one thing worse than
  # blocking a retry is adopting bytes from a different cut.
  # A FRESH DIRECTORY: the walk fixtures above end by removing theirs, and reusing $T here made the first run of
  # these cases fail with "No such file or directory" - which is the self-test doing its job on itself.
  T=$(mktemp -d)
  DRAFT='[{"id":487284324,"tag_name":"lucid-desktop-v1.10.73","draft":true,"assets":[{"name":"build-identity-win.json","id":555},{"name":"x.exe","id":556}]}]'
  run_adopt() { # <identity-json> -> prints verdict, returns exit
    printf '%s' "$DRAFT" > "$T/list.json"
    printf 'no' > "$T/ref.txt"
    printf '%s' "$1" > "$T/ident.json"
    RELEASES_LIST_CMD="cat $T/list.json" TAG_REF_CMD="cat $T/ref.txt" IDENTITY_CMD="cat $T/ident.json" \
      bash "$0" lucid-desktop-v1.10.73 --payload-tag lucide-payload-v1.10.73-vabc1234 --source-sha 162b7d0dbc5fff33b28d9c8735c21391f80c9596 2>&1
  }
  out=$(run_adopt '{"payload":"lucide-payload-v1.10.73-vabc1234","source_commit":"162b7d0dbc5fff33b28d9c8735c21391f80c9596"}'); rc=$?
  if [ "$rc" = 4 ] && printf '%s' "$out" | grep -q 'ADOPTABLE'; then
    ok "a draft naming this payload and this commit is adoptable (exit 4), not refused"
  else bad "a matching draft wanted 4 ADOPTABLE, got $rc: $out"; fi
  out=$(run_adopt '{"payload":"lucide-payload-v1.10.73-v9e35431","source_commit":"deadbeefdeadbeefdeadbeefdeadbeefdeadbeef"}'); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'v9e35431' && printf '%s' "$out" | grep -q '162b7d0d'; then
    ok "a draft from a different payload and commit is refused, and both shas are named"
  else bad "a mismatched draft wanted 1 naming both shas, got $rc: $out"; fi
  out=$(run_adopt 'not json'); rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'unreadable'; then
    ok "an unreadable identity is refused, not adopted"
  else bad "an unreadable identity wanted 1, got $rc: $out"; fi
  if [ "$F" = 0 ]; then echo "selftest passed: 11 cases"; exit 0; fi
  echo "SELF-TEST FAIL: $F case(s)"; exit 1
fi

LIST=$(list_releases) || { echo "COULD-NOT-RUN: the releases list for $REPO could not be read, so whether $TAG is free was not measured"; exit 3; }
printf '%s\n' "$LIST" | python3 -c 'import json,sys
for line in sys.stdin:
    line = line.strip()
    if line:
        json.loads(line)' 2>/dev/null || {
  echo "COULD-NOT-RUN: the releases list for $REPO did not parse as JSON, so whether $TAG is free was not measured"; exit 3; }

FOUND=$(printf '%s\n' "$LIST" | TAG="$TAG" python3 -c '
import json, os, sys
tag = os.environ["TAG"]
d = []
for line in sys.stdin:
    line = line.strip()
    if line:
        d.extend(json.loads(line))
for r in d:
    if r.get("tag_name") == tag:
        n = len(r.get("assets") or [])
        print("%s:%d:%d" % ("draft" if r.get("draft") else "published", r.get("id") or 0, n))
' )
if [ -n "$FOUND" ]; then
  KIND=${FOUND%%:*}; REST=${FOUND#*:}; RID=${REST%%:*}; N=${REST##*:}
  if [ "$KIND" = draft ]; then
    # IS THIS DRAFT MINE? Asked of the draft's own build-identity, which records the payload tag and the
    # source commit it was built from. Two facts have to agree before a draft is adopted: the payload this
    # dispatch names and the commit it names. Anything else - an identity that cannot be read, a missing
    # asset, one fact agreeing and the other not - is refused, because adopting the wrong bytes is exactly
    # the failure this script exists to prevent.
    # AN ASSET'S BYTES ARE BEHIND A REDIRECT, AND THE REDIRECT MUST NOT CARRY THE TOKEN. curl -L with the
    # Authorization header set sends it on to the storage host, which refuses the request, so the identity read
    # came back as an error body and the draft was reported as naming payload 'unreadable' and source
    # 'unreadable'. Measured 2026-12-27 on LUCID 1.10.179's own draft, whose build-identity-linux.json plainly
    # carries both facts. The signed URL is followed without the header, which is how the job logs are read here.
    asset_body() {  # asset_body <asset-id> -> the bytes, or non-zero when they could not be read
      local aid="$1" hdrs loc
      hdrs=$(mktemp) || return 1
      curl -sS -m 30 -D "$hdrs" -o /dev/null -H "Authorization: Bearer ${GH_TOKEN:-}" \
        -H "Accept: application/octet-stream" \
        "https://api.github.com/repos/$REPO/releases/assets/$aid" >/dev/null 2>&1
      loc=$(tr -d '\r' < "$hdrs" | awk 'tolower($1) == "location:" { print $2 }' | tail -1)
      rm -f "$hdrs"
      [ -n "$loc" ] || return 1
      curl -sS -L -m 30 "$loc"
    }

    if [ -n "$WANT_PAYLOAD" ] || [ -n "$WANT_SOURCE" ]; then
      # THE PROGRAM AND THE LISTING CANNOT BOTH COME IN ON STDIN. This was `list_releases | python3 - "$TAG" <<'PYID'`,
      # and a heredoc replaces the pipe: python read its own source to EOF and then read an empty stdin, so the
      # asset id came back blank, the identity was never fetched, and every draft was reported as naming payload
      # 'unreadable' and source 'unreadable' - which refuses a retry that should adopt. Measured 2026-12-27 on
      # LUCID 1.10.179, whose own build-identity names both facts. The listing comes from $LIST and the program
      # from -c, so nothing is competing for stdin.
      ident=$(printf '%s\n' "$LIST" | TAG="$TAG" python3 -c '
import json, os, sys
tag = os.environ["TAG"]
d = []
for line in sys.stdin.read().splitlines():
    line = line.strip()
    if not line:
        continue
    try:
        d.extend(json.loads(line))
    except ValueError:
        continue
for r in d:
    if r.get("tag_name") == tag:
        for a in (r.get("assets") or []):
            n = str(a.get("name", ""))
            if n.startswith("build-identity") and n.endswith(".json"):
                print(a.get("id") or "")
                sys.exit(0)
' 2>/dev/null || true)
      got_payload=""; got_source=""
      if [ -n "${IDENTITY_CMD:-}" ]; then
        ident_body=$($IDENTITY_CMD)
      elif [ -n "$ident" ]; then
        ident_body=$(asset_body "$ident" || true)
      else
        ident_body=""
      fi
      if [ -n "$ident_body" ]; then
        got_payload=$(printf '%s' "$ident_body" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("payload") or "")' 2>/dev/null || true)
        got_source=$(printf '%s' "$ident_body" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("source_commit") or "")' 2>/dev/null || true)
      fi
      if [ -n "$got_payload" ] && [ "$got_payload" = "$WANT_PAYLOAD" ] && [ "$got_source" = "$WANT_SOURCE" ]; then
        echo "ADOPTABLE: $TAG already has a DRAFT release (id $RID) carrying $N asset(s), and its build-identity names payload $got_payload and source $got_source - the same payload and commit this dispatch is cutting, so it is this publisher's own earlier attempt. Adopt it rather than refusing the retry."
        exit 4
      fi
      echo "FAIL: $TAG already has a DRAFT release (id $RID) carrying $N asset(s), and it is not this dispatch's: its build-identity names payload '${got_payload:-unreadable}' and source '${got_source:-unreadable}', while this dispatch is payload '$WANT_PAYLOAD' and source '$WANT_SOURCE'. Refusing rather than adopting bytes from a different cut."
      exit 1
    fi
    echo "FAIL: $TAG already has a DRAFT release (id $RID) carrying $N asset(s), so a dispatch now would build into a tag that already holds someone else's bytes and every leg would refuse. A draft is invisible to the by-tag release lookup - that is how 1.10.73 was dispatched into a full draft on 2026-12-18. Delete the draft by id, or cut a new version."
  else
    echo "FAIL: $TAG already has a published release (id $RID) carrying $N asset(s). A published release's assets are immutable and a spent number stays spent; cut a new version."
  fi
  exit 1
fi
ref_exists; r=$?
case "$r" in
  0) echo "FAIL: the tag ref $TAG exists though no release does, so the number is spent; cut a new version rather than reusing it."; exit 1 ;;
  1) echo "PASS: $TAG is free - no release, draft or published, and no tag ref."; exit 0 ;;
  *) echo "COULD-NOT-RUN: whether the tag ref $TAG exists could not be read, so 'free' would be a guess"; exit 3 ;;
esac
