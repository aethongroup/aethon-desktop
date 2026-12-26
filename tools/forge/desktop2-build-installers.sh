#!/usr/bin/env bash
# The FORGE Linux installer build, moved out of forge-desktop2.yml on 2026-12-26.
#
# GitHub refuses a workflow when one expression value exceeds 21,000 characters, and a `run:` value that
# carries an expression is one expression: this body was 22,560 characters inside the YAML, over the cap, so
# the workflow could not be parsed and every dispatch of it would have been refused with "Exceeded max
# expression length 21000". The same trap had already shut alhayat-room-behaviours.yml at 27,769.
#
# The caller passes FORGE_REPO, MATRIX_FLAG and MATRIX_NAME as environment values; the commands below are
# byte-for-byte the ones that were in the workflow. tools/ci/workflow-expression-cap.py states the cap and
# measures this file's caller.
set -e
# The source is forge-desk-src in this repository, the same directory the macOS leg and
# forge-main-source-check.yml build from. This job used to curl a Google Drive id instead.
# That id began answering with a sign-in page (923,118 bytes of accounts.google.com HTML),
# tar failed, no installer was produced, and the "|| true" on the copy turned the failure
# into a green run with no .deb for eight days. Nothing here is allowed to fail quietly.
test -f forge-desk-src/package.json || { echo "forge-desk-src is missing from this checkout"; exit 1; }
mkdir -p work out
cp -r forge-desk-src/. work/
# The one shared updater log, beside main.js in the package.
cp tools/desktop/shell/updatelog.cjs work/updatelog.cjs
# The uninstall cleanup is shared: one file under tools/release/nsis that every
# product's build/installer.nsh includes, so the fix lands once and not per product.
test -f tools/release/nsis/uninstall-cleanup.nsh || { echo 'the shared uninstall cleanup is missing from this checkout'; exit 1; }
cp tools/release/nsis/uninstall-cleanup.nsh work/build/uninstall-cleanup.nsh
# FORGE's page ships from aethonforge.pages.dev; the copy in this repo is whatever someone last
# refreshed it to (369,973 bytes, and no build stamp in it at all), while the live page is a
# different size and shape. A package is only current if it wraps what the site serves now, so
# fetch it here, once per build, and record which site build it was: the stamp out of the page's
# own meta tag and the sha256 of the exact bytes wrapped. Both are printed, and both go into the
# package as app/BUILD-STAMP.json, so "is this app current?" is two printed values compared.
# The package used to take exactly two files from the site - index.html and sw.js - plus the i18n
# packs from a separate tarball, and everything else from forge-desk-src/app in this repo. On 13 Dec
# the resulting package asked for six files it did not contain: /datum-mark.svg,
# /datum-mark-mono-dark.svg, /forge-open.js, /fonts/plex-arabic-400.woff2, /films/b-poster.png and
# /films/b-512.mp4. All six are in the payload and all six answer 200 on the site, so the DATUM mark,
# the Arabic font and the opening film failed to load in every desktop build while the site served
# them. A list of files somebody remembered is the defect: the whole app directory comes from the
# payload now, laid over the repo's copy so nothing the desktop needs (ota.js) is dropped, and the
# row below refuses the build if any of the six is absent again.
# THE PACK FAMILY THE TREE PRODUCES, NOT A FAMILY NOBODY CUTS.
# This asked for `forge-payload-v$VER-desktop.tar.gz`. Nothing in either repository creates that
# family - FORGE's own scripts/deploy-from-payload.sh says so at line 16: "nothing in either
# repository creates that family: the newest one was cut by hand, with no producer in the tree" -
# so the step could only ever fail, and on 2026-12-22 run 51157029869 it did: "FAIL: the desktop
# payload for forge-payload-v1.0.57 could not be downloaded". A consumer asking for a name nothing
# creates is the same defect as a pin pointing at a tree nobody builds. The producer that exists is
# forge-web-release.yml, which cuts forge-web-v<build> with a descriptor naming its version, its
# source commit and its build, plus a tarball of the public tree and SHA256SUMS.txt over every
# asset - the same family scripts/deploy-from-payload.sh deploys the site from, so the wrapper and
# the page are one artifact rather than two that agree by convention.
#
# THE VERSION PICKS THE PACK, NOT THE OTHER WAY ROUND. Several packs exist and the descriptor is the
# only thing that says which product version a build carries, so the tag is chosen by reading the
# descriptors newest-first and matching the version this run derived. A pack naming a different
# version is not a fallback: wrapping 1.0.56's bytes under 1.0.57 is the defect this step exists to
# prevent, and an empty match refuses rather than reaching for the newest pack.
rm -rf /tmp/pkjson && mkdir -p /tmp/pkjson
PACK=""
NEWEST_PACK_VERSION=""
SCANNED=0
PAGE_STOP=0
# PAGES, NOT --limit. `gh release list --limit 100` reads the hundred newest releases and the packs
# are not in that window: measured 2026-12-22 at 22:43, forge-web-v9f397b3 (published 19:55 the same
# evening) sits on page 2, because tonight's fleet published past it. A resolver that looked only at
# the newest page would have found no pack for 1.0.57 and reported the version gap as the cause.
for page in 1 2 3 4 5; do
  TAGS=$(gh api "repos/${FORGE_REPO}/releases?per_page=100&page=$page" \
           --jq '.[] | select(.draft|not) | select(.tag_name|startswith("forge-web-v")) | .tag_name' 2>/dev/null || true)
  [ -n "$TAGS" ] || continue
  while IFS= read -r t; do
    [ -n "$t" ] || continue
    SCANNED=$((SCANNED + 1))
    gh release download "$t" --repo ${FORGE_REPO} --pattern "$t.json" --dir /tmp/pkjson --clobber >/dev/null 2>&1 || continue
    v=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("version",""))' "/tmp/pkjson/$t.json" 2>/dev/null || true)
    [ -n "$NEWEST_PACK_VERSION" ] || NEWEST_PACK_VERSION="$t says version ${v:-nothing}"
    if [ "$v" = "$VER" ]; then PACK="$t"; break; fi
  done <<< "$TAGS"
  PAGE_STOP=$page
  [ -n "$PACK" ] && break
done
if [ -z "$PACK" ]; then
  # SAY WHETHER IT STOPPED LOOKING. "None of the packs" and "none of the packs I read before I
  # stopped" are different facts: the first says the version has no bytes, the second says the
  # search was too short - and tonight the pack for 1.0.57 was already on page 2, so the next
  # fleet speed-up would turn this refusal into a lie about the version rather than about the
  # search. Both are refusals; only one of them is a statement about the product.
  echo "FAIL: no forge-web-v<build> release's descriptor names version $VER among the $SCANNED pack(s) read across $((PAGE_STOP)) page(s) of the release list, which is where this search stopped looking rather than the end of the family. The newest pack reads: ${NEWEST_PACK_VERSION:-none was readable}. Nothing was built."
  echo "      If $VER's pack was cut earlier than the pages read, raise the page bound in this step rather than changing the version."
  exit 1
fi
echo "the pack for $VER is $PACK, chosen by its descriptor rather than by its tag"
ok=0
for a in 1 2 3 4 5; do
  if gh release download "$PACK" --repo ${FORGE_REPO} --pattern "$PACK.tar.gz" --pattern 'SHA256SUMS.txt' --dir /tmp/pl --clobber; then ok=1; break; fi
  echo "pack download attempt $a failed; retrying in 15s"; sleep 15
done
test "$ok" = "1" || { echo "FAIL: the web pack $PACK could not be downloaded, so the package would carry the repo's copy of the app rather than the bytes the site serves"; exit 1; }
# VERIFY THE ARTIFACT THIS STEP UNPACKS, BY ITS OWN LINE. The sums file covers every asset of the
# release - the zip and the descriptor too - and checking it whole fails on files this step never
# downloaded: measured 2026-12-22 on run 51165291333, "forge-web-v9f397b3.json: FAILED open or read"
# and "forge-web-v9f397b3.zip: FAILED open or read", which read as a corrupt pack when it was a
# check asking about bytes nobody fetched. One line, one file, and a refusal if the line is absent.
SUM=$(grep -E "[[:space:]]\*?$PACK\.tar\.gz$" /tmp/pl/SHA256SUMS.txt | head -1 || true)
test -n "$SUM" || { echo "FAIL: $PACK's SHA256SUMS.txt carries no line for $PACK.tar.gz, so the tarball this step unpacks has no stated digest and cannot be verified"; exit 1; }
( cd /tmp/pl && printf '%s\n' "$SUM" | sha256sum -c - ) || { echo "FAIL: the $PACK.tar.gz digest does not match the one $PACK's own SHA256SUMS.txt states, so this is not the pack it claims to be"; exit 1; }
rm -rf /tmp/plx && mkdir -p /tmp/plx && tar xzf "/tmp/pl/$PACK.tar.gz" -C /tmp/plx
test -f /tmp/plx/index.html || { echo "FAIL: $PACK carries no index.html at the root of its tree, so there is nothing to wrap"; exit 1; }
cp -a /tmp/plx/. work/app/
# (the pack tarball's root is the public tree itself; the old payload laid its files under app/)
for f in datum-mark.svg datum-mark-mono-dark.svg forge-open.js fonts/plex-arabic-400.woff2 films/b-poster.png films/b-512.mp4; do
  test -s "work/app/$f" || { echo "FAIL: the packaged app carries no $f, so the window would ask for a file the package does not hold"; exit 1; }
done
echo "app files in the package: $(find work/app -type f | wc -l), payload overlaid on the repo copy"
# The pack set is fetched, not inherited from the repo copy: forge-desk-src/app carries no
# i18n/ directory at all, so 1.0.18 shipped a page that offers 98 languages with no packs
# behind them. 1.0.16 of the set carries the 98 locale packs the site serves, en.json and
# ar.json among them, plus the 97 app packs under apps/ that hold the template names.
# The runner shares GitHub's anonymous rate limit, and run 48252269333 died on a 403 from it
# while fetching this asset, so the download is retried instead of failing the release.
ok=0
for a in 1 2 3 4 5; do
  if gh release download packs-forge-1.0.17 --repo ${FORGE_REPO} --pattern 'packs.tar.gz' --pattern 'packs.tar.gz.sha256' --pattern 'manifest.json' --dir /tmp/pk --clobber; then ok=1; break; fi
  echo "pack set download attempt $a failed; retrying in 15s"; sleep 15
done
test "$ok" = "1" || { echo "FAIL: the pack set could not be downloaded from its release"; exit 1; }
(cd /tmp/pk && sha256sum -c packs.tar.gz.sha256)
rm -rf /tmp/pkx && mkdir -p /tmp/pkx && tar xzf /tmp/pk/packs.tar.gz -C /tmp/pkx
rm -rf work/app/i18n && mkdir -p work/app/i18n && cp -a /tmp/pkx/. work/app/i18n/
# A count read through a pipe is a measurement only if the read worked: with the directory
# missing, wc answers 0 and this row blamed the payload for a path that was not there.
PACKS=$(ls work/app/i18n/*.json 2>/dev/null | wc -l)
test -d work/app/i18n || { echo "COULD-NOT-RUN: work/app/i18n is not here, so the pack count was not read - this is not a finding about the payload"; exit 3; }
test "$PACKS" = "98" || { echo "FAIL: the pack set does not carry 98 json packs (found $PACKS)"; exit 1; }
test -d work/app/i18n/apps || { echo "FAIL: the pack set carries no apps/ packs, so the template names have no translation"; exit 1; }
node tools/packs/packs.mjs --manifest /tmp/pk/manifest.json --dir work/app/i18n
echo "packs in the app: $(ls work/app/i18n/*.json | wc -l) locales, $(ls work/app/i18n/apps/*.json | wc -l) app packs"
SHELL_STAMP=$(sed -n 's/.*<meta name="build" content="\([^"]*\)".*/\1/p' work/app/index.html | head -1)
test -n "$SHELL_STAMP" || { echo "FAIL: the fetched page carries no build stamp, so the package cannot say which site build it holds"; exit 1; }
SHELL_SHA=$(sha256sum work/app/index.html | cut -d' ' -f1)
SHELL_BYTES=$(stat -c%s work/app/index.html)
echo "fetch: $SITE -> $SHELL_BYTES byte index.html, shell stamp $SHELL_STAMP, sha256 $SHELL_SHA"
# Carried to the publish job, which writes the identity document from these two values. Written
# where they are measured, not re-derived later: a second reading of the site would describe the
# page as it is at publish time rather than the page that went into these bytes.
printf 'shell_stamp=%s\npack_tag=%s\n' "$SHELL_STAMP" "$PACK" >> "$GITHUB_OUTPUT"
printf '{"site":"%s","stamp":"%s","index_sha256":"%s","index_bytes":%s,"fetched_at":"%s"}\n' "$SITE" "$SHELL_STAMP" "$SHELL_SHA" "$SHELL_BYTES" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > work/app/BUILD-STAMP.json
(cd work && npm install)
node -e "const f='work/package.json';const j=JSON.parse(require('fs').readFileSync(f,'utf8'));j.version=process.env.VER;j.homepage='https://github.com/aethongroup/aethon-desktop';j.author={name:'DATUM',email:'hello@aethongroup.pages.dev'};j.build.linux.maintainer='DATUM <hello@aethongroup.pages.dev>';require('fs').writeFileSync(f,JSON.stringify(j,null,2));console.log('packaging version '+j.version)"
# Read it back before three minutes of building. On 12 Dec run 48934918129 the write above put
# process.env.VER into work/package.json, and VER was empty because the constant it came from had
# been deleted that hour; JSON.stringify drops an undefined key, so the packaged package.json had
# no version at all and electron-builder died with "Please specify 'version' in the package.json"
# on both legs. The guard at the top of this job could not see it: it compares the tree before the
# build, and this is the build's own file. A write with no read-back is a write nobody checked.
test -n "${VER:-}" || { echo "FAIL: VER is empty in this step, so the packaged version would be absent rather than wrong"; exit 1; }
PKG_VER=$(python3 -c "import json;print(json.load(open('work/package.json')).get('version') or '')")
test -n "$PKG_VER" || { echo "FAIL: work/package.json carries no version after the write, so electron-builder would be asked to package a nameless build"; exit 1; }
test "$PKG_VER" = "$VER" || { echo "FAIL: work/package.json says $PKG_VER and this run derived $VER"; exit 1; }
echo "packaged version reads back as $PKG_VER, which is the version this run derived"
node -e "const fs=require('fs');const v=require('./work/package.json').version;fs.writeFileSync('work/app/version.json',JSON.stringify({product:'FORGE',version:v,commit:process.env.GITHUB_SHA||'',built_at:new Date().toISOString()},null,1));console.log('version.json written for '+v)"

# Windows only: 25.1.8 carries a fixed-size read of the per-user Programs path in
# templates/nsis/multiUser.nsh, which only a first install reaches, and what it does is die at
# 0xC0000005 in System.dll+0x1581 before the app is written. Upstream fixed it in 26.12.0. The
# Linux leg keeps the builder it had: this defect is the Windows NSIS template, and a version bump
# nobody measured is a change nobody can attribute.
if [ "${MATRIX_FLAG}" = "--win" ]; then
  (cd work && npm install --no-save --no-audit --no-fund electron-builder@26.18.0 2>&1 | tail -2)
  test -f "$GITHUB_WORKSPACE/gate-common/nsis-template-guard.sh" || { echo "FAIL: gate-common/nsis-template-guard.sh is not in the tree this run checked out, so the NSIS template is unguarded and this build must not proceed"; exit 1; }
  bash "$GITHUB_WORKSPACE/gate-common/nsis-template-guard.sh" work/node_modules/app-builder-lib/templates/nsis/multiUser.nsh
  # GH_TOKEN is unset for the packer on purpose: electron-builder reads it, decides it should
  # generate update info for a release, and dies in createUpdateInfoTasks with "Cannot read
  # properties of null (reading 'channel')" - which is what failed both legs of run 48776246232
  # the moment the step was given a token for the pack-set download. The token stays in the
  # environment for the download and is removed for the build.
  (cd work && env -u GH_TOKEN npx --no-install electron-builder ${MATRIX_FLAG} --publish never)
else
  (cd work && env -u GH_TOKEN npx --yes electron-builder@25.1.8 ${MATRIX_FLAG} --publish never)
fi
ls -l work/dist
# The package has to carry the bytes that were fetched, not the ones the tree held: prove it by
# reading the page back out of the asar and comparing it to the fetch, and print both numbers.
# || true is load-bearing: without it a failed glob ends the step here under set -e, and the
# run reports exit 2 with no FAIL line saying why (first run of this check, 48215229689).
# electron-builder can put the app in an app.asar or leave it as a plain resources/app
# directory, and FORGE's config has asar disabled ("asar usage is disabled" in the build
# log). Read the page out of whichever layout the package actually has, print which one it
# was, and only then compare: the first version of this check assumed the asar and failed a
# good package with "no app.asar ... cannot be read back" (run 48215596666).
RES=$(ls -d work/dist/*-unpacked/resources 2>/dev/null | head -1 || true)
test -n "$RES" || { echo "FAIL: no *-unpacked/resources under work/dist, so the package cannot be read back"; ls -l work/dist; exit 1; }
ASAR=$(ls "$RES"/app.asar 2>/dev/null | head -1 || true)
if [ -n "$ASAR" ]; then
  echo "package layout: app.asar ($ASAR)"
  rm -rf rb && npx --yes @electron/asar extract "$ASAR" rb
  PAGE=rb/app/index.html
else
  echo "package layout: plain resources/app, no app.asar"
  PAGE="$RES/app/app/index.html"
fi

# Every relative require in the packaged main.js must resolve inside the package. build.files
# here is an allowlist, and on 12 December it did not name updatelog.cjs while main.js required
# it: the same defect LUCID's mac lane caught, one site gate away from shipping. The check runs
# on the package, not on work/, because work/ is where the copy lands and the allowlist is what
# decides whether it travels.
node tools/desktop/shell/check-package-requires.mjs --selftest
PKGDIR=rb; [ -n "$ASAR" ] || PKGDIR="$RES/app"
node tools/desktop/shell/check-package-requires.mjs "$PKGDIR" --lane forge-desktop2
test -f "$PAGE" || { echo "FAIL: the package carries no app/index.html at $PAGE"; find "$RES" -name index.html | head -5; exit 1; }
GOT=$(sha256sum "$PAGE" | cut -d' ' -f1)
echo "packaged app/index.html sha256 $GOT (fetched $SHELL_SHA, stamp $SHELL_STAMP, from $PAGE)"
test "$GOT" = "$SHELL_SHA" || { echo "FAIL: the package does not carry the page that was fetched"; exit 1; }
# The same question about the version, asked of the artifact rather than the build directory: a
# packaged app that names a different version than its installer is the "surfaces disagree" defect
# inside one download. Read from the extracted package, not from work/app, because work/app is what
# the build was told and the package is what a user gets.
PAPP=$(dirname "$PAGE")/version.json
test -f "$PAPP" || { echo "FAIL: the packaged app carries no version.json at $PAPP, so the download cannot say which version it is"; exit 1; }
PVER=$(python3 -c "import json;print(json.load(open('$PAPP')).get('version') or '')")
test "$PVER" = "$VER" || { echo "FAIL: the packaged app names version '$PVER' and this run derived $VER"; exit 1; }
echo "the packaged app names version $PVER, which is what this run derived and what its installer is called"
case "${MATRIX_NAME}" in
  win) cp work/dist/*.exe out/ ;;
  linux) cp work/dist/*.AppImage out/; cp work/dist/*.deb out/ ;;
esac
# A SIDECAR FOR EVERY FILE, not only a SHA256SUMS.txt for the set. Every other family publishes
# <file>.sha256 and the release gate requires one as part of what a platform is, so forge-desktop was
# the one family judged on whether a file exists. Written from the files themselves, in the same
# format the other lanes write (the digest alone), so a reader that knows one family knows this one.
# THE DOCUMENT IS WRITTEN WHERE THE PAGE WAS MEASURED, AND IT RIDES WITH THE ARTIFACT.
# It used to be written in the publish job from the installers job's outputs, and that shape only
# works when one run both builds and publishes. FORGE's cuts are two runs - one builds, one publishes
# the bytes that passed the run check - so on 2026-12-23 the publish job found no stamp, said
# "COULD-NOT-RUN: this run did not build", and forge-desktop-v1.0.59 published with no document at
# all: the exact state the document exists to prevent, arrived at by following the rule.
# Written into out/ rather than beside it, and inside the single `out/*` artifact path rather than as a
# second path entry: two path entries move the archive's root to their common parent, so the carry
# publish would unpack out/out/*.exe and find no installer. SHELL_STAMP and PACK are the values this
# step measured from the page it packaged, still in scope here.
C='${MATRIX_NAME}'
node tools/release/desk-identity.mjs --product forge --container "$C" \
  --build "$SHELL_STAMP" --version "$VER" --commit "$GITHUB_SHA" --harness-commit "$GITHUB_SHA" \
  --payload "$PACK" --out "out/build-identity-$C.json" \
  || { echo "FAIL: the identity document for $C could not be written"; exit 1; }
cat "out/build-identity-$C.json"
for f in out/*; do
  case "$f" in *.sha256|*SHA256SUMS.txt) continue ;; esac
  sha256sum "$f" | awk '{print $1}' > "$f.sha256"
  echo "sidecar: $f.sha256 $(cat "$f.sha256")"
done
ls -l out
