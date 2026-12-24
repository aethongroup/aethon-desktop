#!/usr/bin/env bash
# Does the payload's web dir sit at the desktop package's page directory?
#
# WHY THIS IS A FILE AND NOT TWO LINES IN THE WORKFLOW. It was two lines: a bare string comparison between
# WEBDIR, which is the absolute path of the worktree the served commit was materialised into
# (/tmp/served-tree/prism/desk-src/app), and DESKDIR, which is the repository-relative name products.json
# carries (prism/desk-src). The two describe one directory and are never the same string, so the comparison
# was false for prism on every run - and the step it guarded exited on its first line with a verdict that
# read like a fact about the tree ("the page is not inside the desktop source"). Nothing stamped the packed
# tree, and every PRISM payload carried the placeholder instead of a version (2026-12-24).
#
# A comparison that never happens and still prints a verdict is the defect, so the comparison gets cases
# that make it fail. `--self-test` is what the workflow runs before it uses the answer.
set -euo pipefail

match() {
  local web=$1 desk=$2 web_abs desk_abs
  web_abs=$(realpath -m "$web")
  desk_abs=$(realpath -m "$desk")
  case "$web_abs" in
    "$desk_abs"|"$desk_abs"/*) return 0 ;;
    "$desk"|"$desk"/*|*/"$desk"|*/"$desk"/*) return 0 ;;
  esac
  return 1
}

if [ "${1:-}" = "--self-test" ]; then
  fails=0
  case_() { # expected, web, desk, label
    local want=$1 web=$2 desk=$3 label=$4 got
    if match "$web" "$desk"; then got=inside; else got=outside; fi
    if [ "$got" = "$want" ]; then
      echo "ok   $label -> $got"
    else
      echo "FAIL $label -> $got, expected $want (web $web, desk $desk)"
      fails=$((fails + 1))
    fi
  }
  # THE CASE THE WORKFLOW NEEDS: the served commit materialised into a worktree, compared with the
  # repository-relative name products.json carries.
  case_ inside  /tmp/served-tree/prism/desk-src/app  prism/desk-src  "worktree web dir against the declared desktop dir"
  case_ inside  prism/desk-src/app                   prism/desk-src  "relative web dir"
  case_ inside  /x/prism/desk-src                    prism/desk-src  "web dir IS the desktop dir"
  # AND THE CASES THAT MUST NOT MATCH, or the rule would pass a tree that is somewhere else and the next
  # product would inherit the silence this file exists to end.
  case_ outside /tmp/served-tree/cortex/site         prism/desk-src  "another product's page"
  case_ outside /tmp/served-tree/prism/desk-src-extra prism/desk-src "a sibling that only shares a prefix"
  case_ outside /tmp/served-tree/prism/desk-src/app/sub prism/app    "a nested path that does not end at it"
  [ "$fails" -eq 0 ] || { echo "FAIL $fails case(s) in the tree-match self-test"; exit 1; }
  echo "PASS the tree-match cases: a tree that ends at the desktop path is inside it, and one that does not is outside"
  exit 0
fi

if [ "$#" -ne 2 ]; then
  echo "usage: payload-tree-match.sh <web-dir> <desktop-dir> | --self-test"
  exit 3
fi

if match "$1" "$2"; then
  echo "inside $1 is $2"
  exit 0
fi
echo "outside $1 is not $2"
exit 1
