#!/usr/bin/env bash
# A CHANGE TO lucid-desk-src IS NOT LIVE UNTIL A PAYLOAD IS CUT. This build checks out main, and it
# still asserts every shell file it packages against the payload manifest - so a fix that is on main
# and not in the payload is not in the app. It failed that way three times on 10 December: the row was
# right, the app it measured was old. Cut a payload, then build. The assertion is deliberate; do not
# relax it, read it.
set -e
# Every value read out of a JSON file on a Windows runner ends its line with CRLF, and a path, a tag or a
# hash with a trailing carriage return is not that path, tag or hash: a check that compared one read that
# way reported 260 files missing from a tarball that held every one of them (run 48573182999). One reader,
# used everywhere, so the class cannot come back one call site at a time.
jqr() { jq -r "$@" | tr -d '\r'; }

# --self-test drives the refusals that stand before packaging, in preview-payload mode where the payload
# comes from a directory instead of a release: the mode's own two refusals, the manifest's identity, and
# whether the tarball is the one the manifest names. Everything after those reads a real payload and runs
# electron-builder (the per-file hash comparisons, the packaged-app probes, the installer and publish
# gates), so it is not reachable here and is not claimed.
if [ "${1:-}" = "--self-test" ]; then
  SELF=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")
  ST=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so nothing was driven"; exit 3; }
  trap 'rm -rf "$ST"' EXIT
  cases=0; bad=0
  badrow() { echo "SELF-TEST FAIL: $*"; }
  rundir() { local d="$1"; shift; ( cd "$d" && "$@" ); }
  row() { # <name> <want rc> <must appear> <command...>
    local name="$1" want="$2" text="$3"; shift 3
    cases=$((cases+1))
    local out rc=0
    out=$("$@" 2>&1) || rc=$?
    if [ "$rc" -ne "$want" ]; then badrow "$name: exited $rc, wanted $want - $(printf '%s' "$out" | tail -3)"; bad=$((bad+1)); return 0; fi
    case "$out" in
      *"$text"*) echo "PASS self-test: $name (exit $rc, said: $text)" ;;
      *) badrow "$name: exited $rc but never said '$text' - $(printf '%s' "$out" | tail -3)"; bad=$((bad+1)) ;;
    esac
  }

  mkdir -p "$ST/r1/lucid-desk-src"
  row "preview payload mode with no payload directory" 1 "preview payload mode with no payload directory" \
    rundir "$ST/r1" env LUCID_PREVIEW_PAYLOAD=1 bash "$SELF"
  mkdir -p "$ST/payload"
  row "preview payload mode with no expected site" 1 "preview payload mode with no expected site" \
    rundir "$ST/r1" env LUCID_PREVIEW_PAYLOAD=1 LUCID_PAYLOAD_DIR="$ST/payload" bash "$SELF"

  # The app and the agent are in place, so the payload directory is the next thing that can refuse.
  mkdir -p "$ST/r2/lucid-desk-src" "$ST/r2/lucid-desk-agent-src/src"
  : > "$ST/r2/lucid-desk-agent-src/src/index.js"
  row "a payload directory with no manifest" 1 "the payload artifact carries no lucid-payload-manifest.json" \
    rundir "$ST/r2" env LUCID_PREVIEW_PAYLOAD=1 LUCID_PAYLOAD_DIR="$ST/payload" LUCID_EXPECT_SITE=https://lucid.example \
      PAYLOAD_TAG=v73 bash "$SELF"

  # A manifest that arrived truncated: jq reads nothing at all, which is the case the guard exists for.
  printf 'not json at all\n' > "$ST/payload/lucid-payload-manifest.json"
  row "a manifest jq prints nothing for" 1 "nothing was compared: jq printed nothing for /tmp/manifest.json" \
    rundir "$ST/r2" env LUCID_PREVIEW_PAYLOAD=1 LUCID_PAYLOAD_DIR="$ST/payload" LUCID_EXPECT_SITE=https://lucid.example \
      PAYLOAD_TAG=v73 bash "$SELF"
  printf '{"payload_tag":"some-other-tag","assets":{"desktop":{"name":"lucid-desktop.tar.gz","sha256":"deadbeef"}}}\n' \
    > "$ST/payload/lucid-payload-manifest.json"
  row "a manifest that belongs to another tag" 1 "the manifest does not belong to v73" \
    rundir "$ST/r2" env LUCID_PREVIEW_PAYLOAD=1 LUCID_PAYLOAD_DIR="$ST/payload" LUCID_EXPECT_SITE=https://lucid.example \
      PAYLOAD_TAG=v73 bash "$SELF"

  printf '{"payload_tag":"v73","assets":{"desktop":{"name":"lucid-desktop.tar.gz","sha256":"deadbeef"}}}\n' \
    > "$ST/payload/lucid-payload-manifest.json"
  row "a payload directory that carries no tarball" 1 "the payload artifact does not carry lucid-desktop.tar.gz" \
    rundir "$ST/r2" env LUCID_PREVIEW_PAYLOAD=1 LUCID_PAYLOAD_DIR="$ST/payload" LUCID_EXPECT_SITE=https://lucid.example \
      PAYLOAD_TAG=v73 bash "$SELF"
  printf 'not the tarball the manifest names\n' > "$ST/payload/lucid-desktop.tar.gz"
  row "a tarball that is not the one the manifest names" 1 "the payload tarball is not the one the manifest names" \
    rundir "$ST/r2" env LUCID_PREVIEW_PAYLOAD=1 LUCID_PAYLOAD_DIR="$ST/payload" LUCID_EXPECT_SITE=https://lucid.example \
      PAYLOAD_TAG=v73 bash "$SELF"

  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad of $cases case(s) did not behave"; exit 1; fi
  echo "self-test: $cases/$cases - the entry refusals fire from a fixture; the payload and probe refusals need a build and are not claimed"
  exit 0
fi

# DIAGNOSTIC BUILD. A diagnostic is the shipping build with exactly one setting changed, and it must
# never reach a release: with LUCID_DIAG_ONECLICK=1 the electron-builder call gains
# -c.nsis.oneClick=true and the upload section is skipped entirely, so a throwaway cannot become
# someone's download. Nothing else is changed here, because a build with two changes tells us
# nothing about which one did it.
DIAG_ONECLICK="${LUCID_DIAG_ONECLICK:-0}"
[ "$DIAG_ONECLICK" = "1" ] && echo "DIAG BUILD: oneClick=true, no tag, no release, no upload - this installer is a throwaway"
# A payload measured against a preview site is not a release payload: it carries a web tree production
# does not serve yet. Such a build exists to be measured, so it is structurally unable to reach a
# release - the tag section refuses below - and the payload's own recorded site is checked against the
# site this build was told to expect, so a preview payload cannot be fed to a production build or the
# reverse without the mismatch being named.
PREVIEW_PAYLOAD="${LUCID_PREVIEW_PAYLOAD:-0}"
PAYLOAD_DIR="${LUCID_PAYLOAD_DIR:-}"
if [ "$PREVIEW_PAYLOAD" = "1" ]; then
  echo "PREVIEW PAYLOAD BUILD: the payload comes from $PAYLOAD_DIR, expected site $LUCID_EXPECT_SITE; this build cannot tag or release"
  test -n "$PAYLOAD_DIR" || { echo "FAIL: preview payload mode with no payload directory"; exit 1; }
  test -n "${LUCID_EXPECT_SITE:-}" || { echo "FAIL: preview payload mode with no expected site, so there is nothing to check the payload's site against"; exit 1; }
fi
cp -r lucid-desk-src work
# The desk agent is what actually operates the machine, and the shell spawns it from resources/agent.
# Copied in here rather than referenced from outside the app dir: electron-builder resolves
# extraResources against the project dir, and a path that reaches outside it is a build that works
# in the repo and fails in the packaging step. Missing agent is a failed build, not a shell that
# ships without its hands.
# This build checks out the gate branch, which carries the app source and not the agent. Take the
# agent from main the same way the workflow already takes tools from main, rather than pushing a
# second copy of it onto the gate branch where the two could drift.
if [ ! -d lucid-desk-agent-src ]; then
  git fetch --depth=1 origin main >/dev/null 2>&1 || { echo "FAIL: could not fetch main to take the desk agent from it"; exit 1; }
  git checkout origin/main -- lucid-desk-agent-src || { echo "FAIL: main has no lucid-desk-agent-src to take"; exit 1; }
fi
cp -r lucid-desk-agent-src work/agent || { echo "FAIL: the desk agent tree is not here, so the shell would ship without the part that operates the machine"; exit 1; }
rm -rf work/agent/test work/agent/.github
test -f work/agent/src/index.js || { echo "FAIL: work/agent/src/index.js is missing after the copy"; exit 1; }
# THE DIRECTORY ABOUT TO BE PACKAGED IS WHERE A NAMED PATH THAT IS ABSENT IS A DEFECT AND NOTHING EXCUSES IT.
# electron-builder warns and packages without it, so the build stays green and the product ships without the thing.
# The tree half of this gate allows a path a build copies; here the copy has already happened, so the answer is read
# where it counts. Only extraResources and extraFiles: the payload carries the files its own manifest lists, and the
# payload guards beside this call answer for those.
if [ ! -f tools/ci/electron-resources-exist.mjs ]; then
  git fetch --depth=1 origin main >/dev/null 2>&1 || { echo "FAIL: could not fetch main to take the packaged-path gate from it"; exit 1; }
  git checkout origin/main -- tools/ci/electron-resources-exist.mjs || { echo "FAIL: main has no packaged-path gate to take"; exit 1; }
fi
node tools/ci/electron-resources-exist.mjs --dir work --keys extraResources,extraFiles || { echo "FAIL: the package about to be built names a resource that is not in work/, so electron-builder would warn and ship without it"; exit 1; }
# Take the verified v73 payload from its own release and prove the bytes before packaging.
MANIFEST="$PAYLOAD_TAG"
if [ "$PREVIEW_PAYLOAD" = "1" ]; then
  cp "$PAYLOAD_DIR/lucid-payload-manifest.json" /tmp/manifest.json || { echo "FAIL: the payload artifact carries no lucid-payload-manifest.json"; exit 1; }
else
  curl -fsSL --retry 6 --retry-all-errors --retry-delay 5 -o /tmp/manifest.json "https://github.com/$REPO/releases/download/$MANIFEST/lucid-payload-manifest.json"
fi
_jq_payload_tag="$(jqr .payload_tag /tmp/manifest.json || true)"
[ -n "${_jq_payload_tag}" ] || { echo "FAIL: nothing was compared: jq printed nothing for /tmp/manifest.json"; exit 1; }
test "$_jq_payload_tag" = "$MANIFEST" || { echo "FAIL: the manifest does not belong to $MANIFEST"; exit 1; }
DESK_NAME=$(jqr '.assets.desktop.name' /tmp/manifest.json)
DESK_SHA=$(jqr '.assets.desktop.sha256' /tmp/manifest.json)
if [ "$PREVIEW_PAYLOAD" = "1" ]; then
  cp "$PAYLOAD_DIR/$DESK_NAME" /tmp/payload.tar.gz || { echo "FAIL: the payload artifact does not carry $DESK_NAME"; exit 1; }
else
  curl -fsSL --retry 6 --retry-all-errors --retry-delay 5 -o /tmp/payload.tar.gz "https://github.com/$REPO/releases/download/$MANIFEST/$DESK_NAME"
fi
echo "payload: $DESK_NAME expected sha256 $DESK_SHA"
_got_tmp_payload_tar_gz="$(sha256sum /tmp/payload.tar.gz | cut -d' ' -f1 || true)"
[ -n "${_got_tmp_payload_tar_gz}" ] || { echo "FAIL: nothing was compared: /tmp/payload.tar.gz gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${DESK_SHA:-}" ] || { echo "FAIL: nothing was compared: DESK_SHA is empty, so /tmp/payload.tar.gz had nothing to be compared against"; exit 1; }
test "$_got_tmp_payload_tar_gz" = "$DESK_SHA" || { echo "FAIL: the payload tarball is not the one the manifest names"; exit 1; }
# The manifest records the site it was packed against. In preview mode that URL must be the one this
# build expects, because the whole point of the payload is which web tree it carries: a production
# payload built here would produce an installer whose shell is not what the preview showed, and a
# preview payload built against production would ship a shell nobody measured.
SITE_AT_PACK=$(jqr '.site_url_at_pack // empty' /tmp/manifest.json)
if [ "$PREVIEW_PAYLOAD" = "1" ]; then
  test "$SITE_AT_PACK" = "$LUCID_EXPECT_SITE" || { echo "FAIL: the payload was packed against '${SITE_AT_PACK:-nothing}' and this build expects '$LUCID_EXPECT_SITE', so the shell in it is not the tree this build is meant to measure"; exit 1; }
  echo "payload site: $SITE_AT_PACK (matches the expected site)"
else
  test -z "$SITE_AT_PACK" -o "$SITE_AT_PACK" != "$LUCID_EXPECT_SITE" -o -z "${LUCID_EXPECT_SITE:-}" || { echo "FAIL: this build was told to expect $LUCID_EXPECT_SITE and the payload was packed against $SITE_AT_PACK"; exit 1; }
  echo "payload site at pack time: ${SITE_AT_PACK:-not recorded}"
fi
rm -rf /tmp/p && mkdir -p /tmp/p && tar xzf /tmp/payload.tar.gz -C /tmp/p
# The manifest and the tarball are two records of one payload, and they disagreed: the manifest named
# agent-client.js with its hash while the tarball did not carry it, because make-payload.mjs tars a
# hardcoded list (package.json, preload.js, main.js, www) instead of the files it staged. A build that
# trusts the manifest then packages a shell that dies at require. So every file the manifest names must
# be in the tarball, checked here rather than discovered by a blank window.
_missing=""
# jq on Windows writes CRLF, and a path with a trailing carriage return is not a path: every key
# read that way looked missing while the extraction held every one of them (run 48573182999).
for _f in $(jq -r '.desktop_files | keys[]' /tmp/manifest.json | tr -d '\r'); do
  [ -e "/tmp/p/$_f" ] || _missing="$_missing $_f"
done
test -z "$_missing" || { echo "FAIL: the payload manifest names files the desktop tarball does not carry:$_missing";
  echo "  what is in /tmp/p:"; ls -la /tmp/p 2>&1 | head -8;
  echo "  what the tarball holds:"; tar tzf /tmp/payload.tar.gz 2>&1 | head -6;
  echo "  the manifest keys:"; jqr '.desktop_files | keys[]' /tmp/manifest.json | head -6;
  exit 1; }
echo "payload tarball carries every one of the $(jqr '.desktop_files | keys | length' /tmp/manifest.json) file(s) the manifest names"
rm -rf work/www && cp -a /tmp/p/www work/www
# The payload's package.json is the only copy of what ships. Until now a second copy inside
# lucid-desk-src overwrote it, so the packaged file was never the payload's file: the shipped
# author differed from the payload's and a hash check on it failed for a reason nobody could
# see. One source, checked by hash the way main.js and preload.js already are. The version the
# tag claims is now the payload's version, checked here instead of written in by the build.
_jq_version="$(jqr .version /tmp/manifest.json || true)"
[ -n "${_jq_version}" ] || { echo "FAIL: nothing was compared: jq printed nothing for /tmp/manifest.json"; exit 1; }
test "$_jq_version" = "$VERSION" || { echo "FAIL: the payload carries version $(jqr .version /tmp/manifest.json), not $VERSION"; exit 1; }
cp /tmp/p/package.json work/package.json
_got_work_package_json="$(sha256sum work/package.json | cut -d' ' -f1 || true)"
_want_work_package_json="$(jqr '.desktop_files["package.json"]' /tmp/manifest.json || true)"
[ -n "${_got_work_package_json}" ] || { echo "FAIL: nothing was compared: work/package.json gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_package_json}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/package.json"; exit 1; }
test "$_got_work_package_json" = "$_want_work_package_json" || { echo "FAIL: work/package.json is not the payload's package.json"; exit 1; }
(cd work && npm install)
# The shell must come from the same payload as the web tree. The gate on the updater's test
# hooks lives in main.js; a shell taken from the gate branch would ship the ungated one.
cp /tmp/p/main.js work/main.js && cp /tmp/p/preload.js work/preload.js
# agent-client.js is required by main.js and listed in the payload's package.json files, but nothing
# copied it into work/: the payload tarball carries it, the manifest records its hash, and the packaged
# app did not have it - so main.js died at require('./agent-client') before any window existed. That is
# the "no app window" both Windows runs stalled on (48567417819, 48568482325) and 48569826387 named.
cp /tmp/p/agent-client.js work/agent-client.js || { echo "FAIL: the payload carries no agent-client.js, so the shell would require a file that is not there"; exit 1; }
_got_work_agent_client_js="$(sha256sum work/agent-client.js | cut -d' ' -f1 || true)"
_want_work_agent_client_js="$(jq -r '.desktop_files["agent-client.js"] // empty' /tmp/manifest.json | tr -d '\r')"
# updatelog.cjs is required by main.js the same way, and the payload carries it because products.json
# desktop.files names it. The packer's allowlist and this leg's copy list are two lists; the guard
# derives what main.js requires so the second cannot fall behind the first silently.
cp /tmp/p/updatelog.cjs work/updatelog.cjs || { echo "FAIL: the payload carries no updatelog.cjs, so the shell would require a file that is not there"; exit 1; }
_got_work_updatelog_cjs="$(sha256sum work/updatelog.cjs | cut -d' ' -f1 || true)"
_want_work_updatelog_cjs="$(jq -r '.desktop_files["updatelog.cjs"] // empty' /tmp/manifest.json | tr -d '\r')"
[ -n "$_got_work_updatelog_cjs" ] || { echo "FAIL: nothing was compared: work/updatelog.cjs gave no hash"; exit 1; }
[ -n "$_want_work_updatelog_cjs" ] || { echo "FAIL: the manifest carries no hash for updatelog.cjs"; exit 1; }
test "$_got_work_updatelog_cjs" = "$_want_work_updatelog_cjs" || { echo "FAIL: work/updatelog.cjs is not the payload's updatelog.cjs"; exit 1; }

# apply-update.cjs is required by main.js the same way updatelog.cjs is, and for the same reason: it is the file
# that hands the install over and brings the app back. It was added to main.js on 2026-12-23 and this script did
# not carry it, so the linux leg refused with "FAIL apply-update.cjs is loaded by main.js but is not in the
# package" - the check doing its job on a file the packaging list had not caught up with.
cp /tmp/p/apply-update.cjs work/apply-update.cjs || { echo "FAIL: the payload carries no apply-update.cjs, so the shell would require a file that is not there"; exit 1; }
_got_work_apply_update_cjs="$(sha256sum work/apply-update.cjs | cut -d' ' -f1 || true)"
_want_work_apply_update_cjs="$(jqr '.desktop_files["apply-update.cjs"]' /tmp/manifest.json || true)"
[ -n "${_got_work_apply_update_cjs}" ] || { echo "FAIL: nothing was compared: work/apply-update.cjs gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_apply_update_cjs}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/apply-update.cjs"; exit 1; }
test "$_got_work_apply_update_cjs" = "$_want_work_apply_update_cjs" || { echo "FAIL: work/apply-update.cjs is not the payload's apply-update.cjs"; exit 1; }

[ -n "$_got_work_agent_client_js" ] || { echo "FAIL: nothing was compared: work/agent-client.js gave no hash"; exit 1; }
[ -n "$_want_work_agent_client_js" ] || { echo "FAIL: the manifest carries no hash for agent-client.js"; exit 1; }
test "$_got_work_agent_client_js" = "$_want_work_agent_client_js" || { echo "FAIL: work/agent-client.js is not the payload's agent-client.js"; exit 1; }
_got_work_main_js="$(sha256sum work/main.js | cut -d' ' -f1 || true)"
_want_work_main_js="$(jqr '.desktop_files["main.js"]' /tmp/manifest.json || true)"
[ -n "${_got_work_main_js}" ] || { echo "FAIL: nothing was compared: work/main.js gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_main_js}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/main.js"; exit 1; }
test "$_got_work_main_js" = "$_want_work_main_js" || { echo "FAIL: work/main.js is not the gated shell from the payload"; exit 1; }
_got_work_preload_js="$(sha256sum work/preload.js | cut -d' ' -f1 || true)"
_want_work_preload_js="$(jqr '.desktop_files["preload.js"]' /tmp/manifest.json || true)"
[ -n "${_got_work_preload_js}" ] || { echo "FAIL: nothing was compared: work/preload.js gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_preload_js}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/preload.js"; exit 1; }
test "$_got_work_preload_js" = "$_want_work_preload_js" || { echo "FAIL: work/preload.js is not the payload preload"; exit 1; }
grep -q "app.isPackaged === true" work/main.js || { echo "FAIL: the shell carries no isPackaged gate"; exit 1; }
_got_work_www_index_html="$(sha256sum work/www/index.html | cut -d' ' -f1 || true)"
_want_work_www_index_html="$(jqr '.desktop_files["www/index.html"]' /tmp/manifest.json || true)"
[ -n "${_got_work_www_index_html}" ] || { echo "FAIL: nothing was compared: work/www/index.html gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_www_index_html}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/www/index.html"; exit 1; }
test "$_got_work_www_index_html" = "$_want_work_www_index_html" || { echo "FAIL: payload index.html is not the expected payload"; exit 1; }
_got_work_www_app_js="$(sha256sum work/www/app.js | cut -d' ' -f1 || true)"
_want_work_www_app_js="$(jqr '.desktop_files["www/app.js"]' /tmp/manifest.json || true)"
[ -n "${_got_work_www_app_js}" ] || { echo "FAIL: nothing was compared: work/www/app.js gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_www_app_js}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/www/app.js"; exit 1; }
test "$_got_work_www_app_js" = "$_want_work_www_app_js" || { echo "FAIL: payload app.js is not the expected payload"; exit 1; }
_got_work_www_styles_css="$(sha256sum work/www/styles.css | cut -d' ' -f1 || true)"
_want_work_www_styles_css="$(jqr '.desktop_files["www/styles.css"]' /tmp/manifest.json || true)"
[ -n "${_got_work_www_styles_css}" ] || { echo "FAIL: nothing was compared: work/www/styles.css gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_www_styles_css}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/www/styles.css"; exit 1; }
test "$_got_work_www_styles_css" = "$_want_work_www_styles_css" || { echo "FAIL: payload styles.css is not the v73 payload"; exit 1; }
_got_work_www_lucid_device_js="$(sha256sum work/www/lucid-device.js | cut -d' ' -f1 || true)"
_want_work_www_lucid_device_js="$(jqr '.desktop_files["www/lucid-device.js"]' /tmp/manifest.json || true)"
[ -n "${_got_work_www_lucid_device_js}" ] || { echo "FAIL: nothing was compared: work/www/lucid-device.js gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_www_lucid_device_js}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/www/lucid-device.js"; exit 1; }
test "$_got_work_www_lucid_device_js" = "$_want_work_www_lucid_device_js" || { echo "FAIL: payload lucid-device.js is not the v73 payload"; exit 1; }
test "$(grep -c 'ab-dot' work/www/lucid-device.js)" -ge 1 || { echo "FAIL: the payload device file carries no ab-dot: the window dots are not in this build"; exit 1; }
_got_work_www_sw_js="$(sha256sum work/www/sw.js | cut -d' ' -f1 || true)"
_want_work_www_sw_js="$(jqr '.desktop_files["www/sw.js"]' /tmp/manifest.json || true)"
[ -n "${_got_work_www_sw_js}" ] || { echo "FAIL: nothing was compared: work/www/sw.js gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_www_sw_js}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/www/sw.js"; exit 1; }
test "$_got_work_www_sw_js" = "$_want_work_www_sw_js" || { echo "FAIL: payload sw.js is not the v73 payload"; exit 1; }
_got_work_www_i18n_js="$(sha256sum work/www/i18n.js | cut -d' ' -f1 || true)"
_want_work_www_i18n_js="$(jqr '.desktop_files["www/i18n.js"]' /tmp/manifest.json || true)"
[ -n "${_got_work_www_i18n_js}" ] || { echo "FAIL: nothing was compared: work/www/i18n.js gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_www_i18n_js}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/www/i18n.js"; exit 1; }
test "$_got_work_www_i18n_js" = "$_want_work_www_i18n_js" || { echo "FAIL: payload i18n.js is not the v73 payload"; exit 1; }
# The three trees must be the same bytes. LUCID's app trees were synced by copying only the
# files that changed and drifted: the v64 cut regressed 97 files to pre-rename copies while the
# web tree was current. A name-level comparison would not have said so; this one does.
WEB_NAME=$(jqr '.assets.web.name' /tmp/manifest.json)
WEB_SHA=$(jqr '.assets.web.sha256' /tmp/manifest.json)
if [ "$PREVIEW_PAYLOAD" = "1" ]; then
  cp "$PAYLOAD_DIR/$WEB_NAME" /tmp/webpayload.tar.gz || { echo "FAIL: the payload artifact does not carry $WEB_NAME"; exit 1; }
else
  curl -fsSL --retry 6 --retry-all-errors --retry-delay 5 -o /tmp/webpayload.tar.gz "https://github.com/$REPO/releases/download/$MANIFEST/$WEB_NAME"
fi
_got_tmp_webpayload_tar_gz="$(sha256sum /tmp/webpayload.tar.gz | cut -d' ' -f1 || true)"
[ -n "${_got_tmp_webpayload_tar_gz}" ] || { echo "FAIL: nothing was compared: /tmp/webpayload.tar.gz gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${WEB_SHA:-}" ] || { echo "FAIL: nothing was compared: WEB_SHA is empty, so /tmp/webpayload.tar.gz had nothing to be compared against"; exit 1; }
test "$_got_tmp_webpayload_tar_gz" = "$WEB_SHA" || { echo "FAIL: the web payload is not the one the manifest names"; exit 1; }
rm -rf /tmp/wp && mkdir -p /tmp/wp && tar xzf /tmp/webpayload.tar.gz -C /tmp/wp
node tools/release/tree-parity.mjs --web /tmp/wp --app work/www --allow native.js || { echo "FAIL: the packaged web is not the served web, byte for byte"; exit 1; }
# This is the sw.js cache version of the payload in hand, not the app version: a stale
# number here fails the build on the next line, so it is written from the payload's own
# sw.js instead of being typed in.
echo "$(grep -oE 'const C = "v[0-9a-z]+"' work/www/sw.js | grep -oE 'v[0-9a-z]+' | head -1)" > work/expected-web.txt
node -e "const fs=require('fs');const v=require('./work/package.json').version;fs.writeFileSync('work/www/version.json',JSON.stringify({product:'LUCID',version:v,commit:process.env.GITHUB_SHA||'',built_at:new Date().toISOString()},null,1));console.log('version.json: '+fs.readFileSync('work/www/version.json','utf8').replace(/\\s+/g,' '))"
WEB=$(cat work/expected-web.txt)
grep -qF "const C = \"$WEB\"" work/www/sw.js || { echo "FAIL: bundled web is not the expected build"; exit 1; }
# The line above compares the payload's www against the payload's own sw.js, which is a tautology: it
# can only fail if the tarball is internally inconsistent, and it passes a payload that is a month
# old. So the payload is also measured against what the site is serving right now. A desktop build
# that packages an older web than the live site ships an old product under a new version number, and
# nobody sees it - which is exactly how Windows ended up at 1.9.97 while web and Linux were 1.10.5.
# In preview mode "what the site serves" is the preview, because that is the tree this build is meant
# to measure. Reading production there would fail a correct preview build - production does not serve
# the change yet, which is the whole reason the preview exists.
#
# The site is chosen, not defaulted. This line used to give MEASURE_SITE a production default and then
# overwrite it on the next line unless the build was a preview, so a preview build with no
# LUCID_EXPECT_SITE would have compared its payload against production - the one comparison preview
# mode exists to avoid - and called a correct preview a failure.
if [ "$PREVIEW_PAYLOAD" = "1" ]; then
  MEASURE_SITE="${LUCID_EXPECT_SITE:-}"
  [ -n "$MEASURE_SITE" ] || { echo "COULD NOT MEASURE: PREVIEW_PAYLOAD=1 and LUCID_EXPECT_SITE is unset, so there is no site to compare the payload against"; exit 3; }
else
  MEASURE_SITE=https://lucid-aethon.pages.dev
fi
# THE CUT ASKS THE TREE, AND THE SITE IS REPORTED RATHER THAN GATED - the same decision that moved the build legs on
# 2026-12-26, applied here because this script was the second copy of that comparison and the copy that did not move.
# A cut that waits for the live site to serve the payload closes a loop: the site may not serve a version no desktop
# release carries, and the release cannot be cut until the site serves it. Measured on run 52007264033, this line's
# own words: "FAIL: the payload carries web v294accd but https://lucid-aethon.pages.dev serves v709d86f - a desktop
# build from this payload would ship an older web under a new version". The site-vs-app question is not dropped: the
# apk-behind-sites gate asks it after the fact and goes red honestly until the site moves.
node tools/release/stamp-fresh.mjs --payload "$WEB" --tree-file lucid-web/sw.js || exit $?
# THE SITE IS READ WITH curl, AND A MISSING curl READS AS "nothing readable" - which is a sentence about the
# site, printed by a machine that never asked it. Asserted here, where the read happens, so a machine without it
# says so instead of reporting the site as unreadable.
command -v curl >/dev/null 2>&1 || { echo "COULD NOT MEASURE: no curl on this machine, so what $MEASURE_SITE serves was not read"; exit 3; }
LIVE_WEB=$(curl -fsSL --retry 3 --retry-all-errors -m 30 "$MEASURE_SITE/version.json" 2>/dev/null | jqr '.build // empty' || true)
echo "web in this payload: $WEB; this tree derives $(grep -oE 'const C = "v[0-9a-z]+"' lucid-web/sw.js | head -1 | grep -oE 'v[0-9a-z]+'); $MEASURE_SITE serves: ${LIVE_WEB:-nothing readable} (reported, not gated)" 
python3 tools/release/visible-check.py --selftest >/dev/null || { echo "FAIL: the rename checker cannot fail, so its verdict is not evidence"; exit 1; }
python3 tools/release/visible-check.py work/www || { echo "FAIL: visible uppercase AETHON in the packaged web"; exit 1; }
grep -rq DATUM work/www || { echo "FAIL: packaged web does not say DATUM"; exit 1; }
test -f work/www/lucid-open-360.mp4 && test -f work/www/lucid-open-512.mp4 || { echo "FAIL: the opening films are missing"; exit 1; }
grep -q '__lucidOtaState' work/www/index.html || { echo "FAIL: the update hook is missing"; exit 1; }
cd work
# The icon this package names has to exist. electron-builder does not fail on a missing one - it
# packages Electron's default - so on 11 December every LUCID desktop build carried the framework's
# mark. The same gate runs in the shared release path; this lane calls it until LUCID moves onto it.
IG=0; node ../tools/release/icon-gate.mjs --package . || IG=$?
case "$IG" in 0) ;; *) echo "FAIL: the icon this build names is missing or unusable (exit $IG) - packaging it would ship Electron's default icon"; exit "$IG" ;; esac
EB_FLAGS="--win nsis --x64 --publish never"
# electron-builder refuses the pair outright ("allowToChangeInstallationDirectory makes sense only
# for assisted installer"), so the one-click shape is oneClick plus dropping the directory picker -
# which is exactly EON's nsis block, the control that installs 8 of 8.
if [ "$DIAG_ONECLICK" = "1" ]; then EB_FLAGS="$EB_FLAGS -c.nsis.oneClick=true -c.nsis.allowToChangeInstallationDirectory=false"; fi
echo "electron-builder: $EB_FLAGS"
# 25.1.8 carries a fixed-size read of the per-user Programs path in templates/nsis/multiUser.nsh. Only a
# first install reaches that block, and what it does is die at 0xC0000005 in System.dll+0x1581 before the app
# is written - which is the crash 1.9.97 shipped with. Upstream fixed it in 26.12.0; the guard below reads the
# template this run actually resolved, not the version string.
npm install --no-save --no-audit --no-fund electron-builder@26.18.0 2>&1 | tail -2
test -f ../gate-common/nsis-template-guard.sh || { echo "FAIL: gate-common/nsis-template-guard.sh is not in the tree this run checked out, so the NSIS template is unguarded and this build must not proceed"; exit 1; }
bash ../gate-common/nsis-template-guard.sh node_modules/app-builder-lib/templates/nsis/multiUser.nsh
# Which /D form this payload parses, said out loud for whoever has to call it. electron-builder 26.12.0 and
# later parse /D themselves and keep the quotes, so a host must pass it UNQUOTED; 25.x reads it with
# StdUtils.GetParameter, which strips quotes, so a path with a space needs them. Get that wrong and the
# installer runs, exits 0, and leaves the old version in place - the shape the hub's self-update test hit on
# 17 December. ident's lane classifies this per payload for the same reason; LUCID did not, so nothing here
# could tell a caller which convention its own installer wants. It exits 3 when the template carries neither
# form, which is a failure rather than a default.
DFORM=$(bash ../gate-common/nsis-template-guard.sh --classify node_modules/app-builder-lib/templates/nsis/multiUser.nsh) \
  || { echo "FAIL: the guard could not say which /D form this payload parses, so no caller can be told how to pass it"; exit 1; }
echo "payload /D form: $DFORM - a host calling this installer must pass /D $( [ "$DFORM" = "raw" ] && echo 'UNQUOTED (26.12.0 and later keep the quotes)' || echo 'QUOTED (25.x strips quotes)' )"
echo "DFORM=$DFORM" >> "${GITHUB_ENV:-/dev/null}"
for a in 1 2 3; do (npx --no-install electron-builder $EB_FLAGS) && break; echo "retry $a"; sleep 15; done
ls -l dist
ls dist/*.exe >/dev/null || { echo 'FAIL: no installer was built'; exit 1; }
# The packaged app, not the tree that fed it: agent-client.js spawns the desk agent from
# resources/agent, and extraResources is what puts the copy made above there. electron-builder treats a
# missing extraResources source as a warning, so a shell that ships without its hands looks like a
# successful build. Name the missing directory here, where the packaging step is still the suspect,
# instead of leaving the drain row below to report it as an app that will not answer.
cd ..
# The agent check belongs after the build, not beside the packaging call: while the script is inside
# work/ (for electron-builder) every work/... path points at work/work/..., and this check reported the
# agent missing from a build that had it (run 48574014982).
test -f work/dist/win-unpacked/resources/agent/src/index.js || { echo "FAIL: the packaged app has no resources/agent/src/index.js, so the shell would start with no agent to operate the machine"; echo "  work/agent before packaging:"; ls work/agent 2>&1 | head -5; echo "  packaged resources:"; ls work/dist/win-unpacked/resources 2>&1 | head -10; exit 1; }
echo "PASS: the packaged app carries its desk agent at resources/agent/src/index.js"
# The package is inspected BEFORE the app is launched, because a packaged main.js that requires a file
# the package does not carry dies at require time - before any window exists - and the harness then
# reports "no app window", which is the symptom rather than the cause. With this first, the same failure
# reads "the packaged main.js loads <file>, which is not in the package" and names it. Run 48567417819
# and 48568482325 both stalled at the window and neither could say why.
ASAR=work/dist/win-unpacked/resources/app.asar
npx --yes @electron/asar@3 extract "$ASAR" rb || { echo "FAIL: asar extract failed"; exit 1; }
node tools/release/requires-guard.mjs --main rb/main.js --root rb || { echo "FAIL: the packaged main.js loads a file that is not in the package"; exit 1; }
APPV=$(node -p "require('./rb/package.json').version")
if [ ! -f rb/www/version.json ]; then echo "FAIL: the packaged web has no version.json"; exit 1; fi
VJ=$(cat rb/www/version.json)
echo "version.json: $VJ"
echo "$VJ" | grep -q '"product": "LUCID"' || { echo "FAIL: version.json does not name LUCID: $VJ"; exit 1; }
echo "$VJ" | grep -q "\"version\": \"$APPV\"" || { echo "FAIL: version.json disagrees with package.json ($APPV): $VJ"; exit 1; }
WEBV=$(grep -oE 'const C = "v[0-9a-z]+"' rb/www/sw.js | head -1)
DAT=$(grep -rl DATUM rb/www | wc -l)
echo "READBACK windows app=$APPV web=$WEBV datum_files=$DAT"
grep -qF "const C = \"$WEB\"" rb/www/sw.js
grep -rq DATUM rb/www
_got_rb_www_index_html="$(sha256sum rb/www/index.html | cut -d' ' -f1 || true)"
_want_rb_www_index_html="$(jqr '.desktop_files["www/index.html"]' /tmp/manifest.json || true)"
[ -n "${_got_rb_www_index_html}" ] || { echo "FAIL: nothing was compared: rb/www/index.html gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_rb_www_index_html}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for rb/www/index.html"; exit 1; }
test "$_got_rb_www_index_html" = "$_want_rb_www_index_html" || { echo "FAIL: packaged index.html is not the expected payload"; exit 1; }
_got_rb_www_app_js="$(sha256sum rb/www/app.js | cut -d' ' -f1 || true)"
_want_rb_www_app_js="$(jqr '.desktop_files["www/app.js"]' /tmp/manifest.json || true)"
[ -n "${_got_rb_www_app_js}" ] || { echo "FAIL: nothing was compared: rb/www/app.js gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_rb_www_app_js}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for rb/www/app.js"; exit 1; }
test "$_got_rb_www_app_js" = "$_want_rb_www_app_js" || { echo "FAIL: packaged app.js is not the expected payload"; exit 1; }
_got_rb_www_styles_css="$(sha256sum rb/www/styles.css | cut -d' ' -f1 || true)"
_want_rb_www_styles_css="$(jqr '.desktop_files["www/styles.css"]' /tmp/manifest.json || true)"
[ -n "${_got_rb_www_styles_css}" ] || { echo "FAIL: nothing was compared: rb/www/styles.css gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_rb_www_styles_css}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for rb/www/styles.css"; exit 1; }
test "$_got_rb_www_styles_css" = "$_want_rb_www_styles_css" || { echo "FAIL: packaged styles.css is not the v73 payload"; exit 1; }
_got_rb_www_lucid_device_js="$(sha256sum rb/www/lucid-device.js | cut -d' ' -f1 || true)"
_want_rb_www_lucid_device_js="$(jqr '.desktop_files["www/lucid-device.js"]' /tmp/manifest.json || true)"
[ -n "${_got_rb_www_lucid_device_js}" ] || { echo "FAIL: nothing was compared: rb/www/lucid-device.js gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_rb_www_lucid_device_js}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for rb/www/lucid-device.js"; exit 1; }
test "$_got_rb_www_lucid_device_js" = "$_want_rb_www_lucid_device_js" || { echo "FAIL: packaged lucid-device.js is not the v73 payload"; exit 1; }
test "$(grep -c 'ab-dot' rb/www/lucid-device.js)" -ge 1 || { echo "FAIL: the packaged device file carries no ab-dot: the shipped build has no window dots"; exit 1; }
(cd work/dist && for f in *.exe; do sha256sum "$f" > "$f.sha256"; done && cat *.exe.sha256)
# The installer's own archive test, before anything is uploaded. A hash proves the transfer, not the
# file: it is computed from the same build, so a broken build gets a correct hash and every check we
# run agrees with it. NSIS runs its own CRC on the user's machine, and 1.9.97's installer failed it
# there - "Installer integrity check has failed" - while its size and sha256 matched the published
# sidecar exactly. Two data errors: uninstallerIcon.ico and the uninstaller. His machine ran the check
# ours never did, so this is that check.
SEVEN=$(command -v 7z || command -v 7za || command -v 7z.exe || true)
[ -n "$SEVEN" ] || { echo "COULD NOT MEASURE: no 7z on this runner, so the installer's own archive test was not run and this build must not publish"; exit 3; }
for f in work/dist/*.exe; do
  out=$("$SEVEN" t "$f" 2>&1) || true
  if ! printf '%s' "$out" | grep -q 'Everything is Ok'; then
    echo "FAIL: $(basename "$f") fails its own archive test, so it would fail on the user's machine too:"
    printf '%s\n' "$out" | grep -E 'ERROR|Error' | head -5
    exit 1
  fi
  echo "PASS: $(basename "$f") passes its own archive test ($(stat -c %s "$f" 2>/dev/null || echo '?') bytes)"
done
mkdir -p ev
npm install ws@8 --no-audit --no-fund 2>&1 | tail -1
# The log path is written by Git Bash and read by Node, and the two disagree about /tmp on Windows:
# /tmp/app.log landed in Git Bash's temp dir while Node looked for D:\tmp\app.log, so the diagnostic
# print added for run 48567417819 reported ENOENT instead of the crash it exists to show (48568482325).
# A path in the working tree means the same file to both.
("work/dist/win-unpacked/LUCID.exe" --remote-debugging-port=9333 --no-sandbox > app-launch.log 2>&1 &)
export EXPECT_WEB=$WEB
node - <<'JSEOF'
const http=require('http'),WebSocket=require('ws'),fs=require('fs');
const get=u=>new Promise((r,j)=>http.get(u,s=>{let d='';s.on('data',c=>d+=c);s.on('end',()=>r(d));}).on('error',j));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  let t;for(let i=0;i<60;i++){try{const l=JSON.parse(await get('http://127.0.0.1:9333/json'));t=l.find(x=>x.type==='page'&&x.url.includes('index.html'));if(t)break;}catch(e){}await sleep(1000);}
  if(!t){
    // The window not appearing is the one failure whose cause lives in the app's own output, and this
    // harness used to discard it: run 48567417819 died here at 14:28 with "no app window" and nothing
    // that said why. Print what the app said before it never drew.
    let log='';try{log=fs.readFileSync('app-launch.log','utf8');}catch(e){log='(no app-launch.log: '+e.message+')';}
    console.log('FAIL: no app window; the app said: '+log.slice(-3000));
    process.exit(1);
  }
  console.log('url: '+t.url);
  const ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.on('open',r));
  let id=0;const pend={};ws.on('message',m=>{m=JSON.parse(m);if(m.id&&pend[m.id]){pend[m.id](m);delete pend[m.id];}});
  const send=(method,params={})=>new Promise(r=>{const i=++id;pend[i]=r;ws.send(JSON.stringify({id:i,method,params}));});
  const ev=async e=>{const r=await send('Runtime.evaluate',{expression:e,awaitPromise:true,returnByValue:true});return r.result.result.value;};
  await sleep(5000);
  const info=await ev('JSON.stringify({len:(document.body.innerText||"").length,build:String((window.__lucidOtaState||{}).build||"")})');
  console.log('ui: '+info);
  if(JSON.parse(info).len<200){console.log('FAIL: UI did not render');process.exit(1);}
  if(JSON.parse(info).build!==process.env.EXPECT_WEB){console.log('FAIL: packaged web is not the expected build: '+JSON.parse(info).build+' expected '+process.env.EXPECT_WEB);process.exit(1);}

  const shell=await ev('(function(){var a=document.getElementById("appbar");var dots=a?a.querySelectorAll(".ab-dot"):[];var cs=getComputedStyle,arr=[];for(var i=0;i<dots.length;i++){arr.push(cs(dots[i]).backgroundColor)}return JSON.stringify({appbar:!!a,dots:dots.length,colors:arr})})()');
  console.log('shell: '+shell);
  const SH=JSON.parse(shell);
  if(!SH.appbar){console.log('FAIL: no title bar in the desktop build');process.exit(1);}
  const IS_MAC = process.env.PLAT==='mac';
  if(!IS_MAC&&SH.dots!==3){console.log('FAIL: expected 3 window dots, got '+SH.dots);process.exit(1);}
  if(IS_MAC&&SH.dots!==0){console.log('FAIL: mac draws custom dots on top of the native traffic lights: '+SH.dots);process.exit(1);}


  const clear = async (scroll) => {
    const r = await ev('(function(scroll){var sug=document.querySelectorAll(".sug");var last=sug.length?sug[sug.length-1]:null;var comp=document.querySelector(".composer")||document.querySelector("form");if(!last||!comp)return "null";var el=last.parentElement,sc=null;while(el&&el!==document.body){var st=getComputedStyle(el);if((st.overflowY==="auto"||st.overflowY==="scroll")&&el.scrollHeight>el.clientHeight+2){sc=el;break;}el=el.parentElement;}if(scroll&&sc){sc.scrollTop=sc.scrollHeight;}var c=comp.getBoundingClientRect(),l=last.getBoundingClientRect();return String(Math.round(c.top-l.bottom))})('+scroll+')');
    return r;
  };
  // A floating composer is intended to have content scroll under it: the last card being partly
  // visible at load is the cue that there is more below. What the row must prove is that the card can
  // be BROUGHT above the composer, so the default size is measured unscrolled AND scrolled, and only a
  // card that cannot be brought above it - or a list that cannot scroll at all - is a failure. The
  // minimum size has been judged that way all along; judging the default size on first paint instead
  // failed a build for behaving the way every chat interface behaves.
  const probeScroller = async () => ev('(function(){var sug=document.querySelectorAll(".sug");var last=sug.length?sug[sug.length-1]:null;if(!last)return "none";var el=last.parentElement,sc=null;while(el&&el!==document.body){var st=getComputedStyle(el);if((st.overflowY==="auto"||st.overflowY==="scroll")&&el.scrollHeight>el.clientHeight+2){sc=el;break;}el=el.parentElement;}return sc?("scrollable "+sc.clientHeight+"/"+sc.scrollHeight):"no scroller"})()');
  const cDefaultRaw = await clear(false);
  const defaultScroller = await probeScroller();
  const cDefaultScrolled = await clear(true);
  // Put the list back where a person finds it before the minimum-size measurement, so the unscrolled
  // reading there is a real first paint and not the tail of the scroll this row just did.
  const resetScroll = async () => ev('(function(){var sug=document.querySelectorAll(".sug");var last=sug.length?sug[sug.length-1]:null;if(!last)return "none";var el=last.parentElement;while(el&&el!==document.body){var st=getComputedStyle(el);if((st.overflowY==="auto"||st.overflowY==="scroll")&&el.scrollHeight>el.clientHeight+2){el.scrollTop=0;return "reset";}el=el.parentElement;}return "no scroller"})()');
  const resetState = await resetScroll();
  await send('Emulation.setDeviceMetricsOverride',{width:380,height:520,deviceScaleFactor:1,mobile:false});
  await sleep(1500);
  const scroller = await probeScroller();
  const cMinRaw = await clear(false);
  const cMin = await clear(true);
  await send('Emulation.clearDeviceMetricsOverride',{});
  await sleep(800);
  const geom = await ev('(function(){var sug=document.querySelectorAll(".sug");var last=sug.length?sug[sug.length-1]:null;var comp=document.querySelector(".composer")||document.querySelector("form");if(!last||!comp)return "{}";var c=comp.getBoundingClientRect(),l=last.getBoundingClientRect();return JSON.stringify({composerTop:Math.round(c.top),composerH:Math.round(c.height),lastBottom:Math.round(l.bottom),lastH:Math.round(l.height)})})()');
  console.log('composer geometry: '+geom);
  // The picture is taken before the verdicts, so a red row carries the screen it is about. The row
  // used to photograph only after it had passed, which meant the one case that needs a picture, the
  // failure, left the person who owns the layout with a number and nothing to look at.
  try{fs.mkdirSync('ev',{recursive:true});const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('ev/ui.png',Buffer.from(shot.result.data,'base64'));console.log('screenshot: ev/ui.png');}catch(e){console.log('screenshot skipped: '+e.message);}
  console.log('composer clearance: default-unscrolled='+cDefaultRaw+'px default-scrolled='+cDefaultScrolled+'px default-list='+defaultScroller+' reset='+resetState+' min-window-unscrolled='+cMinRaw+'px min-window-scrolled='+cMin+'px list='+scroller);
  if(cDefaultScrolled!==null&&Number(cDefaultScrolled)<0){console.log('FAIL: last card cannot be brought above the composer at the default size');process.exit(1);}
  if(cDefaultRaw!==null&&Number(cDefaultRaw)<0&&defaultScroller==='no scroller'){console.log('FAIL: last card is cut off at the default size and the list cannot scroll');process.exit(1);}
  if(cMin!==null&&Number(cMin)<0){console.log('FAIL: last card cannot be brought above the composer at the minimum size');process.exit(1);}
  if(cMinRaw!==null&&Number(cMinRaw)<0&&scroller==='no scroller'){console.log('FAIL: last card is cut off at the minimum size and the list cannot scroll');process.exit(1);}


  /* A SENTENCE TYPED IN THE CHAT, AND THE PLAN IT GETS BACK.
   *
   * Measured 2026-12-23: every plan LUCID ever ran came in through this build's own task call over the
   * pipe, and the page never called the agent at all - so "he types a request and LUCID plans it" had no
   * path in the app. lucid-web/lucid-desk-agent.js is that path, and this row is the only thing that can
   * say whether it works: the sentence goes in through the real composer, the plan has to come back from
   * the agent, the approval has to start it, and the summary on screen has to be the agent's own.
   *
   * It fails when the page does not answer at all, and it reports the routing honestly: a sentence the
   * reader sends to chat is printed as ROUTE chat and does not fail the build, because a sentence read as
   * a question is the routing being wrong, not the app being broken - and the report has to say which.
   */
  const DESK_SENTENCE = process.env.DESK_SENTENCE || '\u0635\u0648\u0651\u0631 \u0627\u0644\u0634\u0627\u0634\u0629';
  console.log('desk sentence: ' + DESK_SENTENCE);
  const typed = await ev('(function(){var i=document.getElementById("input");if(!i)return "noinput";i.focus();return "ok"})()');
  if (typed !== 'ok') { console.log('FAIL: the composer is not there to type into: ' + typed); process.exit(1); }
  await send('Input.insertText', { text: DESK_SENTENCE });
  await sleep(300);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, nativeVirtualKeyCode: 13 });
  const readDesk = async () => ev('(function(){var card=document.querySelector(".desk-plan");var msgs=document.querySelectorAll(".msg");var last=msgs.length?msgs[msgs.length-1]:null;var md=last?last.querySelector(".md"):null;return JSON.stringify({card:!!card,steps:card?((card.querySelector("div:nth-child(2)")||{}).textContent||""):"",text:md?(md.textContent||"").slice(0,400):""})})()');
  let desk = JSON.parse(await readDesk());
  let sawCard = desk.card;
  let waited = 0;
  while (desk.card && (desk.steps === '\u2026' || desk.steps === '') && waited < 30000) { await sleep(500); waited += 500; desk = JSON.parse(await readDesk()); }
  /* A CARD THAT OPENED AND THEN WENT AWAY IS NOT A CHAT SENTENCE. Measured 2026-12-24: the sentence routed
     to a task, the plan never came because nothing had started the agent, and the card was replaced by the
     refusal - and this row called that "ROUTE: chat", which is the one reading that would send the lane
     looking at the reader when the fault was the agent. The card having been seen is the fact that says
     which of the two happened. */
  if (!desk.card && !sawCard) {
    /* No plan card: the reader called this a chat sentence, or the branch fell through. Say which, with
       the sentence, and do not pretend it was a pass or a failure of the agent. */
    console.log('ROUTE: chat - the sentence did not become a task; the last message reads: ' + desk.text.replace(/\s+/g, ' '));
    console.log('NOT PROVED: the sentence-to-plan path, because this sentence was not routed to the agent');
  } else if (!desk.card) {
    /* THE WHOLE SENTENCE, NOT 240 CHARACTERS OF IT. The trace is appended to this message and the answer
       that matters is at its end: on run 51500790241 the log stopped inside the state object and the request
       answer - the one thing the trace was added for - was past the cut. */
    console.log('ROUTE: task - the plan card opened and was replaced without a plan; it now reads: ' + (desk.text || '(nothing)').replace(/\s+/g, ' '));
    console.log('FAIL: the sentence reached the agent path but no plan came back, so the agent answered with a refusal instead of a plan');
    process.exit(1);
  } else {
    /* THE PLAN AS DATA, NOT "[object Object]". The card now shows each step by its readable name, so
       desk.steps is the person's line; the row also prints the trace - the plan, what the approve click
       sent, what came back, every event, and each permission ask with the answer given - so a red row
       names which of those was missing instead of reporting thirty seconds of silence. */
    console.log('ROUTE: task - the plan came back as: ' + desk.steps.replace(/\s+/g, ' '));
    console.log('TRACE: ' + await ev('JSON.stringify(window.__lucidDeskTrace || null)'));
    const clicked = await ev('(function(){var b=document.querySelector(".desk-plan .btn.primary")||document.querySelector(".desk-plan button");if(!b)return "nobutton";b.click();return "ok"})()');
    if (clicked !== 'ok') { console.log('FAIL: the plan card has no approve control'); process.exit(1); }
    /* A PLAN THAT STOPS TO ASK IS NOT A PLAN THAT DID NOTHING. The agent asks before a gated step and
       waits; this row answers the ask the way a person would - allow once - and only then waits for the
       sentence. Before 1.10.154 the ask never left the agent (index.js wired an empty onRequest), so the
       row could not have seen it even if it had looked. */
    let w2 = 0;
    let asked = 0;
    while (w2 < 3000) {
      const perm = await ev('(function(){var c=document.querySelector(".desk-permission");if(!c)return "none";var b=c.querySelector("button.btn.primary")||c.querySelector("button");if(!b)return "nobutton";b.click();return "clicked"})()');
      if (perm === 'clicked') { asked++; console.log('permission ask: clicked allow once'); break; }
      await sleep(500); w2 += 500;
    }
    if (!asked) console.log('permission ask: none appeared');
    let after = JSON.parse(await readDesk());
    /* NINETY SECONDS, NOT THIRTY. The plan that ran on 51514935928 emitted a step event and then an
       'agent' event and nothing else inside thirty seconds - a screen capture and its OCR on a runner
       can take longer than that, and a row that gives up early reports "no sentence" for a plan that was
       still working. The wait is bounded and the trace says what arrived, so a real hang still fails. */
    while ((!after.text || after.text.length < 2) && w2 < 150000) {
      await sleep(500); w2 += 500; after = JSON.parse(await readDesk());
      /* The ask can arrive a moment after the click, when the step reaches its gate. */
      if (!asked) {
        const perm = await ev('(function(){var c=document.querySelector(".desk-permission");if(!c)return "none";var b=c.querySelector("button.btn.primary")||c.querySelector("button");if(!b)return "nobutton";b.click();return "clicked"})()');
        if (perm === 'clicked') { asked++; console.log('permission ask: clicked allow once (during the wait)'); }
      }
    }
    console.log('waited after approval: ' + w2 + 'ms');
    console.log('after approval: ' + (after.text || '(nothing)').replace(/\s+/g, ' ').slice(0, 300));
    console.log('TRACE after approval: ' + await ev('JSON.stringify(window.__lucidDeskTrace || null)'));
    if (!after.text || after.text.length < 2) { console.log('FAIL: approving the plan produced no sentence from the agent'); process.exit(1); }
    /* THE PICTURE OF THE MOMENT IT WORKS. The row photographed the UI before the sentence, so the artifact
       never showed the plan card or the agent's own sentence - the one frame a person should see. Taken
       here, after the answer, and uploaded beside ev/ui.png. */
    try { const shot2 = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync('ev/desk.png', Buffer.from(shot2.result.data, 'base64')); console.log('screenshot: ev/desk.png'); }
    catch (e2) { console.log('desk screenshot skipped: ' + e2.message); }
    console.log('PASS: a sentence typed in the chat became a plan, the plan was approved, and the agent answered in its own words');
  }
  console.log('PASS desktop UI');process.exit(0);
})().catch(e=>{console.log('FAIL: '+e);process.exit(1);});

JSEOF
# The lint that keeps a check from comparing an unstripped CRLF value, beside the scripts it guards.
bash tools/release/check-crlf-guards.sh || { echo "FAIL: a desktop build script reads JSON without stripping CR"; exit 1; }
# One command out through the packaged shell, and what comes back. This is the row that answers "can a
# person make LUCID do something on this machine", and it runs against the app this build just made,
# through the surface preload.js ships - no hook is added for it. The window above is still open and the
# agent was started with the shell, so nothing here starts either of them.
# Captured with || so set -e cannot kill the step before its own sentence prints: a red drain that
# reports only an exit code is the silent failure this row exists to catch.
_drain_rc=0
node tools/release/lucid-agent-drain.mjs || _drain_rc=$?
if [ $_drain_rc -ne 0 ]; then
  if [ $_drain_rc -eq 3 ]; then echo "COULD NOT MEASURE: the drain row could not run against this app"; exit 3; fi
  echo "FAIL: the packaged shell could not carry one command out and back; nothing is published from this build"; exit 1
fi
# The installer we are about to publish has to be run before it is published: install with /S, launch
# the installed copy, leave an uninstaller, and remove it again. 1.9.97 shipped having never been run and
# died with 0xC0000005 leaving no uninstaller; a build whose own setup has not been exercised is the state
# that allowed it. This runs before the tag, so a build that cannot install cannot be published.
INSTALLER=$(ls work/dist/*.exe 2>/dev/null | head -1)
[ -n "$INSTALLER" ] || { echo "FAIL: no installer was built, so there is nothing to measure"; exit 1; }
_im_rc=0
pwsh -NoProfile -ExecutionPolicy Bypass -File tools/release/install-measure.ps1 -Installer "$INSTALLER" -ExeName LUCID.exe -ExpectVersion "$VERSION" -ProductName lucid || _im_rc=$?
if [ $_im_rc -ne 0 ]; then
  if [ $_im_rc -eq 3 ]; then echo "COULD NOT MEASURE: this build's own installer could not be exercised, so it must not be published"; exit 3; fi
  echo "FAIL: this build's own installer did not install, launch and leave an uninstaller; nothing is published from this build"; exit 1
fi
# One install proves the installer works; it does not prove the first-install branch, which is where the
# crash lived and which only runs on a machine with nothing installed. Twenty attempts, each after removing
# what the last one wrote, and a single crash stops the build before it can tag anything.
_fi_rc=0
pwsh -NoProfile -ExecutionPolicy Bypass -File tools/release/first-install-probe.ps1 -Installer "$INSTALLER" -ExeName LUCID.exe -ProductName lucid -Attempts 20 || _fi_rc=$?
if [ $_fi_rc -ne 0 ]; then
  if [ $_fi_rc -eq 3 ]; then echo "COULD NOT MEASURE: an attempt never finished, so this build's first-install behaviour is unmeasured and it must not be published"; exit 3; fi
  echo "FAIL: this build's setup did not survive twenty first installs; nothing is published from this build"; exit 1
fi
# Installing is not acting. The first-install probe above proves the setup installs and the app launches; it
# cannot say whether a person typing "افتح كروم" into the window makes anything happen. That question was
# answered wrongly once already: the drain row asked the agent over its pipe and stayed green while the page
# refused to forward a sentence (24 December, {text:...} vs msg.instruction). This probe drives the real window
# over CDP and requires the OS to show a new Chrome process with a window, plus a denied card that opens nothing.
_oa_rc=0
pwsh -NoProfile -ExecutionPolicy Bypass -File tools/release/lucid-open-app-probe.ps1 -Installer "$INSTALLER" -ExpectVersion "$VERSION" || _oa_rc=$?
if [ $_oa_rc -ne 0 ]; then
  if [ $_oa_rc -eq 3 ]; then echo "COULD NOT MEASURE: the open-app action could not be exercised on this build (see the probe's own COULD-NOT-RUN line), so nothing is published from it"; exit 3; fi
  echo "FAIL: a sentence typed into LUCID's own window did not open Chrome on this build; nothing is published from it"; exit 1
fi
# THE DOTS WERE PAINTED AND DID NOTHING. preload.js called bind() three times and never defined it, and a headless
# runner that only screenshots the window cannot see that - which is how they stayed broken through every release
# that carried them. So the middle dot (full screen) is pressed twice through the app's own debugging port with a
# real mouse event, and after each press the OS is asked what the window is. A press that moves nothing is red here,
# before the tag, because the alternative is telling him the controls work when nobody has clicked one on Windows.
# The instrument proves itself first: a probe whose failing side has never been seen to fail is not a probe.
_wc_self=0
pwsh -NoProfile -ExecutionPolicy Bypass -File tools/release/window-controls-probe.ps1 -SelfTest || _wc_self=$?
if [ $_wc_self -ne 0 ]; then
  echo "FAIL: the window-controls probe's own self-test did not behave, so any verdict it gave about the dots would be a verdict about nothing; nothing is published from this build"
  exit 1
fi
_wc_rc=0
# LUCID DECLARES ITS OWN THREE, because its window bar is its own: the page draws .ab-close/.ab-min/.ab-max
# (lucid-web/lucid-device.js:185-187) and its preload carries no datum-* at all. Until 2026-12-27 this probe pressed the
# room's '#datum-max' here, so on LUCID 1.10.179 it read "measured-but-not-there" - a true reading of the wrong selector,
# and the most convincing kind of wrong answer there is.
LUCID_WINDOW_SELECTORS='.ab-min,.ab-max,.ab-close'
pwsh -NoProfile -ExecutionPolicy Bypass -File tools/release/window-controls-probe.ps1 -Installer "$INSTALLER" -ExpectVersion "$VERSION" -Selectors "$LUCID_WINDOW_SELECTORS" || _wc_rc=$?
if [ $_wc_rc -ne 0 ]; then
  if [ $_wc_rc -eq 3 ]; then echo "COULD NOT MEASURE: the window controls could not be pressed on this build (see the probe's own COULD-NOT-RUN line), so nothing is published from it"; exit 3; fi
  echo "FAIL: a press on the middle dot did not move the window on this build; nothing is published from it"; exit 1
fi
TAG="$TAG"
if [ "$DIAG_ONECLICK" = "1" ]; then
  echo "DIAG BUILD COMPLETE: oneClick=true. Nothing is tagged, nothing is created, nothing is uploaded."
  ls -l work/dist/*.exe work/dist/*.exe.sha256 2>/dev/null || true
  sha256sum work/dist/*.exe
  exit 0
fi
# A build from a preview payload has no business here. It is refused loudly rather than skipped,
# because a skipped step is how a throwaway becomes somebody's download.
if [ "$PREVIEW_PAYLOAD" = "1" ]; then
  echo "::error::PREVIEW PAYLOAD REACHED A RELEASE STEP - a build measured against a preview site must never tag or publish; a guard was removed"
  exit 1
fi
node tools/release/version-stamp.mjs --pkg rb/package.json --also rb/www/version.json --tag "$TAG" || { echo "FAIL: the tag publishes a version the packaged app does not carry; fix the tag or the tree before uploading"; exit 1; }
# A draft is invisible to the route by construction, so a failed or cancelled run leaves
# nothing servable and there is no cleanup step to remember. Publishing is a later step.
# Three states, not two: exists, absent, or the API could not be read. Only a literal not-found may
# create - a 403 read as "absent" is how a tag ends up carrying two releases.
# Idempotent, not sequenced: the legs of one cut run at the same time, and both asking "does it exist"
# then creating is how a tag ends up carrying an empty twin. ensure-release asks, creates, and if the
# create loses the race it treats the winner as the answer instead of failing or making a second.
# The object names the payload's commit, not the workflow's - see the same note in build-lucid-desktop-linux.sh.
[ -n "${SRC_SHA:-}" ] || { echo "FAIL: SRC_SHA is not set, so this leg cannot say which commit the release is of and the object would point at a branch"; exit 1; }
RELEASE_BUILT_SHA="$SRC_SHA" GH_TOKEN="${RELEASE_TOKEN:-$GH_TOKEN}" bash "$(dirname "$0")/ensure-release.sh" "$TAG" aethongroup/aethon-desktop -- \
  --draft --target "$SRC_SHA" --title "LUCID Desktop $VERSION" --notes "LUCID desktop for Windows and Linux, built from the current DATUM web app. Unsigned builds; Windows SmartScreen may warn." \
  || { echo "COULD-NOT-RUN: could not establish or create $TAG, so nothing was uploaded"; exit 3; }
# A gate must never validate one build and ship another: if this release already carries an
# .exe, it is from an earlier attempt and may already have been downloaded and tested.
# electron-builder writes its own sidecar - "<hash> *LUCID Setup 1.9.35.exe" - a name we do not control,
# with a binary marker and spaces where the asset has dots. On 1.10.16 that sidecar reached the release
# because the step that rewrites it died earlier, and a person running `sha256sum -c` beside the download
# got "no such file": a checksum file that refuses the file it names looks like verification and is worse
# than none. It is removed here, before anything can upload it. The sidecar on the release is the one the
# workflow writes from the published bytes, which names exactly that file - the same rule as macOS, whose
# own sidecar is written the same way.
rm -f work/dist/*.exe.sha256
node tools/release/guard-release-assets.mjs --repo aethongroup/aethon-desktop --tag "$TAG" work/dist/*.exe
gh release upload "$TAG" work/dist/*.exe --repo aethongroup/aethon-desktop --clobber
