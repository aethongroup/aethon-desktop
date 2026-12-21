#!/usr/bin/env bash
# Every declared surface must be attributable from the host, and "names source_commit" is not enough to be that.
# The document read here must be the one the DEPLOY writes, and it has to say so: a document committed into the tree
# cannot name the commit it will be published in, because it does not exist yet when the file is written.
#
# Measured 2026-12-17, aethonforge: the host serves version.json naming 4c96fa19 and build.json naming f069528, and
# 4c96fa19 has no run on it at all. version.json is committed - the deploy published it, it did not produce it - and
# build.json is what the deploy wrote, carrying its own run_id. A check that accepted "names source_commit" would
# have blessed the committed copy and called a working surface a liar. So a document passes only when it names a
# commit AND names the run or the time it was written; a document that names a commit and no such marker is the
# committed copy until its owner proves otherwise, and is carried as debt.
#
# A document that names only a build id or a version cannot be tied to a run at all. On 2026-12-17 eight surfaces
# were in that state - a category, not a list of repairs, because nothing said which of them was supposed to be
# fixed. This makes it a list.
#
# Why this is not a mode of provenance-check.mjs: that check asks the host for the deployment AND the record for
# the run, and the host half needs a Cloudflare token. This half needs the surfaces file and a fetch and nothing
# else, so it runs where no credential exists and cannot be switched off by a missing token. It reads the same
# field that check reads (commit, with source_commit accepted), so the two cannot disagree about what counts.
#
# The debt list only shrinks. A surface listed there is named on every run and does not fail it. A surface that is
# not listed fails by name. An entry that has since started naming a commit is a stale entry and fails, so the
# change that fixes a surface takes it out of the list in the same commit - the same shape as
# defaulted-inputs-debt.txt, and for the same reason: an exemption nobody can outlive is an exemption nobody reads.
#
# usage: served-doc-commit.sh [--surfaces FILE] [--debt FILE] [--fetch 'curl -fsSL'] [--self-test]
# exit: 0 every surface names a commit or is carried; 1 a surface does not name one and is not carried, or a
#       carried entry is stale, or a surface answered and the answer was not a document; 3 nothing could be read.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 3
SURFACES=tools/ci/surfaces.json
DEBT=tools/ci/served-doc-commit-debt.txt
FETCH='curl -fsSL --max-time 20'
while [ $# -gt 0 ]; do
  case "$1" in
    --surfaces) SURFACES="$2"; shift 2 ;;
    --debt) DEBT="$2"; shift 2 ;;
    --fetch) FETCH="$2"; shift 2 ;;
    --self-test) SELFTEST=1; shift ;;
    *) echo "COULD-NOT-RUN: unknown argument $1"; exit 3 ;;
  esac
done
bad=0; cnr=0; blinds=0
ok() { echo "PASS $1"; }
no() { bad=$((bad+1)); echo "FAIL $1"; }
blind() { blinds=$((blinds+1)); echo "COULD-NOT-READ $1"; }
# A QUESTION THAT WAS NOT ASKED IS SAID OUT LOUD, NOT SKIPPED. A surface that names no page is not a surface
# whose page agrees with its document.
note() { echo "NOT-CHECKED $1"; }
carried() { echo "CARRIED $1"; }
# A READ THAT DID NOT HAPPEN IS NOT A DOCUMENT THAT DISAGREES. Measured 2026-12-21 on aethonforge: build.json
# answered a transient "fetch exit 22" at 16:58 and the check reported it in the same words it uses for a stale
# document, so a flake read as a finding - while the real finding, a live page declaring vfd7cc80 over a
# build.json still naming v735cbe8, read as nothing at all. Those are two different facts and they must not
# share a sentence: a fetch that failed is COULD-NOT-READ (exit 3 when it is the only problem), and a document
# that answered and is stale against the page is the finding.

# The commit a document names, or empty. A 40-hex sha under any of the three names this fleet uses; anything else
# is not a commit, and a build id is not one however much it looks like one.
doc_commit() { # doc_commit <json-text> -> prints the sha or nothing
  printf '%s' "$1" | python3 -c '
import json,re,sys
try: d=json.load(sys.stdin)
except Exception: sys.exit(0)
if not isinstance(d,dict): sys.exit(0)
for k in ("source_commit","commit","git_sha"):
    v=d.get(k)
    if isinstance(v,str) and re.fullmatch(r"[0-9a-f]{40}", v.strip()): print(v.strip()); sys.exit(0)
sys.exit(0)'
}

# Did the deploy write this document? A document the deploy produced names the run that wrote it or the time it
# wrote it; a document committed into the tree can name neither, because neither exists when the file is authored.
doc_written() { # doc_written <json-text> -> prints "run <id>" / "at <time>" / nothing
  printf '%s' "$1" | python3 -c '
import json,sys
try: d=json.load(sys.stdin)
except Exception: sys.exit(0)
if not isinstance(d,dict): sys.exit(0)
for k in ("run_id","generated","generatedAt","generated_at","built_at","commit_at","pins_at","updated","pageStamp"):
    v=d.get(k)
    if v not in (None,"",[]): print(("%s %s" % (k, v))[:60]); sys.exit(0)
sys.exit(0)'
}

# What the document names instead of a commit, for the reason line.
doc_shape() {
  printf '%s' "$1" | python3 -c '
import json,sys
try: d=json.load(sys.stdin)
except Exception: print("not JSON"); sys.exit(0)
if not isinstance(d,dict): print("not a JSON object"); sys.exit(0)
named=[k for k in ("build","version","versionName","stamp","id","fingerprint") if d.get(k)]
print("names " + (", ".join(named) if named else "nothing") + " and no commit")'
}

run_self_test() {
  tmp=$(mktemp -d)
  cat > "$tmp/stub.sh" <<'STUB'
#!/usr/bin/env bash
case "$1" in
  *good*) printf '{"build":"v1a2b3c4","source_commit":"0123456789abcdef0123456789abcdef01234567","generated":"2026-12-17T00:00:00Z"}' ;;
  *buildonly*) printf '{"build":"b2","version":"1.0.0"}' ;;
  *html*) printf '<!doctype html><html></html>' ;;
  *committed*) printf '{"build":"b3","source_commit":"0123456789abcdef0123456789abcdef01234567"}' ;;
  *written*) printf '{"build":"b4","source_commit":"0123456789abcdef0123456789abcdef01234567","run_id":"12345"}' ;;
  *dead*) exit 7 ;;
  *page-agree*) printf '<html><head><meta name="build" content="v1a2b3c4"></head></html>' ;;
  *page-disagree*) printf '<html><head><meta name="build" content="v9f8e7d6"></head></html>' ;;
  *page-nometa*) printf '<html><head></head></html>' ;;
esac
STUB
  chmod +x "$tmp/stub.sh"
  cat > "$tmp/surfaces.json" <<'J'
{"surfaces":[
 {"surface":"s-good","project":"p","repo":"o/r","doc":"https://x/good","page":""},
 {"surface":"s-buildonly","project":"p","repo":"o/r","doc":"https://x/buildonly","page":""},
 {"surface":"s-html","project":"p","repo":"o/r","doc":"https://x/html","page":""},
 {"surface":"s-nodoc","project":"","kind":"worker","repo":"o/r","doc":"","page":""},
 {"surface":"s-committed","project":"p","repo":"o/r","doc":"https://x/committed","page":""},
 {"surface":"s-written","project":"p","repo":"o/r","doc":"https://x/written","page":""}
]}
J
  printf 's-buildonly carried\ns-html carried\ns-nodoc carried\ns-committed carried\n' > "$tmp/debt-carried.txt"
  printf 's-buildonly carried\n' > "$tmp/debt-stale.txt"
  printf 's-good carried\n' > "$tmp/debt-good-stale.txt"
  # 1. the four shapes: one passes, three fail when nothing is carried
  out=$(bash "$0" --surfaces "$tmp/surfaces.json" --debt /dev/null --fetch "bash $tmp/stub.sh" 2>&1); rc=$?
  case "$out" in *"PASS s-good: the deploy wrote"*) ok "a deploy-written document naming a commit passes" ;; *) no "expected s-good to pass: $(echo "$out" | head -2 | tr '\n' ' ')" ;; esac
  case "$out" in *"FAIL s-committed:"*"may be the committed copy"*|*"FAIL s-committed:"*"committed document cannot know"*) ok "a document naming a commit and no deploy-time marker fails as a possible committed copy" ;; *) no "a committed-looking document was not refused" ;; esac
  case "$out" in *"PASS s-written:"*) ok "a document naming its run passes" ;; *) no "s-written did not pass" ;; esac
  [ "$rc" = 1 ] && ok "the three that do not name a commit fail the run (exit 1)" || no "expected exit 1, got $rc"
  case "$out" in *"FAIL s-buildonly:"*) ok "a document naming only a build fails by name" ;; *) no "s-buildonly was not named" ;; esac
  case "$out" in *"FAIL s-html:"*"not JSON"*) ok "an HTML 200 is not a document" ;; *) no "an HTML answer was not refused as not JSON" ;; esac
  case "$out" in *"FAIL s-nodoc:"*) ok "a surface that declares no document fails by name" ;; *) no "s-nodoc was not named" ;; esac
  # 2. carried entries are named and do not fail
  out=$(bash "$0" --surfaces "$tmp/surfaces.json" --debt "$tmp/debt-carried.txt" --fetch "bash $tmp/stub.sh" 2>&1); rc=$?
  case "$out" in *"CARRIED s-buildonly"*) ok "a carried surface is named" ;; *) no "a carried surface was not named" ;; esac
  [ "$rc" = 0 ] && ok "carried surfaces do not fail the run (exit 0)" || no "expected exit 0 with everything carried, got $rc"
  # 3. a carried surface that now names a commit is a stale entry
  out=$(bash "$0" --surfaces "$tmp/surfaces.json" --debt "$tmp/debt-good-stale.txt" --fetch "bash $tmp/stub.sh" 2>&1); rc=$?
  case "$out" in *"FAIL s-good:"*"stale"*) ok "a carried entry that now passes is a stale entry" ;; *) no "a stale entry was not named" ;; esac
  [ "$rc" = 1 ] && ok "a stale entry fails the run (exit 1)" || no "expected exit 1 on a stale entry, got $rc"
  # 4. a document that does not answer is COULD-NOT-READ, not a verdict about the document
  printf '{"surfaces":[{"surface":"s-dead","project":"p","repo":"o/r","doc":"https://x/dead"}]}' > "$tmp/surfaces-dead.json"
  out=$(bash "$0" --surfaces "$tmp/surfaces-dead.json" --debt /dev/null --fetch "bash $tmp/stub.sh" 2>&1); rc=$?
  case "$out" in *"COULD-NOT-READ s-dead:"*) ok "a document that answered nothing is named COULD-NOT-READ" ;; *) no "a failed fetch was not named COULD-NOT-READ: $(echo "$out" | grep -c 'FAIL')" ;; esac
  case "$out" in *"FAIL s-dead"*) no "a failed fetch was still reported as a FAIL about the document" ;; *) ok "a failed fetch is not reported as a failure of the document" ;; esac
  [ "$rc" = 3 ] && ok "a run whose only problem is an unread surface exits 3, not 0 and not 1" || no "expected exit 3 when the only problem is an unread document, got $rc"
  # and with a real failure present the exit stays 1, while the blind surface is still named
  printf '{"surfaces":[{"surface":"s-buildonly","project":"p","repo":"o/r","doc":"https://x/buildonly"},{"surface":"s-dead","project":"p","repo":"o/r","doc":"https://x/dead"}]}' > "$tmp/surfaces-mixed.json"
  out=$(bash "$0" --surfaces "$tmp/surfaces-mixed.json" --debt /dev/null --fetch "bash $tmp/stub.sh" 2>&1); rc=$?
  case "$out" in *"COULD-NOT-READ s-dead:"*) ok "the blind surface is named alongside the failures" ;; *) no "the blind surface vanished when failures were present" ;; esac
  [ "$rc" = 1 ] && ok "a real failure still exits 1" || no "expected exit 1 with failures present, got $rc"

  # 5. the page above the document: agrees, disagrees, unreadable, and no id at all
  printf '{"surfaces":[
   {"surface":"s-page-ok","project":"p","repo":"o/r","doc":"https://x/good","page":"https://x/page-agree"},
   {"surface":"s-page-bad","project":"p","repo":"o/r","doc":"https://x/good","page":"https://x/page-disagree"},
   {"surface":"s-page-blind","project":"p","repo":"o/r","doc":"https://x/good","page":"https://x/dead"},
   {"surface":"s-page-nometa","project":"p","repo":"o/r","doc":"https://x/good","page":"https://x/page-nometa"}
  ]}' > "$tmp/surfaces-page.json"
  out=$(bash "$0" --surfaces "$tmp/surfaces-page.json" --debt /dev/null --fetch "bash $tmp/stub.sh" 2>&1); rc=$?
  case "$out" in *"PASS s-page-ok: the page declares v1a2b3c4"*) ok "a page that declares the document's own id passes" ;; *) no "a agreeing page did not pass" ;; esac
  case "$out" in *"FAIL s-page-bad: the document is stale against the page"*) ok "a page declaring a different id than the document is the finding, named" ;; *) no "a stale document was not named against its page" ;; esac
  case "$out" in *"COULD-NOT-READ s-page-blind:"*) ok "a page that cannot be read is COULD-NOT-READ, not agreement" ;; *) no "an unreadable page was not named" ;; esac
  case "$out" in *"NOT-CHECKED s-page-nometa:"*) ok "a page that declares no id is said out loud, not skipped" ;; *) no "a page with no id was skipped silently" ;; esac
  [ "$rc" = 1 ] && ok "a stale document fails the run (exit 1)" || no "expected exit 1 when a document is stale against its page, got $rc"

  # 6. a fetch that cannot run at all is could-not-run, never a pass
  out=$(bash "$0" --surfaces "$tmp/surfaces.json" --debt /dev/null --fetch "definitely-not-a-command" 2>&1); rc=$?
  [ "$rc" = 3 ] && ok "a fetch command that cannot run exits 3, not 0 and not 1" || no "expected exit 3 when the fetch cannot run, got $rc"
  rm -rf "$tmp"
  echo; if [ "$bad" = 0 ]; then echo "self-test: every case behaved"; else echo "self-test: $bad case(s) behaved wrongly"; fi
  [ "$bad" = 0 ] || exit 1
  exit 0
}
if [ "${SELFTEST:-}" = 1 ]; then run_self_test; fi

[ -f "$SURFACES" ] || { echo "COULD-NOT-RUN: $SURFACES is missing, so no surface was read"; exit 3; }
command -v python3 >/dev/null || { echo "COULD-NOT-RUN: python3 is missing, so $SURFACES could not be parsed"; exit 3; }
is_carried() { [ -f "$DEBT" ] && grep -qE "^$1[[:space:]]" "$DEBT"; }

python3 - "$SURFACES" <<'PY' > /tmp/served-doc-surfaces.txt || exit 3
import json,re,sys
try: d=json.load(open(sys.argv[1]))
except Exception as e:
    print("COULD-NOT-RUN: %s is not JSON (%s)" % (sys.argv[1], e)); sys.exit(3)
for s in d.get('surfaces',[]):
    # The page a person opens for this surface. An explicit "page" wins; otherwise the document's own origin
    # is the page, because a surface's document is served by the same deployment as its page - that is what
    # makes the two comparable at all. Nothing is guessed from a product name.
    doc = s.get('doc','') or ''
    # "page" present and empty means the surface names no page on purpose; absent means derive it from the
    # document's own origin, which is the same deployment's page rather than a guess from a product name.
    page = s['page'] if 'page' in s else ''
    if 'page' not in s and doc:
        m = re.match(r'(https?://[^/]+)', doc)
        page = (m.group(1) + '/') if m else ''
    print("%s\t%s\t%s" % (s.get('surface',''), doc, page))
PY
[ -s /tmp/served-doc-surfaces.txt ] || { echo "COULD-NOT-RUN: $SURFACES declares no surface"; exit 3; }

while IFS=$'\t' read -r surface doc page; do
  [ -n "$surface" ] || continue
  if [ -z "$doc" ]; then
    if is_carried "$surface"; then carried "$surface: declares no document, so which build is live cannot be read from the host"
    else no "$surface: declares no document in $SURFACES, so which build is live cannot be read from the host"; fi
    continue
  fi
  out=$($FETCH "$doc" 2>/dev/null); rc=$?
  if [ "$rc" = 127 ]; then echo "COULD-NOT-RUN: the fetch command could not run, so $surface was not read"; exit 3; fi
  if [ "$rc" != 0 ] || [ -z "$out" ]; then
    # A fetch that failed says so, in its own word, and it is not a verdict about the document. Whether the
    # surface is carried does not make a read that did not happen readable.
    blind "$surface: $doc answered nothing (fetch exit $rc) - the read did not happen, so nothing is said about the document"
    continue
  fi
  # THE PAGE ABOVE THE DOCUMENT. A document can name a commit and still be the wrong build for the page it sits
  # under - measured on aethonforge 2026-12-21: the page declared vfd7cc80 over a build.json naming v735cbe8, so
  # the surface could not be traced to a commit for what it was actually serving. The read above says what the
  # deploy wrote; this says whether the page agrees with it. A page that cannot be read is COULD-NOT-READ and a
  # page that declares no id is NOT-CHECKED, because neither is agreement.
  if [ -n "$page" ]; then
    page_out=$($FETCH "$page" 2>/dev/null); prc=$?
    if [ "$prc" != 0 ] || [ -z "$page_out" ]; then
      blind "$surface: $page answered nothing (fetch exit $prc) - the page was not read, so whether it agrees with $doc was not measured"
    else
      docid=$(printf '%s' "$out" | python3 -c 'import json,sys
try: d=json.load(sys.stdin)
except Exception: print(""); raise SystemExit
print(d.get("id") or d.get("build") or "")' 2>/dev/null || true)
      pageid=$(printf '%s' "$page_out" | grep -o '<meta name="build" content="[^"]*"' | sed 's/.*content="//;s/"//' | head -1)
      # TWO NAMES FOR ONE BUILD ARE ONLY COMPARABLE WHEN THEY ARE THE SAME KIND OF NAME. Measured on the fleet
      # 2026-12-21: nur-bpc's document names 82c86dbc5fbe while its page declares nur-web-v279, and almahdy-store's
      # names v00c93f7 against almahdy-1.0.45 - a build id against a product version. Those are not a stale
      # document, they are two naming schemes, and calling them a disagreement would be a false finding that
      # teaches everyone to ignore the real one. So both sides must look like a build id; anything else is
      # NOT-CHECKED with both values named, which is a fact a person can act on.
      is_build_id() { printf '%s' "$1" | grep -qE '^(v?[0-9a-f]{7,})$'; }
      if [ -z "$pageid" ]; then
        note "$surface: the page $page declares no build id, so whether it agrees with $doc was not measured"
      elif [ -z "$docid" ]; then
        note "$surface: the page declares $pageid but $doc names no build id of its own, so there is nothing to compare it with"
      elif ! is_build_id "$pageid" || ! is_build_id "${docid#forge-}"; then
        note "$surface: the page declares $pageid and $doc names $docid - two kinds of name, so whether they disagree was not measured"
      elif [ -n "$docid" ] && [ "$pageid" != "$docid" ] && [ "$pageid" != "forge-$docid" ] && [ "$docid" != "forge-$pageid" ]; then
        no "$surface: the document is stale against the page - $doc names $docid while $page declares $pageid"
      else
        ok "$surface: the page declares $pageid, which is what $doc names"
      fi
    fi
  else
    note "$surface: names no page, so whether its document agrees with the page above it was not measured"
  fi
  sha=$(doc_commit "$out")
  if [ -n "$sha" ]; then
    wrote=$(doc_written "$out")
    if [ -z "$wrote" ]; then
      if is_carried "$surface"; then carried "$surface: $doc names commit ${sha:0:12} and nothing that says the deploy wrote it, so it may be the committed copy"
      else no "$surface: $doc names commit ${sha:0:12} and no run or time that says the deploy wrote it - a committed document cannot know the commit it will be published in"; fi
      continue
    fi
    if is_carried "$surface"; then no "$surface: $DEBT still carries this surface, and it now names commit ${sha:0:12} written by $wrote - a stale entry"; else ok "$surface: the deploy wrote $doc naming commit ${sha:0:12} ($wrote)"; fi
    continue
  fi
  shape=$(doc_shape "$out")
  if is_carried "$surface"; then carried "$surface: $doc $shape"
  else no "$surface: $doc $shape, so the surface cannot be tied to a run"; fi
done < /tmp/served-doc-surfaces.txt

echo
if [ "$bad" != 0 ]; then echo "served-doc-commit: $bad surface(s) above${blinds:+ and $blinds that could not be read}"; exit 1; fi
if [ "${blinds:-0}" != 0 ]; then echo "served-doc-commit: COULD-NOT-READ - $blinds surface(s) did not answer, so they were not measured. This is not a pass."; exit 3; fi
echo "served-doc-commit: every surface names a commit or is carried by $DEBT"; exit 0
