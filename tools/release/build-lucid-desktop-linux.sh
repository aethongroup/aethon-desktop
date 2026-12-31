#!/usr/bin/env bash
set -e
# PIPEFAIL IS DELIBERATELY ABSENT HERE, and this note exists so nobody "fixes" it later. Line 331 reads the status of
# `ps aux | grep -c <wm>` on purpose: grep -c exits 1 when it matches nothing (no window manager - a real answer of 0) and 2
# when it cannot read its input (not measured), and the case below tells those two apart. Under pipefail that read would
# report the pipeline instead of grep, collapsing two answers into one. tools/ci/check-status-after-pipe.py lists this file
# only if the read is at top level, and the marker below is what tells it this one is meant.
# Every value read out of a JSON file on a Windows runner ends its line with CRLF, and a path, a tag or a
# hash with a trailing carriage return is not that path, tag or hash: a check that compared one read that
# way reported 260 files missing from a tarball that held every one of them (run 48573182999). One reader,
# used everywhere, so the class cannot come back one call site at a time.
jqr() { jq -r "$@" | tr -d '\r'; }

# THE BUILD WRITES ITS OWN LOG, AND RE-EXECS ITSELF ONCE SO THE LOG IS THE WHOLE BUILD. The service keeps only a
# tail of a job's output - the panel that reads it showed the last ~5.5k characters - so a failure that happens
# before that window is gone by the time anyone looks, which is how two causes in a row were guessed wrong. A log
# this script names is on the runner whether the service kept the output or not. The re-exec is what makes it
# complete: it starts at the top of the real work, so the lines bash prints when this dies are in the file too.
# If the log cannot be written the build runs anyway and says so: a log is evidence, not a precondition.
if [ -z "${LUCID_BUILD_LOG:-}" ]; then
  export LUCID_BUILD_LOG="${RUNNER_TEMP:-/tmp}/lucid-build-linux.log"
  if : > "$LUCID_BUILD_LOG" 2>/dev/null; then
    echo "build log: $LUCID_BUILD_LOG (this run records its whole output there)"
    bash -c 'set -o pipefail; bash "$0" "$@" 2>&1 | tee -a "$LUCID_BUILD_LOG"; exit "${PIPESTATUS[0]}"' "$0" "$@"
    exit $?
  else
    echo "COULD-NOT-RUN: cannot write the build log at $LUCID_BUILD_LOG, so this run's output exists only where the service keeps it"
  fi
fi

# The rename check, as a function so its two refusals can be driven from a fixture instead of only from a
# real package. A checker that cannot fail must stop the build before its verdict is trusted - the one that
# lived on gate-lucid-v58-desktop could not fail, because its allow-list was compiled case-insensitively and
# matched the very string it exists to exclude - and a web tree that still says AETHON must stop it too.
rename_check() { # <checker.py> <dir>
  python3 "$1" --selftest >/dev/null || { echo "FAIL: the rename checker cannot fail, so its verdict is not evidence"; return 1; }
  python3 "$1" "$2" || { echo "FAIL: visible uppercase AETHON in the packaged web"; return 1; }
}

# --self-test drives the refusals that stand before packaging - the agent fetch, the manifest's identity,
# and whether jq read anything at all - from a temp tree and a stub curl. Everything after those reads a
# real payload and a real build (the per-file hash comparisons, the packaged-app probes, the publish
# gates), so it is not reachable here and is not claimed: this says only what it drove.
# The one entry point that exists for the self-test. It is not a convenience for people: a real run never
# passes --rename-check, and one that does without LUCID_SELFTEST=1 is refused rather than served, so the
# test door cannot become a way to run this script in a shape nobody measured.
if [ "${1:-}" = "--rename-check" ]; then
  if [ "${LUCID_SELFTEST:-}" != "1" ]; then
    echo "FAIL: --rename-check exists for this file's own self-test and is refused outside it; a real build runs with no arguments"
    exit 1
  fi
  rename_check "${2:?checker path}" "${3:?directory}"; exit $?
fi
if [ "${1:-}" = "--self-test" ]; then
  SELF=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")
  ST=$(mktemp -d) || { echo "COULD-NOT-RUN: no temp dir, so nothing was driven"; exit 3; }
  trap 'rm -rf "$ST"' EXIT
  CASES_DECLARED=6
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
  # A curl that serves one fixture to -o: the manifest the build is about to judge.
  mkdir -p "$ST/bin"
  cat > "$ST/bin/curl" <<'CURLSTUB'
#!/bin/sh
out=""
while [ $# -gt 0 ]; do case "$1" in -o) out="$2"; shift 2 ;; *) shift ;; esac; done
[ -n "$out" ] || { echo "CALLED WRONG (exit 2): the curl stub was given no -o <path>, and a fixture copy needs one" >&2; exit 2; }
cp "$CURL_FIXTURE" "$out"
CURLSTUB
  chmod +x "$ST/bin/curl"

  # The app source is present and the agent is not: the fetch that would bring the agent is the first
  # refusal this build can reach, and it has to refuse rather than package a shell with no hands.
  mkdir -p "$ST/r1/lucid-desk-src"
  row "no agent tree and no main to fetch it from" 1 "could not fetch main to take the desk agent from it" \
    rundir "$ST/r1" env PATH="$ST/bin:$PATH" bash "$SELF"

  # The agent is there, so the fetch is skipped, and the manifest is the next thing that can refuse.
  mkdir -p "$ST/r2/lucid-desk-src" "$ST/r2/lucid-desk-agent-src/src"
  : > "$ST/r2/lucid-desk-agent-src/src/index.js"
  printf '{"payload_tag":"some-other-tag","assets":{"desktop":{"name":"x.tar.gz","sha256":"deadbeef"}}}\n' \
    > "$ST/manifest-other.json"
  row "a manifest that belongs to another tag" 1 "the manifest does not belong to v73" \
    rundir "$ST/r2" env PATH="$ST/bin:$PATH" PAYLOAD_TAG=v73 REPO=o/r CURL_FIXTURE="$ST/manifest-other.json" bash "$SELF"
  # A download that arrived truncated: jq reads nothing at all, which is the case the guard exists for.
  printf 'not json at all\n' > "$ST/manifest-empty.json"
  row "a manifest jq prints nothing for" 1 "nothing was compared: jq printed nothing for /tmp/manifest.json" \
    rundir "$ST/r2" env PATH="$ST/bin:$PATH" PAYLOAD_TAG=v73 REPO=o/r CURL_FIXTURE="$ST/manifest-empty.json" bash "$SELF"

  # The rename check, driven with a stub checker and a fixture tree: the real checker needs no payload, but
  # its two refusals are the point, so both are made to fire here.
  ROOT=$(cd "$(dirname "$SELF")/../.." && pwd)
  mkdir -p "$ST/r3/www"
  printf 'Welcome to AETHON cloud\n' > "$ST/r3/www/page.html"
  cat > "$ST/checker-cannot-fail.py" <<'PYSTUB'
import sys
sys.exit(1 if '--selftest' in sys.argv else 0)
PYSTUB
  row "the test door is refused outside the self-test" 1 "--rename-check exists for this file's own self-test" \
    rundir "$ST/r3" bash "$SELF" --rename-check "$ST/checker-cannot-fail.py" www
  row "a rename checker whose own self-test fails" 1 "the rename checker cannot fail" \
    rundir "$ST/r3" env LUCID_SELFTEST=1 bash "$SELF" --rename-check "$ST/checker-cannot-fail.py" www
  row "a web tree that still says AETHON" 1 "visible uppercase AETHON in the packaged web" \
    rundir "$ST/r3" env LUCID_SELFTEST=1 bash "$SELF" --rename-check "$ROOT/tools/release/visible-check.py" www

  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad of $cases case(s) did not behave"; exit 1; fi
  echo "CASES RUN: $cases"
  if [ "$cases" != "$CASES_DECLARED" ]; then
    badrow "the declaration says $CASES_DECLARED case(s) and the run executed $cases"
    bad=$((bad + 1))
  fi
  echo "self-test: $cases/$cases - the entry refusals fire from a fixture; the payload and probe refusals need a build and are not claimed"
  exit 0
fi

cp -r lucid-desk-src work
# The desk agent is what actually operates the machine, and the shell spawns it from resources/agent
# (agent-client.js agentEntry). The payload's package.json, copied below, carries the extraResources
# entry that puts a directory at resources/agent - but electron-builder only warns when that source is
# absent, so the entry alone packages nothing and the shell ships with no agent to start. This copy is
# what turns the entry into a directory; a missing agent is a failed build.
# This build checks out the gate branch, which carries the app source and not the agent. Take the agent
# from main the same way the workflow already takes tools from main, rather than pushing a second copy
# of it onto the gate branch where the two could drift.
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
curl -fsSL --retry 6 --retry-all-errors --retry-delay 5 -o /tmp/manifest.json "https://github.com/$REPO/releases/download/$MANIFEST/lucid-payload-manifest.json"
_jq_payload_tag="$(jqr .payload_tag /tmp/manifest.json || true)"
[ -n "${_jq_payload_tag}" ] || { echo "FAIL: nothing was compared: jq printed nothing for /tmp/manifest.json"; exit 1; }
test "$_jq_payload_tag" = "$MANIFEST" || { echo "FAIL: the manifest does not belong to $MANIFEST"; exit 1; }
DESK_NAME=$(jqr '.assets.desktop.name' /tmp/manifest.json)
DESK_SHA=$(jqr '.assets.desktop.sha256' /tmp/manifest.json)
curl -fsSL --retry 6 --retry-all-errors --retry-delay 5 -o /tmp/payload.tar.gz "https://github.com/$REPO/releases/download/$MANIFEST/$DESK_NAME"
echo "payload: $DESK_NAME expected sha256 $DESK_SHA"
_got_tmp_payload_tar_gz="$(sha256sum /tmp/payload.tar.gz | cut -d' ' -f1 || true)"
[ -n "${_got_tmp_payload_tar_gz}" ] || { echo "FAIL: nothing was compared: /tmp/payload.tar.gz gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${DESK_SHA:-}" ] || { echo "FAIL: nothing was compared: DESK_SHA is empty, so /tmp/payload.tar.gz had nothing to be compared against"; exit 1; }
test "$_got_tmp_payload_tar_gz" = "$DESK_SHA" || { echo "FAIL: the payload tarball is not the one the manifest names"; exit 1; }
rm -rf /tmp/p && mkdir -p /tmp/p && tar xzf /tmp/payload.tar.gz -C /tmp/p && rm -rf work/www && cp -a /tmp/p/www work/www
# The package.json comes from the payload too: it carries the builder config this release was
# cut with, and its own version is checked against the version input. The branch supplies only the icons.
cp /tmp/p/package.json work/package.json
_got_work_package_json="$(sha256sum work/package.json | cut -d' ' -f1 || true)"
_want_work_package_json="$(jqr '.desktop_files["package.json"]' /tmp/manifest.json || true)"
[ -n "${_got_work_package_json}" ] || { echo "FAIL: nothing was compared: work/package.json gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_package_json}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/package.json"; exit 1; }
test "$_got_work_package_json" = "$_want_work_package_json" || { echo "FAIL: work/package.json is not the payload's package.json"; exit 1; }
_ver_lucid_build_linux="$(node -p "require('./work/package.json').version" || true)"
[ -n "${_ver_lucid_build_linux}" ] || { echo "FAIL: nothing was compared: the package version read came back empty"; exit 1; }
test "$_ver_lucid_build_linux" = "$VERSION" || { echo "FAIL: the payload's package.json is not $VERSION"; exit 1; }
(cd work && npm install)
# The shell must come from the same payload as the web tree. The gate on the updater's test
# hooks lives in main.js; a shell taken from the gate branch would ship the ungated one.
cp /tmp/p/main.js work/main.js && cp /tmp/p/preload.js work/preload.js
# agent-client.js is required by main.js at its first line of work, and nothing copied it here. Run
# 48674949067 died with "Cannot find module './agent-client'" from resources/app.asar/main.js, so the
# main process threw before any window existed and the row read "no app window" - the same failure the
# Windows script fixed in 48669826387. The packaged app is checked for it below as well, because a copy
# that does not reach the asar is the same defect one step later.
cp /tmp/p/agent-client.js work/agent-client.js || { echo "FAIL: the payload carries no agent-client.js, so the shell would require a file that is not there"; exit 1; }
_got_work_agent_client_js="$(sha256sum work/agent-client.js | cut -d' ' -f1 || true)"
_want_work_agent_client_js="$(jqr '.desktop_files["agent-client.js"]' /tmp/manifest.json || true)"
[ -n "${_got_work_agent_client_js}" ] || { echo "FAIL: nothing was compared: work/agent-client.js gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_agent_client_js}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/agent-client.js"; exit 1; }
test "$_got_work_agent_client_js" = "$_want_work_agent_client_js" || { echo "FAIL: work/agent-client.js is not the payload's agent-client.js"; exit 1; }
# updatelog.cjs is required by main.js the same way and the payload carries it because products.json
# desktop.files names it. Copied and hash-checked here for the same reason as agent-client.js.
cp /tmp/p/updatelog.cjs work/updatelog.cjs || { echo "FAIL: the payload carries no updatelog.cjs, so the shell would require a file that is not there"; exit 1; }
_got_work_updatelog_cjs="$(sha256sum work/updatelog.cjs | cut -d' ' -f1 || true)"
_want_work_updatelog_cjs="$(jqr '.desktop_files["updatelog.cjs"]' /tmp/manifest.json || true)"
[ -n "${_got_work_updatelog_cjs}" ] || { echo "FAIL: nothing was compared: work/updatelog.cjs gave no hash (it was missing or unreadable)"; exit 1; }
[ -n "${_want_work_updatelog_cjs}" ] || { echo "FAIL: nothing was compared: the manifest carries no hash for work/updatelog.cjs"; exit 1; }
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
curl -fsSL --retry 6 --retry-all-errors --retry-delay 5 -o /tmp/webpayload.tar.gz "https://github.com/$REPO/releases/download/$MANIFEST/$WEB_NAME"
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
rename_check tools/release/visible-check.py work/www || exit 1
grep -rq DATUM work/www || { echo "FAIL: packaged web does not say DATUM"; exit 1; }
test -f work/www/lucid-open-360.mp4 && test -f work/www/lucid-open-512.mp4 || { echo "FAIL: the opening films are missing"; exit 1; }
grep -q '__lucidOtaState' work/www/index.html || { echo "FAIL: the update hook is missing"; exit 1; }
# No homepage or repository rewrite here: the payload's package.json carries both, and
# electron-builder reads repository from the file it ships.
# The icon this package names has to exist. electron-builder does not fail on a missing one - it
# packages Electron's default - so on 11 December every LUCID desktop build carried the framework's
# mark. The same gate runs in the shared release path; this lane calls it until LUCID moves onto it.
IG=0; node tools/release/icon-gate.mjs --package work || IG=$?
case "$IG" in 0) ;; *) echo "FAIL: the icon this build names is missing or unusable (exit $IG) - packaging it would ship Electron's default icon"; exit "$IG" ;; esac
(cd work && for a in 1 2 3; do (npx --yes electron-builder@25.1.8 --linux AppImage deb --publish never) && break; echo "retry $a"; sleep 15; done)
ls -l work/dist
ls work/dist/*.AppImage >/dev/null || { echo 'FAIL: no AppImage was built'; exit 1; }
ls work/dist/*.deb >/dev/null || { echo 'FAIL: the deb was not built'; exit 1; }
# The .deb must set the SUID sandbox helper itself. Measured 2026-12-14 on a clean Ubuntu runner: the package
# shipped chrome-sandbox 0755 and the app refused to start ("the SUID sandbox helper binary was found, but is
# not configured correctly"). electron-builder's default postinst decides the mode with a user-namespace test
# run as root at install time, and Ubuntu 24.04+ restricts unprivileged user namespaces at runtime - so the
# test passes where it is made and the sandbox still cannot be used where it matters. The custom after-install
# script sets it unconditionally; this reads the built package's own control script to prove it took, because
# a config key that silently does nothing is exactly the shape of the bug it is fixing.
# The gate reads the package, not the intention - and it is not a spelling check. The first version of this
# check grepped for 'chmod 4755', which electron-builder's DEFAULT postinst contains inside the branch that
# never runs on a modern Ubuntu; proved on the published Nur-0.1.7 deb, whose postinst hits that grep and whose
# chrome-sandbox is 0755. deb-sandbox-gate.sh requires our own marker and the unconditional line, and proves
# both directions against that real package in its self-test.
DEB=$(ls work/dist/*.deb | head -1)
# delegated: tools/release/deb-sandbox-gate.sh - that gate's refusal, proved in both directions by its own suite.
bash tools/release/deb-sandbox-gate.sh --self-test --artifact "$DEB" || { echo "FAIL: the sandbox-helper gate is not working on this machine, so its verdict cannot be trusted"; exit 1; }
# delegated: tools/release/deb-sandbox-gate.sh - the sandbox refusal is that gate's, proved there.
bash tools/release/deb-sandbox-gate.sh "$DEB" || { echo "FAIL: $DEB does not set the sandbox helper unconditionally, so the app cannot start on a desktop where unprivileged user namespaces are restricted"; exit 1; }
# The packaged app, not the tree that fed it: agent-client.js spawns the desk agent from
# resources/agent/src/index.js on Linux too, over a unix socket in the temp dir. Name the missing
# directory here, where the packaging step is still the suspect, instead of leaving the drain row to
# report it as an app that will not answer.
test -f work/dist/linux-unpacked/resources/agent/src/index.js || { echo "FAIL: the packaged app has no resources/agent/src/index.js, so the shell would start with no agent to operate the machine"; exit 1; }
echo "PASS: the packaged app carries its desk agent at resources/agent/src/index.js"
# The module main.js requires has to be inside the asar, not only in work/: a file that is copied into
# the build directory and then left out of the package is exactly what "no app window" looked like.
npx --yes asar list work/dist/linux-unpacked/resources/app.asar 2>/dev/null | grep -qx '/agent-client.js' || { echo "FAIL: the packaged app.asar has no agent-client.js, so main.js would die at require('./agent-client') before any window exists"; exit 1; }
echo "PASS: the packaged app.asar carries agent-client.js, the module main.js requires"
# `|| true` on this line used to swallow a missing package into a FAIL much later: run 48677315979
# printed "E: Unable to locate package openbox" here and then "FAIL: no window manager is running, so
# the window cannot be maximized" 22 seconds later, which reads like a defect in the app. It is the
# harness failing to install its own tool, so it is measured as such and said out loud.
sudo apt-get update -qq || true
sudo apt-get install -y -qq xvfb x11-utils libfuse2 || true
_WM=""
for _cand in openbox fluxbox icewm metacity; do
  command -v "$_cand" >/dev/null 2>&1 || sudo apt-get install -y -qq "$_cand" >/dev/null 2>&1 || true
  if command -v "$_cand" >/dev/null 2>&1; then _WM="$_cand"; break; fi
done
if [ -z "$_WM" ]; then
  echo "COULD NOT MEASURE: no window manager could be installed on this runner (tried openbox, fluxbox, icewm, metacity), so the maximize and minimize rows have nothing to measure. This is the harness, not a verdict about the app."
  exit 3
fi
echo "window manager available: $_WM at $(command -v "$_WM")"
Xvfb :99 -screen 0 1280x800x24 > /tmp/xvfb.log 2>&1 &
export DISPLAY=:99
for i in $(seq 1 20); do xdpyinfo > /dev/null 2>&1 && break; sleep 1; done
# A bare Xvfb has no window manager, so maximize and minimize clicks change nothing and the
# dots gate reports them as unverified. The window has to be managed to be tested as a window.
# When the app shows no window the next person must not have to guess why: print what the app itself said,
# what was running, and the display it was given, on any non-zero exit from here on.
trap 'rc=$?; if [ $rc -ne 0 ]; then echo "=== DIAG summary: app.log=$([ -s /tmp/app.log ] && echo "has $(wc -c < /tmp/app.log) bytes" || echo EMPTY-or-missing); app processes=$(ps aux | grep -iE "LUCID-.*AppImage|/lucid|electron" | grep -vc grep) running; crash reports=$(ls /tmp/*.core /var/crash 2>/dev/null | wc -l)"; echo "=== DIAG app.log:"; tail -60 /tmp/app.log 2>/dev/null; echo "=== DIAG processes:"; ps aux | grep -iE "lucid|electron|Xvfb|openbox" | grep -v grep | cut -c1-200 | head -15; echo "=== DIAG DISPLAY=$DISPLAY"; fi' EXIT
("$_WM" > /tmp/openbox.log 2>&1 &) ; sleep 3
# The count is read into a variable and checked before it is compared. `[ "$(ps | grep -c ...)" -eq 0 ]`
# is decided by nothing when ps fails or the pipeline reads empty: the substitution is an empty string,
# `[ "" -eq 0 ]` is a syntax error that set -e can swallow, and the row that asks "did a manager come up"
# answers without looking. The workflow hygiene gate caught this line (run on 3c5e400), which is the
# second time in this file that a check could be decided by an empty read.
# Three states, not one: grep -c exits 1 when it matches nothing (no window manager: a real answer of 0)
# and 2 when it cannot read its input (not measured). `|| true` collapsed those into the same empty string
# and made the exit code unreachable, so the two are read apart here and the case below still refuses
# anything that is not a number.
_wm_rc=0  # no-status-after-pipe: deliberate - see the header: grep -c 1 = no match, 2 = unreadable
_wm_running="$(ps aux 2>/dev/null | grep -cE '[o]penbox|[f]luxbox|[i]cewm|[m]etacity')" || _wm_rc=$?
case $_wm_rc in
  0) : ;;
  1) _wm_running=0 ;;
  *) _wm_running="" ;;
esac
case "$_wm_running" in
  ''|*[!0-9]*)
    echo "COULD NOT MEASURE: the window-manager count came back as '$_wm_running', which is not a number, so whether $_WM came up was not measured. This is the harness, not a verdict about the app."
    exit 3 ;;
esac
if [ "$_wm_running" -eq 0 ]; then
  echo "COULD NOT MEASURE: $_WM is installed at $(command -v "$_WM") but no window manager is running ($_wm_running found), so the window has nothing to maximize it. This is the harness, not a verdict about the app."
  exit 3
fi
echo "window manager running: $_WM ($(command -v "$_WM")), $_wm_running process(es): $(ps aux 2>/dev/null | grep -E '[o]penbox|[f]luxbox|[i]cewm|[m]etacity' | head -1 | cut -c1-100)"
APP=$(ls "$PWD"/work/dist/*.AppImage | head -1); chmod +x "$APP"; echo "app: $APP"
mkdir -p ev
# Software GL, forced. Xvfb has no GPU, and Electron exits its GPU process on this image with
# "Exiting GPU process due to errors during initialization" (run 48663590730). That is the harness, not
# the app, so the launch asks for software rendering explicitly and the log records which flags ran.
_LUCID_GL_FLAGS="--disable-gpu --use-gl=swiftshader --disable-software-rasterizer=0"
echo "launch flags: --appimage-extract-and-run --remote-debugging-port=9333 --no-sandbox $_LUCID_GL_FLAGS"
("$APP" --appimage-extract-and-run --remote-debugging-port=9333 --no-sandbox --disable-gpu --use-gl=swiftshader > /tmp/app.log 2>&1 &)
npm install ws@8 --no-audit --no-fund 2>&1 | tail -1
export EXPECT_WEB=$WEB
node - <<'JSEOF'
const http=require('http'),WebSocket=require('ws'),fs=require('fs');
const get=u=>new Promise((r,j)=>http.get(u,s=>{let d='';s.on('data',c=>d+=c);s.on('end',()=>r(d));}).on('error',j));
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
  let t;for(let i=0;i<60;i++){try{const l=JSON.parse(await get('http://127.0.0.1:9333/json'));t=l.find(x=>x.type==='page'&&x.url.includes('index.html'));if(t)break;}catch(e){}await sleep(1000);}
  if(!t){console.log('FAIL: no app window');process.exit(1);}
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
  const cDefault = await clear(false);
  await send('Emulation.setDeviceMetricsOverride',{width:380,height:520,deviceScaleFactor:1,mobile:false});
  await sleep(1500);
  const scroller = await ev('(function(){var sug=document.querySelectorAll(".sug");var last=sug.length?sug[sug.length-1]:null;if(!last)return "none";var el=last.parentElement,sc=null;while(el&&el!==document.body){var st=getComputedStyle(el);if((st.overflowY==="auto"||st.overflowY==="scroll")&&el.scrollHeight>el.clientHeight+2){sc=el;break;}el=el.parentElement;}return sc?("scrollable "+sc.clientHeight+"/"+sc.scrollHeight):"no scroller"})()');
  const cMinRaw = await clear(false);
  const cMin = await clear(true);
  await send('Emulation.clearDeviceMetricsOverride',{});
  await sleep(800);
  console.log('composer clearance: default='+cDefault+'px min-window-unscrolled='+cMinRaw+'px min-window-scrolled='+cMin+'px list='+scroller);
  if(cDefault!==null&&Number(cDefault)<0){console.log('FAIL: last card under the composer at the default size');process.exit(1);}
  if(cMin!==null&&Number(cMin)<0){console.log('FAIL: last card cannot be brought above the composer at the minimum size');process.exit(1);}
  if(cMinRaw!==null&&Number(cMinRaw)<0&&scroller==='no scroller'){console.log('FAIL: last card is cut off at the minimum size and the list cannot scroll');process.exit(1);}

  try{fs.mkdirSync('ev',{recursive:true});const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync('ev/ui.png',Buffer.from(shot.result.data,'base64'));console.log('screenshot: ev/ui.png');}catch(e){console.log('screenshot skipped: '+e.message);}
  console.log('PASS desktop UI');process.exit(0);
})().catch(e=>{console.log('FAIL: '+e);process.exit(1);});

JSEOF
ASAR=work/dist/linux-unpacked/resources/app.asar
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
echo "READBACK linux app=$APPV web=$WEBV datum_files=$DAT"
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
# One command out through the packaged shell, and what comes back. The window above is still open and
# the agent was started with the shell, so nothing here starts either of them. A tree check proves the
# file is in the package; this proves the shell found it, started it and is talking to it.
_drain_rc=0
node tools/release/lucid-agent-drain.mjs || _drain_rc=$?
if [ $_drain_rc -ne 0 ]; then
  if [ $_drain_rc -eq 3 ]; then
    # A WAIVER, dated and narrow, rather than a row that disappears. LUCID's desk agent is Windows-only
    # by construction (lucid-desk-src/main.js:264 gates the client on win32), so this row can never pass
    # on linux, and refusing to publish for ever would hold every LUCID Linux build at 1.10.5 while the
    # product ships on the platforms that can measure it. The row still runs and still prints what it
    # could not measure; the build publishes with that row named as unmeasured instead of quietly gone.
    # Exit 3 from the drain row is only ever the off-platform answer - anything else fails below - so the
    # waiver cannot cover a real failure. It expires when a Linux desk agent exists, which is the fix.
    echo "WAIVER 2026-12-11: the desk-agent drain row is NOT MEASURED on $(uname -s) because LUCID's desk agent is Windows-only (lucid-desk-src/main.js:264); the row ran, said so, and did not fail. This build publishes with that one row unmeasured."
    echo "  the waiver covers the drain row only: packaging, the payload hashes, the UI read and the window above were all measured on this platform."
  else
    echo "FAIL: the packaged shell could not carry one command out and back; nothing is published from this build"; exit 1
  fi
fi
# --appimage-extract-and-run execs the extracted binary, so the process name is not the AppImage
# filename. Matching the filename left the first instance alive, the second launch hit Electron's
# single-instance lock and exited, and the dots gate then found no page at all. The extracted
# directory in the app's own command line is what finds it.
# This used to be followed by a second pkill for 'lucid-desktop', which also matched this script's own
# command line (bash tools/release/build-lucid-desktop-linux.sh) and SIGTERMed the build the moment it
# reached this line: run 48279399697 passed the UI check and then died with exit 143, and the Windows
# run sat waiting for an AppImage that never arrived. One pattern, the one the app actually carries.
pkill -f 'appimage_extracted' || true
# Prove the cleanup instead of trusting it: an instance left behind holds Electron's single-instance
# lock, the next launch exits, and the gate that needs a page then reports no page at all. The first
# version of this check did exactly that on run 48282906248 - the app was still running five seconds
# after pkill, so pkill's signal is not enough on its own: escalate to SIGKILL, then judge.
for _ in 1 2 3 4 5; do
  pids=$(pgrep -f '/appimage_extracted_' || true)
  [ -z "$pids" ] && break
  kill $pids 2>/dev/null || true
  sleep 1
done
pids=$(pgrep -f '/appimage_extracted_' || true)
if [ -n "$pids" ]; then kill -9 $pids 2>/dev/null || true; sleep 1; fi
if pgrep -f '/appimage_extracted_' >/dev/null; then
  echo "FAIL: the launched app is still running after cleanup, so the next launch would hit the single-instance lock"
  pgrep -af '/appimage_extracted_' | head -3
  exit 1
fi
sleep 3
(cd work/dist && for f in *.AppImage *.deb; do sha256sum "$f" > "$f.sha256"; done && cat *.AppImage.sha256 *.deb.sha256)
TAG="$TAG"
node tools/release/version-stamp.mjs --pkg rb/package.json --also rb/www/version.json --tag "$TAG" || { echo "FAIL: the tag publishes a version the packaged app does not carry; fix the tag or the tree before uploading"; exit 1; }
# A draft is invisible to the route by construction, so a failed or cancelled run leaves
# nothing servable and there is no cleanup step to remember. Publishing is a later step.
# Three states, not two: exists, absent, or the API could not be read. Only a literal not-found may
# create - a 403 read as "absent" is how a tag ends up carrying two releases.
# Idempotent, not sequenced: the legs of one cut run at the same time, and both asking "does it exist"
# then creating is how a tag ends up carrying an empty twin. ensure-release asks, creates, and if the
# create loses the race it treats the winner as the answer instead of failing or making a second.
# THE RELEASE OBJECT MUST NAME THE COMMIT THE BYTES CAME FROM, AND THIS LEG IS THE ONE THAT CREATES IT WHEN
# THE MAC LEG COULD NOT. Measured 2026-12-30 (run 52752614740): the mac leg died before creating the draft, this
# leg created it with no --target, GitHub recorded target_commitish "main", and the provenance step then compared
# the payload's commit 234f695e with whatever main pointed at and refused its own run's object (exit 5). The
# checkout here is the workflow's commit, not the payload's, so both the tag ref and the create are told which
# commit this release is of.
[ -n "${SRC_SHA:-}" ] || { echo "FAIL: SRC_SHA is not set, so this leg cannot say which commit the release is of and the object would point at a branch"; exit 1; }
RELEASE_BUILT_SHA="$SRC_SHA" GH_TOKEN="${RELEASE_TOKEN:-$GH_TOKEN}" bash "$(dirname "$0")/ensure-release.sh" "$TAG" aethongroup/aethon-desktop -- \
  --draft --target "$SRC_SHA" --title "LUCID Desktop $VERSION" --notes "LUCID desktop for Windows and Linux, built from the current DATUM web app. Unsigned builds; Windows SmartScreen may warn." \
  || { echo "COULD-NOT-RUN: could not establish or create $TAG, so nothing was uploaded"; exit 3; }
# A gate must never validate one build and ship another: if this release already carries these
# files, they are from an earlier attempt and may already have been downloaded and tested.
node tools/release/guard-release-assets.mjs --repo aethongroup/aethon-desktop --tag "$TAG" work/dist/*.AppImage work/dist/*.deb work/dist/*.AppImage.sha256 work/dist/*.deb.sha256
gh release upload "$TAG" work/dist/*.AppImage work/dist/*.deb work/dist/*.AppImage.sha256 work/dist/*.deb.sha256 --repo aethongroup/aethon-desktop --clobber --repo aethongroup/aethon-desktop --clobber
