#!/usr/bin/env bash
# Prove that a release which already exists as a DRAFT is exactly the one a person named, before anything makes it public.
#
#   tools/release/verify-existing-draft.sh verify TAG COMMIT DIGESTS   [REPO]
#   tools/release/verify-existing-draft.sh files  DIR DIGESTS
#   tools/release/verify-existing-draft.sh --self-test
#
# DIGESTS is a sha256sum-style file, one "<sha256>  <asset name>" per line: the set the person recorded when the draft
# was built. COMMIT is the 40-hex commit the tag must name.
#
# `verify` reads the release through the API and refuses (exit 1, one line saying which) when:
#   - no release carries TAG, or more than one does (a duplicate draft is a different release, not this one);
#   - the release is not a draft (already public: nothing here may touch it);
#   - the tag does not name COMMIT, or is not a ref at all;
#   - the asset NAMES differ from the recorded set, in either direction (a missing file, or an extra one);
#   - any asset's digest differs from the recorded one (a changed file under the same name).
# Exit 3: the release or the tag could not be read, so nothing was measured. Never a pass.
#
# `files` hashes downloaded copies of the assets and compares them with the same list, so the proof does not rest on the
# digest the host reports about itself.
#
# This is a gate, not an adapter's customer: a 3 here must stop a publication, and gate-exit.sh would turn it into a
# passing step. The workflow runs it and fails on any non-zero.
set -uo pipefail
GH=${GH_BIN:-gh}

cannot() { echo "COULD-NOT-RUN [existing-draft]: $*"; exit 3; }
refuse() { echo "REFUSING TO PUBLISH [existing-draft]: $*"; exit 1; }

verify() {
  local tag=${1:-} want_sha=${2:-} digests=${3:-} repo=${4:-${GITHUB_REPOSITORY:-}}
  [ -n "$tag" ] && printf '%s' "$want_sha" | grep -Eq '^[0-9a-f]{40}$' && [ -s "$digests" ] && [ -n "$repo" ] \
    || { echo "usage: verify TAG COMMIT(40-hex) DIGESTS(non-empty file) [REPO]"; exit 2; }
  local tmp; tmp=$(mktemp -d) || cannot "no temp dir, so nothing was written down and $tag was not measured"
  trap 'rm -rf "$tmp"' RETURN
  local rel ref
  # The release list is a whole page of releases and can run past what one environment variable may hold, so it goes to
  # a file and python reads that: a proof that cannot read the list must not be mistaken for a proof that it is wrong.
  "$GH" api --paginate "repos/$repo/releases?per_page=100" > "$tmp/releases" 2>"$tmp/releases.err" \
    || cannot "the release list of $repo could not be read ($(head -1 "$tmp/releases.err" 2>/dev/null)), so $tag was not measured"
  if "$GH" api "repos/$repo/git/ref/tags/$tag" > "$tmp/ref" 2>"$tmp/ref.err"; then :; else
    printf 'ABSENT: %s' "$(head -1 "$tmp/ref.err" 2>/dev/null)" > "$tmp/ref"
  fi
  python3 - "$tag" "$want_sha" "$digests" "$tmp/releases" "$tmp/ref" <<'PY'
import json, os, sys
tag, want_sha, digests, relpath, refpath = sys.argv[1:6]
def out(code, msg):
    print(msg)
    sys.exit(code)
def refuse(m): out(1, "REFUSING TO PUBLISH [existing-draft]: " + m)
def cannot(m): out(3, "COULD-NOT-RUN [existing-draft]: " + m)
raw = open(relpath, encoding="utf-8", errors="replace").read()
try:
    # --paginate prints one JSON array per page; join them
    dec = json.JSONDecoder(); rels = []; i = 0; raw = raw.strip()
    while i < len(raw):
        v, j = dec.raw_decode(raw, i); i = j
        while i < len(raw) and raw[i] in " \r\n\t": i += 1
        rels += v if isinstance(v, list) else [v]
except Exception as e:
    cannot("the release list was not JSON (%s), so %s was not measured" % (e, tag))
mine = [r for r in rels if isinstance(r, dict) and r.get("tag_name") == tag]
if not mine:
    refuse("no release carries the tag %s, so there is no draft to publish" % tag)
if len(mine) > 1:
    refuse("%d releases carry the tag %s (ids %s); a second one is a different release, so which draft is meant is not decided" % (len(mine), tag, ", ".join(str(r.get("id")) for r in mine)))
r = mine[0]
if not r.get("draft"):
    refuse("%s is already public (published %s); this path publishes drafts only and changes nothing else" % (tag, r.get("published_at")))
ref = open(refpath, encoding="utf-8", errors="replace").read().strip()
if ref.startswith("ABSENT:"):
    refuse("%s is not a ref in this repository (%s), so there is no commit the draft is tied to" % (tag, ref[7:].strip()))
try:
    rj = json.loads(ref)
    obj = rj["object"]; sha = obj["sha"]
except Exception as e:
    cannot("the tag ref was unreadable (%s), so what %s names was not measured" % (e, tag))
if obj.get("type") != "commit":
    refuse("%s is an annotated tag object (%s), not a lightweight ref to a commit; peel it first, this path does not guess" % (tag, sha))
if sha != want_sha:
    refuse("%s names %s and the recorded commit is %s; the draft would be published under a tag that names another tree" % (tag, sha, want_sha))
rec = {}
for line in open(digests):
    line = line.strip()
    if not line: continue
    h, _, n = line.partition("  ")
    if len(h) != 64 or not n:
        refuse("the recorded digest list has a line that is not '<sha256>  <name>': %r" % line[:60])
    rec[n.strip()] = h
have = {}
for a in r.get("assets") or []:
    d = a.get("digest") or ""
    have[a["name"]] = d.split(":", 1)[1] if d.startswith("sha256:") else ""
missing = sorted(set(rec) - set(have)); extra = sorted(set(have) - set(rec))
if missing: refuse("the draft is missing recorded asset(s): %s" % ", ".join(missing))
if extra: refuse("the draft carries asset(s) that were not recorded: %s" % ", ".join(extra))
nodig = sorted(n for n in have if not have[n])
if nodig: cannot("the host reports no sha256 for: %s, so their bytes were not compared here (the files step still hashes them)" % ", ".join(nodig))
changed = sorted(n for n in rec if rec[n] != have[n])
if changed: refuse("asset(s) changed since the recorded build: %s" % ", ".join("%s (recorded %s, now %s)" % (n, rec[n][:12], have[n][:12]) for n in changed))
print("PASS [existing-draft]: %s is a draft (id %s), the tag names %s, and all %d assets carry exactly the recorded digests" % (tag, r.get("id"), sha[:12], len(rec)))
PY
}

files() {
  local dir=${1:-} digests=${2:-}
  [ -d "$dir" ] && [ -s "$digests" ] || { echo "usage: files DIR DIGESTS"; exit 2; }
  command -v sha256sum >/dev/null 2>&1 || cannot "sha256sum is not on PATH, so no downloaded file was hashed"
  local n=0 bad=0 h name got
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    h=${line%%  *}; name=${line#*  }
    [ -f "$dir/$name" ] || { echo "REFUSING TO PUBLISH [existing-draft]: $name was recorded and was not downloaded"; bad=1; continue; }
    got=$(sha256sum "$dir/$name" | cut -d' ' -f1)
    [ "$got" = "$h" ] || { echo "REFUSING TO PUBLISH [existing-draft]: $name hashes to ${got:0:12} and the recorded digest is ${h:0:12}"; bad=1; }
    n=$((n+1))
  done < "$digests"
  [ "$bad" = 0 ] || exit 1
  echo "PASS [existing-draft]: all $n downloaded files hash to the recorded digests"
}

selftest() {
  local T; T=$(mktemp -d) || { echo "SELF-TEST FAIL: no temp dir"; exit 3; }
  local n=0 bad=0
  local SHA=30e013db0946c69416ecba97320bc7142866824c OTHER=1111111111111111111111111111111111111111
  local A=$(printf 'a%.0s' $(seq 64)) B=$(printf 'b%.0s' $(seq 64)) C=$(printf 'c%.0s' $(seq 64))
  printf '%s  one.deb\n%s  two.exe\n' "$A" "$B" > "$T/rec"
  # A stub gh that answers from fixture files named by the case, and says which question it was asked.
  cat > "$T/gh" <<'STUB'
#!/usr/bin/env bash
case "$*" in
  *"git/ref/tags/"*) [ -f "$FIX/ref" ] && cat "$FIX/ref" || { echo "gh: Not Found (HTTP 404)" >&2; exit 1; } ;;
  *"/releases"*) [ -f "$FIX/releases" ] && cat "$FIX/releases" || { echo "gh: HTTP 500" >&2; exit 1; } ;;
  *) echo "stub: unhandled $*" >&2; exit 9 ;;
esac
STUB
  chmod +x "$T/gh"
  mkfix() { # <dir> <draft true|false> <assets json> [ref sha] [ref type]
    mkdir -p "$1"
    printf '[{"id":7,"tag_name":"t1","draft":%s,"published_at":null,"assets":%s}]' "$2" "$3" > "$1/releases"
    printf '{"ref":"refs/tags/t1","object":{"type":"%s","sha":"%s"}}' "${5:-commit}" "${4:-$SHA}" > "$1/ref"
  }
  local good='[{"name":"one.deb","digest":"sha256:'$A'"},{"name":"two.exe","digest":"sha256:'$B'"}]'
  case_() { # <name> <fixture dir> <commit> <want rc> <want text>
    local name=$1 fix=$2 sha=$3 want=$4 text=$5 out rc
    out=$(FIX="$fix" GH_BIN="$T/gh" bash "$0" verify t1 "$sha" "$T/rec" o/r 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want" ]; then bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, wanted $want"; printf '%s\n' "$out" | sed 's/^/    /'
    elif ! printf '%s' "$out" | grep -qF "$text"; then bad=$((bad+1)); echo "SELF-TEST FAIL $name: does not say '$text'"; printf '%s\n' "$out" | sed 's/^/    /'
    else echo "PASS self-test: $name -> exit $rc: ${out:0:110}"; fi
  }
  mkfix "$T/f-good" true "$good";                                       case_ "the recorded draft passes" "$T/f-good" $SHA 0 "all 2 assets carry exactly"
  mkfix "$T/f-pub" false "$good";                                       case_ "an already-public release is refused" "$T/f-pub" $SHA 1 "already public"
  mkfix "$T/f-miss" true '[{"name":"one.deb","digest":"sha256:'$A'"}]'; case_ "a missing asset is refused by name" "$T/f-miss" $SHA 1 "missing recorded asset(s): two.exe"
  mkfix "$T/f-extra" true '[{"name":"one.deb","digest":"sha256:'$A'"},{"name":"two.exe","digest":"sha256:'$B'"},{"name":"x.dmg","digest":"sha256:'$C'"}]'
                                                                        case_ "an extra asset is refused by name" "$T/f-extra" $SHA 1 "not recorded: x.dmg"
  mkfix "$T/f-chg" true '[{"name":"one.deb","digest":"sha256:'$A'"},{"name":"two.exe","digest":"sha256:'$C'"}]'
                                                                        case_ "a changed digest is refused by name" "$T/f-chg" $SHA 1 "changed since the recorded build: two.exe"
  mkfix "$T/f-moved" true "$good" $OTHER;                               case_ "a moved tag is refused" "$T/f-moved" $SHA 1 "names $OTHER"
  mkfix "$T/f-annot" true "$good" $SHA tag;                             case_ "an annotated tag object is refused, not guessed" "$T/f-annot" $SHA 1 "annotated tag object"
  mkfix "$T/f-noref" true "$good"; rm -f "$T/f-noref/ref";              case_ "a tag that is not a ref is refused" "$T/f-noref" $SHA 1 "not a ref"
  mkdir -p "$T/f-none"; printf '[{"id":1,"tag_name":"other","draft":true,"assets":[]}]' > "$T/f-none/releases"; printf '{"object":{"type":"commit","sha":"%s"}}' $SHA > "$T/f-none/ref"
                                                                        case_ "no release for the tag is refused" "$T/f-none" $SHA 1 "no release carries the tag"
  mkdir -p "$T/f-dup"; printf '[{"id":1,"tag_name":"t1","draft":true,"assets":[]},{"id":2,"tag_name":"t1","draft":true,"assets":[]}]' > "$T/f-dup/releases"; printf '{"object":{"type":"commit","sha":"%s"}}' $SHA > "$T/f-dup/ref"
                                                                        case_ "two drafts on one tag are refused" "$T/f-dup" $SHA 1 "2 releases carry the tag"
  mkdir -p "$T/f-unread";                                               case_ "an unreadable release list is could-not-run, never a pass" "$T/f-unread" $SHA 3 "COULD-NOT-RUN"
  mkfix "$T/f-nodig" true '[{"name":"one.deb"},{"name":"two.exe","digest":"sha256:'$B'"}]'
                                                                        case_ "a host reporting no digest is could-not-run" "$T/f-nodig" $SHA 3 "reports no sha256 for: one.deb"
  # the files half: real bytes, hashed here
  mkdir -p "$T/dl"; printf 'deb-bytes' > "$T/dl/one.deb"; printf 'exe-bytes' > "$T/dl/two.exe"
  printf '%s  one.deb\n%s  two.exe\n' "$(sha256sum "$T/dl/one.deb" | cut -d' ' -f1)" "$(sha256sum "$T/dl/two.exe" | cut -d' ' -f1)" > "$T/rec2"
  files_case() { local name=$1 want=$2 text=$3 out rc; out=$(bash "$0" files "$T/dl" "$T/rec2" 2>&1) && rc=0 || rc=$?; n=$((n+1))
    if [ "$rc" != "$want" ] || ! printf '%s' "$out" | grep -qF "$text"; then bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, '$out'"; else echo "PASS self-test: $name -> exit $rc: ${out:0:100}"; fi; }
  files_case "downloaded bytes that match the record pass" 0 "all 2 downloaded files"
  printf 'tampered' > "$T/dl/two.exe";  files_case "downloaded bytes that changed are refused" 1 "two.exe hashes to"
  printf 'exe-bytes' > "$T/dl/two.exe"; rm "$T/dl/one.deb"; files_case "a recorded file that was not downloaded is refused" 1 "one.deb was recorded and was not downloaded"
  rm -rf "$T"
  if [ "$bad" = 0 ]; then echo "SELF-TEST PASS: $n cases - a draft is published only if it is a draft, its tag names the recorded commit, and its assets are exactly the recorded names and digests; every other state is refused by name or could-not-run"; exit 0; fi
  echo "SELF-TEST FAILED: $bad of $n cases did not behave"; exit 1
}

case "${1:-}" in
  --self-test) selftest ;;
  verify) shift; verify "$@" ;;
  files) shift; files "$@" ;;
  *) echo "usage: $0 verify TAG COMMIT DIGESTS [REPO] | files DIR DIGESTS | --self-test"; exit 2 ;;
esac
