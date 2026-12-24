#!/usr/bin/env bash
# Find the drafts nobody owns, classify them, and delete only the ones that are provably safe.
#
# A draft release is the one release state that means "not cleared": it is invisible to anyone who is
# not holding a token, so it is a version that exists and cannot be downloaded. Most of them are
# leftovers. Two kinds are worse than leftovers:
#
#   1. A draft whose product has since published a higher version. Nothing will ever publish it; the
#      tag is burned and the assets are stale. It is garbage, and it is safe to delete because the
#      successor is public and carries the product forward.
#
#   2. A draft that wedges the next deploy: its run was cancelled, so its asset set is incomplete
#      against what the workflow would have attached, and any later run of the same product fails at
#      the one-release guard because two objects carry the tag. Deleting it unblocks the product.
#
# Everything else is evidence and stays. In particular a draft whose product has no published
# successor is the only copy of that build: deleting it destroys the only thing that exists of a
# version, and "it looked like a leftover" is not a reason to do that.
#
# Anything the rules cannot classify is printed as KEPT with the reason, never dropped from the list.
#
#   tools/release/draft-janitor.sh [--repo OWNER/REPO] [--delete] [--json]
#
# Default is a dry run: it prints every draft with its classification and changes nothing.
# --delete acts only on the two classes above, one release at a time, and prints what it deleted.
#
# Env: GH_TOKEN (or gh's own auth). Without a readable token this exits 3 rather than guessing,
# because a listing that failed looks exactly like a repo with no drafts.
set -uo pipefail
# tools/ci/lint-tool-absence.py: these are read without an assertion, so assert them here.
command -v python3 >/dev/null 2>&1 || { echo "COULD-NOT-RUN: no python3 on this machine, so nothing was proved here"; exit 3; }

# --self-test drives the refusals in this file from a stub gh and two fixtures, so none of them needs a real
# repo to be reached. One row per distinct condition.
if [ "${1:-}" = "--self-test" ]; then
  SELF="$0"
  ST=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so nothing was driven"; exit 3; }
  trap 'rm -rf "$ST"' EXIT
  cases=0; bad=0
  badrow() { echo "SELF-TEST FAIL: $*"; }
  row() { # <name> <want rc> <must appear> <command...>
    local name="$1" want="$2" text="$3"; shift 3
    cases=$((cases+1))
    local out rc=0
    out=$("$@" 2>&1) || rc=$?
    if [ "$rc" -ne "$want" ]; then badrow "$name: exited $rc, wanted $want - $out"; bad=$((bad+1)); return 0; fi
    case "$out" in
      *"$text"*) echo "PASS self-test: $name (exit $rc, said: $text)" ;;
      *) badrow "$name: exited $rc but never said '$text' - $out"; bad=$((bad+1)) ;;
    esac
  }

  # A gh that answers from fixtures, and can be told to fail the two ways this file refuses: a page it could
  # not read, and a delete the token is not allowed to make.
  mkdir -p "$ST/bin"
  cat > "$ST/bin/gh" <<'GHSTUB'
#!/bin/sh
del=0
for a in "$@"; do
  case "$a" in
    *actions/runs/[0-9]*) printf '{"conclusion":%s}\n' "$(if [ -n "${GH_CONCL:-}" ]; then printf '"%s"' "$GH_CONCL"; else echo null; fi)"; exit 0 ;;
    *actions/runs*) cat "$GH_RUNS"; exit 0 ;;
    *actions/artifacts*)
      if [ -n "${GH_ARTIFACTS:-}" ]; then printf '%s\n' "$GH_ARTIFACTS"; else echo '{"artifacts":[]}'; fi
      exit 0 ;;
    *"releases?"*)
      case "${GH_MODE:-ok}" in
        readfail) echo "gh: HTTP 404 Not Found" >&2; exit 1 ;;
        notarray) printf '{"message":"Not Found"}\n'; exit 0 ;;
      esac
      cat "$GH_RELEASES"; exit 0 ;;
    -X) del=1 ;;
  esac
done
case " $* " in
  *" run list "*) if [ -z "${GH_RUNLIST:-}" ]; then echo '[]'
                   elif [ "${GH_RUNLIST#\[}" != "$GH_RUNLIST" ]; then printf '%s\n' "$GH_RUNLIST"
                   else cat "$GH_RUNLIST"; fi; exit 0 ;;
esac
[ "$del" = 1 ] && { echo "gh: HTTP 403: Resource not accessible by integration" >&2; exit 1; }
exit 0
GHSTUB
  chmod +x "$ST/bin/gh"
  # The jq case runs with PATH="$ST/bin" alone, so the interpreter the tool checks first must be here too,
  # or that case reports the missing python3 instead of the missing jq it exists to prove.
  p=$(command -v python3 2>/dev/null) && ln -s "$p" "$ST/bin/python3"

  # A STUB PATH IS BUILT FROM THE TOOL'S OWN CHECKS, NOT FROM A LIST KEPT BY HAND. The list here used to be
  # hand-kept, and it rotted the moment the tool gained a dependency: it began requiring python3, the stub PATH
  # did not carry it, and the case that exists to prove "gh is not on PATH" answered "no python3 on this
  # machine" instead - a failure that reads exactly like a tool bug and costs an hour. So the names come from
  # the file's own `command -v` lines plus the ordinary text tools it uses, and the one binary a case is about
  # is the one left out.
  stub_path() { # stub_path <dir> <binary to leave out>
    mkdir -p "$1"
    { grep -oE 'command -v [A-Za-z0-9_.-]+' "$SELF" | awk '{print $3}'
      echo "mktemp sed sort head tr cut cat rm date dirname basename printf env"
    } | sort -u | while read -r b; do
      [ -n "$b" ] || continue
      [ "$b" = "$2" ] && continue
      p=$(command -v "$b" 2>/dev/null) && ln -sf "$p" "$1/$b"
    done
  }
  stub_path "$ST/nogh" gh
  # The jq case needs the gh stub present and jq absent, so the stub goes in over whatever the list found.
  stub_path "$ST/nojq" jq
  ln -sf "$ST/bin/gh" "$ST/nojq/gh"

  # One draft that a published successor supersedes, and one draft that wedges its product.
  cat > "$ST/releases.json" <<'JSON'
[{"id":11,"tag_name":"lucid-desktop-v1.0.0","draft":true,"created_at":"2026-12-01T00:00:00Z","target_commitish":"aaa","assets":[{"name":"Lucid-Setup.exe"}]},
 {"id":12,"tag_name":"lucid-desktop-v1.1.0","draft":false,"created_at":"2026-12-02T00:00:00Z","published_at":"2026-12-02T00:00:00Z","target_commitish":"bbb","assets":[{"name":"Lucid-Setup.exe"}]},
 {"id":21,"tag_name":"forge-desktop-v1.0.0","draft":false,"created_at":"2026-12-01T00:00:00Z","published_at":"2026-12-01T00:00:00Z","target_commitish":"ccc","assets":[{"name":"Forge-Setup.exe"},{"name":"Forge.dmg"}]},
 {"id":22,"tag_name":"forge-desktop-v2.0.0","draft":true,"created_at":"2026-12-02T00:00:00Z","target_commitish":"sha22","assets":[{"name":"Forge-Setup.exe"}]},
 {"id":31,"tag_name":"lucid-android-v9.9.9","draft":true,"created_at":"2026-12-01T00:00:00Z","target_commitish":"sha31","assets":[{"name":"LUCID-9.9.9-release.apk"}]}]
JSON
  cat > "$ST/runs.json" <<'JSON'
{"workflow_runs":[{"id":900,"head_sha":"sha22","conclusion":"cancelled","created_at":"2026-12-02T01:00:00Z","name":"forge-desktop build"},
                  {"id":901,"head_sha":"ddd","conclusion":"failure","created_at":"2026-12-02T02:00:00Z","name":"forge-desktop build"}]}
JSON
  export GH_RELEASES="$ST/releases.json" GH_RUNS="$ST/runs.json"
  BASHBIN=$(command -v bash)

  row "gh is not on PATH" 3 "gh is not on PATH" \
    env PATH="$ST/nogh" "$BASHBIN" "$SELF" --repo fixture/repo
  row "jq is not on PATH" 3 "jq is not on PATH" \
    env PATH="$ST/nojq" "$BASHBIN" "$SELF" --repo fixture/repo
  row "no temp dir" 3 "no temp dir" \
    env TMPDIR="$ST/not-a-dir" bash "$SELF" --repo fixture/repo
  row "a page of releases that could not be read" 3 "reading page 1 of the releases in fixture/repo failed" \
    env PATH="$ST/bin:$PATH" GH_MODE=readfail bash "$SELF" --repo fixture/repo
  row "a page that is not a JSON array" 3 "is not a JSON array" \
    env PATH="$ST/bin:$PATH" GH_MODE=notarray bash "$SELF" --repo fixture/repo
  row "a dry run deletes nothing" 0 "DELETE  lucid-desktop-v1.0.0" \
    env PATH="$ST/bin:$PATH" bash "$SELF" --repo fixture/repo
  row "a superseded draft whose delete is refused" 0 "FAILED to delete lucid-desktop-v1.0.0 (11)" \
    env PATH="$ST/bin:$PATH" bash "$SELF" --repo fixture/repo --delete
  row "a wedged draft whose delete is refused" 0 "FAILED to delete forge-desktop-v2.0.0 (22)" \
    env PATH="$ST/bin:$PATH" bash "$SELF" --repo fixture/repo --delete
  # The chain rule: an old draft with no run in progress and no sign-in evidence for its tag. Nothing is green,
  # nothing is running, and without this it reads as "not published yet".
  row "an old draft with nothing running is a stopped chain, and it names the missing link" 0 "the sign-in gate" \
    env PATH="$ST/bin:$PATH" bash "$SELF" --repo fixture/repo
  # The link nobody could see before: a green sign-in gate and nothing that will publish. The stub now answers the
  # evidence list and a run's conclusion, so this branch is proved from a fixture rather than by the first real
  # occurrence.
  row "a green sign-in gate and no publisher is a stopped chain naming the control gate" 0 "the control gate" \
    env PATH="$ST/bin:$PATH" GH_ARTIFACTS='{"artifacts":[{"workflow_run":{"id":900}}]}' GH_CONCL=success bash "$SELF" --repo fixture/repo
  row "a sign-in gate that ended without success is a stopped chain naming the gate" 0 "concluded without success" \
    env PATH="$ST/bin:$PATH" GH_ARTIFACTS='{"artifacts":[{"workflow_run":{"id":900}}]}' GH_CONCL=failure bash "$SELF" --repo fixture/repo
  row "a draft whose chain is still moving is not called stopped" 0 "are in flight" \
    env PATH="$ST/bin:$PATH" GH_RUNLIST='[{"status":"in_progress","displayTitle":"lucid-android-v9.9.9 cut","createdAt":"2026-12-22T03:00:00Z"}]' bash "$SELF" --repo fixture/repo

  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad of $cases case(s) did not behave"; exit 1; fi
  echo "self-test: $cases/$cases - every refusal in this janitor fires from a fixture, and the dry run still deletes nothing"
  exit 0
fi

REPO="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"
DO_DELETE=no
JSON=no
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO="$2"; shift 2 ;;
    --delete) DO_DELETE=yes; shift ;;
    --json) JSON=yes; shift ;;
    -h|--help) sed -n '2,26p' "$0"; exit 0 ;;
    *) echo "draft-janitor: unknown argument $1" >&2; exit 2 ;;
  esac
done

command -v gh >/dev/null 2>&1 || { echo "COULD-NOT-RUN: gh is not on PATH, so the drafts were not read" >&2; exit 3; }
command -v jq >/dev/null 2>&1 || { echo "COULD-NOT-RUN: jq is not on PATH, so the drafts were not read" >&2; exit 3; }

tmp=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir" >&2; exit 3; }
trap 'rm -rf "$tmp"' EXIT

# Every release, drafts included. The API returns drafts only to a caller holding a token, so a
# listing without one is not "no drafts" - it is a failed read, and it stops here.
pages=0
for page in 1 2 3 4 5; do
  if ! gh api "repos/$REPO/releases?per_page=100&page=$page" > "$tmp/page$page.json" 2>"$tmp/err"; then
    echo "COULD-NOT-RUN: reading page $page of the releases in $REPO failed: $(head -c 200 "$tmp/err")" >&2
    exit 3
  fi
  if ! bash "$(dirname "$0")/jqbody.sh" --file "$tmp/page$page.json" 'type == "array"' >/dev/null 2>&1; then
    echo "COULD-NOT-RUN: page $page of the releases in $REPO is not a JSON array" >&2
    exit 3
  fi
  n=$(jq 'length' "$tmp/page$page.json")
  pages=$((pages + 1))
  [ "$n" -lt 100 ] && break
done
# Five full pages is a cap, not a complete listing. Saying nothing here would let this report read as
# "these are all the drafts" when it is really "these are the drafts in the first 500 releases", and a
# repo with more than that has drafts this sweep never looked at.
cap=no
if [ "$pages" -ge 5 ] && [ "$(jq 'length' "$tmp/page5.json")" -ge 100 ]; then cap=yes; fi
cat "$tmp"/page*.json | jq -s 'add' > "$tmp/all.json" || { echo "COULD-NOT-RUN: the release pages could not be combined" >&2; exit 3; }
if [ "$cap" = yes ]; then
  echo "draft-janitor: WARNING - the listing reached the 5-page cap with a full page, so releases older than the 500th were not read and their drafts are not in this list" >&2
fi

# The runs, so a draft can be tied to the run that made it. A failure here is not fatal: it only
# costs the second class its run id, and those drafts then come out KEPT with a reason.
gh api "repos/$REPO/actions/runs?per_page=100" > "$tmp/runs.json" 2>/dev/null || echo '{"workflow_runs":[]}' > "$tmp/runs.json"
bash "$(dirname "$0")/jqbody.sh" --file "$tmp/runs.json" 'type == "object"' >/dev/null 2>&1 || echo '{"workflow_runs":[]}' > "$tmp/runs.json"

# A tag's version is the first -v<digits.dots> in it, not the one at the end: lucid-android-v1.9.95-panel
# and -v1.9.94-diag carry versions and used to be reported as carrying none, which reads like a finding
# and is really the parser stopping at the suffix.
ver() { printf '%s' "$1" | sed -n 's/.*-v\([0-9][0-9.]*\).*/\1/p' | head -1; }
prefix() { printf '%s' "$1" | sed 's/-v[0-9][0-9.]*.*//'; }
vcmp() { # prints -1, 0 or 1 comparing dotted versions
  python3 - "$1" "$2" <<'PY'
import sys
def parts(v):
    out=[]
    for x in v.split('.'):
        try: out.append(int(x))
        except ValueError: out.append(0)
    return out
a,b=parts(sys.argv[1]),parts(sys.argv[2])
n=max(len(a),len(b)); a+= [0]*(n-len(a)); b+= [0]*(n-len(b))
print(-1 if a<b else (1 if a>b else 0))
PY
}

# What a set of assets can actually be installed on. A count is not this: a draft with a windows
# installer and a linux package, superseded by a release with a windows installer and a mac image,
# has the same count and has lost the linux package for ever. Only the platform sets decide.
platforms() {
  printf '%s\n' "$1" | tr ',' '\n' | sed 's/^ *//' | while read -r f; do
    case "$f" in
      *.exe|*.zip|*.msi) echo windows ;;
      *.deb|*.AppImage|*.rpm|*.tar.gz) echo linux ;;
      *.dmg|*.pkg) echo mac ;;
      *.apk|*.aab) echo android ;;
      *) : ;;
    esac
  done | sort -u | tr '\n' ' ' | sed 's/ $//'
}

echo "draft-janitor: $REPO, $(jq '[.[] | select(.draft)] | length' "$tmp/all.json") draft(s) of $(jq 'length' "$tmp/all.json") releases"
[ "$DO_DELETE" = yes ] && echo "draft-janitor: --delete is on" || echo "draft-janitor: dry run, nothing will be deleted"

deletable=0; kept=0
jq -r '.[] | select(.draft) | [.id, .tag_name, .created_at, (.assets | length), (.target_commitish // ""), ([.assets[].name] | join(","))] | @tsv' "$tmp/all.json" |
while IFS=$'\t' read -r id tag created nassets target assets; do
  pfx=$(prefix "$tag")
  myver=$(ver "$tag")
  [ -z "$pfx" ] && pfx="$tag"
  if [ -z "$myver" ]; then
    printf 'KEPT    %-34s id=%s  assets=%s  reason: the tag carries no version, so no successor can be established\n' "$tag" "$id" "$nassets"
    continue
  fi

  # A published release of the same product, with a higher version: this draft is superseded.
  sup=$(jq -r --arg pfx "$pfx" --arg v "$myver" '
    [ .[] | select(.draft == false) | select((.tag_name | sub("-v[0-9.]+$"; "")) == $pfx)
      | {tag: .tag_name, version: (.tag_name | capture("-v(?<v>[0-9.]+)$").v), published: .published_at} ]
    | map(select((.version | split(".") | map(tonumber)) > ($v | split(".") | map(tonumber))))
    | sort_by(.version | split(".") | map(tonumber)) | last | .tag // ""' "$tmp/all.json" 2>/dev/null)
  if [ -n "$sup" ] && [ "$sup" != "null" ]; then
    # Expected asset shapes, from the successor's own published assets: the version is normalised out.
    expected=$(jq -r --arg t "$sup" '.[] | select(.tag_name == $t) | [.assets[].name] | length' "$tmp/all.json")
    sup_assets=$(jq -r --arg t "$sup" '.[] | select(.tag_name == $t) | [.assets[].name] | join(",")' "$tmp/all.json")
    mine_plat=$(platforms "$assets")
    sup_plat=$(platforms "$sup_assets")
    lost=""
    for pl in $mine_plat; do
      case " $sup_plat " in *" $pl "*) ;; *) lost="$lost $pl" ;; esac
    done
    if [ -n "$lost" ]; then
      printf 'KEPT    %-34s id=%s  assets=%s  reason: superseded by %s, but this draft carries a platform the successor does not (%s), so deleting it would lose it for ever\n' \
        "$tag" "$id" "$nassets" "$sup" "$(echo "$lost" | sed 's/^ *//')"
      continue
    fi
    printf 'DELETE  %-34s id=%s  assets=%s  superseded by %s (%s asset(s); platforms here: %s, there: %s)\n' \
      "$tag" "$id" "$nassets" "$sup" "$expected" "${mine_plat:-none}" "${sup_plat:-none}"
    if [ "$DO_DELETE" = yes ]; then
      if gh api -X DELETE "repos/$REPO/releases/$id" 2>"$tmp/delerr"; then
        echo "        deleted $tag ($id)"
      else
        echo "        FAILED to delete $tag ($id): $(head -c 200 "$tmp/delerr")"
      fi
    fi
    continue
  fi

  # No published successor. Is it a wedge instead: a cancelled run, an incomplete asset set?
  runid=""
  if [ -n "$target" ]; then
    runid=$(jq -r --arg sha "$target" '[.workflow_runs[] | select(.head_sha == $sha)] | sort_by(.created_at) | last | .id // ""' "$tmp/runs.json" 2>/dev/null)
  fi
  concl=""
  [ -n "$runid" ] && concl=$(jq -r --arg id "$runid" '.workflow_runs[] | select((.id|tostring) == $id) | .conclusion // ""' "$tmp/runs.json" 2>/dev/null)
  # The second class: a wedge. Its run was cancelled, so its assets are incomplete against what the
  # product's own published release carries, and a later run of the same product has failed since -
  # which is what the one-release guard does when two objects carry one tag. All three have to hold;
  # any two of them is a story, not a proof.
  base=$(jq -r --arg pfx "$pfx" '[ .[] | select(.draft == false) | select((.tag_name | sub("-v[0-9.]+$"; "")) == $pfx) ] | sort_by(.published_at) | last | .tag_name // ""' "$tmp/all.json" 2>/dev/null)
  expected=""
  [ -n "$base" ] && expected=$(jq -r --arg t "$base" '.[] | select(.tag_name == $t) | [.assets[].name] | length' "$tmp/all.json" 2>/dev/null)
  later_fail=""
  if [ -n "$base" ]; then
    later_fail=$(jq -r --arg created "$created" --arg slug "$pfx" '
      [ .workflow_runs[] | select(.created_at > $created) | select(.conclusion == "failure" or .conclusion == "cancelled")
        | select((.name // "") | test($slug; "i")) ] | sort_by(.created_at) | last
      | if . == null then "" else "\(.id) \(.conclusion) \(.name)" end' "$tmp/runs.json" 2>/dev/null)
  fi
  # A RUN THAT NEVER STARTED A STEP IS NOT A LATER FAILURE. Measured 2026-12-22: aethongroup/overdrive refuses
  # every job before it starts (the account's payments failed), and the run list shows those as plain failures.
  # Counting one as "a later run failed" would let this janitor delete a draft that is the only copy of a build,
  # on the strength of a run that measured nothing. The tell is in the API, not the conclusion: zero steps.
  if [ -n "$later_fail" ]; then
    lf_id=${later_fail%% *}
    lf_steps=$(gh api "repos/$REPO/actions/runs/$lf_id/jobs" --jq '[.jobs[] | (.steps | length)] | add // 0' 2>/dev/null || echo unknown)
    if [ "$lf_steps" = "0" ]; then
      printf 'KEPT    %-34s id=%s  reason: the later run %s ran zero steps, so it is not a later failure - nothing was measured by it\n' "$tag" "$id" "$lf_id"
      continue
    fi
  fi
  if [ -n "$expected" ] && [ -n "$runid" ] && { [ "$concl" = "cancelled" ] || [ "$concl" = "failure" ]; } \
     && [ "$nassets" -lt "$expected" ] && [ -n "$later_fail" ]; then
    printf 'DELETE  %-34s id=%s  WEDGED: run %s %s, %s of %s expected asset(s), and a later run failed (%s)\n' \
      "$tag" "$id" "$runid" "$concl" "$nassets" "$expected" "$later_fail"
    if [ "$DO_DELETE" = yes ]; then
      if gh api -X DELETE "repos/$REPO/releases/$id" 2>"$tmp/delerr"; then
        echo "        deleted $tag ($id)"
      else
        echo "        FAILED to delete $tag ($id): $(head -c 200 "$tmp/delerr")"
      fi
    fi
    continue
  fi

  # A DRAFT WHOSE CHAIN STOPPED IN THE MIDDLE. LUCID's publish is three dispatches now - build, sign-in gate,
  # control gate - and each link starts the next. A chain has three places to stop without anything going red:
  # the build never dispatched the gate, the gate died before handing over, or the control gate was dispatched
  # and failed. In all three the release stays a draft, nothing is green, and a draft sitting quietly reads as
  # "not published yet" for as long as nobody looks. So a draft older than a chain could plausibly take, with no
  # run in progress for its tag, is reported as a stopped chain, and the report names the link that is missing.
  #
  # This classifies and never deletes: a stopped chain is evidence of a break, and the only thing to do with
  # evidence is read it.
  # Age in minutes from the release's own created_at; a created_at that cannot be read is not an age of zero.
  age_min=$(python3 - "$created" <<'PYAGE' 2>/dev/null || echo unreadable
import sys, datetime
try:
    t = datetime.datetime.strptime(sys.argv[1], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=datetime.timezone.utc)
except Exception:
    sys.exit(1)
print(int((datetime.datetime.now(datetime.timezone.utc) - t).total_seconds() // 60))
PYAGE
)
  case "$age_min" in ''|*[!0-9]*) age_min=-1 ;; esac
  # WHICH FAMILIES PUBLISH THROUGH A CHAIN. Only these can stop "in the middle", because only these have links to
  # stop between: a desktop platform build publishes through its own publish-wait.sh and a draft of it that is a
  # day old is an old draft, not a broken chain. Named here rather than inferred from the tag, so a family is
  # added deliberately and the rule cannot quietly spread to products whose publish path it does not describe.
  ischain() { for f in ${CHAIN_FAMILIES:-lucid-android-v}; do case "$1" in "$f"*) return 0 ;; esac; done; return 1; }
  if ischain "$tag" && [ "$age_min" -ge "${CHAIN_GRACE:-90}" ]; then
    LIVE=$(gh run list --repo "$REPO" --limit 40 --json status,displayTitle 2>/dev/null \
             | jq --arg t "$tag" '[.[] | select((.status=="in_progress" or .status=="queued") and ((.displayTitle // "") | test($t)))] | length' 2>/dev/null || echo unreadable)
    case "$LIVE" in
      unreadable|'')
        printf 'KEPT    %-34s id=%s  assets=%s  reason: the run list could not be read, so whether its chain is still moving was not measured\n' "$tag" "$id" "$nassets" ;;
      0)
        EVID=$(gh api "/repos/$REPO/actions/artifacts?name=$tag-signin-evidence&per_page=100" 2>/dev/null || true)
        RUNS=$(printf '%s' "$EVID" | jq -r '.artifacts[]?.workflow_run.id // empty' 2>/dev/null | grep -E '^[0-9]+$' | sort -u || true)
        if [ -z "$RUNS" ]; then
          printf 'STOPPED-CHAIN %-28s id=%s  the sign-in gate: %s has been a draft for %s min and no run is in progress for it, and no sign-in gate ever ran for this tag, so the build never dispatched one or it never started\n' "$tag" "$id" "$tag" "$age_min"
        else
          GREEN=no; UNREAD=no
          for r in $RUNS; do
            c=$(gh api "/repos/$REPO/actions/runs/$r" 2>/dev/null | jq -r '.conclusion // ""' 2>/dev/null) || { UNREAD=yes; continue; }
            [ "$c" = success ] && GREEN=yes
          done
          if [ "$GREEN" = yes ]; then
            printf 'STOPPED-CHAIN %-28s id=%s  the control gate: the sign-in gate is green for this tag, %s has been a draft for %s min, and no run is in progress for it, so nothing is going to publish it\n' "$tag" "$id" "$tag" "$age_min"
          elif [ "$UNREAD" = yes ]; then
            printf 'KEPT    %-34s id=%s  assets=%s  reason: a sign-in gate run for this tag could not be read and none of the readable ones is green, so whether the chain stopped at the gate was not measured\n' "$tag" "$id" "$nassets"
          else
            printf 'STOPPED-CHAIN %-28s id=%s  the sign-in gate: every sign-in gate run for this tag concluded without success (%s) and %s has been a draft for %s min\n' "$tag" "$id" "$(printf '%s' "$RUNS" | tr '\n' ' ')" "$tag" "$age_min"
          fi
        fi ;;
      *)
        printf 'KEPT    %-34s id=%s  assets=%s  reason: %s run(s) for this tag are in flight, so its chain has not stopped yet\n' "$tag" "$id" "$nassets" "$LIVE" ;;
    esac
    continue
  fi

  # Everything else is evidence. Say what is missing from the case, so the next person can tell a
  # rule that did not fire from a rule that fired and was overruled.
  why="no published release of $pfx is higher than $myver"
  [ -z "$runid" ] && why="$why; no run found for its commit, so whether it was cancelled is unknown"
  # A run whose conclusion could not be read is not a run that concluded "unknown": the listing said
  # nothing, and saying so is the difference between an absence and a state.
  [ -n "$runid" ] && [ "$concl" != "cancelled" ] && [ "$concl" != "failure" ] && { if [ -n "$concl" ]; then why="$why; its run $runid concluded $concl, not cancelled"; else why="$why; its run $runid carried no conclusion in the listing, so whether it was cancelled is unknown"; fi; }
  [ -n "$expected" ] && [ "$nassets" -ge "$expected" ] && why="$why; its assets are complete ($nassets of $expected), so it is a build, not a fragment"
  [ -z "$expected" ] && why="$why; $pfx has no published release to measure an expected asset set against"
  [ -z "$later_fail" ] && why="$why; no later run of this product has failed, so nothing is wedged on it"
  printf 'KEPT    %-34s id=%s  assets=%s  reason: %s\n' "$tag" "$id" "$nassets" "$why"
done
