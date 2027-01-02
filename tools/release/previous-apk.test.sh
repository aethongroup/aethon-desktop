#!/usr/bin/env bash
# previous-apk.sh, proved against a stub instead of against a live release list.
#
# WHY. This is the tool that decides which bytes the upgrade proof installs, and the first draft of it answered "no
# published release carries an apk that installs as <package>" for two different states: a walk that read every
# candidate and found none, and a walk whose own family prefix matched nothing at all. A fixture is the only thing
# that tells those two apart without waiting for a product family to be shaped the wrong way in production.
#
# The stub is tools/ci/stub-gh.sh: the scenario directory answers `gh api`, `gh release download` writes the files it
# would have fetched, and aapt is a two-line stub that reads the package out of the file the download produced. So
# every case below runs the real script's real code path and only the network is replaced.
#
#   bash tools/release/previous-apk.test.sh
# exit 0 all cases behave; 1 a case did not
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
REPO_ROOT=$(cd "$HERE/../.." && pwd)
TOOL="$HERE/previous-apk.sh"
STUB="$REPO_ROOT/tools/ci/stub-gh.sh"
fails=0

case_dir() { mktemp -d; }

# A bin directory with the two things the tool reaches for: gh (the stub) and aapt (a reader of the fixture's own
# files). PATH is prepended for one case at a time, so no case can see another's stub.
make_bin() {
  local dir="$1"
  mkdir -p "$dir"
  printf '#!/usr/bin/env bash\nexec bash %q "$@"\n' "$STUB" > "$dir/gh"
  cat > "$dir/aapt" <<'AAPT'
#!/usr/bin/env bash
# aapt dump badging <apk> - the package is the fixture file's first line.
f="${@: -1}"
[ -f "$f" ] || exit 1
line=$(head -1 "$f")
# A file whose first line is not a bare package name is not an apk this stub can read, which is how a candidate
# whose bytes will not parse is planted.
case "$line" in *[!A-Za-z0-9_.]*|"") exit 1 ;; esac
printf "package: name='%s'\n" "$line"
AAPT
  chmod +x "$dir/gh" "$dir/aapt"
}

# run_case <name> <expected exit> <expected phrase> <stderr or stdout: err|out> -- <tool args...>
run_case() {
  local name="$1" want="$2" phrase="$3" where="$4"; shift 5
  local out err rc
  out=$("$@" 2>/tmp/previous-apk-case.err); rc=$?
  err=$(cat /tmp/previous-apk-case.err)
  local said="$out"; [ "$where" = "err" ] && said="$err"
  if [ "$rc" != "$want" ]; then
    echo "FAIL $name - exit $rc, expected $want"; echo "  stdout: $out"; echo "  stderr: $err"; fails=$((fails+1)); return
  fi
  case "$said" in
    *"$phrase"*) echo "PASS $name" ;;
    *) echo "FAIL $name - exit $rc was right and the $where did not say '$phrase'"; echo "  $where: $said"; fails=$((fails+1)) ;;
  esac
}

# ---- a scenario in which two releases carry apks: 170 installs another app, 168 installs ours -------------------
SC=$(case_dir)
BIN=$(case_dir); make_bin "$BIN"
printf 'com.aethon.alhayat\n' > "$SC/lucid-1.10.170.apk"
printf 'com.aethon.lucid\n'   > "$SC/lucid-1.10.168.apk"
printf '[{"draft":false,"tag_name":"lucid-android-v1.10.170"},{"draft":false,"tag_name":"lucid-android-v1.10.168"}]\n' > "$SC/list.json"
printf '{"assets":[{"name":"lucid-1.10.170.apk"}]}\n' > "$SC/tag170.json"
printf '{"assets":[{"name":"lucid-1.10.168.apk"}]}\n' > "$SC/tag168.json"
cat > "$SC/responses" <<'RESP'
releases?per_page=100	0	list.json	repeat
releases/tags/lucid-android-v1.10.170	0	tag170.json	repeat
releases/tags/lucid-android-v1.10.168	0	tag168.json	repeat
release download	0	-	download,repeat
RESP

# 1. THE PLANTED CASE: the newest candidate installs as another app, so it must be skipped AND NAMED WITH THE PACKAGE
# IT MEASURED, and the next one must be the answer. This is the case that makes the tool worth having.
run_case "a candidate that installs as another app is skipped by name, and the next one is the answer" 0 \
  "installs as com.aethon.lucid" err -- \
  env PATH="$BIN:$PATH" GH_STUB_DIR="$SC" bash "$TOOL" com.aethon.lucid --before lucid-android-v1.10.171 --repo aethongroup/aethon-desktop

run_case "and the skip names the package it measured, not just that it skipped" 0 \
  "skipped lucid-android-v1.10.170: its apk installs as com.aethon.alhayat, not com.aethon.lucid" err -- \
  env PATH="$BIN:$PATH" GH_STUB_DIR="$SC" bash "$TOOL" com.aethon.lucid --before lucid-android-v1.10.171 --repo aethongroup/aethon-desktop

# 2. THE LIMIT IS A STATE, NOT AN ABSENCE. One candidate, no match, --limit 1: the tool must say it stopped, not that
# there is nothing there.
run_case "a walk stopped at --limit says so instead of reporting an absence" 3 \
  "stopped at 1 candidate(s) without a match" err -- \
  env PATH="$BIN:$PATH" GH_STUB_DIR="$SC" bash "$TOOL" com.aethon.forge --before lucid-android-v1.10.171 --limit 1 --repo aethongroup/aethon-desktop

# 3. LOOKED AND FOUND NOTHING is its own ending, and it is 4 rather than 3: every candidate was read.
run_case "a family walked to the end with no match is looked-and-found-nothing, not could-not-run" 4 \
  "looked and found nothing" err -- \
  env PATH="$BIN:$PATH" GH_STUB_DIR="$SC" bash "$TOOL" com.aethon.forge --before lucid-android-v1.10.171 --repo aethongroup/aethon-desktop

# 4. A FAMILY PREFIX THAT MATCHES NOTHING IS NOT AN ABSENCE. The first draft answered this with the sentence for
# "no release carries it", about a walk that read nothing at all.
run_case "a family prefix that matches no tag says nothing was read" 3 \
  "matched none of the" err -- \
  env PATH="$BIN:$PATH" GH_STUB_DIR="$SC" bash "$TOOL" com.aethon.lucid --family nosuchfamily --repo aethongroup/aethon-desktop

# 5. A TAG WITH NO -v IN IT. The derived prefix becomes the whole tag, which is a fact the reader must be told,
# because the next thing they will see is the matched-none sentence.
run_case "a --before with no -v says the derived family is the whole tag" 3 \
  "which carries no -v" err -- \
  env PATH="$BIN:$PATH" GH_STUB_DIR="$SC" bash "$TOOL" com.aethon.lucid --before lucid-android-1.0.24 --repo aethongroup/aethon-desktop

# 6. AN UNREADABLE LISTING IS COULD-NOT-RUN, and it must not be reported as an absence.
SC2=$(case_dir)
printf 'releases?per_page=100\t1\terr.txt\n' > "$SC2/responses"
printf 'gh: API rate limit exceeded (HTTP 403)\n' > "$SC2/err.txt"
run_case "an unreadable release list is could-not-run" 3 \
  "could not be read" out -- \
  env PATH="$BIN:$PATH" GH_STUB_DIR="$SC2" bash "$TOOL" com.aethon.lucid --repo aethongroup/aethon-desktop

# 7. A CANDIDATE WHOSE APK CANNOT BE READ IS NAMED, not silently dropped: a tag with an apk asset that will not parse
# would otherwise be indistinguishable from a tag with no apk at all.
SC3=$(case_dir)
printf 'not an apk\n' > "$SC3/lucid-1.10.170.apk"
printf '[{"draft":false,"tag_name":"lucid-android-v1.10.170"}]\n' > "$SC3/list.json"
printf '{"assets":[{"name":"lucid-1.10.170.apk"}]}\n' > "$SC3/tag170.json"
printf 'releases?per_page=100\t0\tlist.json\trepeat\nreleases/tags/lucid-android-v1.10.170\t0\ttag170.json\trepeat\nrelease download\t0\t-\tdownload,repeat\n' > "$SC3/responses"
run_case "an apk whose package cannot be read is named rather than dropped" 4 \
  "could not be read as an apk" err -- \
  env PATH="$BIN:$PATH" GH_STUB_DIR="$SC3" bash "$TOOL" com.aethon.lucid --repo aethongroup/aethon-desktop

# 8. AND THE HAPPY PATH IS A PATH. The answer is the downloaded file's own path on stdout, and it exists when the tool
# has exited - a cleanup trap that swept it would delete the thing it found.
out=$(env PATH="$BIN:$PATH" GH_STUB_DIR="$SC" bash "$TOOL" com.aethon.lucid --before lucid-android-v1.10.171 --repo aethongroup/aethon-desktop 2>/dev/null)
if [ -n "$out" ] && [ -f "$out" ]; then echo "PASS the path on stdout is a file that still exists after the tool exits"
else echo "FAIL the path on stdout is not a file that survived the run: '$out'"; fails=$((fails+1)); fi

rm -rf "$SC" "$SC2" "$SC3" "$BIN" /tmp/previous-apk-case.err
echo "previous-apk: $([ "$fails" -eq 0 ] && echo 'all cases as expected' || echo "$fails case(s) did not behave")"
[ "$fails" -eq 0 ]
