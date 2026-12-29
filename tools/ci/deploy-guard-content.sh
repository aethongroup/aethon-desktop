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
# --ledger <path>: ask the stamp's own record instead of a hand-kept list. The stamp writes a ledger entry per
# build (orion-web's tools/build-stamps.json: n, build, by, at). When the entry also carries `files` - the paths
# that build wrote - the guard's question becomes "is every path this commit changed in this build's entry",
# answered from the generator's own record. That removes the hand-maintained regex from the call site, which is
# where it went wrong on 2026-12-14: orion-web passed build.json|version.json|files.txt, and its stamp also
# writes boot.html, motion.html, opening.html, sw.js, manifest-files.json and the ledger itself, so the guard
# called a pure stamp commit "source files" and deployed it. It also settles sw.js without weakening the rule
# that any human sw.js change deploys: if the stamp wrote it and said so, that is a stamp; if a person edited it,
# the ledger does not contain it.
#
# The ledger route only decides when the entry exists AND lists files. Anything else - no ledger, no entry for
# this build, an entry without a files list - falls through to the list below and says so, because a guard that
# guesses from a half-written record is worse than one that reads the old rule.
#
# usage: deploy-guard-content.sh [--stamp-files '<re>'] [--ledger <path>] <repo dir> <commit sha>
#        deploy-guard-content.sh --self-test
set -uo pipefail

# The files the stamp writes. Overridable with --stamp-files for a product whose generator differs: orion-web
# takes manifest.webmanifest and lang/index.json out, because for that product they can change for reasons other
# than the stamp. The default is unchanged so an existing call site keeps working, and index.html is the build-id
# file either way - it is not part of this list and cannot be moved into it.
STAMP_FILES_DEFAULT='build\.json|version\.json|files\.txt|manifest\.webmanifest|lang/index\.json'
STAMP_FILES=${STAMP_FILES:-$STAMP_FILES_DEFAULT}
ID_FILES='index\.html'
LEDGER=${LEDGER:-}

# The build id must be the only thing that changed on the page. Both routes need this and, until
# 2026-12-15, only the list route ran it: the ledger route asked whether every changed path was listed,
# and every real stamp lists index.html - the ship bumps the ?v= stamp inside it - so a commit that kept
# the live build id and edited the page satisfied it. Planted on the real tree: an index.html title change
# keeping build id 6cdcd9311844 gave skip=true and "every path this commit changed is listed", a green run
# that deployed nothing, while the list route refused the same commit. One route calling the check the
# other already had, not a new rule.
id_only() { # <repo> <sha> <oldid> <newid> <file> -> 0 when the id is the only difference
  local repo=$1 sha=$2 oldid=$3 newid=$4 f=$5 rem add
  # Strip the id from both sides and compare what is left, rather than counting lines: a diff always has a
  # removed and an added line, so counting them says "changed" about a commit where the id was the only
  # difference. That was wrong in the first draft of this file and the first fixture caught it.
  rem=$(git -C "$repo" diff "$sha^" "$sha" -- "$f" | grep -E '^-[^-]' \
        | sed -e 's/^-//' -e "s/${oldid}//g" -e "s/${newid}//g" | sort || true)
  add=$(git -C "$repo" diff "$sha^" "$sha" -- "$f" | grep -E '^\+[^+]' \
        | sed -e 's/^+//' -e "s/${oldid}//g" -e "s/${newid}//g" | sort || true)
  [ "$rem" = "$add" ]
}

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
  # The stamp's own record, when the caller named one. Asked first because it is the generator's answer rather
  # than a second list kept beside the generator.
  # absent-input-route: LEDGER - the commit's own file list.
  # Proved by the self-test case "an entry with no file list falls back to the list route, which still skips a
  # build-id stamp". Two honest measurements, and the guard says which one it used, so a green from the ledger
  # and a green from the file list are not the same green by accident.
  # THE FALLBACK IS NOT SILENT. When no ledger was named, this script still decides - it measures the commit by
  # its own file list - but nothing said so, and a reader of a green run could not tell a decision the ledger
  # vouched for from one that was taken without it. tools/ci/lint-absent-input.py flags exactly that shape: an
  # input that never arrived, and a run that goes green without saying the check that needed it did not run.
  # This prints the absence rather than failing on it, because the list IS a measurement and a deploy guard that
  # refused every caller who did not name a ledger would be refusing a legitimate one. If the ledger is meant to
  # be required, that is a decision for its callers, and it belongs in the same change as their call sites.
  if [ -z "$LEDGER" ]; then
    echo "ledger: none named, so the stamp's own record was not read; this decision rests on the commit's file list alone."
  fi
  if [ -n "$LEDGER" ]; then
    local ledger_json entry hashes
    ledger_json=$(git -C "$repo" show "$sha:$LEDGER" 2>/dev/null) || ledger_json=""
    if [ -z "$ledger_json" ]; then
      echo "ledger: $LEDGER is not in this commit, so it cannot say what the stamp wrote; falling back to the list."
    else
      entry=$(printf '%s\n' "$ledger_json" | BUILD_ID=$(git -C "$repo" show "$sha:build.json" 2>/dev/null | sed -n 's/.*"build": *"\([^"]*\)".*/\1/p') python3 -c '
import json, os, sys
bid = os.environ.get("BUILD_ID", "")
try:
    doc = json.load(sys.stdin)
except Exception:
    sys.exit(0)
rows = doc if isinstance(doc, list) else doc.get("stamps", [])
for r in rows:
    if isinstance(r, dict) and r.get("build") == bid:
        f = r.get("files")
        if isinstance(f, list) and f:
            print("\n".join(str(x) for x in f))
        break
' 2>/dev/null || true)
      hashes=$(printf '%s\n' "$ledger_json" | BUILD_ID=$(git -C "$repo" show "$sha:build.json" 2>/dev/null | sed -n 's/.*"build": *"\([^"]*\)".*/\1/p') python3 -c '
import json, os, sys
bid = os.environ.get("BUILD_ID", "")
try:
    doc = json.load(sys.stdin)
except Exception:
    sys.exit(0)
rows = doc if isinstance(doc, list) else doc.get("stamps", [])
for r in rows:
    if isinstance(r, dict) and r.get("build") == bid:
        h = r.get("hashes")
        if isinstance(h, dict):
            for k in sorted(h):
                print("%s %s" % (k, h[k]))
        break
' 2>/dev/null || true)
      if [ -n "$entry" ]; then
        echo "ledger: this build's entry lists $(printf '%s\n' "$entry" | grep -c .) file(s)"
        uncovered=$(printf '%s\n' "$files" | grep -vxF -f <(printf '%s\n' "$entry") | grep -c . || true)
        if [ "$uncovered" != "0" ]; then
          echo "skip=false"
          echo "DEPLOY: this commit changed paths the build's own ledger entry does not list, so it is not a stamp:"
          printf '%s\n' "$files" | grep -vxF -f <(printf '%s\n' "$entry") | sed 's/^/  /'
          return 0
        fi
        # Every changed path being listed is not enough on its own, and a shape rule over index.html is
        # not enough either: the stamped page carries a meta build, a meta stamp and sixteen ?v= hrefs,
        # so a rule that strips only the build id refused tonight's real ship (9d0b03d / 6cdcd9311844)
        # by name while the same rule accepted a planted title change on a one-line fixture. The
        # question is not "did this commit change lines outside a set of shapes", it is "is this
        # commit's tree the tree the ship wrote" - and the ledger entry answers that with one hash per
        # file it wrote, which the ship records at stamp time.
        if [ -z "$hashes" ]; then
          echo "skip=false"
          echo "DEPLOY: this ledger entry records no hashes for the files it wrote, so whether this commit's tree is the tree the ship wrote was not measured. An entry from before the hashes were recorded cannot answer."
          return 0
        fi
        local hpath hwant hgot
        while read -r hpath hwant; do
          [ -n "$hpath" ] || continue
          hgot=$(git -C "$repo" rev-parse "$sha:$hpath" 2>/dev/null || true)
          if [ "$hgot" != "$hwant" ]; then
            echo "skip=false"
            echo "DEPLOY: $hpath in this commit is not the file the ship wrote (this commit carries ${hgot:-no such file}, the ledger records $hwant), so this is not a stamp commit."
            return 0
          fi
        done <<HASHES
$hashes
HASHES
        echo "ledger: every file the ship listed is the file this commit carries, by hash. The ledger itself cannot record its own hash, so it is checked for being listed and not for its bytes."
        echo "skip=true"
        echo "SKIP: every path this commit changed is listed by the build's own ledger entry for $(git -C "$repo" show "$sha:build.json" 2>/dev/null | sed -n 's/.*"build": *"\([^"]*\)".*/\1/p')."
        return 0
      fi
      echo "ledger: $LEDGER has no entry for this build that lists files, so it cannot answer; falling back to the list."
    fi
  fi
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
    if ! id_only "$repo" "$sha" "$oldid" "$newid" "$f"; then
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
  # The ledger route. A stamp that writes seven files, of which only three were ever on the list, and that says
  # so in its own record: this is the orion-web shape that made the list route call a stamp commit "source".
  ledger_repo(){ # <dir> -> writes a base ledger, commits it, returns nothing
    mkdir -p "$1/tools"
    printf '[{"n":1,"build":"v1","by":"deploy","at":"2026-01-01T00:00:00Z","files":["build.json"]}]\n' > "$1/tools/build-stamps.json"
    printf 'x\n' > "$1/boot.html"
    git -C "$1" add -A
    git -C "$1" -c user.name=ci -c user.email=dev@aethongroup.example commit -q -m ledger-base
  }
  ledger_stamp(){ # <dir> <files-json-array> -> the stamp commit, returns sha
    sed -i 's/"v1"/"v2"/' "$1/build.json"
    sed -i 's/content="v1"/content="v2"/' "$1/index.html"
    sed -i 's/const C="v1"/const C="v2"/' "$1/sw.js"
    sed -i 's/boot.html?v=1/boot.html?v=2/' "$1/boot.html"
    printf '{"build":"v2","files":%s}\n' "$2" >> "$1/tools/build-stamps.json.entry"
    python3 - "$1" "$2" <<'PY2'
import json, subprocess, sys
d, files = sys.argv[1], json.loads(sys.argv[2])
p = d + "/tools/build-stamps.json"
rows = json.load(open(p))
hashes = {}
for f in files:
    if f == "tools/build-stamps.json":
        continue
    r = subprocess.run(["git", "-C", d, "hash-object", "--", f], capture_output=True, text=True)
    if r.returncode != 0:
        sys.exit("the fixture could not hash %s" % f)
    hashes[f] = r.stdout.strip()
rows.append({"n": 2, "build": "v2", "by": "deploy", "at": "2026-01-02T00:00:00Z", "files": files,
             "hashes": hashes})
json.dump(rows, open(p, "w"), indent=1)
PY2
    rm -f "$1/tools/build-stamps.json.entry"
    git -C "$1" add -A
    git -C "$1" -c user.name=ci -c user.email=dev@aethongroup.example commit -q -m stamp-with-ledger
    git -C "$1" rev-parse HEAD
  }
  ALL='["build.json","index.html","sw.js","boot.html","tools/build-stamps.json"]'
  d=$(mk ledgerA); ledger_repo "$d"; s=$(ledger_stamp "$d" "$ALL")
  LEDGER=tools/build-stamps.json case_it true "a stamp whose own ledger lists every changed path skips, sw.js and a page included" "$d" "$s"
  d=$(mk ledgerB); ledger_repo "$d"; s=$(ledger_stamp "$d" '["build.json","index.html","boot.html","tools/build-stamps.json"]')
  LEDGER=tools/build-stamps.json case_it false "a changed path the ledger does not list deploys" "$d" "$s"
  out=$(LEDGER=tools/build-stamps.json decide "$d" "$s" 2>&1 | grep -A3 '^DEPLOY' | grep -c '  sw.js' || true)
  [ "$out" = "1" ] && echo "PASS self-test: the deploy names the path the ledger does not list" \
    || { echo "SELF-TEST FAIL: the deploy did not name sw.js as unlisted"; bad=1; }
  # THE HOLE, PLANTED: the same shape as ledgerA - every changed path listed, index.html among them, as it is
  # in every real stamp - with the page's title changed as well while the id it just wrote is kept. Before
  # this fix that was skip=true and "every path this commit changed is listed": a green run that deployed
  # nothing, which is the failure this guard exists for.
  d=$(mk ledgerD); ledger_repo "$d"; s=$(ledger_stamp "$d" "$ALL")
  sed -i 's/<title>ORION<\/title>/<title>ORION 2<\/title>/' "$d/index.html"
  git -C "$d" add -A
  git -C "$d" -c user.name=ci -c user.email=dev@aethongroup.example commit -q --amend --no-edit
  s=$(git -C "$d" rev-parse HEAD)
  LEDGER=tools/build-stamps.json case_it false "a ledger stamp whose index.html changed beyond the id deploys" "$d" "$s"
  named=$(LEDGER=tools/build-stamps.json decide "$d" "$s" 2>&1 | grep -c 'index.html in this commit is not the file the ship wrote' || true)
  [ "$named" = "1" ] && echo "PASS self-test: the deploy names index.html and both hashes" \
    || { echo "SELF-TEST FAIL: the deploy did not name index.html and its hashes"; bad=1; }

  # CASE A AND CASE C ON THE REAL SHAPE. Tonight's ship 9d0b03d (build 6cdcd9311844) writes a page that
  # carries a meta build, a meta stamp and ten ?v= lines: a shape rule that strips only the build id refused
  # it by name, which is the mirror image of the hole this file was fixed for. The route is by hash now, so
  # the shape cannot matter - these two cases prove it on a page built from those exact lines.
  real_stamp(){ # <dir> <build id> <stamp number> -> commits and echoes the sha
    python3 - "$1" "$2" "$3" <<'PYREAL'
import json, os, subprocess, sys
d, bid, n = sys.argv[1], sys.argv[2], sys.argv[3]
page = ('<html><head>\n'
        '<meta name="build" content="%s">\n'
        '<meta name="stamp" content="orion-web-v%s">\n'
        '<link rel="manifest" href="manifest.webmanifest?v=%s">\n'
        '<link rel="icon" href="favicon-32.png?v=%s" sizes="32x32" type="image/png">\n'
        '<link rel="icon" href="favicon-16.png?v=%s" sizes="16x16" type="image/png">\n'
        '<link rel="icon" href="icon-256.png?v=%s" sizes="256x256" type="image/png">\n'
        '<link rel="apple-touch-icon" href="apple-touch-icon.png?v=%s">\n'
        '<script src="orion-open.js?v=%s"></script>\n'
        '<script src="wallmotion.js?v=%s"></script>\n'
        '<script src="orion-icons.js?v=%s"></script>\n'
        '<title>ORION</title>\n</head><body>%s</body></html>\n') % ((bid, n) + (n,) * 8 + (d,))
open(os.path.join(d, "index.html"), "w").write(page)
json.dump({"build": bid}, open(os.path.join(d, "build.json"), "w"))
files = ["boot.html", "build.json", "index.html", "manifest-files.json", "motion.html",
         "opening.html", "sw.js", "tools/build-stamps.json", "version.json"]
hashes = {}
for f in files:
    if f == "tools/build-stamps.json":
        continue
    p = os.path.join(d, f)
    if not os.path.exists(p):
        open(p, "w").write(f + "\n")
    hashes[f] = subprocess.run(["git", "-C", d, "hash-object", "--", f],
                               capture_output=True, text=True).stdout.strip()
rows = json.load(open(os.path.join(d, "tools/build-stamps.json")))
rows.append({"n": int(n), "build": bid, "by": "deploy", "at": "2026-01-02T00:00:00Z",
             "files": files, "hashes": hashes})
json.dump(rows, open(os.path.join(d, "tools/build-stamps.json"), "w"), indent=1)
PYREAL
    git -C "$1" add -A
    git -C "$1" -c user.name=ci -c user.email=dev@aethongroup.example commit -q -m "real shape stamp $2"
    git -C "$1" rev-parse HEAD
  }
  d=$(mk ledgerReal); ledger_repo "$d"; s=$(real_stamp "$d" 6cdcd9311844 565)
  LEDGER=tools/build-stamps.json case_it true "case A: the real ship's shape skips, by hash" "$d" "$s"
  sed -i 's|<title>ORION</title>|<title>ORION 2</title>|' "$d/index.html"
  s=$(ci_commit "$d" title-on-real-shape)
  LEDGER=tools/build-stamps.json case_it false "case C: a title change on that same real-shaped page refuses" "$d" "$s"
  named=$(LEDGER=tools/build-stamps.json decide "$d" "$s" 2>&1 | grep -c 'index.html in this commit is not the file the ship wrote' || true)
  [ "$named" = "1" ] && echo "PASS self-test: the refusal names index.html and both hashes" \
    || { echo "SELF-TEST FAIL: the refusal did not name index.html and its hashes"; bad=1; }
  # An entry with no hashes cannot answer the question at all, so it must not skip.
  d=$(mk ledgerE); ledger_repo "$d"; s=$(ledger_stamp "$d" "$ALL")
  python3 - "$d" <<'PYE'
import json, sys
p = sys.argv[1] + "/tools/build-stamps.json"
rows = json.load(open(p))
for r in rows:
    if r.get("build") == "v2":
        r.pop("hashes", None)
json.dump(rows, open(p, "w"), indent=1)
PYE
  s=$(ci_commit "$d" strip-hashes)
  LEDGER=tools/build-stamps.json case_it false "an entry that records no hashes deploys" "$d" "$s"
  # A ledger entry without a file list cannot answer, so the old rule must still decide: here a commit that only
  # moves the build id and the page's own id, which the list route skips.
  # A ledger entry without a file list cannot answer, so the old rule must still decide: here the commit only
  # moves the build id and the page's own id, and the ledger entry it names carries no files.
  d=$(mk ledgerC); mkdir -p "$d/tools"
  printf '[{"n":2,"build":"v2","by":"deploy","at":"2026-01-02T00:00:00Z"}]\n' > "$d/tools/build-stamps.json"
  git -C "$d" add -A; git -C "$d" -c user.name=ci -c user.email=dev@aethongroup.example commit -q -m ledger-no-files
  sed -i 's/"v1"/"v2"/' "$d/build.json"; sed -i 's/content="v1"/content="v2"/' "$d/index.html"
  git -C "$d" add -A
  s=$(git -C "$d" -c user.name=ci -c user.email=dev@aethongroup.example commit -q -m stamp-no-file-list; git -C "$d" rev-parse HEAD)
  LEDGER=tools/build-stamps.json case_it true "an entry with no file list falls back to the list route, which still skips a build-id stamp" "$d" "$s"
  LEDGER=
  rm -rf "$T" "$d2"
  [ "$bad" = 0 ] && { echo "deploy-guard-content: 14 cases"; exit 0; }
  exit 1
fi

while [ $# -gt 0 ]; do
  case "$1" in
    --stamp-files) STAMP_FILES=${2:?--stamp-files needs a grep -E alternation}; shift 2 ;;
    --ledger) LEDGER=${2:?--ledger needs a path inside the repo}; shift 2 ;;
    *) break ;;
  esac
done
decide "${1:?usage: deploy-guard-content.sh [--stamp-files RE] <repo> <sha>}" "${2:?usage: deploy-guard-content.sh [--stamp-files RE] <repo> <sha>}"
