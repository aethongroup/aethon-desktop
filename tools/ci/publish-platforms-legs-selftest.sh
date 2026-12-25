#!/usr/bin/env bash
# The three LUCID legs, in the order they finish, against the one gate that decides whether the release is
# public: tools/release/publish-platforms.sh.
#
# The fault this guards, measured on 2026-12-16: lucid-desktop-v1.10.66 went public with mac and windows
# attached and no linux, and stayed that way for 29 minutes, because each leg flipped the draft itself the
# moment its own asset was on the release. Each leg was right about its own platform and wrong about the
# release. The conversion puts the decision in publish-platforms.sh, so what has to be true is a property of
# the SEQUENCE, not of one call - and a single-call fixture cannot see it.
#
# So this walks the legs in order against a stub gh whose release grows an asset between calls:
#   leg 1 (mac)      -> not published, names windows and linux as missing
#   leg 2 (windows)  -> not published, names linux as missing
#   leg 3 (linux)    -> published, exactly once
# and then the same three legs where the linux asset never arrives:
#   leg 3 (no asset) -> still a draft, still names linux, and nothing was ever published
#
#   bash tools/ci/publish-platforms-legs-selftest.sh      exit 0 = the family publishes once, at the end
set -uo pipefail
here=$(cd "$(dirname "$0")" && pwd)
gate="$here/../release/publish-platforms.sh"
st=$(mktemp -d) || { echo "SELF-TEST: no temp dir"; exit 3; }
trap 'rm -rf "$st"' EXIT
mkdir -p "$st/bin"

# A stub gh over one state file: the release's own JSON, which the gate reads and the publish edits.
cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -u
case "${1:-} ${2:-}" in
  "release view")
    shift 2
    case "$*" in
      *databaseId*) printf '4242\n'; exit 0 ;;
      *isDraft*) python3 -c 'import json,sys;print(str(json.load(open(sys.argv[1]))["draft"]).lower())' "${RELJSON:?}"; exit 0 ;;
    esac
    exit 0 ;;
  "api "*)
    # AND THE READ MOVED TOO. assert-version-forward now reads every release page by page through
    # `gh api --paginate repos/<repo>/releases?per_page=100 --jq '.[] | {tagName: .tag_name, ...}'`, not through
    # `gh release list`. This stub still answered only the old call, so the new one fell through to the release
    # object below, assert-version-forward found a row with no tagName, and six legs reported COULD-NOT-MEASURE
    # (exit 2) where three of them owed a refusal (exit 3) and one owed a publish. The suite was red on main for
    # that reason and not for anything the legs did.
    case "$*" in
      # THE ID LOOKUP, WHICH IS A SECOND SHAPE OF THE SAME CALL. promote-release.sh publishes by release id,
      # because a tag cannot address a draft, and it asks for that id with
      # `gh api "repos/<repo>/releases?per_page=100" --paginate --jq '[.[] | select(.tag_name == "<tag>")][0].id'`.
      # This stub answers --jq by printing the whole list, so the id the script reads back was the JSON array:
      # "the release list answered [{...}] - not one id, so it is not a URL path", and legs 3 and 4 came back
      # COULD-NOT-MEASURE (2) where one owed a publish and one owed "already public". Real gh applies --jq;
      # a stub that ignores it is answering a different question than the one asked. The filter names the tag,
      # so this reads it and prints the id only for a release that carries that tag - an id for a tag the
      # fixture does not hold would let a script publish a release that is not there.
      *"--jq"*"[0].id"*)
        python3 - "${RELJSON:?}" "$*" <<'PY'
import json, re, sys
d = json.load(open(sys.argv[1]))
asked = " ".join(sys.argv[2:])
m = re.search(r'tag_name\s*==\s*"([^"]+)"', asked)
want = m.group(1) if m else None
if want and want == d.get("tag_name"):
    print(d.get("id", 4242))
PY
        exit 0 ;;
      *"/releases?per_page="*|*"/releases "*|*"/releases")
        python3 - "${RELJSON:?}" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
print(json.dumps([{"tagName": d["tag_name"], "isDraft": d["draft"],
                   "publishedAt": None if d["draft"] else "2026-12-19T00:00:00Z"}]))
PY
        exit 0 ;;
    esac
    # The promote is a PATCH through gh api now, not `gh release edit`. A stub that prints the release and
    # ignores the write lets the script read back its own unchanged state and refuse a publish that did
    # happen - or, worse, lets it believe one that did not. So the write is applied to the state file.
    case "$*" in
      *-X\ PATCH*|*--method\ PATCH*)
        printf '%s\n' "$*" >> "${EDITS:-/dev/null}"
        case "$*" in
          *draft=false*|*draft=false*)
            python3 - "${RELJSON:?}" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p))
d['draft'] = False
json.dump(d, open(p, 'w'))
PY
            ;;
        esac ;;
    esac
    # A read-back asks for one field with --jq, and the answer to "is it public yet" is the whole point of
    # this fixture. A stub that answers a field request with the whole object makes the script compare an
    # object to the word false, which reads as "the edit did not land" on a publish that did.
    JQEXPR=""; PREV=""
    for a in "$@"; do [ "$PREV" = "--jq" ] && JQEXPR="$a"; PREV="$a"; done
    if [ -n "$JQEXPR" ]; then
      python3 - "${RELJSON:?}" "$JQEXPR" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
expr = sys.argv[2].strip()
if expr in ('.draft', 'draft'):
    print(str(d['draft']).lower())
elif expr in ('.id', 'id'):
    print(d['id'])
elif expr in ('.tag_name', 'tag_name'):
    print(d['tag_name'])
else:
    print(json.dumps(d))
PY
      exit 0
    fi
    cat "${RELJSON:?}"; exit 0 ;;
  "release list")
    # assert-version-forward reads the release list to decide whether this tag is forward of what is
    # already out. The stub answered every gh call as if it were `gh api`, so this call came back as a
    # release object where an array was expected and the gate reported COULD-NOT-MEASURE - exit 2 - while
    # the leg's own decision was a correct refusal at exit 3. A stub that answers one shape cannot prove a
    # script that asks in two.
    python3 - "${RELJSON:?}" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
print(json.dumps([{"tagName": d["tag_name"], "isDraft": d["draft"],
                   "publishedAt": None if d["draft"] else "2026-12-19T00:00:00Z"}]))
PY
    exit 0 ;;
  "release edit")
    printf '%s\n' "$*" >> "${EDITS:?}"
    case "$*" in
      *--draft=false*)
        python3 - "${RELJSON:?}" <<'PY'
import json, sys
p = sys.argv[1]
d = json.load(open(p))
d['draft'] = False
json.dump(d, open(p, 'w'))
PY
        ;;
    esac
    exit 0 ;;
esac
echo "stub gh: unhandled: $*" >&2; exit 1
STUB
chmod +x "$st/bin/gh"
export PATH="$st/bin:$PATH"

# The release as each leg leaves it: a draft carrying exactly the assets attached so far.
set_assets() { # <state file> <comma names>
  python3 - "$@" <<'PY'
import json, sys
f, names = sys.argv[1], sys.argv[2]
assets = [{'name': n, 'size': 4096} for n in names.split(',') if n]
json.dump({'id': 4242, 'draft': True, 'tag_name': 'lucid-desktop-v1.10.66', 'assets': assets, 'body': ''}, open(f, 'w'))
PY
}

MAC='LUCID-1.10.66-arm64.dmg,LUCID-1.10.66-x64.dmg,LUCID-1.10.66-arm64.dmg.sha256,LUCID-1.10.66-x64.dmg.sha256'
WIN='LUCID.Setup.1.10.66.exe,LUCID.Setup.1.10.66.exe.sha256'
LINUX='LUCID-1.10.66.AppImage,lucid-desktop_1.10.66_amd64.deb'

bad=0; n=0
leg() { # <name> <state file> <want rc> <want text>
  local name=$1 rel=$2 want_rc=$3 want=$4
  local d="$st/$name"; mkdir -p "$d"; : > "$d/edits"; printf '%s\n' "$rel" > "$d/state"
  local out rc
  out=$(RELJSON="$rel" EDITS="$d/edits" bash "$gate" lucid-desktop-v1.10.66 --repo aethongroup/aethon-desktop 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  if [ "$rc" != "$want_rc" ]; then
    bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
  elif ! printf '%s' "$out" | grep -qF "$want"; then
    bad=$((bad+1)); echo "SELF-TEST FAIL $name: the output does not say '$want'"; printf '%s\n' "$out" | sed 's/^/    /'
  else
    echo "PASS self-test: $name -> exit $rc, and it said why"
  fi
}
# "It published" is the release being public, read from the release's own state - not the spelling of the
# call that made it so. Until 2026-12-19 this grepped the edit log for `--draft=false`, which is how the
# publish was spelled before it moved to a PATCH through promote-release.sh; the publish happened and the
# fixture said it had not.
published() {
  local st_file="$st/$1/state"
  [ -f "$st_file" ] || return 1
  [ -s "$st/$1/edits" ] || return 1
  python3 -c 'import json,sys; sys.exit(0 if json.load(open(sys.argv[1])).get("draft") is False else 1)' "$(cat "$st_file")" 2>/dev/null
}
never_published() { # <name> <why>
  if published "$1"; then bad=$((bad+1)); echo "SELF-TEST FAIL $1: it published, and $2"
  else echo "PASS self-test: $1 published nothing, because $2"; fi
}

# ---- the race that shipped: mac, then windows, then linux, each in its own run
set_assets "$st/rel.json" "$MAC"
leg leg1-mac-only "$st/rel.json" 3 "missing: windows linux"
never_published leg1-mac-only "windows and linux are not on the release yet"

set_assets "$st/rel.json" "$MAC,$WIN"
leg leg2-mac-windows "$st/rel.json" 3 "missing: linux"
never_published leg2-mac-windows "linux is not on the release yet"

set_assets "$st/rel.json" "$MAC,$WIN,$LINUX"
leg leg3-all-three "$st/rel.json" 0 "published lucid-desktop-v1.10.66"
if published leg3-all-three; then echo "PASS self-test: leg3-all-three published, and it is the leg that had all three"
else bad=$((bad+1)); echo "SELF-TEST FAIL leg3-all-three: the leg carrying the last platform did not publish"; fi

# A leg that runs again after the release is public must not touch it, which is what makes "published once"
# true rather than "published by whoever ran last".
leg leg4-after-public "$st/rel.json" 0 "already public"
never_published leg4-after-public "the release was already public and there was nothing to do"

# ---- the same sequence with the linux leg never arriving
set_assets "$st/rel2.json" "$MAC,$WIN"
leg stuck-mac-windows "$st/rel2.json" 3 "missing: linux"
leg stuck-again "$st/rel2.json" 3 "missing: linux"
never_published stuck-mac-windows "linux never attached"
never_published stuck-again "linux still had not attached, and asking twice does not publish it"
if python3 -c 'import json,sys;sys.exit(0 if json.load(open(sys.argv[1]))["draft"] else 1)' "$st/rel2.json"; then
  echo "PASS self-test: the release is still a draft after two legs asked, so a missing platform keeps it one"
else
  bad=$((bad+1)); echo "SELF-TEST FAIL: the release stopped being a draft with linux missing"
fi

if [ "$bad" -eq 0 ]; then
  echo "SELF-TEST PASS: $n legs - mac alone does not publish and names windows and linux; mac and windows do not publish and name linux; the leg that brings linux publishes once; a leg running after the release is public leaves it alone; and with linux never arriving the release stays a draft naming it, however many legs ask"
  exit 0
fi
echo "SELF-TEST FAILED: $bad check(s) across $n leg(s) did not behave"
exit 1
