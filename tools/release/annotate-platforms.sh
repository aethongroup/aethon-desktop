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
tag="${1:?usage: tools/release/annotate-platforms.sh <tag> [--repo owner/repo]}"
repo=""
while [ $# -gt 1 ]; do
  case "$1" in --repo) repo="$2"; shift 2 ;; *) shift ;; esac
done

if ! gh release view "$tag" ${repo:+--repo "$repo"} --json assets,body > /tmp/rel.json 2>/dev/null; then
  echo "NO RELEASE: $tag does not exist, so there is no platform set to write"
  exit 0
fi

python3 - "$tag" "$(cd "$(dirname "$0")" && pwd)/products.json" <<'PY' > /tmp/block.md
import json, sys
rel = json.load(open('/tmp/rel.json'))
names = [a['name'] for a in rel.get('assets', [])]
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
        lines.append('- %s: %s' % (plat, ', '.join(sorted(set(found)))))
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

gh release edit "$tag" ${repo:+--repo "$repo"} --notes-file /tmp/body.md >/dev/null
cat /tmp/block.md
