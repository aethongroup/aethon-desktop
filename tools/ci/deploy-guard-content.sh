#!/usr/bin/env bash
# Is this push a build-stamp commit, or does it carry a change?
#
# The author check alone was defeated on 2026-12-13: a lane copied the CI identity out of tools/commit-build.sh
# and its reskin was skipped as a stamp - a green run that deployed nothing. So the identity is only the cheap
# first question; the answer comes from the diff.
#
# The rule, and the three places it was wrong when it arrived:
#   - only the files the stamp writes may change: build.json, version.json, files.txt, manifest.webmanifest,
#     lang/index.json. NOT sw.js: a service worker carries fetch logic, the precache list and routing, and a
#     cache-name bump is a side effect of the stamp rather than the reason it changed. Any sw.js change deploys.
#   - index.html may change only on lines where the build id is the ONLY thing that differs, compared with the id
#     stripped from both sides. "The line contains an id" would skip a title change that sat beside one.
#   - when the diff cannot be read - shallow clone, force-push, a parent that is gone - or either build id comes
#     back empty, DEPLOY. Skipping is the decision that loses a real change.
#
# usage: deploy-guard-content.sh <repo dir> <commit sha>   -> prints "skip=true|false" and a reason
#        deploy-guard-content.sh --self-test
set -uo pipefail

# The files the stamp writes. Overridable with --stamp-files for a product whose generator differs: orion-web
# takes manifest.webmanifest and lang/index.json out, because for that product they can change for reasons other
# than the stamp. The default is unchanged so an existing call site keeps working, and index.html is the build-id
# file either way - it is not part of this list and cannot be moved into it.
STAMP_FILES=${STAMP_FILES:-'build\.json|version\.json|files\.txt|manifest\.webmanifest|lang/index\.json'}
ID_FILES='index\.html'

decide() { # <repo> <sha>
  local repo=$1 sha=$2 author files other oldid newid bad f
  author=$(git -C "$repo" log -1 --format=%ae "$sha" 2>/dev/null || true)
  if [ "$author" != "dev@aethongroup.example" ]; then
    echo "skip=false"; echo "DEPLOY: not the CI identity."; return 0
  fi
  files=$(git -C "$repo" diff-tree --no-commit-id --name-only -r "$sha" 2>/dev/null) || files=""
  if [ -z "$files" ]; then
    echo "skip=false"
    echo "DEPLOY: this commit's file list could not be read (a shallow clone, a force-push or a parent that is gone), so it is not treated as a stamp."
    return 0
  fi
  echo "files this commit changes:"; printf '%s\n' "$files" | sed 's/^/  /'
  other=$(printf '%s\n' "$files" | grep -v -E "^($STAMP_FILES|$ID_FILES)$" | grep -c . || true)
  if [ "$other" != "0" ]; then
    echo "skip=false"; echo "DEPLOY: the CI identity changed source files, so this is not a stamp commit."; return 0
  fi
  oldid=$(git -C "$repo" show "$sha^:build.json" 2>/dev/null | sed -n 's/.*"build": *"\([^"]*\)".*/\1/p' || true)
  newid=$(git -C "$repo" show "$sha:build.json" 2>/dev/null | sed -n 's/.*"build": *"\([^"]*\)".*/\1/p' || true)
  echo "build id: ${oldid:-?} -> ${newid:-?}"
  if [ -z "$oldid" ] || [ -z "$newid" ]; then
    echo "skip=false"; echo "DEPLOY: this commit's build id could not be read on one side, so it is not treated as a stamp."; return 0
  fi
  for f in $(printf '%s\n' "$files" | grep -E "^($ID_FILES)$" || true); do
    # The id must be the only thing that changed on the line: strip it from both sides and compare.
    # Strip the id from both sides and compare what is left, rather than counting lines: a diff always has a
    # removed and an added line, so counting them says "changed" about a commit where the id was the only
    # difference. This was wrong in the first draft of this file and the first fixture caught it.
    local rem add
    rem=$(git -C "$repo" diff "$sha^" "$sha" -- "$f" | grep -E '^-[^-]' \
          | sed -e 's/^-//' -e "s/${oldid}//g" -e "s/${newid}//g" | sort || true)
    add=$(git -C "$repo" diff "$sha^" "$sha" -- "$f" | grep -E '^\+[^+]' \
          | sed -e 's/^+//' -e "s/${oldid}//g" -e "s/${newid}//g" | sort || true)
    if [ "$rem" != "$add" ]; then
      echo "skip=false"
      echo "DEPLOY: $f changed beyond the build id, so this is not a stamp commit."
      return 0
    fi
  done
  echo "skip=true"; echo "SKIP: this push only wrote the build stamp a ship wrote after proving it was live."
}

if [ "${1:-}" = "--self-test" ]; then
  T=$(mktemp -d); bad=0
  mk(){ # <name> -> a repo with a base commit, prints its path
    local d="$T/$1"; mkdir -p "$d"; git -C "$d" init -q
    printf '{"build":"v1"}\n' > "$d/build.json"
    printf '<meta name="build" content="v1"><title>ORION</title>\n' > "$d/index.html"
    printf 'self.addEventListener("fetch",()=>{});const C="v1";\n' > "$d/sw.js"
    printf 'app\n' > "$d/app.js"
    printf '{"langs":[]}\n' > "$d/manifest.webmanifest"
    git -C "$d" add -A
    git -C "$d" -c user.name=ci -c user.email=dev@aethongroup.example commit -q -m base
    echo "$d"
  }
  ci_commit(){ # <dir> <msg>
    git -C "$1" add -A
    git -C "$1" -c user.name=ci -c user.email=dev@aethongroup.example commit -q -m "$2"
    git -C "$1" rev-parse HEAD
  }
  case_it(){ # <want> <label> <dir> <sha>
    local want=$1 label=$2 dir=$3 sha=$4 got
    got=$(decide "$dir" "$sha" | grep -m1 '^skip=')
    if [ "$got" = "skip=$want" ]; then echo "PASS self-test: $label -> skip=$want"
    else echo "SELF-TEST FAIL: $label wanted skip=$want, got ${got:-nothing}"; bad=1; fi
  }
  d=$(mk stamp); sed -i 's/"v1"/"v2"/' "$d/build.json"; sed -i 's/content="v1"/content="v2"/' "$d/index.html"
  case_it true "a stamp-only commit skips" "$d" "$(ci_commit "$d" stamp)"
  d=$(mk source); echo 'more' >> "$d/app.js"
  case_it false "a source line changed by the CI identity deploys" "$d" "$(ci_commit "$d" src)"
  d=$(mk html); sed -i 's/<title>ORION<\/title>/<title>ORION 2<\/title>/' "$d/index.html"
  case_it false "an index.html edit outside the id deploys" "$d" "$(ci_commit "$d" html)"
  d=$(mk sw); printf 'self.addEventListener("install",()=>{});\n' >> "$d/sw.js"
  case_it false "an sw.js logic change deploys" "$d" "$(ci_commit "$d" sw)"
  d=$(mk author); echo 'x' >> "$d/app.js"
  git -C "$d" add -A; git -C "$d" -c user.name=x -c user.email=someone@example.com commit -q -m other
  case_it false "a commit from another identity deploys without the diff being read" "$d" "$(git -C "$d" rev-parse HEAD)"
  d=$(mk shallow); sed -i 's/"v1"/"v2"/' "$d/build.json"; s=$(ci_commit "$d" stamp2)
  git -C "$d" checkout -q "$s"; git -C "$d" update-ref -d refs/heads/master 2>/dev/null || true
  # A parent that is gone: rewrite the commit so it has none.
  git -C "$d" rev-list --max-parents=0 HEAD >/dev/null 2>&1
  d2=$(mktemp -d); git -C "$d2" init -q; printf '{"build":"v9"}\n' > "$d2/build.json"
  git -C "$d2" add -A; git -C "$d2" -c user.name=ci -c user.email=dev@aethongroup.example commit -q --allow-empty -m orphan
  case_it false "a commit whose diff cannot be read deploys" "$d2" "$(git -C "$d2" rev-parse HEAD)"
  # The flag's own case: with manifest.webmanifest excluded, a commit that changes only it must deploy.
  d=$(mk manifest); printf '{"langs":["ar"]}\n' > "$d/manifest.webmanifest"; s=$(ci_commit "$d" manifest)
  STAMP_FILES='build\.json|version\.json|files\.txt'
  case_it false "with --stamp-files excluding manifest.webmanifest, a manifest-only commit deploys" "$d" "$s"
  STAMP_FILES='build\.json|version\.json|files\.txt|manifest\.webmanifest|lang/index\.json'
  rm -rf "$T" "$d2"
  [ "$bad" = 0 ] && { echo "deploy-guard-content: 7 cases"; exit 0; }
  exit 1
fi

while [ $# -gt 0 ]; do
  case "$1" in
    --stamp-files) STAMP_FILES=${2:?--stamp-files needs a grep -E alternation}; shift 2 ;;
    *) break ;;
  esac
done
decide "${1:?usage: deploy-guard-content.sh [--stamp-files '<re>'] <repo> <sha>}" "${2:?usage: deploy-guard-content.sh [--stamp-files '<re>'] <repo> <sha>}"
