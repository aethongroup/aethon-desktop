#!/usr/bin/env bash
# A VERSION DOES NOT SHIP WITHOUT ITS CHANGELOG AND ITS COMPLETE ZIP, ON ANY PATH THAT SHIPS IT.
#
# The check existed and had no seat: release-artifacts.mjs refused CORTEX 5.162.44 for a missing changelog and
# a missing zip at 11:01Z, and the release had published at 07:55Z. A check that runs after the publish is a
# post-mortem. This is the one command every publishing path calls, before it publishes: it packs the zip, then
# refuses unless both artifacts exist.
#
# Usage:
#   tools/release/assert-release-artifacts.sh <tree> <out-dir> [--zip-prefix CORTEX] [--version V] [--site URL]
#   tools/release/assert-release-artifacts.sh cortex/site-src "$RUNNER_TEMP/artifacts"
#
# --site IS ONLY FOR THE WEB DEPLOY THAT PUBLISHES THE SITE ITSELF, and it exists to break a lock that is not a
# safety property. 2027-01-02: CORTEX's site deploy refused because 5.162.46 was not a release yet, and the
# release could not be cut because the chain's served-vs-committed precondition refuses while the site serves
# another repository's tree. The site waited for the release and the release waited for the site. When the site
# is measured as NOT this repository's tree, a site serving a foreign tree is strictly worse than a site serving
# the right tree with its pointer one number behind, so the site goes first and the sentence names both facts.
# The release paths do NOT pass --site and keep refusing: for them, a foreign site is the reason to stop.
#
# --plant is for the proof runs, and for nothing else: no-changelog moves the entry aside, no-zip skips packing.
# A planted run must fail here, and every caller refuses to publish when it is planted.
set -uo pipefail
TREE="${1:?tree}"; OUT="${2:?out dir}"; shift 2
PREFIX="CORTEX"; VERSION=""; PLANT=""; SITE=""
while [ $# -gt 0 ]; do
  case "$1" in
    --zip-prefix) PREFIX="$2"; shift 2;;
    --version) VERSION="$2"; shift 2;;
    --plant) PLANT="$2"; shift 2;;
    --site) SITE="$2"; shift 2;;
    *) echo "unknown argument: $1"; exit 2;;
  esac
done
mkdir -p "$OUT"
[ -n "$VERSION" ] || VERSION=$(node -p "require('./$TREE/package.json').version")
echo "release artifacts: $TREE at $VERSION, prefix $PREFIX"
case "$PLANT" in
  no-changelog)
    echo "PLANT: moving $TREE/CHANGELOG-v${VERSION}.md aside, so this release has no changelog"
    mv "$TREE/CHANGELOG-v${VERSION}.md" "$OUT/planted-changelog.md" ;;
  no-zip)
    echo "PLANT: the zip is deliberately not packed" ;;
  "") node tools/release/pack-source.mjs --tree "$TREE" --out "$OUT" --zip-prefix "$PREFIX" --version "$VERSION" ;;
  *) echo "unknown plant: $PLANT"; exit 2;;
esac
set +e
node tools/release/release-artifacts.mjs --tree "$TREE" --dir "$OUT" --version "$VERSION" --zip-prefix "$PREFIX"
RC=$?
set -e
if [ "$RC" != 0 ] && [ -n "$SITE" ]; then
  # IS THE SITE THIS REPOSITORY'S TREE? It answers with the commit its tree came from. A site that names no
  # commit from this checkout - because it names none at all, or names one this history does not contain - is
  # serving a tree this repository cannot describe, and the release cannot be cut against it.
  SERVED=$(curl -sS --max-time 20 "$SITE/version.json" 2>/dev/null || true)
  SCOMMIT=$(printf '%s' "$SERVED" | node -e 'let d="";process.stdin.on("data",c=>d+=c).on("end",()=>{try{console.log(JSON.parse(d).source_commit||"")}catch(e){console.log("")}})' 2>/dev/null || true)
  FOREIGN=""
  if [ -z "$SCOMMIT" ]; then
    FOREIGN="it names no source_commit at all"
  elif ! git cat-file -e "$SCOMMIT^{commit}" 2>/dev/null; then
    FOREIGN="it names source_commit $SCOMMIT, which this checkout does not contain"
  fi
  if [ -n "$FOREIGN" ]; then
    echo "PROCEEDING: ${VERSION:-the version this tree carries} is not a release yet (the sentence above), and the site at $SITE is not this repository's tree - $FOREIGN."
    echo "  A site serving a foreign tree is strictly worse than a site serving the right tree with its pointer one number behind, and the release cannot be cut while the site serves a foreign tree, so the site goes first here."
    echo "  Nothing is bypassed: this decides whether the publish is ALLOWED, not what the tree contains, and the post-deploy readers still carry the verdict."
    exit 0
  fi
  echo "REFUSING: ${VERSION:-the version this tree carries} is not a release yet, and $SITE already serves this repository's tree ($SCOMMIT), so there is no foreign tree for this deploy to repair. Cut the release first."
fi
exit $RC
