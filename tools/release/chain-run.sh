#!/usr/bin/env bash
# THE SEQUENCE, WRITTEN DOWN ONCE.
#
# A CORTEX desk release is four dispatches in a fixed order, and no lane owns the order. The consequence was
# measured on 2027-01-01: 5.162.45 served on the web while a desktop user was still handed 5.162.26 from
# 23 December, nineteen releases behind, because the legs were pressed by hand and one of them was pressed
# with publish=false. This script is that sequence by hand, written once.
#
# It dispatches each leg and then asks whether the leg did the thing, because a run that concluded success is
# the client's word. Every answer is a sentence naming the leg:
#   0  every leg did its work and the outcome was read back
#   1  a leg refused, named with its job, its step and the sentence it refused with
#   3  could not run: a dispatch that started nothing, or an outcome that could not be read
#
# It never weakens a leg to get past it, and it never re-presses a leg whose outcome is already there.
usage() {
  cat <<'USAGE'
usage: chain-run.sh --version V [options]
  --product P        product in tools/release/products.json (default cortex)
  --version V        the version the chain is cutting (required)
  --from LEG         start at this leg (default: windows)
  --through LEG      stop after this leg (default: publish)
  --legs LIST        comma list to run, in chain order (default: every leg between --from and --through)
  --payload-tag T    the payload release the linux and mac legs take their web tree from
  --app-md5 MD5      expected_app_md5 for the windows leg; empty skips the comparison, which is why it is asked for
  --publish BOOL     true attaches to the release (default false: a proving run that publishes nothing)
  --repo O/R         repository (default $GITHUB_REPOSITORY)
  --wait-minutes N   ceiling per leg (default 90)
  --dry-run          print the dispatches and stop
  --print-legs       print the legs this chain would run and the payload tag, as KEY=value lines, and stop
USAGE
}
set -uo pipefail

PRODUCT=cortex; VERSION=""; FROM=windows; THROUGH=publish; LEGS=""; PAYLOAD_TAG=""; PAYLOAD_PREFIX=""; APP_MD5=""; SELFTEST=0
PUBLISH=false; REPO="${GITHUB_REPOSITORY:-}"; WAIT=90; DRY=0; PRINT_LEGS=0
# The two waits are overridable so a fixture can prove the answers without spending a minute per case.
START_WAIT="${CHAIN_START_SECONDS:-5}"; POLL_WAIT="${CHAIN_POLL_SECONDS:-15}"

while [ $# -gt 0 ]; do
  case "$1" in
    --product) PRODUCT="${2:-}"; shift 2 ;;
    --version) VERSION="${2:-}"; shift 2 ;;
    --from) FROM="${2:-}"; shift 2 ;;
    --through) THROUGH="${2:-}"; shift 2 ;;
    --legs) LEGS="${2:-}"; shift 2 ;;
    --payload-tag) PAYLOAD_TAG="${2:-}"; shift 2 ;;
    --app-md5) APP_MD5="${2:-}"; shift 2 ;;
    --publish) PUBLISH="${2:-false}"; shift 2 ;;
    --repo) REPO="${2:-}"; shift 2 ;;
    --wait-minutes) WAIT="${2:-90}"; shift 2 ;;
    --dry-run) DRY=1; shift ;;
    --print-legs) PRINT_LEGS=1; shift ;;
    --self-test) SELFTEST=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) echo "FAIL: unknown argument $1"; usage; exit 1 ;;
  esac
done

say() { echo "$*"; }
die() { echo "FAIL: $*"; exit 1; }
cannot() { echo "COULD-NOT-RUN: $*"; exit 3; }

test "$PUBLISH" = "true" || test "$PUBLISH" = "false" || die "--publish takes true or false, not '$PUBLISH'"

TAG="cortex-desktop-v$VERSION"

# A SPENT NUMBER IS KNOWABLE IN THREE SECONDS, SO THE PLAN ASKS IT BEFORE ANY LEG QUEUES. The preflight job is
# named "Plan the chain, and refuse here rather than three builds later", and on 2027-01-02 it refused 10m41s
# into a Windows build that had already passed the installer, the three setups, twenty installs, the GPU rescue
# and the update test - for a tag that was already spent. The desktop lanes carry the same question as "The
# version is not already spent"; this is the same tool, asked here, so the chain does what its own name says.
version_is_not_spent() {
  # The self-test has no repository and no token, and a case that asks the API would be testing the network.
  [ "${SELFTEST:-0}" = 1 ] && return 0
  [ -n "${VERSION:-}" ] || return 0   # no version yet: the check below says so in its own words
  local out rc
  out=$(node "$(dirname "$0")/refuse-spent-version.mjs" --repo "$REPO" --tag "$TAG" 2>&1); rc=$?
  case "$rc" in
    0) say "spent: $TAG has no release yet, so this number is free" ;;
    1) die "$out" ;;
    *) cannot "the repository could not be asked whether $TAG is already spent, so whether this number is spent was not measured: $out" ;;
  esac
}

version_is_not_spent
# THE SITE DEPLOY IS NOT A LEG OF THIS CHAIN. It is triggered by a push to the paths it watches and it is
# dispatchable on its own, but cortex-web-deploy.yml does not accept workflow_call, so a caller cannot run it -
# and while it sat in this list, every press that started before it (from=payload, which is the normal start for
# a version whose payload does not exist yet) included it and the caller refused with "this chain was asked for
# the site leg". Measured 2027-01-02: that is what killed the preflight of run #3 in ten seconds with all six
# later jobs skipped. The chain's own precondition already requires the site to serve this tree, so the site
# being in step is checked; it is not a leg.
CHAIN="payload windows linux mac publish"

leg_file() {
  case "$1" in
    payload) echo release-payload.yml ;;
    site) echo cortex-web-deploy.yml ;;
    windows) echo cortex-desk-584.yml ;;
    linux) echo cortex-desk-linux.yml ;;
    mac) echo cortex-desk-mac.yml ;;
    publish) echo cortex-desk-publish.yml ;;
    *) echo "" ;;
  esac
}
leg_asset() { # a pattern the release must carry once the leg has done its work
  case "$1" in
    windows) echo '^CORTEX-Setup-.*\.exe$' ;;
    linux) echo '^CORTEX-.*(\.deb|\.AppImage|\.tar\.gz)$' ;;
    mac) echo '^CORTEX-.*\.dmg$' ;;
    *) echo "" ;;
  esac
}

# WHICH LEGS, IN CHAIN ORDER. A --legs list is honoured only in the order the chain runs them, because a leg
# run out of order builds from a payload that does not exist yet and its refusal reads as a broken leg.
# The index walk, written plainly rather than cleverly.
idx() { local i=0 x; for x in $CHAIN; do [ "$x" = "$1" ] && { echo "$i"; return; }; i=$((i+1)); done; echo -1; }
FROM_I=$(idx "$FROM"); THROUGH_I=$(idx "$THROUGH")
[ "$FROM_I" -ge 0 ] || die "--from '$FROM' is not one of: $CHAIN"
[ "$THROUGH_I" -ge 0 ] || die "--through '$THROUGH' is not one of: $CHAIN"
[ "$THROUGH_I" -ge "$FROM_I" ] || die "--through '$THROUGH' comes before --from '$FROM' in the chain ($CHAIN)"
if [ -n "$LEGS" ]; then
  for l in $(echo "$LEGS" | tr ',' ' '); do
    [ -n "$(leg_file "$l")" ] || die "--legs names '$l', which is not one of: $CHAIN"
  done
fi
want_leg() {
  local l="$1" i
  i=$(idx "$l")
  [ "$i" -ge "$FROM_I" ] || return 1
  [ "$i" -le "$THROUGH_I" ] || return 1
  if [ -n "$LEGS" ]; then case ",$(echo "$LEGS" | tr -d ' ')," in *",$l,"*) return 0 ;; *) return 1 ;; esac; fi
  return 0
}

# THE TREE DECIDES THE VERSION THE WINDOWS LEG BUILDS, NOT AN INPUT. cortex-desk-584 reads it out of
# cortex/desk-src/package.json in the commit it runs on, so a version that reached main first would attach this
# release's windows asset to a different tag. Measured shape: 5.162.45 merged while 5.162.46 was frozen.
tree_version() {
  gh api "repos/$REPO/contents/cortex/desk-src/package.json?ref=main" --jq .content 2>/dev/null \
    | tr -d '\n' | base64 -d 2>/dev/null | jq -r .version 2>/dev/null
}

dispatch_leg() { # leg, then -f pairs
  local leg="$1"; shift
  local file; file=$(leg_file "$leg")
  local started id="" i concl
  started=$(date -u +%Y-%m-%dT%H:%M:%SZ)
  # A DRY RUN DISPATCHES NOTHING, so it must not print a dispatch as if it made one. Measured 2027-01-02: the
  # preflight's dry run printed "LEG windows: cortex-desk-584.yml -f publish=true" and 236 ms later refused with
  # "it concluded success, and cortex-desktop-v5.162.46 could not be read back" - a sentence about a run that
  # never existed, which sent the reader looking for a missing release when the missing thing was the run.
  if [ "$DRY" = 1 ]; then say "LEG $leg: would dispatch $file $* (dry run: nothing was pressed)"; return 0; fi
  say "LEG $leg: $file $*"
  gh workflow run "$file" --repo "$REPO" --ref main "$@" >/dev/null 2>/tmp/chain-dispatch.err \
    || die "LEG $leg: gh refused the dispatch itself: $(head -1 /tmp/chain-dispatch.err)"
  # A DISPATCH THAT STARTS NOTHING IS NOT A START. Measured class: an event created by a token that cannot
  # trigger runs returns 204 and produces no run, and the caller goes on waiting for work that does not exist.
  for i in $(seq 1 12); do
    id=$(gh api "repos/$REPO/actions/workflows/$file/runs?event=workflow_dispatch&per_page=30" \
         --jq "[.workflow_runs[] | select(.created_at >= \"$started\")] | sort_by(.created_at) | last | .id // empty" 2>/dev/null)
    [ -n "$id" ] && break
    sleep "$START_WAIT"
  done
  [ -n "$id" ] || cannot "LEG $leg: the dispatch returned success and no run of $file appeared within 60s, so nothing was started"
  say "LEG $leg: run $id"
  # COUNTED IN POLLS, NOT IN SECONDS ADDED UP: a poll interval of zero would otherwise never reach the ceiling
  # and a chain with a broken wait reads as a hung job instead of a refusal with a sentence.
  local polls=$(( WAIT*60 / ( POLL_WAIT > 0 ? POLL_WAIT : 1 ) ))
  for i in $(seq 1 "$polls"); do
    concl=$(gh run view "$id" --repo "$REPO" --json status,conclusion --jq '.status+" "+((.conclusion)//"none")' 2>/dev/null || echo "unreadable none")
    case "$concl" in
      "completed "*) break ;;
      "unreadable "*) ;;
    esac
    sleep "$POLL_WAIT"
  done
  case "$concl" in
    "completed success") say "LEG $leg: run $id concluded success"; return 0 ;;
    "completed "*) refuse_leg "$leg" "$id" "${concl#completed }" ;;
    *) cannot "LEG $leg: run $id had not concluded after $WAIT minutes (last state: $concl). It is still running; this chain stops rather than guessing what it will do" ;;
  esac
}

refuse_leg() { # leg, run id, conclusion
  local leg="$1" id="$2" conclusion="$3" job step sentence
  job=$(gh api "repos/$REPO/actions/runs/$id/jobs" --jq '[.jobs[] | select(.conclusion=="failure")][0].name // empty' 2>/dev/null)
  step=$(gh api "repos/$REPO/actions/runs/$id/jobs" --jq '[.jobs[] | select(.conclusion=="failure") | .steps[] | select(.conclusion=="failure")][0].name // empty' 2>/dev/null)
  sentence=$(gh run view "$id" --repo "$REPO" --log-failed 2>/dev/null | grep -aoE '(FAIL|COULD-NOT-RUN|this run does not)[^|]*' | tail -1 | sed 's/[[:space:]]*$//')
  echo "LEG $leg REFUSED: run $id concluded $conclusion${job:+, job '$job'}${step:+, step '$step'}.${sentence:+ It said: $sentence}"
  exit 1
}

release_assets() { gh release view "$TAG" --repo "$REPO" --json assets --jq '.assets[].name' 2>/dev/null; }

outcome_leg() { # leg
  local leg="$1" pattern names
  # NOTHING WAS DISPATCHED, SO NOTHING CONCLUDED ANYTHING. Reading a leg back in a dry run grades a release
  # against a run that does not exist, and the refusal it produces names the wrong missing thing.
  if [ "$DRY" = 1 ]; then say "LEG $leg: dry run, nothing dispatched, so there is no run to read back"; return 0; fi
  case "$leg" in
    windows|linux|mac)
      pattern=$(leg_asset "$leg")
      names=$(release_assets) || cannot "LEG $leg: it concluded success, and $TAG could not be read back, so the asset it claims to have attached was not seen"
      printf '%s\n' "$names" | grep -qE "$pattern" \
        || die "LEG $leg: the run concluded success and $TAG carries no asset matching $pattern, so this leg did not do the thing it exists for. On the release: $(printf '%s' "$names" | tr '\n' ' ')"
      say "LEG $leg: $TAG carries $(printf '%s\n' "$names" | grep -E "$pattern" | head -1)"
      ;;
    publish)
      local draft
      draft=$(gh release view "$TAG" --repo "$REPO" --json isDraft --jq .isDraft 2>/dev/null) \
        || cannot "LEG publish: it concluded success and $TAG could not be read back, so whether it is public is unmeasured"
      [ "$draft" = "false" ] || die "LEG publish: the gate concluded success and $TAG is still a draft. The feed cannot see a draft, so nothing is served to anybody"
      say "LEG publish: $TAG is public"
      ;;
    payload)
      local t
      t=$(gh release list --repo "$REPO" --limit 100 --json tagName --jq '.[].tagName' 2>/dev/null | awk -v p="cortex-payload-v$VERSION-" 'index($0,p)==1 && $0 ~ /-v[0-9a-f][0-9a-f]*$/' | tail -1)
      [ -n "$t" ] || die "LEG payload: it concluded success and no cortex-payload-v$VERSION-<build> tag exists, so the legs below have nothing to take their web tree from"
      # THE PLAN PREDICTED, THE LEG CREATED, AND THIS IS THE READ-BACK. A tag that is not the one the plan named
      # is a chain handing its linux and mac legs a payload nobody planned for, so it is red here rather than
      # three legs later.
      if [ -n "${PAYLOAD_PREFIX:-}" ]; then
        case "$t" in
          "$PAYLOAD_PREFIX"*) PAYLOAD_TAG="$t"; say "LEG payload: $t exists, and it is the ${PAYLOAD_PREFIX}<build> this plan named" ;;
          *) die "LEG payload: it created $t, and this plan named ${PAYLOAD_PREFIX}<build>. The legs below would be handed a payload this chain did not plan, so the chain stops here." ;;
        esac
      else
        PAYLOAD_TAG="$t"; say "LEG payload: $t exists"
      fi
      ;;
    site)
      say "LEG site: the deploy is dispatched; its own gate proves what it served"
      ;;
  esac
}

resolve_payload() {
  if [ -n "$PAYLOAD_TAG" ]; then
    gh release view "$PAYLOAD_TAG" --repo "$REPO" --json tagName --jq .tagName >/dev/null 2>&1 \
      || die "the payload named ($PAYLOAD_TAG) does not exist on $REPO, so the linux and mac legs would be dispatched against a name with no release behind it"
    say "payload: $PAYLOAD_TAG (named)"
    return 0
  fi
  # THE PLAN MAY NOT DEMAND THE RELEASE ITS FIRST LEG CREATES. When the payload leg is in this chain, the
  # release does not exist yet by definition, so the tag cannot be resolved - only predicted, from the product's
  # own format. Measured 2027-01-02: the preflight refused CORTEX 5.162.46 with "no cortex-payload-v5.162.46-
  # <build> release exists ... so the linux and mac legs have nothing to take their web tree from", which is the
  # thing the payload leg was about to create. The prediction is only allowed to stand because outcome_leg
  # reads the created tag back and refuses when it does not match: predicting is not assuming.
  if want_leg payload; then
    PAYLOAD_PREFIX=$(bash "$(dirname "$0")/payload-tag.sh" "$PRODUCT" "$VERSION" --repo "$REPO" --prefix 2>/dev/null) \
      || die "the payload tag format for $PRODUCT could not be read, so the plan cannot name the release its payload leg will create"
    [ -n "$PAYLOAD_PREFIX" ] || die "the payload tag format for $PRODUCT named no prefix, so the plan cannot name the release its payload leg will create"
    say "payload: none published yet; the payload leg creates ${PAYLOAD_PREFIX}<build> and this chain reads it back after that leg"
    return 0
  fi
  # ONE IMPLEMENTATION, TWO CALLERS: this script and .github/workflows/release-chain.yml both ask
  # tools/release/payload-tag.sh, so neither can wait for a name the other did not publish.
  local out rc
  out=$(bash "$(dirname "$0")/payload-tag.sh" "$PRODUCT" "$VERSION" --repo "$REPO" 2>&1); rc=$?
  # payload-tag.sh states its own refusal with its own prefix; prefixing it again printed "FAIL: FAIL: ...".
  # AND A PRESS THAT CANNOT WORK NAMES THE LEG THAT WOULD HAVE MADE THE MISSING THING. Without this the refusal
  # says what is absent and leaves the reader to work out that this press was never going to create it: measured
  # 2027-01-02, run 53283455129 refused with "no cortex-payload-v5.162.47-<build> release exists ... so the linux
  # and mac legs have nothing to take their web tree from" and said nothing about from=windows being the reason it
  # could never have existed. The payload leg creates it; a press without that leg cannot.
  [ "$rc" -eq 0 ] || {
    printf '%s\n' "$out"
    if ! want_leg payload; then
      say "this press plans no payload leg (from=${FROM:-<unset>}), so nothing in it would create the release the legs below need - press with from=payload and the payload leg creates it in the same run, before the legs that consume it"
    fi
    exit 1
  }
  PAYLOAD_TAG="$out"
  say "payload: $PAYLOAD_TAG (found by the product's own tag format)"
}

# THE SITE MUST SERVE THE TREE THIS REPOSITORY COMMITS, or a desktop cut packages a web nobody is served.
#
# Measured 2027-01-02: cortex-datum served build 20270101183819 with a 154-file manifest while main's tree
# derived v4f1961160402 and 282 files. The installers released on 1 Jan package the tree; the site served
# something else. tools/release/served-vs-committed.mjs already measures this per product and nobody gated a
# release on it, so a release could be cut while the two disagreed. This is that measurement in the path,
# before the first leg, where refusing costs seconds instead of a build.
site_is_the_tree() {
  local out rc row
  out=$(node "$(dirname "$0")/served-vs-committed.mjs" 2>&1); rc=$?
  row=$(printf '%s\n' "$out" | awk -v p="$PRODUCT" '$1==p')
  [ -n "$row" ] || cannot "served-vs-committed.mjs printed no row for $PRODUCT, so whether the site serves this tree was not measured. It said: $(printf '%s' "$out" | tail -1)"
  case "$row" in
    *DRIFT*) die "the site does not serve this repository's tree, so a desktop cut now would package a web the site does not serve: $row" ;;
    *MATCH*|*PINNED*) say "site: $row" ;;
    *) say "site: $row  (neither a match nor a drift - recorded, not assumed)" ;;
  esac
  [ "$rc" -le 1 ] || cannot "served-vs-committed.mjs exited $rc, which is could-not-run rather than a verdict: $(printf '%s' "$out" | tail -1)"
}

# THE BUILD ID AGREES AND THE NUMBER DOES NOT. served-vs-committed compares ids, and on 2027-01-02 both sides read
# v1953ca08078d while the desk inside the served tree was 5.162.45 - so the precondition said MATCH while a payload
# packed from that tree would have carried a .45 desktop under a .46 tag. The payload packs the tree the site was
# serving (release-payload.yml sets PACKED_COMMIT=$SERVED_COMMIT), so the number inside that tree is the number that
# would ship. This reads it, prints both numbers side by side, and refuses when they differ.
#
# version.json is blanked out of the build id derivation, so a version can never move an id: that is why comparing
# ids could not see this and why the comparison has to be made on the number itself.
served_desk_is_the_version() {
  local reg site commit dir desk
  # THE REGISTRY IS READ FROM BESIDE THIS SCRIPT, not from the caller's working directory: a plan run from
  # anywhere would otherwise find no products.json, report no site, and skip the comparison silently - a check
  # that goes quiet when it cannot look.
  reg="$(dirname "$0")/products.json"
  site=$(python3 - "$reg" "$PRODUCT" <<'PYSITE'
import json, sys
path, product = sys.argv[1], sys.argv[2]
try:
    d = json.load(open(path))
except Exception:
    print(''); raise SystemExit(0)
prods = d.get('products', d)
print(((prods.get(product) or {}).get('site') or ''))
PYSITE
)
  if [ -z "$site" ]; then
    say "site: $PRODUCT declares no site, so the served tree's own desk version was not compared"
    return 0
  fi
  dir=$(python3 - "$reg" "$PRODUCT" <<'PYDIR'
import json, sys
path, product = sys.argv[1], sys.argv[2]
try:
    d = json.load(open(path))
except Exception:
    print(''); raise SystemExit(0)
prods = d.get('products', d)
print(((prods.get(product) or {}).get('desktop') or {}).get('dir') or '')
PYDIR
)
  [ -n "$dir" ] || { say "site: $PRODUCT declares no desktop directory, so the served tree's desk version was not compared"; return 0; }
  commit=$(curl -sS --max-time 20 "$site/version.json" 2>/dev/null | jq -r '.source_commit // empty' 2>/dev/null)
  [ -n "$commit" ] || cannot "the site at $site answered no source_commit, so which tree the payload would pack - and what number is inside it - was not measured"
  desk=$(gh api "repos/$REPO/contents/$dir/package.json?ref=$commit" --jq .content 2>/dev/null | tr -d '\n' | base64 -d 2>/dev/null | jq -r .version 2>/dev/null)
  [ -n "$desk" ] || cannot "the tree at $commit could not be read for $dir/package.json, so the number the payload would carry was not measured"
  # SIDE BY SIDE, ALWAYS. One line with both numbers is what would have caught 2027-01-02 before the run.
  say "cut $VERSION; the served tree at $commit carries $dir $desk"
  if [ "$desk" != "$VERSION" ]; then
    die "the site serves the tree at $commit, and that tree's $dir/package.json reads $desk, not $VERSION. The payload packs the tree the site serves, so a release cut now would publish $VERSION with a $desk desktop inside it. Deploy the site from the commit that carries $VERSION first."
  fi
}

if [ "$PRINT_LEGS" = 1 ]; then
  json="["
  first=1
  for l in $CHAIN; do
    if want_leg "$l"; then
      [ "$first" = 1 ] || json="$json,"
      json="$json\"$l\""; first=0
    fi
  done
  json="$json]"
  echo "LEGS_JSON=$json"
  if want_leg linux || want_leg mac; then
    if [ -n "$PAYLOAD_TAG" ]; then echo "PAYLOAD_TAG=$PAYLOAD_TAG"; elif want_leg payload || [ -n "${PAYLOAD_PREFIX:-}" ]; then
      # THE PLAN MAY NOT DEMAND THE RELEASE ITS OWN FIRST LEG CREATES, so when that leg is in this chain the plan
      # names the prefix and says the tag is not known yet. The chain reads the created tag back after the leg and
      # refuses when it does not match - see outcome_leg payload.
      [ -n "${PAYLOAD_PREFIX:-}" ] || PAYLOAD_PREFIX=$(bash "$(dirname "$0")/payload-tag.sh" "$PRODUCT" "$VERSION" --repo "$REPO" --prefix 2>&1) \
        || { printf '%s\n' "$PAYLOAD_PREFIX"; exit 1; }
      echo "PAYLOAD_PREFIX=$PAYLOAD_PREFIX"
      echo "PAYLOAD_TAG="
    else
      out=$(bash "$(dirname "$0")/payload-tag.sh" "$PRODUCT" "$VERSION" --repo "$REPO" 2>&1) \
        || { printf '%s\n' "$out"; exit 1; }
      echo "PAYLOAD_TAG=$out"
    fi
  else
    echo "PAYLOAD_TAG="
  fi
  exit 0
fi

# THE MISMATCH BRANCH, EXERCISED. A branch no run has ever taken is the same class of thing as a check that
# grades a request: it exists, nobody has seen it work, and the first time it matters is the first time anyone
# finds out. This hands outcome_leg a created tag that is not the prefix the plan named and requires the chain to
# stop with that sentence - no repository, no token, no run.
if [ "${SELFTEST:-0}" = 1 ]; then
  fails=0
  VERSION=5.162.46; PRODUCT=cortex
  case_match() { # name, created tag, prefix, want-rc, want-text
    local name="$1" created="$2" prefix="$3" want="$4" text="$5" out rc
    PAYLOAD_PREFIX="$prefix"
    gh() { printf '%s\n' "$created"; }
    out=$( ( outcome_leg payload ) 2>&1 ); rc=$?
    if [ "$rc" = "$want" ] && printf '%s' "$out" | grep -qF "$text"; then
      echo "PASS self-test: $name (exit $rc)"
    else
      fails=$((fails+1)); echo "SELF-TEST FAIL: $name - exit $rc, wanted $want, and its line was: $out"
    fi
    unset -f gh
  }
  case_match 'a created tag that is the planned prefix passes' \
    'cortex-payload-v5.162.46-vabc1234' 'cortex-payload-v5.162.46-' 0 'exists, and it is the'
  case_match 'a created tag that is NOT the planned prefix stops the chain' \
    'cortex-payload-v5.162.46-vdeadbee' 'cortex-payload-v5.162.46-vabc' 1 'this chain did not plan'
  # THE LEG CREATED NOTHING AT ALL, which is the other way this branch fires: a payload leg that concluded
  # success and left no tag. It is reachable in a real run - the leg is dispatched, then read back - and it was
  # the one branch in this function with no case of its own.
  case_match 'a payload leg that created no tag at all stops the chain' \
    '' 'cortex-payload-v5.162.46-' 1 'nothing to take their web tree from'
  [ "$fails" = 0 ] && { echo "SELF-TEST OK: 3 cases - the read-back accepts the tag the plan named, stops the chain on any other, and stops it when the leg created nothing"; exit 0; }
  echo "SELF-TEST FAILED: $fails"; exit 1
fi

test -n "$VERSION" || { echo "FAIL: no --version, so there is no release to cut"; usage; exit 1; }
test -n "$REPO" || die "no repository: pass --repo or set GITHUB_REPOSITORY"
say "chain: product $PRODUCT version $VERSION, $([ "$PUBLISH" = true ] && echo 'publish (attaches to the release)' || echo 'proving run (publishes nothing)')"

if want_leg payload; then
  dispatch_leg payload -f product="$PRODUCT" -f version="$VERSION" -f tag="" || exit $?
  outcome_leg payload
fi
if want_leg site; then
  dispatch_leg site -f note="release chain for $PRODUCT $VERSION" || exit $?
  outcome_leg site
fi
if want_leg windows || want_leg linux || want_leg mac; then
  site_is_the_tree
  served_desk_is_the_version
  tv=$(tree_version)
  [ -n "$tv" ] || cannot "could not read cortex/desk-src/package.json from main, so the version these legs will build is unmeasured and the tag they attach to is a guess"
  [ "$tv" = "$VERSION" ] || die "the tree on main is at desk version $tv, not $VERSION. The windows leg takes its version from that file, not from this chain, so it would attach $VERSION's windows asset to cortex-desktop-v$tv. Nothing was dispatched"
  say "tree: cortex/desk-src/package.json reads $VERSION on main"
fi
# THE WINDOWS LEG TAKES ITS PAGE FROM THE PAYLOAD TOO. It used to rebuild the site from its own commit's artifact,
# and on 2027-01-02 the 5.162.47 release was refused because linux and mac recorded the payload's commit and windows
# recorded the press's - three containers describing two trees. The payload tag is resolved before this dispatch so
# the leg can be handed it. A proving run with no payload and no payload leg still dispatches, with no tag, and the
# leg says in its own log that it packed the commit's page instead.
if want_leg windows; then
  if [ -n "${PAYLOAD_TAG:-}" ] || want_leg payload; then resolve_payload; fi
  dispatch_leg windows -f payload="${PAYLOAD_TAG:-}" -f publish="$PUBLISH" -f expected_app_md5="$APP_MD5" || exit $?
  [ "$PUBLISH" = true ] && outcome_leg windows
  [ "$PUBLISH" = true ] || say "LEG windows: proving run, so it uploads nothing and there is no asset to read back"
fi
if want_leg linux || want_leg mac; then resolve_payload; fi   # windows resolved it above; this is the same call for the legs that consume the web
if want_leg linux; then
  dispatch_leg linux -f payload="$PAYLOAD_TAG" -f version="$VERSION" || exit $?
  outcome_leg linux
fi
if want_leg mac; then
  # NO allow_missing: the mac leg has no such input any more, and the publisher derives the gap from this leg's
  # own result rather than from anything a person typed. This call only reaches the publish leg on a success, so
  # it passes nothing: the chain cannot finish a release with a mac it never tried.
  dispatch_leg mac -f payload="$PAYLOAD_TAG" -f version="$VERSION" -f tag="" -f publish="$PUBLISH" -f mac_runner="" -f replace_published="false" || exit $?
  [ "$PUBLISH" = true ] && outcome_leg mac
fi
if want_leg publish; then
  [ "$PUBLISH" = true ] || die "the publish gate is the one thing that undrafts, and this is a proving run (--publish false). A proving run stops before the gate; pass --publish true when the legs are real"
  dispatch_leg publish -f version="$VERSION" -f tag="" -f verify_only="false" || exit $?
  outcome_leg publish
fi
say "chain: $PRODUCT $VERSION done through $THROUGH"
