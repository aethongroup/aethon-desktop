#!/usr/bin/env bash
# did-it-land.sh - one command that answers "did everything I sent land", for the day a push route changes hands.
#
# WHY THIS EXISTS. On 2026-12-30 the agent lane's sandbox was rebuilt mid-night and took its push credential with
# it. A lane handed it a patch at 06:36 that never arrived, and nobody could say so until someone read the whole
# transcript by hand and tested every commit against main - the check that should have answered it in one command.
# A route that changes hands is exactly when patches go missing, and a transcript is not evidence: the tree is.
#
# THREE QUESTIONS, THREE MODES. Each prints one line per subject and exits 1 if anything did not land:
#
#   --commits FILE   a file of commit shas, one per line. For each: LANDED when it is an ancestor of the branch,
#                    NOT-LANDED when it is not, UNKNOWN when the object is not in this clone at all (a sha that was
#                    never pushed and never fetched - which is itself the answer when the sender still holds it).
#   --patch FILE     the patch's sha256 and whether it applies clean to the branch tip. A patch is not a commit:
#                    the ancestry test cannot answer for bytes nobody applied, so this answers the only question
#                    that can be answered - do these bytes still fit this tree.
#   --stamp URL      the live build stamp, for a repository this machine cannot read. It corroborates a publish
#                    and never proves a commit: a private repo turns the presence check into an inference, and
#                    this mode says so in its own line rather than letting the stamp stand in for a tree.
#
# usage: tools/ci/did-it-land.sh --repo DIR [--branch main] [--allow-dirty] (--commits FILE | --patch FILE | --stamp URL)
#        tools/ci/did-it-land.sh --self-test
# exit: 0 everything landed, 1 something did not, 3 could not measure
set -uo pipefail
REPO=''; BRANCH=main; COMMITS=''; PATCH=''; STAMP=''; SELF=0; DIRTY_OK=0
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) REPO=${2:-}; shift 2 ;;
    --branch) BRANCH=${2:-}; shift 2 ;;
    --commits) COMMITS=${2:-}; shift 2 ;;
    --patch) PATCH=${2:-}; shift 2 ;;
    --stamp) STAMP=${2:-}; shift 2 ;;
    --allow-dirty) DIRTY_OK=1; shift ;;
    --self-test) SELF=1; shift ;;
    -h|--help) sed -n '2,26p' "$0"; exit 0 ;;
    *) echo "COULD-NOT-RUN: $1 is not an argument this reads" >&2; exit 3 ;;
  esac
done

landed() { # landed <repo> <branch> <sha> -> LANDED|NOT-LANDED|UNKNOWN
  local repo=$1 branch=$2 sha=$3
  git -C "$repo" cat-file -e "${sha}^{commit}" 2>/dev/null || { echo UNKNOWN; return; }
  if git -C "$repo" merge-base --is-ancestor "$sha" "$branch" 2>/dev/null; then echo LANDED; else echo NOT-LANDED; fi
}

mode_commits() {
  local bad=0 line verdict
  while IFS= read -r line; do
    line=$(printf '%s' "$line" | tr -d '[:space:]')
    [ -n "$line" ] || continue
    case "$line" in \#*) continue ;; esac
    verdict=$(landed "$REPO" "$BRANCH" "$line")
    printf '%-14s %s\n' "$verdict" "$line"
    [ "$verdict" = LANDED ] || bad=$((bad + 1))
  done < "$COMMITS"
  return $([ "$bad" -eq 0 ] && echo 0 || echo 1)
}

carried() { # carried <patch> -> 0 when every line the patch adds is present on the branch
  python3 - "$REPO" "$BRANCH" "$1" <<'PYADDED'
import subprocess, sys
repo, branch, patch = sys.argv[1], sys.argv[2], sys.argv[3]
current, added, files = None, {}, []
for line in open(patch, encoding='utf-8', errors='replace'):
    if line.startswith('+++ '):
        current = line[4:].strip()
        if current.startswith('b/'):
            current = current[2:]
        if current and current != '/dev/null':
            files.append(current)
            added.setdefault(current, [])
        continue
    if line.startswith('+') and not line.startswith('+++') and current:
        added[current].append(line[1:].rstrip('\n'))
if not files:
    sys.exit(1)
for f in files:
    body = subprocess.run(['git', '-C', repo, 'show', '%s:%s' % (branch, f)],
                          capture_output=True, text=True).stdout
    have = set(body.split('\n'))
    for want in added.get(f, []):
        if want.strip() == '':
            continue
        if want not in have:
            sys.exit(1)
sys.exit(0)
PYADDED
}

carried_commit() { # carried_commit <patch> -> "<sha> <subject>" of the commit that introduced its longest added line
  python3 - "$REPO" "$BRANCH" "$1" <<'PYSIG'
import subprocess, sys
repo, branch, patch = sys.argv[1], sys.argv[2], sys.argv[3]
current, best = None, None
for line in open(patch, encoding='utf-8', errors='replace'):
    if line.startswith('+++ '):
        current = line[4:].strip()
        if current.startswith('b/'):
            current = current[2:]
        continue
    if line.startswith('+') and not line.startswith('+++') and current and line[1:].strip():
        body = line[1:].rstrip('\n')
        if best is None or len(body) > len(best[1]):
            best = (current, body)
if not best:
    sys.exit(1)
out = subprocess.run(['git', '-C', repo, 'log', '--reverse', '--format=%h %s', '-S', best[1], branch, '--', best[0]],
                     capture_output=True, text=True).stdout.strip().split('\n')
print(out[0] if out and out[0] else '')
sys.exit(0)
PYSIG
}

mode_patch() {
  [ -f "$PATCH" ] || { echo "COULD-NOT-RUN: no patch at $PATCH" >&2; return 3; }
  local sha256 tip files commit
  sha256=$(sha256sum "$PATCH" | cut -d' ' -f1)
  tip=$(git -C "$REPO" rev-parse --short "$BRANCH" 2>/dev/null) || { echo "COULD-NOT-RUN: $BRANCH does not resolve in $REPO" >&2; return 3; }
  # THE ANSWER MUST NOT DEPEND ON WHERE YOU ARE STANDING. `git apply --check` reads the working tree, so from a
  # checkout that already has the patch applied - or has anything else uncommitted - it answers about that tree
  # while the line above it names the branch. Measured 2026-12-30: from a worktree with the patch applied, this
  # tool reported DOES-NOT-APPLY against a branch that did not carry the change yet, which is a wrong answer with
  # the shape of a right one. It refuses now, and --allow-dirty prints the caveat with the answer.
  local dirty head_tip
  dirty=$(git -C "$REPO" status --porcelain 2>/dev/null | head -1)
  head_tip=$(git -C "$REPO" rev-parse HEAD 2>/dev/null || true)
  if [ -n "$dirty" ] && [ "$DIRTY_OK" = 0 ]; then
    echo "COULD-NOT-RUN: the working tree at $REPO has uncommitted changes, so 'git apply --check' would answer about this tree and not about $BRANCH. Run it in a clean checkout of $BRANCH, or pass --allow-dirty to accept that the answer is about the tree as it stands." >&2
    return 3
  fi
  if [ -n "$head_tip" ] && [ "$head_tip" != "$(git -C "$REPO" rev-parse "$BRANCH" 2>/dev/null)" ] && [ "$DIRTY_OK" = 0 ]; then
    echo "COULD-NOT-RUN: HEAD at $REPO is $(git -C "$REPO" rev-parse --short HEAD), not $BRANCH at $tip - the answer would be about the commit you are standing on, not the branch you named. Check out $BRANCH, or pass --allow-dirty." >&2
    return 3
  fi
  if [ "$DIRTY_OK" = 1 ] && { [ -n "$dirty" ] || [ "$head_tip" != "$(git -C "$REPO" rev-parse "$BRANCH" 2>/dev/null)" ]; }; then
    echo "CAVEAT         --allow-dirty: this answer is about the tree as it stands at $(git -C "$REPO" rev-parse --short HEAD)${dirty:+ (uncommitted changes present)}, not about $BRANCH alone"
  fi
  echo "patch  sha256 $sha256"
  echo "base   $BRANCH at $tip"
  if git -C "$REPO" apply --check "$PATCH" 2>/tmp/did-it-land.err; then
    echo "APPLIES-CLEAN $PATCH"
    return 0
  fi
  # A PATCH THAT WILL NOT APPLY HAS TWO MEANINGS, AND ONLY ONE OF THEM IS A PROBLEM. When the branch already
  # carries these changes the patch cannot apply - it would apply them twice - and reporting that as
  # DOES-NOT-APPLY makes a reader work out from a second command which case they are in. Both facts are known at
  # the moment the line is printed, so both are printed: a patch reverses cleanly exactly when its changes are
  # already in the tree, and the commit that last touched its files is the one to look at.
  # ARE THE CHANGES ALREADY THERE? A patch reverses cleanly only while the tree still matches it exactly, and a
  # tree that has moved since - the normal case once anything else lands on the same files - reverses nothing
  # even though every line the patch added is present. So the question is asked about the added lines themselves:
  # if the branch carries all of them, the change is in and the patch cannot apply again.
  if carried "$PATCH"; then
    files=$(git -C "$REPO" apply --numstat "$PATCH" 2>/dev/null | awk '{print $3}' | tr '\n' ' ')
    # NAME THE COMMIT THAT PUT IT THERE, not merely one that touched the file afterwards: the longest line the
    # patch adds is specific enough for -S to find its introduction, and a reader who is told "the last commit
    # touching these files" learns nothing about which commit landed the change.
    commit=$(carried_commit "$PATCH")
    [ -n "$commit" ] || commit="last commit touching ${files% }: $(git -C "$REPO" log -1 --format='%h %s' "$BRANCH" -- $files 2>/dev/null || echo 'no commit found - the files may have been renamed')"
    echo "ALREADY-LANDED $PATCH"
    echo "  every line this patch adds is already on $BRANCH, so it would apply them twice; landed by: $commit"
    return 0
  fi
  echo "DOES-NOT-APPLY $PATCH"
  echo "  the branch does not carry these changes and they do not fit it either - re-cut against $tip"
  sed 's/^/  /' /tmp/did-it-land.err | head -10
  return 1
}

mode_stamp() {
  local doc got
  doc=$(curl -fsSL -m 20 "$STAMP" 2>/dev/null) || { echo "COULD-NOT-RUN: $STAMP answered nothing" >&2; return 3; }
  got=$(printf '%s' "$doc" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(d.get("stamp") or d.get("build") or "")' 2>/dev/null || true)
  [ -n "$got" ] || { echo "COULD-NOT-RUN: $STAMP answered no stamp" >&2; return 3; }
  echo "STAMP          $got"
  echo "CORROBORATES   a publish happened; this is not a tree check, and a commit in a repository this machine cannot read stays unproved"
  return 0
}

self_test() {
  local d bad=0
  d=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir"; exit 3; }
  trap 'rm -rf "$d"' RETURN
  git init -q -b main "$d/r" || { echo "COULD-NOT-RUN: no git here"; exit 3; }
  git -C "$d/r" config user.email t@t; git -C "$d/r" config user.name t
  echo one > "$d/r/a.txt"; git -C "$d/r" add a.txt; git -C "$d/r" commit -qm first
  git -C "$d/r" checkout -q -b side
  echo two > "$d/r/b.txt"; git -C "$d/r" add b.txt; git -C "$d/r" commit -qm "a commit that never landed"
  local on_side; on_side=$(git -C "$d/r" rev-parse HEAD)
  git -C "$d/r" checkout -q main
  echo three > "$d/r/c.txt"; git -C "$d/r" add c.txt; git -C "$d/r" commit -qm "a commit that landed"
  local on_main; on_main=$(git -C "$d/r" rev-parse HEAD)
  printf '%s\n%s\n' "$on_main" "$on_side" > "$d/commits.txt"
  printf '%s\n' "$on_main" > "$d/good.txt"

  local out rc
  out=$("$0" --repo "$d/r" --commits "$d/good.txt"); rc=$?
  [ "$rc" -eq 0 ] && grep -q '^LANDED' <<<"$out" || { echo "FAIL: a commit on main was not reported LANDED ($rc)"; bad=$((bad+1)); }
  out=$("$0" --repo "$d/r" --commits "$d/commits.txt"); rc=$?
  [ "$rc" -eq 1 ] && grep -q '^NOT-LANDED' <<<"$out" || { echo "FAIL: a commit on a side branch was not reported NOT-LANDED ($rc)"; bad=$((bad+1)); }
  out=$("$0" --repo "$d/r" --commits <(printf 'deadbeefdeadbeefdeadbeefdeadbeefdeadbeef\n')); rc=$?
  [ "$rc" -eq 1 ] && grep -q '^UNKNOWN' <<<"$out" || { echo "FAIL: a sha this clone does not hold was not reported UNKNOWN ($rc)"; bad=$((bad+1)); }

  # A patch that fits this tree, and one that does not: the two directions a patch check has to get right.
  # a patch that changes a.txt from "one" to "four", cut against this tree and then undone
  ( cd "$d/r" && echo four > a.txt && git add a.txt && git diff --cached > "$d/fits.patch" && git reset -q && git checkout -q -- a.txt )
  out=$("$0" --repo "$d/r" --patch "$d/fits.patch"); rc=$?
  [ "$rc" -eq 0 ] && grep -q 'APPLIES-CLEAN' <<<"$out" && grep -qE 'sha256 [0-9a-f]{64}' <<<"$out" \
    || { echo "FAIL: a patch that fits was not reported clean with its sha256 ($rc)"; bad=$((bad+1)); }

  # the same patch against a branch whose a.txt has moved on and committed: it fits nothing and is carried nowhere
  ( cd "$d/r" && echo "something else entirely" > a.txt && git add a.txt && git commit -qm "move a.txt on" )
  out=$("$0" --repo "$d/r" --patch "$d/fits.patch"); rc=$?
  [ "$rc" -eq 1 ] && grep -q 'DOES-NOT-APPLY' <<<"$out" || { echo "FAIL: a patch against another tree was not refused ($rc): $out"; bad=$((bad+1)); }

  # A DIRTY TREE IS A REFUSAL, NOT AN ANSWER: the check would report on the tree you are standing in while naming
  # the branch, which is how this tool first gave a wrong answer with the shape of a right one.
  echo scratch >> "$d/r/a.txt"
  out=$("$0" --repo "$d/r" --patch "$d/fits.patch" 2>&1); rc=$?
  [ "$rc" -eq 3 ] && grep -q 'COULD-NOT-RUN' <<<"$out" && grep -q 'uncommitted changes' <<<"$out" \
    || { echo "FAIL: a dirty tree was answered instead of refused ($rc): $out"; bad=$((bad+1)); }
  out=$("$0" --repo "$d/r" --patch "$d/fits.patch" --allow-dirty 2>&1); rc=$?
  grep -q '^CAVEAT' <<<"$out" && [ "$rc" -ne 3 ] \
    || { echo "FAIL: --allow-dirty did not answer with its caveat ($rc): $out"; bad=$((bad+1)); }
  git -C "$d/r" checkout -q -- a.txt

  # THE CASE THAT USED TO READ LIKE A FAILURE: the patch really was landed, so it cannot apply again. The tool
  # must say so and name the commit, not leave a reader to run a second command to find out.
  # back to the tree the patch was cut from, so "already landed" is measured on a patch that really did land
  git -C "$d/r" reset -q --hard HEAD~1
  ( cd "$d/r" && git apply "$d/fits.patch" && git add -A && git commit -qm "land the patch" )
  local landed_sha; landed_sha=$(git -C "$d/r" rev-parse --short HEAD)
  out=$("$0" --repo "$d/r" --patch "$d/fits.patch"); rc=$?
  [ "$rc" -eq 0 ] && grep -q '^ALREADY-LANDED' <<<"$out" && grep -q "$landed_sha" <<<"$out" \
    || { echo "FAIL: a patch already on the branch was not reported ALREADY-LANDED with its commit ($rc): $out"; bad=$((bad+1)); }

  if [ "$bad" -eq 0 ]; then
    echo "self-test: a commit on main lands, a commit on a side branch does not, a sha this clone never saw is unknown, a patch that fits is clean with its sha256, a patch against another tree is refused, a dirty tree is refused rather than answered (and --allow-dirty answers with its caveat), and a patch already on the branch says ALREADY-LANDED and names the commit"
    return 0
  fi
  echo "self-test: $bad case(s) did not behave"
  return 1
}

[ "$SELF" = 1 ] && { self_test; exit $?; }
[ -n "$REPO" ] || { echo "COULD-NOT-RUN: no --repo, so there is no tree to test against" >&2; exit 3; }
git -C "$REPO" rev-parse --git-dir >/dev/null 2>&1 || { echo "COULD-NOT-RUN: $REPO is not a git repository" >&2; exit 3; }
case "$COMMITS$PATCH$STAMP" in
  '') echo "COULD-NOT-RUN: nothing to check - pass --commits, --patch or --stamp" >&2; exit 3 ;;
esac
rc=0
[ -n "$COMMITS" ] && { mode_commits || rc=1; }
[ -n "$PATCH" ] && { mode_patch || rc=$?; }
[ -n "$STAMP" ] && { mode_stamp || rc=3; }
exit "$rc"
