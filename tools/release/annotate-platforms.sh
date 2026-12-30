#!/bin/bash
# Write the platform set onto a release, so a draft that is missing a platform says so on the
# release itself instead of only in a log somebody has to go and read.
#
#   tools/release/annotate-platforms.sh <tag> [--repo owner/repo]
#
# Why: 2.6.14 carried a .deb, two .dmg and an AppImage with no .exe, and the only place that was
# visible was the run log of a leg nobody was watching. The publish gate refused to make it public,
# which is right, but a draft is what people read while they decide what to do next, and it said
# nothing. The block this writes is replaced in place on every run, so it is always the state of the
# tag rather than a growing pile of comments.
set -euo pipefail
# WHERE THIS SCRIPT LIVES, SO THE SIBLING IT CALLS IS FOUND. The install sentence is written by
# install-evidence.sh beside this file, and the call names it as $HERE/install-evidence.sh. Measured
# 2026-12-29 on run 52511000031: HERE was never defined, so under `set -u` the step died with
# "line 133: HERE: unbound variable" - the call site was added and the variable it leans on was not.
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
tag="${1:?usage: tools/release/annotate-platforms.sh <tag> [--repo owner/repo] [--dry-run]}"
repo=""
dry=no
# THE TAG IS CONSUMED BEFORE THE FLAGS ARE READ. This loop was `while [ $# -gt 1 ]` with the tag still in $1, so
# a flag in the LAST position was never read: measured 2026-12-29, `... ident-v2.2.101 --repo X --dry-run` shifted
# past --repo, found $# was 1, and stopped - the dry run edited the real release. A parser that silently ignores
# its last argument is how a flag that means "write nothing" writes.
shift
while [ $# -gt 0 ]; do
  case "$1" in
    --repo) repo="${2:-}"; shift 2 ;;
    --dry-run) dry=yes; shift ;;
    *) shift ;;
  esac
done

if ! gh release view "$tag" ${repo:+--repo "$repo"} --json assets,body > /tmp/rel.json 2>/dev/null; then
  echo "NO RELEASE: $tag does not exist, so there is no platform set to write"
  exit 0
fi

python3 - "$tag" "$(cd "$(dirname "$0")" && pwd)/products.json" <<'PY' > /tmp/block.md
import json, sys
rel = json.load(open('/tmp/rel.json'))
names = [a['name'] for a in rel.get('assets', [])]
# THE LIST SAYS WHAT THE RELEASE ACTUALLY HOLDS, WITH SIZES. Measured 2026-12-29: 28 workflows clobber a
# release asset and 19 of them write no body at all, so the page and the bytes can be one run apart. A name
# alone does not let a reader see that the asset they hold is the one on the page; a size does, and it costs
# nothing because it is already in the answer this script just read.
sizes = {a['name']: int(a.get('size') or 0) for a in rel.get('assets', [])}
if not names:
    sys.stderr.write('refused: %s carries no assets, so there is no set to write. An empty list is a fact '
                     'about the release, not something a body should say.\n' % sys.argv[1])
    raise SystemExit(4)
# The patterns are data, not a list kept here: tools/release/publish-platforms.sh asks the same question
# when it decides whether a release may go public, and two copies of it would let the block on the page
# and the decision to publish disagree. Adding a platform is a line in products.json.
data = json.load(open(sys.argv[2], encoding='utf-8'))
# The family's OWN suffixes, resolved exactly as the gate resolves them. This read the shared list alone until
# 2026-12-17, so the page said "mac: MISSING (-mac.sha256 not on the release)" for a family whose lane writes
# FORGE-macOS.sha256, said nothing at all about a web release carrying a zip and a tarball, and named android
# MISSING on every desktop release. A page written from a different rule than the one that decides to publish is
# the disagreement this file exists to prevent, and it was in this file.
family = sys.argv[1].split('-v')[0]
entry = data.get('release_platforms', {}).get(family)
own, declared = {}, None
if isinstance(entry, dict):
    declared = entry.get('platforms') or None
    own = {k: v for k, v in (entry.get('assets') or {}).items() if not k.startswith('_')}
elif isinstance(entry, list):
    declared = entry or None
plat = {k: v for k, v in data['platform_assets'].items() if not k.startswith('_')}
plat.update(own)
# An undeclared family has no set to read, so the shared list is all that can be said about it - and that is what
# gets said, rather than a block implying these are the family's own platforms.
groups = [(k, plat[k]) for k in declared if k in plat] if declared else [(k, v) for k, v in plat.items()]
lines = ['<!-- platform-set:start -->', 'Platforms on this release, read from its own assets:', '']
missing = []
for plat, pats in groups:
    found, absent = [], []
    for p in pats:
        # A list inside the list is one requirement with more than one accepted spelling: the checksum a lane
        # may write as <name>.apk.sha256 or <name>.sha256. Any one of them satisfies it, and the block names
        # them joined with "or" so a reader is never told a file is absent because of how it was spelled.
        alts = p if isinstance(p, list) else [p]
        hit = [n for n in names if any(n.endswith(a) for a in alts)]
        if hit:
            found.extend(hit)
        else:
            absent.append(' or '.join(a.lstrip('.') for a in alts))
    if absent:
        missing.append(plat)
        lines.append('- **%s: MISSING** (%s not on the release)' % (plat, ', '.join(absent)))
    else:
        named = ['%s (%s bytes)' % (n, format(sizes.get(n, 0), ',')) for n in sorted(set(found))]
        lines.append('- %s: %s' % (plat, ', '.join(named)))
if missing:
    # Not "cannot be published as it stands": a release MAY be public with a platform missing, when this
    # block names it (tools/release/publish-platforms.sh allows exactly that, and refuses when the block is
    # absent or stale). A sentence claiming it cannot be published would then be false on a public page.
    lines += ['', 'This release is incomplete: %s. A platform marked MISSING has no file on it yet.' % ', '.join(missing)]
else:
    lines += ['', 'Every platform this product builds for is on this release.']
lines.append('<!-- platform-set:end -->')
print('\n'.join(lines))
PY

python3 - /tmp/block.md <<'PY'
import json, re, sys
block = open(sys.argv[1], encoding='utf-8').read().rstrip('\n')
rel = json.load(open('/tmp/rel.json'))
body = rel.get('body') or ''
pat = re.compile(r'<!-- platform-set:start -->.*?<!-- platform-set:end -->', re.S)
if pat.search(body):
    body = pat.sub(lambda m: block, body)
else:
    body = (body.rstrip() + '\n\n' + block) if body.strip() else block
open('/tmp/body.md', 'w', encoding='utf-8').write(body + '\n')
PY

# THE INSTALL SENTENCE IS WRITTEN HERE, WHERE THE BODY IS FINAL - not on the create path. Measured 2026-12-29:
# LUCID 1.10.184 was re-published over a release that already existed, the create branch was skipped, and its
# body carried no install sentence at all while EON 1.12.38, a fresh cut, carried it. So the sentence's presence
# depended on whether the release happened to exist, which is a property of the run rather than of the artifact.
# This step runs after the body exists in both cases, so it is the one place that covers both. An .apk asset is
# the condition: a release with no APK installs nothing, and the rule is about bytes a person installs.
if python3 -c 'import json,sys; sys.exit(0 if any(a.get("name","").endswith(".apk") for a in json.load(open("/tmp/rel.json")).get("assets",[])) else 1)'; then
  VER=$(python3 - "$tag" <<'PYV'
import re, sys
m = re.search(r'-v(\d+(?:\.\d+)*)$', sys.argv[1])
print(m.group(1) if m else '')
PYV
)
  if [ -z "$VER" ]; then
    echo "FAIL: $tag carries an .apk but its tag names no version, so the install sentence cannot say what was measured"
    exit 1
  fi
  # A PROOF BRANCH STOOD HERE AND COULD NOT RUN: it read ${INSTALL_PROOF:-}, which nothing in this repository
  # writes. This annotates releases that are already published, so there is no run whose device could supply one
  # either. The sentence below is the one it always wrote.
  bash "$HERE/install-evidence.sh" --body /tmp/body.md --version "$VER" --not-measured || exit 1
fi

if [ "$dry" = yes ]; then
  echo "--- the block $tag would carry (dry run, nothing written) ---"
  cat /tmp/block.md
  exit 0
fi
gh release edit "$tag" ${repo:+--repo "$repo"} --notes-file /tmp/body.md >/dev/null
# A WRITE THAT IS NOT READ BACK IS A CLAIM. The body is fetched again and compared with what was sent, so a
# release whose edit silently did nothing cannot read as one that was annotated.
gh release view "$tag" ${repo:+--repo "$repo"} --json body --jq .body > /tmp/body-back.md 2>/dev/null || {
  echo "COULD-NOT-RUN: $tag was edited but its body could not be read back, so nothing here says the page changed"
  exit 3; }
if ! diff -q <(printf '%s\n' "$(cat /tmp/body.md)") <(printf '%s\n' "$(cat /tmp/body-back.md)") >/dev/null; then
  echo "COULD-NOT-RUN: $tag was written but reads back differently - the page and the block this script built disagree"
  exit 3
fi
echo "$tag now carries its platform set, read back from the API:"
cat /tmp/block.md
