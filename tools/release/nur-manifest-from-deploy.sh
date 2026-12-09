#!/usr/bin/env bash
# Take the Nur web manifest from the site being packaged, and refuse it unless the site agrees with it.
#
# Why this exists: nur-desktop/nur-files.json was a file a person updated by hand after a deploy. It was
# right for v103, the tree moved to v147, and the last step of a working Android pipeline stopped on a
# number nobody bumped. The manifest describes bytes that a deployment serves, so the deployment is the
# only thing that can answer for it. This script asks the site, then checks the answer against the site
# twice: the manifest's own totals against build.json, and every file's bytes against what is served.
#
# Usage: tools/release/nur-manifest-from-deploy.sh <site url> [--manifest PATH] [--sample N]
#   --manifest PATH  check this file instead of the one the site serves (this is how the negative
#                    branch is proved: a manifest whose stamp does not match the deployment must fail)
#   --sample N       verify only N files' bytes (default: all of them)
set -euo pipefail
SITE="${1:?usage: nur-manifest-from-deploy.sh <site url> [--manifest PATH] [--sample N]}"; shift
SITE="${SITE%/}"
MANIFEST=""; SAMPLE=0
while [ $# -gt 0 ]; do
  case "$1" in
    --manifest) MANIFEST="${2:?}"; shift 2 ;;
    --sample) SAMPLE="${2:?}"; shift 2 ;;
    *) echo "FAIL: unknown argument $1"; exit 2 ;;
  esac
done
fail() { echo "FAIL: $*"; exit 1; }
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT

curl -fsS "$SITE/build.json" -o "$TMP/build.json" || fail "$SITE/build.json did not answer, so the deployment cannot say what it is"
if [ -z "$MANIFEST" ]; then
  curl -fsSL "$SITE/nur-files.json" -o "$TMP/manifest.json" || fail "$SITE/nur-files.json did not answer; the deployment publishes no manifest of its own"
  MANIFEST="$TMP/manifest.json"
fi
[ -s "$MANIFEST" ] || fail "$MANIFEST is empty"

# The manifest has to describe this deployment and no other. A stamp that does not match is the exact
# failure that stopped the pipeline at its last step, so it stops here, before anything is packaged.
python3 - "$MANIFEST" "$TMP/build.json" <<'PY'
import json,sys,hashlib
man=json.load(open(sys.argv[1])); b=json.load(open(sys.argv[2]))
bad=[]
if (man.get('build') or {}).get('stamp') != b.get('stamp'): bad.append(f"the manifest is for {(man.get('build') or {}).get('stamp')} and the deployment is {b.get('stamp')}")
if man.get('count') != b.get('files'): bad.append(f"the manifest counts {man.get('count')} files and the deployment holds {b.get('files')}")
if man.get('bytes') != b.get('bytes'): bad.append(f"the manifest totals {man.get('bytes')} bytes and the deployment holds {b.get('bytes')}")
files=sorted(man.get('files') or [],key=lambda f:f['path'])
d=hashlib.sha256(''.join(f"{f['path']}\0{f['bytes']}\0{f['sha256']}\n" for f in files).encode()).hexdigest()
if d != b.get('digest'): bad.append(f"the manifest digests to {d} and the deployment says {b.get('digest')}")
if bad:
    print('FAIL: the manifest does not describe this deployment')
    for x in bad: print('  - '+x)
    sys.exit(1)
print(f"the manifest describes this deployment: {b.get('stamp')}, {b.get('files')} files, {b.get('bytes')} bytes, digest {d[:16]}")
PY

# And the bytes themselves, because a manifest that describes a tree the host does not serve is worse
# than no manifest at all. Redirects are followed: /index.html answers 308 to the site root, and a fetch
# that does not follow it returns a zero-byte body that reads as a corrupt file.
COUNT=$(python3 -c "import json,sys;print(len(json.load(open(sys.argv[1]))['files']))" "$MANIFEST")
LIMIT=$COUNT; [ "$SAMPLE" -gt 0 ] && LIMIT=$SAMPLE
BAD=0; CHECKED=0
while IFS=$'\t' read -r p want size; do
  [ "$CHECKED" -ge "$LIMIT" ] && break
  curl -fsSL "$SITE/$p" -o "$TMP/f" || { echo "FAIL: $SITE/$p did not answer"; BAD=$((BAD+1)); continue; }
  got=$(sha256sum "$TMP/f" | cut -d' ' -f1); gsize=$(stat -c%s "$TMP/f")
  if [ "$got" = "$want" ] && [ "$gsize" = "$size" ]; then CHECKED=$((CHECKED+1));
  else echo "FAIL: $p is served as $gsize bytes / $got, the manifest says $size / $want"; BAD=$((BAD+1)); fi
done < <(python3 -c "import json,sys;[print(f\"{f['path']}\t{f['sha256']}\t{f['bytes']}\") for f in json.load(open(sys.argv[1]))['files']]" "$MANIFEST")
[ "$BAD" = "0" ] || fail "$BAD file(s) did not match the manifest"
echo "every one of the $CHECKED file(s) checked came down as the manifest describes"

# The site's own manifest carries no pin - build.json is where a deployment says what it is - so the pin
# is written from build.json here. That is the field the Android gate reads, and the field that was
# missing when this manifest was forwarded by hand and stopped a working pipeline at its last step.
python3 - "$MANIFEST" "$TMP/build.json" "$TMP/nur-files.json" "$SITE" <<'PIN'
import json,sys
man=json.load(open(sys.argv[1])); b=json.load(open(sys.argv[2])); site=sys.argv[4]
man['build']={'stamp':b['stamp'],'files':b['files'],'bytes':b['bytes'],'digest':str(b['digest'])[:16]}
# The address the manifest was verified against, which is the address a run packaged. The Android
# gate holds the packaged site url to this field, so it must be the url the file came from and not
# build.json's immutable address: an alias and an immutable address serve the same app files, but
# they are not the same string. It was missing until 09 Dec, which left that check comparing the
# site to nothing.
man['deployment_url']=site
json.dump(man,open(sys.argv[3],'w'),indent=1); open(sys.argv[3],'a').write('\n')
print(f"pin written from build.json: {b['stamp']}, {b['files']} files, {b['bytes']} bytes, digest {str(b['digest'])[:16]}")
print(f"deployment url recorded: {site}")
PIN
cp "$TMP/nur-files.json" nur-desktop/nur-files.json
echo "installed the deployment's manifest as nur-desktop/nur-files.json"
