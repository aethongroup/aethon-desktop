#!/usr/bin/env bash
# A build may not generate content the repository does not hold.
#
# CORTEX on 2026-12-14 had one commit and two ids: the repo tree derived vdea9e4c, the served site said
# vcae0840, and both gates were green - the invariant compared the repo to its own derivation, the deploy
# compared served bytes to the build it had just made. Each compared like with like, nobody was lying, and
# a person reading the two numbers saw a product that could not say what version it was. The cause was
# that the build rewrites its shell before deriving the id: the served app.css was 90 bytes larger than
# the committed one and the cache token moved from 5249-a652c684 to 5250-9a1c3579. Two trees per commit.
#
# The rule: if a file's bytes differ after the build, either the build is wrong or the file belongs in the
# build. There is no third case, and no gate can see it from inside one of the two trees.
#
# One field is exempt, and by field rather than by file: version.json's source_commit names the commit the
# build ran at, and a file cannot carry the sha of the commit that contains it. See the argument beside the
# comparison below.
#
# This is the cheap test for it. Run the build twice from a clean copy of the tree and compare:
#   1. output against output - a build that differs run to run is not reproducible, so neither copy can be
#      the tree anyone else gets;
#   2. output against the committed tree - every file that differs must be a declared build artifact. A
#      committed file that the build rewrites is a second tree, whatever the reason it changed.
#
#   tools/release/second-tree.sh --root cortex --tree cortex/site-src --build 'node build.mjs' [--artifact dist/] ...
#
# --artifact takes a path prefix the build is allowed to create or rewrite (a dist directory, a stamped
# copy). Everything else is held to the rule.
#
# Exit 0 both copies agree with each other and with the committed tree; 1 a second tree or a build that is
# not reproducible, naming the file and the bytes; 3 the build could not be run, which is not a verdict.
set -uo pipefail

say() { printf '%s\n' "$*"; }

# A build log's cause is not always in its first lines either.
show_build_cause() {
  # A build log is long and its cause moves: a Node stack dump puts it at the top, a chain of guards puts it
  # wherever the first guard that refused is, and the last five lines are always the tail of the dump. Print
  # the first lines and the first few lines that look like a verdict, which covers both without printing 400.
  head -6 "$1" | sed 's/^/  /'
  grep -m4 -iE 'FAIL|ERROR|refused|cannot|not in the baseline' "$1" | sed 's/^/  /' || true
}

usage() {
  say "usage: second-tree.sh --tree <dir> [--root <dir>] --build '<command>' [--artifact <prefix>]... [--self-test]"
  say "  --tree is where the build runs; --root is the tree that gets copied (default: --tree)"
  exit 2
}

# --- the comparison ------------------------------------------------------------------------------
# compare_outputs <committed> <built> <label> [artifact prefix]...
# Prints one line per difference and returns 1 if any difference is not covered by an artifact prefix.
compare_trees() { # <a> <b> <what> [artifact]...
  local a=$1 b=$2 what=$3; shift 3
  local arts=("$@") rel d bad=0
  while IFS= read -r rel; do
    [ -n "$rel" ] || continue
    case "$rel" in .git|.git/*) continue;; esac
    d=""
    for d in "${arts[@]:-}"; do
      [ -n "$d" ] || continue
      case "$rel" in "$d"*) continue 2;; esac
    done
    # A file the repository IGNORES is not a file the repository was meant to hold: the build writes it,
    # and the ignore rule is the declaration that it is an output. Until 2026-12-15 nothing here needed
    # that distinction; then version.json stopped being committed and this check called it a second tree.
    # Only ignored paths are skipped, and each one says so, so the exemption is visible in the log.
    if git -C "$root" check-ignore -q -- "$rel" 2>/dev/null; then
      say "  SECOND TREE: $rel is written by the build and ignored by the repository, so it is an output, not a second tree"
      continue
    fi
    bad=$((bad + 1))
    local sa sb
    sa=$(wc -c <"$a/$rel" 2>/dev/null || echo missing)
    sb=$(wc -c <"$b/$rel" 2>/dev/null || echo missing)
    say "  SECOND TREE: $rel differs between $what ($sa bytes vs $sb bytes)"
  done < <(cd "$a" && find . -type f -printf '%P\n' | LC_ALL=C sort >/tmp/.st-a.$$; cd "$b" && find . -type f -printf '%P\n' | LC_ALL=C sort >/tmp/.st-b.$$; comm -3 /tmp/.st-a.$$ /tmp/.st-b.$$ | tr -d '\t'; rm -f /tmp/.st-a.$$ /tmp/.st-b.$$)
  # Files present in both whose bytes differ.
  while IFS= read -r rel; do
    [ -n "$rel" ] || continue
    case "$rel" in .git|.git/*) continue;; esac
    d=""
    for d in "${arts[@]:-}"; do
      [ -n "$d" ] || continue
      case "$rel" in "$d"*) continue 2;; esac
    done
    # A FIELD THAT NAMES A COMMIT CANNOT BE IN THE COMMIT. version.json's source_commit is the sha of the
    # commit the build ran at, and that commit does not exist while the file naming it is being written, so
    # the repository can never hold that value truthfully. It is exempt BY FIELD, not by file: every other
    # field of version.json is still compared, so a build that changed the id, the version or the id
    # definition would still be a second tree. This is the first exemption in this script and it is written
    # as an argument rather than as a list entry on purpose - a second field has to make its own case here,
    # in these words, with what reads it and why the repository cannot hold it. A list that grows quietly is
    # how a check stops checking.
    # EVERY version.json, NOT ONLY THE ONE UNDER public/. The exemption was written for a site tree's
    # public/version.json and stopped there, so on 2026-12-26 CORTEX's desk carrier -
    # cortex/desk-src/app/version.json, written by desk-copy.mjs and committed - was reported as a second
    # tree for the same field, at the same byte length, that the site copy was exempted for:
    #   SECOND TREE: cortex/desk-src/app/version.json has different bytes between the committed tree and the
    #   build (222 vs 222)
    # The impossibility the exemption names is about the field, not about the directory: a build cannot write
    # the sha of the commit it is running at into a file committed at that commit, wherever the file lives.
    # The narrowness is unchanged - every other field of the file is still compared - and the two self-test
    # cases below now run on a desk-shaped path as well as a public one.
    case "$rel" in version.json|*/version.json) version_json=yes;; *) version_json=no;; esac
    if [ "$version_json" = yes ] && command -v jq >/dev/null 2>&1; then
      ja=$(jq -S 'del(.source_commit)' "$a/$rel" 2>/dev/null) || ja=""
      jb=$(jq -S 'del(.source_commit)' "$b/$rel" 2>/dev/null) || jb=""
      if [ -n "$ja" ] && [ "$ja" = "$jb" ]; then
        say "  FIELD EXEMPTION: $rel differs only in .source_commit, the commit the build ran at, which cannot be in that commit - every other field matches"
        continue
      fi
    fi
    if ! cmp -s "$a/$rel" "$b/$rel"; then
      bad=$((bad + 1))
      say "  SECOND TREE: $rel has different bytes between $what ($(wc -c <"$a/$rel") vs $(wc -c <"$b/$rel"))"
    fi
  done < <(cd "$a" && find . -type f -printf '%P\n' | LC_ALL=C sort)
  [ "$bad" = 0 ]
}

run_case() { # <root> <tree> <build> [artifact]...  (the derivation, if any, is in $DERIVE)
  local root=$1 tree=$2 build=$3; shift 3
  local arts=("$@")
  [ -d "$root" ] || { say "COULD-NOT-RUN: $root is not a directory, so no build was run and nothing was compared"; return 3; }
  [ -d "$tree" ] || { say "COULD-NOT-RUN: $tree is not a directory, so no build was run and nothing was compared"; return 3; }
  # Where the build runs, relative to the root that gets copied. A build reads files outside its own
  # directory - CORTEX's imports esbuild from its own node_modules and reads package.json - so the copy has
  # to be the tree the build actually sees, not just the directory the command happens to start in.
  local rel
  rel=$(cd "$tree" && pwd)
  local rootabs
  rootabs=$(cd "$root" && pwd)
  case "$rel" in
    "$rootabs") rel=".";;
    "$rootabs"/*) rel=${rel#"$rootabs"/};;
    *) say "COULD-NOT-RUN: $tree is not inside $root, so there is no single tree to copy"; return 3;;
  esac
  local t1 t2
  t1=$(mktemp -d) || { say "COULD-NOT-RUN: no temp dir"; return 3; }
  t2=$(mktemp -d) || { say "COULD-NOT-RUN: no temp dir"; return 3; }
  # .git is not the tree. It is copied out so the build sees a normal checkout, and it is left out of the
  # comparison: git rewrites .git/index when it touches the working tree, so including it reported
  # ".git/index has different bytes between the two builds (592579 vs 592579)" - a second tree that was the
  # index of the copy, on the first run that got as far as a verdict.
  tar -C "$root" --exclude=./.git --exclude=.git -cf - . 2>/dev/null | tar -C "$t1" -xf - || { say "COULD-NOT-RUN: the tree could not be copied"; return 3; }
  tar -C "$root" --exclude=./.git --exclude=.git -cf - . 2>/dev/null | tar -C "$t2" -xf - || { say "COULD-NOT-RUN: the tree could not be copied"; return 3; }
  # A build needs a repository to run in (several of ours ask git for a commit), so the copy gets the
  # original's git directory by reference, not by value.
  if [ -d "$root/.git" ]; then
    for t in "$t1" "$t2"; do
      printf 'gitdir: %s\n' "$(cd "$root" && pwd)/.git" >"$t/.git" || { say "COULD-NOT-RUN: the copy could not be given a git directory"; return 3; }
    done
  fi
  ( cd "$t1/$rel" && eval "$build" ) >/tmp/.st-build1.$$ 2>&1 || {
    say "COULD-NOT-RUN: the tree $rel could not be measured: the build failed in the first copy, so nothing was compared."
    say "  Its output: the first lines, and the first lines that state a verdict. This used to print the last"
    say "  five, which are a stack tail (\"stdout: null, stderr: null / Node.js v22\") and name nothing at all:"
    show_build_cause /tmp/.st-build1.$$; rm -rf "$t1" "$t2" /tmp/.st-build1.$$; return 3; }
  ( cd "$t2/$rel" && eval "$build" ) >/tmp/.st-build2.$$ 2>&1 || {
    say "COULD-NOT-RUN: the tree $rel could not be measured: the build failed in the second copy, so nothing was compared."
    say "  Its output: the first lines, and the first lines that state a verdict:"
    show_build_cause /tmp/.st-build2.$$; rm -rf "$t1" "$t2" /tmp/.st-build1.$$ /tmp/.st-build2.$$; return 3; }
  # THE COMMITTED TREE, WITH ITS DECLARED DERIVATIONS. Some files are never tracked because the repository
  # holds their source and a program makes them: CORTEX's i18n/<code>.js is made from i18n/<code>.json by
  # tools/i18n/pack_source.mjs, is gitignored on purpose (two hand-kept copies drifted in ten keys), and a
  # check fails the push if one is ever tracked. The build has to write them because the manifest lists what
  # the site serves. So the baseline is the committed tree plus the output of the derivation the repository
  # names with --derive, run on committed bytes only. This is not an allow-list: a file is accepted only if
  # that program, run on the checkout, makes the same bytes. A pack that differs from its source, a pack with
  # no source, and any other file the build writes are all still refused.
  local baseline=$root
  if [ -n "${DERIVE:-}" ]; then
    local t0
    t0=$(mktemp -d) || { say "COULD-NOT-RUN: no temp dir"; return 3; }
    tar -C "$root" --exclude=./.git --exclude=.git -cf - . 2>/dev/null | tar -C "$t0" -xf - || { say "COULD-NOT-RUN: the tree could not be copied"; return 3; }
    if [ -d "$root/.git" ]; then printf 'gitdir: %s\n' "$(cd "$root" && pwd)/.git" >"$t0/.git"; fi
    ( cd "$t0/$rel" && eval "$DERIVE" ) >/tmp/.st-derive.$$ 2>&1 || {
      say "COULD-NOT-RUN: the declared derivation failed on the committed tree, so nothing was compared:"
      show_build_cause /tmp/.st-derive.$$; rm -rf "$t0" "$t1" "$t2" /tmp/.st-derive.$$; return 3; }
    baseline=$t0
    say "committed tree extended by its declared derivation: $DERIVE"
  fi
  local rc=0
  say "comparing the two builds with each other"
  # No artifact prefixes here on purpose: a declared artifact still has to be the same bytes on the second
  # run. Exempting it from determinism is how a build that stamps the clock into its own dist/ passes.
  if ! compare_trees "$t1" "$t2" "the two builds"; then
    say "FAIL: the build is not reproducible - two runs from the same tree produced different files. A build whose output moves on its own cannot say what it built."
    rc=1
  fi
  say "comparing the build with the committed tree"
  if ! compare_trees "$baseline" "$t1" "the committed tree and the build" "${arts[@]}"; then
    say "FAIL: the build writes files the repository does not hold. Either the build is wrong or those files belong in the build; a committed file that changes under the build is a second tree, and the id derived from one of them is not the id anyone else gets."
    rc=1
  fi
  rm -rf "$t1" "$t2" /tmp/.st-build1.$$ /tmp/.st-build2.$$ /tmp/.st-derive.$$
  [ "$baseline" = "$root" ] || rm -rf "$baseline"
  return "$rc"
}

self_test() {
  local d bad=0 rc
  d=$(mktemp -d) || { say "self-test: no temp dir"; exit 3; }
  # 1. a build that only writes a declared artifact is accepted
  mkdir -p "$d/ok/src" "$d/ok/dist"
  printf 'a\n' >"$d/ok/src/app.js"
  printf 'committed\n' >"$d/ok/index.html"
  printf '#!/bin/sh\ncp src/app.js dist/app.js\n' >"$d/ok/build.sh"
  rc=0; out=$(run_case "$d/ok" "$d/ok" 'sh build.sh' 'dist/' 2>&1) || rc=$?
  if [ "$rc" = 0 ]; then say "self-test ok: a build that writes only a declared artifact is accepted"
  else bad=$((bad+1)); say "self-test FAIL: declared-artifact build refused: $out"; fi

  # 2. a build that rewrites a committed file is refused, by name
  mkdir -p "$d/bad/src" "$d/bad/dist"
  printf 'a\n' >"$d/bad/src/app.js"
  printf 'committed\n' >"$d/bad/index.html"
  printf '#!/bin/sh\ncp src/app.js dist/app.js\nprintf "committed plus a token\\n" > index.html\n' >"$d/bad/build.sh"
  rc=0; out=$(run_case "$d/bad" "$d/bad" 'sh build.sh' 'dist/' 2>&1) || rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'index.html'; then
    say "self-test ok: a build that rewrites a committed file is refused, and it names the file"
  else bad=$((bad+1)); say "self-test FAIL: second tree not caught (exit $rc): $out"; fi

  # 3. a build that differs run to run is refused
  mkdir -p "$d/nondet/dist"
  printf 'x\n' >"$d/nondet/app.js"
  printf '#!/bin/sh\ndate +%%s%%N > dist/stamp.txt\n' >"$d/nondet/build.sh"
  rc=0; out=$(run_case "$d/nondet" "$d/nondet" 'sh build.sh' 'dist/' 2>&1) || rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'not reproducible'; then
    say "self-test ok: a build that writes a different artifact on every run is refused"
  else bad=$((bad+1)); say "self-test FAIL: non-reproducible build not caught (exit $rc): $out"; fi

  # 3b. the exemption is narrow. A build that moves only .source_commit is accepted and says so; a build
  # that moves any other field of the same file is still a second tree. Without both halves the exemption
  # could widen to the whole file and nothing would notice.
  mkdir -p "$d/exempt/public"
  printf '%s\n' '{"product":"x","build":"vAAAAAAA","version":"1.0.0","source_commit":"old","id_def":3}' >"$d/exempt/public/version.json"
  cat >"$d/exempt/build.sh" <<'BS'
#!/bin/sh
printf '%s\n' '{"product":"x","build":"vAAAAAAA","version":"1.0.0","source_commit":"new","id_def":3}' > public/version.json
BS
  rc=0; out=$(run_case "$d/exempt" "$d/exempt" 'sh build.sh' 2>&1) || rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'FIELD EXEMPTION'; then
    say "self-test ok: a build that moves only .source_commit is accepted, and names the field it exempted"
  else bad=$((bad+1)); say "self-test FAIL: the source_commit exemption did not apply (exit $rc): $out"; fi

  mkdir -p "$d/exempt2/public"
  printf '%s\n' '{"product":"x","build":"vAAAAAAA","version":"1.0.0","source_commit":"old","id_def":3}' >"$d/exempt2/public/version.json"
  cat >"$d/exempt2/build.sh" <<'BS'
#!/bin/sh
printf '%s\n' '{"product":"x","build":"vBBBBBBB","version":"1.0.0","source_commit":"new","id_def":3}' > public/version.json
BS
  rc=0; out=$(run_case "$d/exempt2" "$d/exempt2" 'sh build.sh' 2>&1) || rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'version.json'; then
    say "self-test ok: the exemption is the field, not the file - a build that moves .build in the same file is refused"
  else bad=$((bad+1)); say "self-test FAIL: the exemption covered the whole file (exit $rc): $out"; fi

  # 3b-bis. THE SAME EXEMPTION ON A CARRIER THAT IS NOT UNDER public/. A desk tree's app/version.json is
  # committed and written by its own copy tool, and it hits the same impossibility; before this case the
  # exemption was a path shape, so this file was a second tree for a field the site's copy was forgiven.
  mkdir -p "$d/exempt3/desk-src/app"
  printf '%s\n' '{"product":"x","build":"vAAAAAAA","version":"1.0.0","source_commit":"old","id_def":3}' >"$d/exempt3/desk-src/app/version.json"
  cat >"$d/exempt3/build.sh" <<'BS'
#!/bin/sh
printf '%s\n' '{"product":"x","build":"vAAAAAAA","version":"1.0.0","source_commit":"new","id_def":3}' > desk-src/app/version.json
BS
  rc=0; out=$(run_case "$d/exempt3" "$d/exempt3" 'sh build.sh' 2>&1) || rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'FIELD EXEMPTION'; then
    say "self-test ok: a carrier outside public/ gets the same field exemption, and names the field it exempted"
  else bad=$((bad+1)); say "self-test FAIL: the exemption is still a path shape, not the field (exit $rc): $out"; fi

  mkdir -p "$d/exempt4/desk-src/app"
  printf '%s\n' '{"product":"x","build":"vAAAAAAA","version":"1.0.0","source_commit":"old","id_def":3}' >"$d/exempt4/desk-src/app/version.json"
  cat >"$d/exempt4/build.sh" <<'BS'
#!/bin/sh
printf '%s\n' '{"product":"x","build":"vAAAAAAA","version":"1.0.0","source_commit":"new","id_def":4}' > desk-src/app/version.json
BS
  rc=0; out=$(run_case "$d/exempt4" "$d/exempt4" 'sh build.sh' 2>&1) || rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'version.json'; then
    say "self-test ok: outside public/ the exemption is still only the field - a build that moves id_def there is refused"
  else bad=$((bad+1)); say "self-test FAIL: widening the path widened the exemption to other fields (exit $rc): $out"; fi

  # 3c. a derivation is not an allow-list. The build writes pack/<c>.js from pack/<c>.json and the derivation
  # makes the same file: accepted. The build writes a .js that is NOT what the derivation makes: refused,
  # naming that file. A .js with no .json source is refused too. Each refusal is for the file it names.
  mkdir -p "$d/der/i18n"
  printf '{"a":1}\n' >"$d/der/i18n/en.json"
  printf '#!/bin/sh\nfor f in i18n/*.json; do printf "P=%%s;" "$(cat $f)" > "${f%%.json}.js"; done\n' >"$d/der/derive.sh"
  cp "$d/der/derive.sh" "$d/der/build.sh"
  rc=0; out=$(DERIVE='sh derive.sh' run_case "$d/der" "$d/der" 'sh build.sh' 2>&1) || rc=$?
  if [ "$rc" = 0 ] && printf '%s' "$out" | grep -q 'extended by its declared derivation'; then
    say "self-test ok: a build that writes exactly what the declared derivation makes is accepted"
  else bad=$((bad+1)); say "self-test FAIL: derived output refused (exit $rc): $out"; fi
  printf '#!/bin/sh\nsh derive.sh\nprintf "P=tampered;" > i18n/en.js\n' >"$d/der/build.sh"
  rc=0; out=$(DERIVE='sh derive.sh' run_case "$d/der" "$d/der" 'sh build.sh' 2>&1) || rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'i18n/en.js has different bytes'; then
    say "self-test ok: a pack that differs from what the derivation makes is refused, naming the pack"
  else bad=$((bad+1)); say "self-test FAIL: a tampered pack passed or failed for another reason (exit $rc): $out"; fi
  printf '#!/bin/sh\nsh derive.sh\nprintf "P=1;" > i18n/xx.js\n' >"$d/der/build.sh"
  rc=0; out=$(DERIVE='sh derive.sh' run_case "$d/der" "$d/der" 'sh build.sh' 2>&1) || rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'i18n/xx.js differs'; then
    say "self-test ok: a pack with no source is refused, naming the pack"
  else bad=$((bad+1)); say "self-test FAIL: an orphan pack passed or failed for another reason (exit $rc): $out"; fi

  # 4. a build that cannot run answers 3, not a verdict
  mkdir -p "$d/fails"
  printf '#!/bin/sh\nexit 7\n' >"$d/fails/build.sh"
  rc=0; out=$(run_case "$d/fails" "$d/fails" 'sh build.sh' 2>&1) || rc=$?
  if [ "$rc" = 3 ]; then say "self-test ok: a build that cannot run answers 3, not a verdict"
  else bad=$((bad+1)); say "self-test FAIL: a failing build answered $rc, not 3: $out"; fi

  rm -rf "$d"
  if [ "$bad" = 0 ]; then say "PASS self-test"; else say "FAIL self-test: $bad case(s)"; fi
  return "$bad"
}

root=""; tree=""; build=""; arts=(); selftest=0; DERIVE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --root) root=${2:-}; shift 2;;
    --tree) tree=${2:-}; shift 2;;
    --build) build=${2:-}; shift 2;;
    --artifact) arts+=("${2:-}"); shift 2;;
    --derive) DERIVE=${2:-}; shift 2;;
    --self-test) selftest=1; shift;;
    -h|--help) usage;;
    *) say "unknown argument: $1"; usage;;
  esac
done

if [ "$selftest" = 1 ]; then self_test; exit $?; fi
[ -n "$tree" ] && [ -n "$build" ] || usage
[ -n "$root" ] || root="$tree"
run_case "$root" "$tree" "$build" "${arts[@]:-}"
