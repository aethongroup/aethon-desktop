#!/usr/bin/env bash
# Prove the host-resolution chain in the four readers that got it, without spending a route or touching a device.
#
# Each reader now does: the override wins, tools/release/product-hosts.json answers next, and a run with neither
# stops with COULD-NOT-RUN. None of the four can be run end to end here - two are device gates, one is a test
# harness whose product is not checked out, and one spends a translate route - so this drives the block AS WRITTEN
# IN THE FILE, extracted by its markers at run time rather than copied, through all three paths.
#
# What this does NOT prove: that the real host answers, or that the reader's later steps still work with the value
# it now receives. The first real run of each is the proof of that, and this script says so on every run.
#
# usage: host-config-chain.sh [--self-test]
# exit: 0 every path behaved; 1 a path behaved wrongly; 3 nothing could be read.
set -uo pipefail
cd "$(dirname "$0")/../.." || exit 3
ROOT=$(pwd)
bad=0
ok() { echo "PASS $1"; }
no() { bad=$((bad+1)); echo "FAIL $1"; }

# extract_block <file> <start-marker> <end-marker>  -> the lines between them, inclusive
extract_block() {
  # the start marker is a substring, the end is a line that is only `fi` - not any line containing "if"
  awk -v s="$2" 'index($0,s){f=1} f{print; if ($0 ~ /^[[:space:]]*fi[[:space:]]*$/) exit}' "$1"
}

# run_bash_reader <file> <start> <end> <override-var> <override-value> <expect> <config-present>
run_bash_reader() {
  local file="$1" s="$2" e="$3" var="$4" val="$5" expect="$6" have_cfg="$7" tmp blk out rc
  blk=$(extract_block "$file" "$s" "$e")
  [ -n "$blk" ] || { no "$file: the block was not found between its markers"; return; }
  tmp=$(mktemp -d)
  mkdir -p "$tmp/tools/release"
  if [ "$have_cfg" = yes ]; then cp "$ROOT/tools/release/product-hosts.json" "$tmp/tools/release/"; fi
  cp "$ROOT/tools/release/host-from-config.sh" "$tmp/tools/release/"
  # the block runs from a directory shaped like the repo, so `dirname $0/../tools/release` resolves
  mkdir -p "$tmp/$(dirname "$file")"
  printf '%s\n' "$blk" > "$tmp/$file"
  # the echo goes INSIDE the file: run as a script, $0 is the block's own path, which is what the reader's
  # $(dirname "$0") needs to resolve the way it does in the real tree
  printf '%s\n' 'echo "${URL_UNDER_TEST:-${CONTROL:-${HOST:-${CLASSROOM_URL:-}}}}"' >> "$tmp/$file"
  if [ -n "$val" ]; then
    out=$(cd "$tmp" && env "$var=$val" bash "$file" 2>&1); rc=$?
  else
    out=$(cd "$tmp" && env -u "$var" bash "$file" 2>&1); rc=$?
  fi
  case "$expect" in
    override|config) printf '%s' "$out" | grep -qF "$expect:$val" >/dev/null 2>&1 || true;;
  esac
  if [ "$expect" = refuse ]; then
    if [ "$rc" = 3 ] && printf '%s' "$out" | grep -q 'COULD-NOT-RUN'; then ok "$file: with no override and no config it refuses with COULD-NOT-RUN"
    else no "$file: expected a refusal, got rc=$rc: $out"; fi
  else
    local want
    if [ "$expect" = override ]; then want="$val"; else want=$(bash "$ROOT/tools/release/host-from-config.sh" "$8"); fi
    if [ "$rc" = 0 ] && [ "$out" = "$want" ]; then ok "$file: $expect path gives $want"
    else no "$file: $expect path gave rc=$rc out='$out' wanted '$want'"; fi
  fi
  rm -rf "$tmp"
}

run_bash_reader tools/release/majlis-rooms-rows.sh 'HOST=${HOST:-}' 'fi' HOST 'stub.example' override yes majlis-rooms
run_bash_reader tools/release/majlis-rooms-rows.sh 'HOST=${HOST:-}' 'fi' HOST '' config yes majlis-rooms
run_bash_reader tools/release/majlis-rooms-rows.sh 'HOST=${HOST:-}' 'fi' HOST '' refuse no majlis-rooms

run_bash_reader tools/ci/site-deploy-promote-test.sh 'CONTROL=${STUB_CONTROL:-}' 'fi' STUB_CONTROL 'stub.example' override yes cortex-stub-control
run_bash_reader tools/ci/site-deploy-promote-test.sh 'CONTROL=${STUB_CONTROL:-}' 'fi' STUB_CONTROL '' config yes cortex-stub-control
run_bash_reader tools/ci/site-deploy-promote-test.sh 'CONTROL=${STUB_CONTROL:-}' 'fi' STUB_CONTROL '' refuse no cortex-stub-control

run_bash_reader stash-android-gate/run.sh 'URL_UNDER_TEST="${STASH_VIDEO_URL:-}"' 'fi' STASH_VIDEO_URL 'stub.example' override yes stash-test-video
run_bash_reader stash-android-gate/run.sh 'URL_UNDER_TEST="${STASH_VIDEO_URL:-}"' 'fi' STASH_VIDEO_URL '' config yes stash-test-video
run_bash_reader stash-android-gate/run.sh 'URL_UNDER_TEST="${STASH_VIDEO_URL:-}"' 'fi' STASH_VIDEO_URL '' refuse no stash-test-video

run_bash_reader alhayat-room-android-src/build-apk.sh 'CLASSROOM_URL="${AH_CLASSROOM_URL:-}"' 'fi' AH_CLASSROOM_URL 'stub.example' override yes alhayat-room-classroom
run_bash_reader alhayat-room-android-src/build-apk.sh 'CLASSROOM_URL="${AH_CLASSROOM_URL:-}"' 'fi' AH_CLASSROOM_URL '' config yes alhayat-room-classroom
run_bash_reader alhayat-room-android-src/build-apk.sh 'CLASSROOM_URL="${AH_CLASSROOM_URL:-}"' 'fi' AH_CLASSROOM_URL '' refuse no alhayat-room-classroom

# the node reader: the same three paths, driven by LOADING THE FILE.
# The previous version extracted the file's two BASE lines and supplied readHost itself, so a file that called a
# function nobody defined passed every case - and in production the module threw ReferenceError on load and the fill
# could not run at all. Loading the file is the difference between proving the reader and proving a copy of two of
# its lines. Each path stops at the file's own route refusal, which names the base it resolved and exits before any
# call, so nothing here spends a route.
run_node_reader() { # <override|config|refuse>
  local mode="$1" tmp out rc want_rc want_text
  tmp=$(mktemp -d); mkdir -p "$tmp/tools/release"
  cp "$ROOT/tools/release/i18n-daily-fill.mjs" "$ROOT/tools/release/host-from-config.sh" \
     "$ROOT/tools/release/i18n_roundtrip_prover.mjs" "$ROOT/tools/release/ai-spend.mjs" "$tmp/tools/release/"
  local args=(--product prism)
  case "$mode" in
    override)
      # no product-hosts.json in this tree: an explicit --url must not need the config to exist
      args+=(--url https://stub-override.pages.dev); want_rc=2; want_text='REFUSING: https://stub-override.pages.dev' ;;
    config)
      printf '{"hosts":{"translate-worker":"https://stub-config.pages.dev"}}\n' > "$tmp/tools/release/product-hosts.json"
      want_rc=2; want_text='REFUSING: https://stub-config.pages.dev' ;;
    refuse)
      want_rc=3; want_text='COULD-NOT-RUN' ;;
  esac
  out=$(cd "$tmp" && node tools/release/i18n-daily-fill.mjs "${args[@]}" 2>&1); rc=$?
  if [ "$rc" = "$want_rc" ] && printf '%s' "$out" | grep -qF "$want_text"; then
    ok "tools/release/i18n-daily-fill.mjs: $mode path exits $rc naming '$want_text'"
  else
    no "tools/release/i18n-daily-fill.mjs: $mode path gave rc=$rc, wanted rc=$want_rc and '$want_text'; output: $(printf '%s' "$out" | head -2 | tr '\n' ' ')"
  fi
  rm -rf "$tmp"
}
run_node_reader override
run_node_reader config
run_node_reader refuse

echo
echo "NOT PROVED HERE: that the real host answers, and that each reader's later steps still work with the value it"
echo "now receives. The first real run of each reader is the proof of that, and nothing in this script stands in for it."
[ $bad -eq 0 ] || { echo "$bad path(s) behaved wrongly"; exit 1; }
echo "all three paths hold in the four readers that changed"
