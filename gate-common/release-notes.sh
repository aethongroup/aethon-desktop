#!/usr/bin/env bash
# The release note is generated from the payload, not from the number the job happened to fetch.
#
# nur-desktop-v0.1.3 shipped a v91 payload under a note that said nur-web-v87. The note was written
# once, inside `gh release view ... || gh release create ... --notes`, from that job's $SHELL_BUILD.
# A later run found the release already there, uploaded new bytes with --clobber, and never touched
# the note. So the note described the first attempt's fetch for the rest of the release's life, and
# nothing in the workflow could tell that the body and the bytes disagreed.
#
# Now the note is written after the upload, from the stamp read out of the uploaded asset itself, on
# every path, create or existing. There is no other number available to write. `check` is the
# backstop: it reads the body, reads every asset, and fails the release if they disagree.
#
# Usage:
#   release-notes.sh stamp FILE [HOST]          print the shell stamp inside FILE's app.asar, and, when
#                                               HOST is given, how many times the payload records it
#   release-notes.sh write TAG PRODUCT VERSION SITE PATTERN...
#                                               download the uploaded assets matching PATTERN,
#                                               read their stamps, write the body from that
#   release-notes.sh check TAG                  fail unless every asset's stamp equals the body's
#   release-notes.sh missing <product> <version> <platform>
#                                               print the sentence a release note carries when one
#                                               platform did not publish. It reads the version that
#                                               platform is still served from the feed, so the sentence
#                                               cannot name a version nobody is serving, and it refuses
#                                               when the feed already names this version for that platform
#                                               (a note saying it did not publish would then be false).
set -euo pipefail

# 7z on a runner is not always on PATH; on macOS hdiutil is the native reader for a dmg.
sevenzip() {
  if command -v 7z >/dev/null 2>&1; then 7z "$@"; return; fi
  if command -v 7za >/dev/null 2>&1; then 7za "$@"; return; fi
  for c in "/c/Program Files/7-Zip/7z.exe" "/c/Program Files (x86)/7-Zip/7z.exe" "/usr/local/bin/7z"; do
    [ -x "$c" ] && { "$c" "$@"; return; }
  done
  echo "no 7z on this runner, so the payload could not be opened" >&2
  return 127
}

# The stamp is the shell's own build identity, the <meta name="build"> the site writes into its page.
# It is read out of the asar's bytes, not out of a manifest beside them.
# What a payload records as the address it came from. A fetched site records its host; a package built from a
# committed tree records the committed path itself - FERRY's fetcher reports "committed:ferry/page" as the
# address it read, and that is the string the package carries. A check that only knew how to look for a host
# made every site-less product unable to finish a desktop release at all.
recorded_address() { # <site as the fetcher reported it> -> the string the payload must carry
  case "${1:-}" in
    # The sentence this is handed is not only the address: desktop-release.yml appends "; built by linux
    # <sha>; mac <sha>; windows <sha>" to it, and the payload records the address alone. Passing the whole
    # sentence through asked every package to contain a list of three commits it has no reason to carry, so
    # FERRY's 0.1.9 deb was refused with "does not record committed:ferry/page@adf2c10..." about a package
    # that records exactly that string in app-config.json and package.json. Cut at the first ';' - the
    # address is what precedes it, and it still has to be there in full.
    committed:*) printf '%s' "$1" | sed 's/;.*$//' ;;
    *)
      # The value is not always a bare address. desktop-release.yml passes a provenance sentence -
      # "https://aethon-eon.pages.dev; built by windows <sha>" - and the payload records the HOST, not the
      # sentence. Stripping only the scheme and the path left "aethon-eon.pages.dev; built by windows <sha>"
      # as the string to look for, which no payload can contain, so EON's 1.12.23 release failed with "does
      # not record aethon-eon.pages.dev; built by windows ..." about a package that records the host four
      # times. Take the first address in the string and keep its host; anything without an address keeps the
      # old behaviour, so a committed: path or an unexpected shape still names something instead of nothing.
      addr=$(printf '%s' "$1" | sed -n 's#.*\(https\?://[^ ;]*\).*#\1#p')
      if [ -n "$addr" ]; then
        printf '%s' "$addr" | sed 's#^[a-z]*://##;s#/.*$##'
      else
        printf '%s' "$1" | sed 's#^[a-z]*://##;s#/.*$##'
      fi
      ;;
  esac
}

stamp_of() (
  # A subshell so its EXIT trap removes the scratch directory however this returns.
  set -euo pipefail
  local file abs asar out
  file="$1"
  [ -f "$file" ] || { echo "no such file to read a stamp out of: $file" >&2; return 1; }
  abs=$(cd "$(dirname "$file")" && pwd)/$(basename "$file")
  # The trap used to be armed before dir was assigned, and under set -u a failure on the line above it made
  # the trap itself die with "dir: unbound variable" - which is what a macOS leg printed tonight, in place of
  # the reason its dmg could not be read. The trap is armed only once there is something to remove.
  #
  # It is still not a local, on purpose. macOS runs bash 3.2, where an EXIT trap set inside a function runs
  # after that function's locals are gone: the same macOS leg then printed "dir: unbound variable" again,
  # from the trap, in place of the reason its dmg could not be read. A name the trap can still see is a
  # name it cannot die on.
  dir=$(mktemp -d "${TMPDIR:-/tmp}/stamp.XXXXXX") || { echo "could not make a scratch directory under ${TMPDIR:-/tmp}" >&2; return 1; }
  trap 'rm -rf "$dir"' EXIT
  echo "reading a stamp out of $file (scratch $dir)" >&2
  case "$file" in
    *.deb)
      ( cd "$dir" && ar x "$abs" && tar xf data.tar.* ) >/dev/null 2>&1 || {
        echo "could not unpack $file" >&2; return 1; }
      ;;
    *.AppImage)
      chmod +x "$abs"
      ( cd "$dir" && "$abs" --appimage-extract ) >/dev/null 2>&1 || {
        echo "could not extract $file" >&2; return 1; }
      ;;
    *.exe)
      sevenzip x -y -o"$dir/x" "$abs" >/dev/null 2>&1 || {
        echo "could not unpack $file" >&2; return 1; }
      sevenzip x -y -o"$dir/y" "$dir/x/\$PLUGINSDIR/app-64.7z" >/dev/null 2>&1 || {
        echo "could not unpack the payload inside $file" >&2; return 1; }
      ;;
    *.dmg)
      if command -v hdiutil >/dev/null 2>&1; then
        mkdir -p "$dir/mnt"
        hdiutil attach -nobrowse -readonly -mountpoint "$dir/mnt" "$abs" >/dev/null 2>&1 || {
          echo "could not mount $file" >&2; return 1; }
        cp -R "$dir/mnt"/*.app "$dir/" 2>/dev/null || true
        hdiutil detach "$dir/mnt" >/dev/null 2>&1 || true
      else
        sevenzip x -y -o"$dir/x" "$abs" >/dev/null 2>&1 || {
          echo "could not unpack $file" >&2; return 1; }
      fi
      ;;
    *) echo "no reader for $file" >&2; return 1 ;;
  esac

  # `|| true` because find exits 1 when the start path is gone and, under set -e with pipefail, that
  # killed the unpack before the line below could say which file carried no app.asar.
  asar=$(find "$dir" -name app.asar -type f 2>/dev/null | head -1 || true)
  # Each stage says where it got to, so a failure names the stage instead of the file. The macOS leg failed
  # with only the trap's own error and no line from here, and that cost a run to not learn anything.
  echo "unpacked $file into $dir: $(find "$dir" -maxdepth 1 -mindepth 1 | wc -l | tr -d ' ') top-level entries" >&2
  [ -n "$asar" ] || { echo "no app.asar inside $file, after unpacking into $dir" >&2; return 1; }
  echo "app.asar at $asar" >&2
  if [ -n "${2:-}" ]; then
    # grep exits 1 when it matches nothing, and under set -o pipefail that killed this subshell before it
    # could print sitehits=0: a payload that records no such address then looked like a payload whose stamp
    # could not be read. Zero is a count, and the caller has a line for it.
    hits=$( { grep -oa "$2" "$asar" || true; } | wc -l | tr -d ' ')
    echo "sitehits=$hits"
  fi
  # Same reason as sitehits: no match is "this file carries no build stamp", which the case below says in
  # words, and not a grep status deciding the sentence.
  # The subject of this read is the packaged page, and every value comes back with the file it came from.
  # Grepping the whole archive measured the docs and node_modules as well as the page: ORION 0.5.4's
  # linux and mac legs failed with "carries more than one build stamp: ... f74c6e0ac03b" while the page
  # carried exactly one, the other being a doc line that shows the pattern with a literal placeholder in
  # it. And a bare value names nothing, so the person reading the log had to download the dmg to learn
  # which file it was in. tools/release/stamp-scan.mjs walks the asar's own table and prints a path with
  # every match; a stamp outside the page is reported and not counted, and two stamps in the page are
  # still a failure.
  scanner="$(dirname "${BASH_SOURCE[0]:-$0}")/../tools/release/stamp-scan.mjs"
  if command -v node >/dev/null 2>&1 && [ -f "$scanner" ]; then
    scan=$(node "$scanner" "$asar" 2>&1) || { echo "COULD-NOT-RUN: the stamp scanner failed on $file, so its page was not read: $(printf '%s' "$scan" | tail -2 | tr '\n' ' ')" >&2; return 1; }
    # The scanner's own notes (no table, no page) are the reason a file cannot be named, and they stay.
    printf '%s\n' "$scan" | grep -v '^stamp	' | grep -v '^outside	' | grep . >&2 || true
    out=$(printf '%s\n' "$scan" | sed -n 's/^stamp	//p' | sed 's/	.*//' | sort -u)
    where=$(printf '%s\n' "$scan" | sed -n 's/^stamp	//p' | sort -u)
    printf '%s\n' "$scan" | sed -n 's/^outside	//p' | while IFS='	' read -r v p; do
      echo "note: $p carries $v, which is not the page and is not counted" >&2
    done
  else
    echo "note: node or $scanner is missing on this runner, so the whole archive was scanned and no file can be named" >&2
    out=$( { grep -oa 'name="build" content="[^"]*"' "$asar" || true; } | sed 's/.*content="//;s/"$//' | sort -u)
    where=$(printf '%s\n' "$out")
  fi
  case "$(printf '%s\n' "$out" | grep -c . || true)" in
    1) printf '%s\n' "$out" ;;
    0) echo "no build stamp inside $file's page" >&2; return 1 ;;
    *)
      echo "$file carries more than one build stamp in its page:" >&2
      printf '%s\n' "$where" | while IFS='	' read -r v p; do echo "  $v  ($p)" >&2; done
      return 1
      ;;
  esac
)

ensure_release() {
  local tag product version rel helper
  tag="$1"; product="$2"; version="$3"
  # Three states, not two. `gh release view` failing is not "no release": a 403 reads the same way, and
  # creating on a 403 is how a tag ends up carrying two releases.
  helper="$(dirname "$0")/../tools/release/release-exists.sh"
  bash "$helper" "$tag" && rel=0 || rel=$?
  case "$rel" in
    0) return 0 ;;
    4) ;;   # the only state that may create
    *) echo "COULD-NOT-RUN: could not read whether $tag exists, so nothing was created - creating it could make a second release carrying the same tag" >&2; return 3 ;;
  esac
  # A draft with no body: the body is written from the payload once the payload is on it.
  gh release create "$tag" --draft --title "$product Desktop $version"
}

# The second argument is the address a package must record, and it is forwarded: the write path always
# passed it, this subcommand used to accept it and drop it, so `stamp FILE HOST` answered about the stamp
# and said nothing about the host while looking as if it had.
cmd_stamp() { stamp_of "${1:?stamp needs a file}" "${2:-}"; }

# The shell a release's body names. One definition, used by check and by the comparison below, so the
# two cannot disagree about where in the sentence the number is.
# The shell a note names, read out of the note's own sentence.
#
# There are two sentences and one reader, and until 2026-12-14 the reader knew only one of them: the site
# branch says "built from the shell <id> that <site> was serving", the committed: branch says "built from
# the shell <id> in the tree it was packed from". The pattern required the word "that", so FERRY - the
# product with no site of its own, whose note is the committed: shape - wrote a correct note and then had
# it refused with "ferry-v0.1.9's body names no shell build", about a body that names v9856306 in its first
# line. Two writers, two phrasings, one reader that knew one of them: the same shape as the FERRY 0.1.9
# stamp_of red this morning, in a different function. Read the id after the fixed words, and accept either
# continuation, because the words before the id are the part that does not vary.
shell_of_body() {
  printf '%s\n' "${1:-}" | sed -n 's/.*built from the shell \([^ ]*\) \(that\|in\) .*/\1/p' | head -1
}

# A BODY THAT COULD NOT BE READ IS NOT A BODY THAT NAMES NOTHING. Measured 2026-12-28 on
# alhayat-room-desktop-v1.5.329: the note was written and printed by the step one line above, and the check
# behind it reported "names no shell build" - a verdict about a body it had not read, which is the same fault as
# a check that could not look reporting green. A read that answers nothing is retried once, and an empty answer
# is named as such rather than turned into a finding about the release.
body_shell_of() {
  local tag body
  tag="${1:?body-shell needs a tag}"
  body=$(gh release view "$tag" --json body --jq .body 2>/dev/null) || body=""
  if [ -z "${body:-}" ]; then
    sleep "${RELEASE_NOTES_RETRY_SLEEP:-2}"
    body=$(gh release view "$tag" --json body --jq .body 2>/dev/null) || body=""
  fi
  shell_of_body "$body"
}

# Whether the body could be read at all, asked separately so a caller can say "could not look" rather than
# reporting the empty string as a body that names nothing.
body_is_readable() { # <tag>
  local tag body
  tag="${1:?body-is-readable needs a tag}"
  body=$(gh release view "$tag" --json body --jq .body 2>/dev/null) || body=""
  if [ -z "${body:-}" ]; then
    sleep "${RELEASE_NOTES_RETRY_SLEEP:-2}"
    body=$(gh release view "$tag" --json body --jq .body 2>/dev/null) || body=""
  fi
  [ -n "${body:-}" ]
}

# The shell the live site serves for a version, read once.
#
# The payload check proves the body and the assets agree with each other. It cannot tell a correct
# pairing from a wrong one: a package built against an old shell, with a body that says so, is
# consistent and wrong, and it passes. This is the other half - the site is the only thing that knows
# which shell a given version is supposed to carry - and it fails closed when the site cannot be read,
# because a comparison that did not happen is not a pass.
#
# A site may carry two version surfaces with different shapes, and that is a shape rather than a bug:
# alhayat-789.pages.dev answers /version.json with its ANDROID updater's file (versionCode, versionName,
# apk, sha256, size) and keeps its web stamp in the page's own <meta name="build">. Asking that file for
# a desktop build stamp is asking the wrong surface. So the read has four states and they are kept
# apart, because collapsing any two of them is how a site that is down passes a release gate:
#
#   200 with a build      the answer. The version is compared and the build is printed.
#   200 without a build   the file exists and is another surface's. Read the page's build meta, and say
#                         which source answered and what version.json did carry.
#   404                   the site answers and publishes no version.json at all. Read the page's build
#                         meta, and say so. This is a shape too, not a failure.
#   anything else         a timeout, a 5xx, a transport error. That is a site that could not be read,
#                         and it fails closed: the fallback must never become the way an unreachable
#                         site passes.
#
# If neither surface names a build, the gate fails. Two sources tried and both silent is not a pass.
site_shell() {
  local version site kind vj sv sb code page pcode keys product width
  version="${1:-}"; site="${2:-}"; kind="${3:-}"; product="${4:-${SLUG:-}}"
  [ -n "$version" ] && [ -n "$site" ] || { echo "FAIL: site-shell needs a version and a site" >&2; return 2; }
  # The format selector. Empty is the existing behaviour for every product, unchanged. A caller that names a kind
  # is saying which identity its packages record, and this reads exactly that and nothing else:
  #   content-id  the page's <meta name="build">, the content id every package carries in its app.asar: hex at
  #               the width the product declares in tools/release/content-id.json, with an optional leading 'v'.
  #               THE WIDTH IS THE PRODUCT'S. lucid and cortex publish 7 hex while the fleet moved to 12, and a
  #               product's width may not change once it has shipped. THE 'v' IS PART OF THE ID: the fleet's own
  #               derivation, tools/release/build-id.py, returns "v" + hex, and four of the five pages measured on
  #               2026-12-28 publish it that way. This rule wanted bare hex until that day, so Al-Hayat Room's cut
  #               built both legs green and died here on 'vf67414e88520' - a gate that could pass EON's bare id
  #               and refuse every other product's.
  #               A site's version.json may also carry a display stamp (orion-web-v568) beside "build"; that is
  #               not the identity the package records, so it is neither compared nor returned. version.json's
  #               own "build", when there is one, must AGREE with the page - two surfaces naming two ids is a
  #               site mid-deploy or a wrong writer, and is refused rather than resolved by picking one.
  case "$kind" in
    ""|content-id) ;;
    *) echo "FAIL: site-shell was asked for the kind '$kind', which it does not know; the kinds are: (empty), content-id" >&2; return 2 ;;
  esac
  if [ "$kind" = content-id ]; then
    case "$site" in committed:*) echo "COULD-NOT-RUN: $site is a committed path, so there is no served page to read a content id from" >&2; return 3 ;; esac
    site="${site%/}"
    page=$(curl -fsSL -m 30 "$site/" 2>/dev/null) || page=""
    [ -n "$page" ] || { echo "FAIL: $site did not answer, so the content id it serves was not measured" >&2; return 1; }
    sb=$(printf '%s' "$page" | sed -n 's/.*<meta name="build" content="\([^"]*\)".*/\1/p' | head -1)
    # THE WIDTH IS DECLARED ONCE, in tools/release/content-id.json, and read here rather than typed. This file
    # said 12 while EON's own fetcher said 8, so EON could not satisfy both: its 1.12.37 cut built both legs
    # green and died here, and its 1.12.38 cut died in the legs against the same id once this rule moved.
    if [ -z "${CONTENT_ID_HEX:-}" ]; then
      . "$(git rev-parse --show-toplevel 2>/dev/null || pwd)/tools/release/content-id.sh"
    fi
    # The product's own width when the caller names one (or SLUG is in the environment, which every release
    # step sets), and the fleet default when it does not.
    width=$(content_id_hex_for "$product")
    if ! printf '%s' "$sb" | grep -qE "^v?[0-9a-f]{${width}}$"; then
      # THE SENTENCE NAMES THE NUMBER IT GOT, because "not a 12-hex content id" is a riddle and the reader is
      # usually someone deciding whether the page or the rule is wrong. Measured 2026-12-27: EON's page
      # published the 8-hex 'a76bb431', its 1.12.37 desktop cut built both legs green, and finalize refused
      # here with a sentence that did not say what it had read.
      echo "FAIL: $site's page publishes '${sb:-no build id}', which is ${#sb} character(s) and the width declared in ${CONTENT_ID_FILE:-tools/release/content-id.json} for ${product:-the fleet} is ${width} hex - a content id is what says a package is the page it was built from, and a narrower one is a weaker identity rather than a shorter one" >&2
      return 1
    fi
    vj=$(curl -fsSL -m 30 "$site/version.json" 2>/dev/null) || vj=""
    if [ -n "$vj" ]; then
      sv=$(printf '%s' "$vj" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("build",""))' 2>/dev/null) || sv=""
      if [ -n "$sv" ] && [ "$sv" != "$sb" ]; then
        echo "FAIL: $site's page says content id $sb and its version.json says build $sv - two surfaces, two ids, so which one the packages should carry was not decided" >&2; return 1
      fi
    fi
    echo "NOTE: kind content-id: the page's meta build ($sb) is the identity compared; any display stamp in version.json is not" >&2
    printf '%s\n' "$sb"
    return 0
  fi
  # A product with no site of its own records committed:<path> as the address it came from - FERRY's page is
  # committed into its tree and copied in. Asking that string for /version.json is asking a label to answer
  # HTTP: it curls "committed:ferry/page/version.json", gets 000, and fails closed, so a product built from a
  # committed page could not finalise a desktop release at all. The shape has a name and this says it: there is
  # no served shell to compare against, the package carries its own copy, and the caller is told which of the
  # two it is looking at rather than that the site is down.
  case "$site" in
    committed:*)
      echo "COULD-NOT-RUN: $site is a committed path, not a host, so there is no served shell to read at $version - the package carries its own copy and the note names the path it was packed from" >&2
      return 3 ;;
  esac
  site="${site%/}"
  code=$(curl -sS -m 30 -o /tmp/site-shell.$$.json -w '%{http_code}' "$site/version.json" 2>/dev/null) || code="000"
  case "$code" in
    200) vj=$(cat /tmp/site-shell.$$.json 2>/dev/null); rm -f /tmp/site-shell.$$.json ;;
    404) vj=""; rm -f /tmp/site-shell.$$.json ;;
    *) rm -f /tmp/site-shell.$$.json
       echo "FAIL: $site/version.json answered $code, and a site that cannot answer is not a site that has no version file - the release gate fails closed" >&2
       return 1 ;;
  esac
  if [ -n "$vj" ]; then
    sv=$(printf '%s' "$vj" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("version",""))' 2>/dev/null) || sv=""
    sb=$(printf '%s' "$vj" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("build",""))' 2>/dev/null) || sb=""
    # A site's version.json carries more than one kind of identifier, and they are not interchangeable:
    # Nur's carries "stamp": "nur-web-v232" and "build": "a8afa09c24fd7f79", a shell stamp and a digest.
    # Reading "build" as the shell compared a stamp with a digest and refused a correct release for
    # disagreeing with something that was never the same kind of thing. So the shell comes from an
    # explicit stamp field when there is one, and "build" is only accepted when it is shaped like a
    # shell stamp; a digest is not a shell, and handing it back would be a comparison waiting to fail.
    st=$(printf '%s' "$vj" | python3 -c 'import json,sys;print(json.load(sys.stdin).get("stamp",""))' 2>/dev/null) || st=""
    [ -n "$st" ] && sb="$st"
    # A digest is not a shell stamp. Anything that is only hex and at least eight characters long is a
    # digest - "a8afa09c24fd7f79" - and returning it would compare a stamp with a hash. Everything else
    # (a shell stamp, a plain number like "0.89") is passed through as before.
    if printf '%s' "$sb" | grep -qE '^[0-9a-fA-F]{8,}$'; then sb=""; fi
    # TWO SURFACES, TWO IDS, AND ONE OF THEM IS NOT A SHELL. Measured 2026-12-21 on alhayat-room at
    # 1.5.58: the page's own <meta name="build"> said alhayat-room-web-1.5.58 - the shell every package
    # carries and the body names - while version.json's "build" said vbee7c28, which is the Worker's own
    # deployment id, not a shell. Reading "build" as the shell compared a shell with a deployment id and
    # refused a correct release whose three legs were green and whose body agreed with its assets, which
    # is the same shape as Nur's stamp-vs-digest refusal above: the field is named the same and is not the
    # same kind of thing. The page's meta is the site's statement of the shell it serves, so it decides;
    # a version.json build that differs from it is reported by name rather than picked, and a version.json
    # build that is the only surface naming anything is still used as before.
    if [ -n "$sb" ]; then
      _pm=$(curl -fsSL -m 30 "$site/" 2>/dev/null | sed -n 's/.*<meta name="build" content="\([^"]*\)".*/\1/p' | head -1) || _pm=""
      if [ -n "$_pm" ] && [ "$_pm" != "$sb" ]; then
        echo "NOTE: $site/version.json names build $sb and its page's build meta names $_pm - the page's meta is the shell the site serves, so that is what the body is compared against; $sb is another surface's identifier (the Worker's own deployment id for this product), not a shell" >&2
        sb="$_pm"
      fi
    fi
    if [ -n "$sb" ]; then
      # A site on a different version is reported, not refused. Every desktop package here carries the
      # shell it was built with and the window loads that copy, never the live site (main.js: loadFile
      # of renderer/index.html, or, where a product sets serve_scheme, the packaged directory over its
      # own scheme). So the site moving on cannot change what an installed build shows, and the site
      # disagreeing with the release is not a lie about the package. The site's own stamp is still
      # returned, so the caller can name the difference.
      [ "$sv" = "$version" ] || {
        echo "NOTE: $site serves version ${sv:-<unreadable>} and this release names $version - they are not the same version. The package carries its own copy of the shell and the window loads that copy, not the live site, so the site cannot change what this build shows; a newer site reaches the app through its own update path." >&2; }
      printf '%s\n' "$sb"
      return 0
    fi
    # 200 and no build: another surface's file. Name what it does carry, so the note is evidence.
    keys=$(printf '%s' "$vj" | python3 -c 'import json,sys;d=json.load(sys.stdin);print(", ".join(list(d)[:6]) if isinstance(d,dict) else type(d).__name__)' 2>/dev/null) || keys="unreadable"
    echo "NOTE: $site/version.json names no build; it carries $keys, so it is another surface's file (the app updater's, for this product)" >&2
  else
    echo "NOTE: $site publishes no version.json, so the site names no version" >&2
  fi
  # The page is the site's own statement of which shell it serves, and it is the only other surface
  # that has one. A page that does not answer, or answers without a build, is not a pass.
  page=$(curl -fsSL -m 30 "$site/" 2>/dev/null) || page=""
  [ -n "$page" ] || { echo "FAIL: $site did not answer, so the shell $version is supposed to carry was not measured" >&2; return 1; }
  sb=$(printf '%s' "$page" | sed -n 's/.*<meta name="build" content="\([^"]*\)".*/\1/p' | head -1)
  [ -n "$sb" ] || {
    echo "FAIL: $site names no build in version.json and none in the page's build meta, so the shell $version is supposed to carry was not measured" >&2; return 1; }
  echo "NOTE: the shell was read from the page's own build meta ($sb) and only the shell was compared" >&2
  printf '%s\n' "$sb"
}

# note_body <product> <version> <stamp> <site> - the sentence, from its pieces.
#
# IT IS A FUNCTION SO THE SENTENCE CAN BE TESTED WITHOUT A RELEASE. It used to be one string per branch with
# the pieces pasted into it, and the only way to see what it said was to publish something. Each piece is
# its own sentence now, and the self-test calls this directly.
note_body() {
  local product=$1 version=$2 stamp=$3 site=$4 body
  case "$site" in
    committed:*) body="$product desktop $version, built from the shell $stamp in the tree it was packed from ($site)." ;;
    *) body="$product desktop $version, built from the shell $stamp that $site was serving when this package fetched it." ;;
  esac
  [ -n "${BUILT_BY:-}" ] && body="$body Built by $BUILT_BY."
  # THE SIGNATURE SENTENCE READS A SIGNATURE. It used to be typed here and appended to every body
  # unconditionally - "Unsigned builds; Windows SmartScreen may warn." - with nothing reading a signature to
  # check it. Measured 2026-12-28: that sentence is on every desktop release in the archive, and there is queued
  # work to sign the installers for SmartScreen and Gatekeeper, so the line does not rot slowly: it becomes false
  # at a known moment and would go on being written afterwards. SIGNATURE_STATE is what cmd_write measured from
  # the installer it downloaded, and a state it could not measure says so instead of assuming unsigned.
  case "${SIGNATURE_STATE:-unmeasured}" in
    signed) : ;;
    unsigned) body="$body Unsigned builds; Windows SmartScreen may warn." ;;
    no-installer) : ;;
    *) body="$body Signing: the installer's signature was not read for this cut, so this note does not say whether Windows will warn." ;;
  esac
  [ -n "${EXTRA_NOTE:-}" ] && body="$body $EXTRA_NOTE"
  printf '%s' "$body"
}

# THE COMMIT THE BYTES CAME FROM, resolved in one place so it can be asked and tested without a release.
# SOURCE_COMMIT when the lane sets it, HEAD otherwise. It is deliberately NOT derived from GITHUB_SHA: in a
# release workflow that is the tagged commit, but in a build harness it is the harness commit, and naming the
# harness as the build is the defect the gate caught on lucid-desktop-v1.10.161.
source_commit() {
  local src="${SOURCE_COMMIT:-}"
  [ -n "$src" ] || src=$(git rev-parse HEAD 2>/dev/null || true)
  printf '%s' "$src"
}

cmd_write() {
  local tag product version site; shift 0
  tag="$1"; product="$2"; version="$3"; site="$4"; shift 4
  # A product with no site of its own is a shape, not a missing value: FERRY's page is committed into its
  # tree and copied in, so there is no host to name. Saying so here, by name, is the difference between a
  # guard that describes what is absent and one that prints a blank inside a sentence - which is what this
  # check did on FERRY-0.1.5-amd64.deb, where the message read "does not record  anywhere" and looked
  # like the package was at fault.
  [ -n "$site" ] || {
    echo "FAIL: no site configured for this product, so the note cannot name the address this package came from. Pass the address the fetcher read - a URL, or committed:<path> for a package built from a committed tree"
    exit 1; }
  # THE SITE FIELD IS ONE ADDRESS, because the sentence puts it inside one: "... built from the shell
  # <stamp> that <site> was serving when this package fetched it". A caller that appended something to the
  # address did not extend the note - it landed in the middle of that sentence, and Al-Hayat Room 1.5.70
  # and 1.5.73 both published as "that https://... ; built by linux <sha>; mac <sha>; windows <sha> was
  # serving when this package fetched it". Anything else the note must say gets its own field (BUILT_BY,
  # EXTRA_NOTE) and its own sentence.
  case "$site" in
    committed:*) : ;;
    *[[:space:]\;]*) echo "FAIL: the site field carries '$site', which is more than one address. The note puts this value inside the sentence '<product> desktop <version>, built from the shell <stamp> that <site> was serving when this package fetched it', so anything appended to it lands in the middle of that sentence. Pass the address alone; give anything else its own field."
      exit 1 ;;
  esac
  # EVERY LEG NAMES ITS COMMIT, OR THE NOTE DOES NOT NAME THE LEGS. One leg with nothing beside it would be
  # left out of a list that then reads as complete, which is the failure this list exists to prevent.
  if [ -n "${BUILT_BY:-}" ]; then
    if printf '%s\n' "$BUILT_BY" | tr ';' '\n' | sed 's/^[[:space:]]*//; s/[[:space:]]*$//' | grep -v '^$' \
       | grep -qvE '^[A-Za-z0-9._-]+ [0-9a-f]{40}$'; then
      echo "FAIL: BUILT_BY carries '$BUILT_BY', and every entry in it must be '<platform> <40-character commit>'. The note says what shipped, so a leg with no commit stops it rather than being dropped."
      exit 1
    fi
  fi
  local tmp stamp
  tmp=$(mktemp -d)
  ensure_release "$tag" "$product" "$version"
  local pat args=()
  for pat in "$@"; do args+=(--pattern "$pat"); done
  gh release download "$tag" --dir "$tmp" "${args[@]}" >/dev/null
  local n=0
  stamp=""
  # THE SIGNATURE IS READ FROM THE INSTALLER THIS NOTE DESCRIBES, downloaded into $tmp below with the rest of the
  # assets. pe-signature.py reads the PE certificate table; a state it cannot measure is reported as such, never
  # as unsigned.
  SIGNATURE_STATE=""
  SIG_TOOL="$(dirname "${BASH_SOURCE[0]:-$0}")/../tools/release/pe-signature.py"
  for f in "$tmp"/*.exe; do
    [ -f "$f" ] || continue
    # THE LOG SAYS WHICH KIND OF "NOT MEASURED" THIS IS. A tool missing from the checkout and an installer whose
    # header cannot be read both end with the note saying it did not read a signature - that sentence is right
    # either way - but they are different faults and the body cannot tell them apart. The log can, so it does:
    # the tool's own answer when it has one, and its error when it does not.
    if [ ! -f "$SIG_TOOL" ]; then
      echo "note: $SIG_TOOL is not in this checkout, so the installer's signature was not read - the note says it was not read rather than calling it unsigned"
      SIGNATURE_STATE=""
    else
      SIG_ANSWER=$(python3 "$SIG_TOOL" "$f" 2>&1) || true
      case "$SIG_ANSWER" in
        signed|unsigned) SIGNATURE_STATE="$SIG_ANSWER" ;;
        *) SIGNATURE_STATE="unmeasured"; echo "note: the signature of $(basename "$f") was not measured: ${SIG_ANSWER:-the tool printed nothing}" ;;
      esac
    fi
    echo "signature of $(basename "$f"): ${SIGNATURE_STATE:-unmeasured}"
    break
  done
  [ -n "$SIGNATURE_STATE" ] || SIGNATURE_STATE="unmeasured"
  if [ -z "$(ls "$tmp"/*.exe 2>/dev/null)" ]; then SIGNATURE_STATE="no-installer"; echo "signature: this release carries no Windows installer, so the note says nothing about signing"; fi
  for f in "$tmp"/*; do
    [ -f "$f" ] || continue
    n=$((n+1))
    host=$(recorded_address "$site")
    raw=$(stamp_of "$f" "$host") || { echo "FAIL: could not read the stamp out of $(basename "$f")"; exit 1; }
    hits=$(printf '%s\n' "$raw" | sed -n 's/^sitehits=//p')
    s=$(printf '%s\n' "$raw" | sed '/^sitehits=/d')
    [ -n "$s" ] || { echo "FAIL: could not read the stamp out of $(basename "$f")"; exit 1; }
    echo "stamp in $(basename "$f"): $s"
    # The note names an address, so the payload has to record that address. An alias can serve
    # something else tomorrow; a note that names it is a claim nobody can re-check, which is the
    # same defect as a note that names a build the payload does not carry.
    if [ "${hits:-0}" -lt 1 ]; then
      # The payloads built before this check existed were fetched from the alias and record the
      # alias, not the immutable deployment. Naming the immutable address is still the better
      # note - it is the address that cannot change - but only when the address has been checked
      # against the deployment itself. ALLOW_UNRECORDED_SITE says that check was done by hand and
      # must be stated in the note.
      if [ "${ALLOW_UNRECORDED_SITE:-0}" = "1" ]; then
        echo "note: $(basename "$f") does not record $host; naming it anyway because ALLOW_UNRECORDED_SITE=1 (the address was checked against the deployment's own build.json)"
      else
        echo "FAIL: $(basename "$f") does not record $host anywhere, so the note cannot name it as the address this package came from"
        exit 1
      fi
    fi
    if [ -z "$stamp" ]; then stamp="$s"
    elif [ "$stamp" != "$s" ]; then
      echo "FAIL: the assets of $tag carry different shells ($stamp and $s), so no single note can describe them"
      exit 1
    fi
  done
  [ "$n" -gt 0 ] || { echo "FAIL: $tag carries no asset matching $*"; exit 1; }

  local body
  body=$(note_body "$product" "$version" "$stamp" "$site")
  # THE NOTE NAMES THE COMMIT THESE BYTES CAME FROM, NOT ONLY THE SHELL THEY SERVE. The sentence above names a
  # shell build - a content hash of the tree the site was serving - which is a true statement about the page and
  # no statement at all about the tree the package was built from. Measured 2026-12-30: 1726 of the repository's
  # 2262 tags carry a body that names no commit, and this is the writer that produced most of them.
  #
  # The commit is read from the checkout the lane built, never typed: SOURCE_COMMIT when the lane sets it, HEAD
  # otherwise. tools/release/release-body.mjs then composes the sentence and refuses a short sha, a commit that
  # does not resolve here, or a body that would name a tree nobody can look at - so a lane that cannot say which
  # tree it built stops here instead of publishing a note that says nothing.
  local src
  src=$(source_commit)
  [ -n "$src" ] || { echo "FAIL: no source commit (SOURCE_COMMIT is unset and git rev-parse HEAD answered nothing), so the note cannot name the commit these bytes came from"; exit 1; }
  # AND THE TAG HAS TO BE ABLE TO REACH IT, or the note is a claim the release refutes. Measured after
  # publication this is a red row; measured here it is a note that is never written. A tag that is not in this
  # checkout is not measured, and that is said rather than assumed: these lanes build first and tag after.
  local tagsha
  tagsha=$(git rev-parse --verify "refs/tags/$tag^{commit}" 2>/dev/null || true)
  if [ -z "$tagsha" ]; then
    echo "note: the tag $tag is not in this checkout, so whether its history contains $src was not measured here; the release-body gate measures it after publication"
  elif [ "$tagsha" != "$src" ] && ! git merge-base --is-ancestor "$src" "$tagsha" 2>/dev/null; then
    echo "FAIL: $tag points at $tagsha and its history does not contain $src, so this note would name code these bytes were not built from. Fix the commit or the tag; writing the sentence is not a fix."; exit 1
  fi
  local prov=""
  prov=$(node "$(dirname "${BASH_SOURCE[0]:-$0}")/../tools/release/release-body.mjs" --commit "$src" 2>&1 | head -1) || true
  case "$prov" in
    Built\ from\ *) : ;;
    *) echo "FAIL: the commit sentence could not be written ($prov), so this note would name no commit"; exit 1 ;;
  esac
  rm -rf "$tmp"
  # TWO WAYS TO WRITE, and the default is the old one until a lane has adopted the new one on purpose.
  #
  # `replace` sets the whole body, which is what this did until 15 December, when it set FERRY 0.1.13's body
  # and dropped the Android lane's install sentence that had been written to the same tag an hour earlier.
  #
  # `lines` hands the sentence to tools/release/rewrite-body.sh, which owns lines by the text before the colon,
  # keeps every other line that carries its own evidence, and reads the whole body back - failing when a line it
  # did not own has disappeared. The sentence gains a stable kind ("desktop:") and the run that measured it, so a
  # later writer keeps it instead of treating it as somebody's prose.
  # THE SENTENCE NAMES A BUILD, SO IT MUST SAY WHICH RUN WROTE IT - IN BOTH MODES. rewrite-body.sh refuses a
  # line that names a build (a shell stamp, a commit, a version) and carries no evidence=, because it cannot
  # tell such a line from somebody's prose and will not drop the only sentence saying what the bytes were
  # built from. The lines path has always carried the token. The replace path wrote the same sentence without
  # it, so the next writer to touch that release refused: on 2026-12-28, alhayat-room-desktop-v1.5.329's
  # serve-scheme line was refused with "this line names a build and carries no evidence=, so it was neither
  # kept nor dropped", and the cut stopped with every platform built. The token is the run that wrote it,
  # which is a true statement in both modes, so both modes carry it.
  local ev=""
  [ -n "${GITHUB_RUN_ID:-}" ] && ev=" evidence=run:$GITHUB_RUN_ID"
  if [ "${RELEASE_BODY_MODE:-replace}" = "lines" ]; then
    local repo="${GITHUB_REPOSITORY:-}"
    [ -n "$repo" ] || repo=$(gh repo view --json nameWithOwner -q .nameWithOwner 2>/dev/null || true)
    [ -n "$repo" ] || { echo "FAIL: GITHUB_REPOSITORY is unset and the repository could not be read, so which release this writes was not decided"; exit 1; }
    bash "$(dirname "${BASH_SOURCE[0]:-$0}")/../tools/release/rewrite-body.sh" --repo "$repo" --tag "$tag" \
      --commit "$src" --require "$stamp" --require-evidence --line "desktop: $body$ev" \
      || { echo "FAIL: the note for $tag could not be written through the line-owning writer, so the body is unchanged"; exit 1; }
  else
    # THE REPLACE PATH CARRIES THE COMMIT TOO. It sets the whole body, so a note written here without the
    # provenance sentence would overwrite one a lines-mode lane had written - the FERRY 0.1.13 defect in the
    # other direction.
    gh release edit "$tag" --notes "$prov

$body$ev"
  fi
  echo "note written from the payload ($n asset(s) read, stamp $stamp):"
  printf '%s\n' "$body"
}

cmd_check() {
  local tag tmp body body_stamp
  tag="$1"
  tmp=$(mktemp -d)
  body=$(gh release view "$tag" --json body --jq .body 2>/dev/null) || body=""
  if [ -z "${body:-}" ]; then
    # THE SAME RETRY AS body_shell_of, so a read that answers nothing is a moment, not a finding.
    sleep "${RELEASE_NOTES_RETRY_SLEEP:-2}"
    body=$(gh release view "$tag" --json body --jq .body 2>/dev/null) || body=""
  fi
  if [ -z "${body:-}" ]; then
    # NOTHING WAS READ, SO NOTHING IS SAID ABOUT THE RELEASE. This used to fall through to the sentence below,
    # which told the reader the body names no shell build - about a body nobody had seen.
    echo "COULD NOT LOOK: $tag's body came back empty twice, so whether it names a shell build was not measured. Nothing was concluded about the release and it stays a draft."
    exit 3
  fi
  body_stamp=$(shell_of_body "$body")
  if [ -z "$body_stamp" ]; then
    echo "FAIL: $tag's body names no shell build, so it cannot be checked against its assets. The body that was read begins: $(printf '%s' "$body" | head -1)"
    exit 1
  fi
  echo "body says: $body_stamp"
  gh release download "$tag" --dir "$tmp" --pattern '*.deb' --pattern '*.exe' --pattern '*.dmg' --pattern '*.AppImage' >/dev/null
  local bad=0 n=0 f s
  for f in "$tmp"/*; do
    [ -f "$f" ] || continue
    n=$((n+1))
    s=$(stamp_of "$f") || { echo "FAIL: could not read the stamp out of $(basename "$f")"; bad=1; continue; }
    if [ "$s" = "$body_stamp" ]; then
      echo "ok: $(basename "$f") carries $s"
    else
      echo "FAIL: $(basename "$f") carries $s, and the body says $body_stamp"
      bad=1
    fi
  done
  [ "$n" -gt 0 ] || { echo "FAIL: $tag carries no package to check"; exit 1; }
  rm -rf "$tmp"
  [ "$bad" -eq 0 ] || { echo "FAIL: $tag's body does not describe its payload"; exit 1; }
  echo "PASS: every one of $n asset(s) carries the shell the body names ($body_stamp)"
}

# Which platforms the release actually carries, read from its own assets.
#
# The sentence below names the platforms a macOS user is left with, and it was a caller-supplied
# constant: "Android and Linux" for FERRY, which quietly dropped Windows on a release that had it.
# A constant is the defect - it is true until a release adds or drops a platform, and then the one
# sentence a person reads before downloading is false. So the list is read from the release's asset
# names, which is the same source the platform-set block in the body is written from.
#
# The caller passes "derive" instead of a phrase. If the assets cannot be read (no gh, no token, no
# release yet) the caller's own phrase is the fallback, and the caller is where that fallback lives.
platforms_on_release() { # <slug> <version> <fallback-phrase>
  local slug="$1" version="$2" fallback="$3" names out=""
  [ -n "${GITHUB_REPOSITORY:-}" ] || { printf '%s' "$fallback"; return 0; }
  command -v gh >/dev/null 2>&1 || { printf '%s' "$fallback"; return 0; }
  names=$(gh api "repos/$GITHUB_REPOSITORY/releases?per_page=30" \
    --jq ".[] | select([.assets[].name] | map(test(\"$version\")) | any) | .assets[].name" 2>/dev/null) || names=""
  [ -n "$names" ] || { printf '%s' "$fallback"; return 0; }
  local win=0 linux=0 android=0
  while IFS= read -r n; do
    case "$n" in
      *.exe) win=1 ;;
      *.deb|*.AppImage|*.rpm) linux=1 ;;
      *.apk|*.aab) android=1 ;;
    esac
  done <<EOF_NAMES
$names
EOF_NAMES
  [ "$win" = 1 ] && out="Windows"
  [ "$linux" = 1 ] && out="${out:+$out, }Linux"
  [ "$android" = 1 ] && out="${out:+$out and }Android"
  printf '%s' "${out:-$fallback}"
}

cmd_missing() {
  local product version platform others base prev ownsentence
  product="${1:-}"; version="${2:-}"; platform="${3:-}"
  # THE DISPATCHER'S OWN SENTENCE, WHEN IT GAVE ONE. A caller that knows WHY the platform is absent - no Intel
  # runner was offered - says it in one sentence, and that sentence replaces the generated one rather than
  # being appended after it. FERRY 0.1.20's note carried both, and they disagreed about the same fact: "The
  # macOS build for 0.1.20 did not publish" and then "macOS was not built for this cut". The first was true and
  # the second was the reason, and a reader got two claims where there was one fact. The feed checks below
  # still run, so a supplied sentence cannot paper over a feed that already names this version for mac.
  ownsentence="${6:-}"
  # The platforms this release does carry. "derive" reads them from the release's own assets; a phrase
  # is used as given and doubles as the fallback when the assets cannot be read.
  others="${4:-Windows, Linux and Android}"
  [ "$others" = "derive" ] && others=$(platforms_on_release "$product" "$version" "Windows, Linux and Android")
  # Only the platforms this sentence can actually describe. The sentence names what the other three
  # products are, so it is written for macOS and for nothing else; a platform added here without its
  # own sentence would ship a note that talks about the wrong product set.
  [ "$platform" = "mac" ] || { echo "FAIL: '$platform' is not a platform this note has a sentence for; only mac is" >&2; return 2; }
  [ -n "$product" ] && [ -n "$version" ] || { echo "FAIL: missing needs a product and a version" >&2; return 2; }
  # FEED_BASE is required, never defaulted. A check that falls back to the live host measures production
  # when it should have measured a fixture, and then it passes for the wrong reason - the default is the
  # fault, not the address. The caller names the feed it means; a caller that forgets fails here.
  base="${FEED_BASE:-}"
  [ -n "$base" ] || { echo "FAIL: FEED_BASE is not set, so the feed this sentence must be read from was not named - nothing was measured" >&2; return 2; }
  prev=$(curl -fsS -m 30 "$base/version/$product/$platform.json" 2>/dev/null \
    | python3 -c "import json,sys;print(json.load(sys.stdin).get('version',''))" 2>/dev/null) || prev=""
  # No previous version has two different causes and they are not the same fact:
  #   - the product has never shipped this platform at all (the feed answers nothing), and
  #   - the product has it on an older version and this cut did not carry it.
  # Only the second is a hole in the note. For the first, a caller that knows the fact supplies the
  # sentence as the fifth argument, and it is used verbatim: Al-Hayat Room has never had a macOS build,
  # so there is no version to point a macOS user at, and the feed can never name one until a mac leg
  # publishes. A caller that supplies nothing still gets the refusal, so an unstated case cannot become a
  # note with a hole in it.
  if [ -z "$prev" ]; then
    fallback="${5:-}"
    [ -n "$fallback" ] || { echo "FAIL: the feed at $base names no $platform version for $product, so the note cannot say what a $platform user gets instead" >&2; return 1; }
    printf '%s' "$fallback"
    return 0
  fi
  # The sentence is a claim about the feed, so it is checked against the feed: if the feed already
  # names this version for that platform, saying it did not publish is false.
  [ "$prev" != "$version" ] || { echo "FAIL: the feed already names $product $platform at $version, so a note saying that build did not publish would be false" >&2; return 1; }
  # One platform is singular: "Linux are 0.1.14" is the sentence a derivation with a single asset
  # would otherwise write.
  if [ -n "$ownsentence" ]; then
    printf '%s' "$ownsentence"
    return 0
  fi
  local verb="are"
  case "$others" in
    *,*|*" and "*) ;;
    *) verb="is" ;;
  esac
  printf 'The macOS build for %s did not publish, so macOS stays on %s. %s %s %s.' \
    "$version" "$prev" "$others" "$verb" "$version"
}

# --self-test: the sentence, its two refusals, and the fact that an ordinary note is untouched.
if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir, so the sentence was never exercised"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/feed/version/eon" "$st/empty"
  printf '{"product":"eon","platform":"mac","version":"1.12.14"}\n' > "$st/feed/version/eon/mac.json"
  # A second feed naming a different macOS version: the sentence has to follow the feed it was given, so
  # a number written into this script would pass the first case and fail this one.
  mkdir -p "$st/feed2/version/eon"
  printf '{"product":"eon","platform":"mac","version":"1.12.9"}\n' > "$st/feed2/version/eon/mac.json"
  bad=0; n=0; FAILED=()
  st_run() { # <name> <feed base> <version> <platform> <expect rc> <expect text> [caller's list]
    local name=$1 base=$2 ver=$3 plat=$4 want_rc=$5 want_text=$6 list=${7:-} out rc
    out=$(FEED_BASE="$base" bash "$0" missing eon "$ver" "$plat" ${list:+"$list"} 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ]; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
    elif ! printf '%s' "$out" | grep -qF "$want_text"; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: does not say '$want_text'"; printf '%s\n' "$out" | sed 's/^/    /'
    else echo "PASS self-test: $name -> exit $rc, and it said why"; fi
  }
  st_run mac-sentence "file://$st/feed" 1.12.16 mac 0 \
    'The macOS build for 1.12.16 did not publish, so macOS stays on 1.12.14. Windows, Linux and Android are 1.12.16.'
  st_run feed-already-at-this-version "file://$st/feed" 1.12.14 mac 1 'would be false'
  st_run sentence-follows-the-feed "file://$st/feed2" 1.12.16 mac 0 \
    'so macOS stays on 1.12.9.'
  # A caller that does not build Android passes its own list; the default is not a test of this path.
  st_run caller-supplied-list "file://$st/feed" 1.12.16 mac 0 \
    'Windows and Linux are 1.12.16.' 'Windows and Linux'
  st_run feed-names-no-mac "file://$st/empty" 1.12.16 mac 1 'names no mac version'
  # A DISPATCHER THAT SAYS WHY: its sentence replaces the generated one rather than following it, so the note
  # carries one claim about one fact. FERRY 0.1.20 carried both - "did not publish, so macOS stays on 0.1.19"
  # and "was not built for this cut: no Intel runner was offered" - and a reader had to reconcile them.
  own='macOS was not built for this cut: no Intel runner was offered, so this release carries Windows and Linux only.'
  out=$(FEED_BASE="file://$st/feed" bash "$0" missing eon 1.12.16 mac 'Windows and Linux' '' "$own" 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  if [ "$rc" = 0 ] && [ "$out" = "$own" ]; then
    echo "PASS self-test: own-sentence-replaces-the-generated-one -> exit 0, and the note carries only the caller's sentence"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL own-sentence-replaces-the-generated-one: exit $rc, and it said: $out"
  fi
  # ...and a supplied sentence is still refused when the feed already names this version for mac: the feed
  # check runs before the sentence is chosen, so a caller cannot talk its way past a false claim.
  out=$(FEED_BASE="file://$st/feed" bash "$0" missing eon 1.12.14 mac 'Windows and Linux' '' "$own" 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -q 'would be false'; then
    echo "PASS self-test: own-sentence-cannot-skip-the-feed-check -> exit 1, and it said why"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL own-sentence-cannot-skip-the-feed-check: exit $rc, and it said: $out"
  fi
  # The two facts that must not be confused. A product that has never shipped mac has no version to
  # point at, so a caller that knows that supplies the sentence and it is used verbatim...
  out=$(FEED_BASE="file://$st/empty" bash "$0" missing eon 1.12.16 mac "Windows and Linux" \
    "Al-Hayat Room does not have a macOS build yet, so this release carries Windows and Linux." 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  if [ "$rc" = "0" ] && [ "$out" = "Al-Hayat Room does not have a macOS build yet, so this release carries Windows and Linux." ]; then
    echo "PASS self-test: never-shipped-mac -> exit 0, the caller's own sentence, verbatim"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL never-shipped-mac: exit $rc, said: $out"
  fi
  # ...and a product that HAS mac on an older version is a different fact: the sentence stays the
  # generated one, so a supplied fallback can never paper over a real previous version.
  out=$(FEED_BASE="file://$st/feed" bash "$0" missing eon 1.12.16 mac "Windows and Linux" \
    "Al-Hayat Room does not have a macOS build yet, so this release carries Windows and Linux." 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  case "$out" in
    *'so macOS stays on 1.12.14.'*) echo "PASS self-test: mac-on-an-older-version -> the generated sentence, the fallback ignored" ;;
    *) bad=$((bad+1)); echo "SELF-TEST FAIL mac-on-an-older-version: the fallback was used where a real previous version exists: $out" ;;
  esac
  # "derive" reads the platforms off the release's own assets. The stub gh answers with a Windows
  # installer and an Android package and no Linux one, so a constant would be caught here: the
  # sentence must say Windows and Android, and it must say "are", not "is".
  mkdir -p "$st/bin"
  printf '#!/bin/sh\nfor n in X-1.12.16.apk X-1.12.16-x64.exe latest.yml; do echo "$n"; done\n' > "$st/bin/gh"
  chmod +x "$st/bin/gh"
  out=$(PATH="$st/bin:$PATH" GITHUB_REPOSITORY=example/repo FEED_BASE="file://$st/feed" \
    bash "$0" missing eon 1.12.16 mac derive 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  case "$out" in
    *'Windows and Android are 1.12.16.'*) ;;
    *) bad=$((bad+1)); echo "SELF-TEST FAIL derive-from-assets: it said: $out" ;;
  esac
  # And a single platform is singular.
  printf '#!/bin/sh\nfor n in X-1.12.16-amd64.deb; do echo "$n"; done\n' > "$st/bin/gh"
  chmod +x "$st/bin/gh"
  out=$(PATH="$st/bin:$PATH" GITHUB_REPOSITORY=example/repo FEED_BASE="file://$st/feed" \
    bash "$0" missing eon 1.12.16 mac derive 2>&1) && rc=0 || rc=$?
  n=$((n+1))
  case "$out" in
    *'Linux is 1.12.16.'*) ;;
    *) bad=$((bad+1)); echo "SELF-TEST FAIL derive-one-platform: it said: $out" ;;
  esac
  st_run platform-without-a-sentence "file://$st/feed" 1.12.16 windows 2 'only mac is'
  # The site half: the shell a version is supposed to carry, read once, and refused when the site
  # cannot be read or is serving a different version. A site that serves a different shell is the case
  # that a payload-only check cannot see.
  mkdir -p "$st/site" "$st/site-nobuild" "$st/site-old" "$st/site-two-surfaces" "$st/site-silent" "$st/site-eon-eight" "$st/nofile"
  # The shape EON shipped until 2026-12-27: a real id, agreed by the page and by version.json, at 8 hex.
  printf '<html><head><meta name="build" content="a76bb431"></head><body></body></html>\n' > "$st/site-eon-eight/index.html"
  printf '{"build":"a76bb431","version":"1.12.37"}\n' > "$st/site-eon-eight/version.json"
  printf '{"version":"1.12.16","build":"0.89"}\n' > "$st/site/version.json"
  printf '{"version":"1.12.16"}\n' > "$st/site-nobuild/version.json"
  printf '{"version":"1.12.15","build":"0.88"}\n' > "$st/site-old/version.json"
  # A site whose version.json is another surface's file (the Al-Hayat shape: the Android updater's
  # versionCode/versionName/apk) and whose web stamp lives in the page. The gate must read the page and
  # say which source answered; it must not refuse, and it must not pass silently.
  printf '{"versionCode":16,"versionName":"2.5","apk":"x","sha256":"y","size":1}\n' > "$st/site-two-surfaces/version.json"
  printf '<html><head><meta name="build" content="alhayat-web-2.6.7"></head><body></body></html>\n' > "$st/site-two-surfaces/index.html"
  # Two surfaces tried and both silent is not a pass.
  # The shape that refused NUR's release: a digest in "build" and the shell stamp in "stamp" beside it.
  # site-shell must return the stamp, and must never return the digest as if it were a shell.
  mkdir -p "$st/site-digest"
  printf '{"product":"nur","stamp":"nur-web-v232","build":"a8afa09c24fd7f79"}\n' > "$st/site-digest/version.json"
  printf '{"versionCode":16,"versionName":"2.5"}\n' > "$st/site-silent/version.json"
  printf '<html><head></head><body></body></html>\n' > "$st/site-silent/index.html"
  printf '<html><head><meta name="build" content="0.89"></head></html>\n' > "$st/site-nobuild/index.html"
  # The Nur shape: the site publishes no version.json at all and keeps its stamp in the page.
  printf '<html><head><meta name="build" content="0.89"></head></html>\n' > "$st/nofile/index.html"
  ss_run() { # <name> <version> <site> <expect rc> <expect text>
    local name=$1 ver=$2 site=$3 want_rc=$4 want_text=$5 out rc
    out=$(bash "$0" site-shell "$ver" "$site" 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ]; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
    elif ! printf '%s' "$out" | grep -qF "$want_text"; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: does not say '$want_text'"; printf '%s\n' "$out" | sed 's/^/    /'
    else echo "PASS self-test: $name -> exit $rc, and it said why"; fi
  }
  # The four states are HTTP states - 200 with a build, 200 without one, 404, and a site that cannot
  # answer - and file:// has no status codes at all, so these cases are served over real HTTP. A port
  # with nothing listening is the transport failure; the rest are directories.
  port=$(( 20000 + RANDOM % 20000 ))
  ( cd "$st" && exec python3 -m http.server "$port" --bind 127.0.0.1 ) >/dev/null 2>&1 &
  srv=$!
  trap 'kill "$srv" 2>/dev/null; rm -rf "$st"' EXIT
  up=0
  for i in $(seq 1 50); do
    if curl -s -o /dev/null -m 2 "http://127.0.0.1:$port/site/version.json"; then up=1; break; fi
    sleep 0.2
  done
  [ "$up" = "1" ] || { echo "SELF-TEST: no local HTTP server, so the site read was never exercised"; exit 3; }
  H="http://127.0.0.1:$port"
  ss_run site-shell-agrees 1.12.16 "$H/site" 0 '0.89'
  # A site on a different version than the release is reported with its reason, not refused: the
  # package carries the shell it was built with, so the site disagreeing is not a lie about it. An
  # unreadable site is still refused (site-shell-unreadable below), because that is a measurement
  # that did not happen.
  ss_run site-shell-version-differs 1.12.15 "$H/site" 0 'they are not the same version'
  ss_run site-shell-unreadable 1.12.16 "http://127.0.0.1:1" 1 'cannot answer'
  ss_run site-shell-no-build 1.12.16 "$H/site-nobuild" 0 "page's own build meta"
  ss_run site-shell-two-surfaces 2.6.3 "$H/site-two-surfaces" 0 'alhayat-web-2.6.7'
  ss_run site-shell-two-surfaces-says-what-it-carried 2.6.3 "$H/site-two-surfaces" 0 'carries versionCode'
  ss_run site-shell-no-build-anywhere 1.12.16 "$H/site-silent" 1 'none in the page'
  ss_run site-shell-no-version-json 1.12.16 "$H/nofile" 0 'publishes no version.json'
  # The case that refused a correct NUR release: a digest in "build", the shell in "stamp". The answer
  # has to be the shell stamp, and the digest must not come back as one.
  ss_run site-shell-stamp-beside-a-digest 0.1.6 "$H/site-digest" 0 'nur-web-v232'
  # The ORION shape, and the selector that exists for it: version.json carries a content id in "build" AND a display
  # stamp in "stamp"; the page meta is the content id the packages record. Default behaviour is unchanged
  # (it returns the stamp); the content-id kind returns the id and never the stamp.
  mkdir -p "$st/orion-both" "$st/orion-badbuild" "$st/orion-badpage"
  printf '{"version":"0.5.7","build":"adc30013942b","stamp":"orion-web-v568"}\n' > "$st/orion-both/version.json"
  printf '<html><head><meta name="build" content="adc30013942b"></head></html>\n' > "$st/orion-both/index.html"
  printf '{"version":"0.5.7","build":"deadbeef0000","stamp":"orion-web-v568"}\n' > "$st/orion-badbuild/version.json"
  printf '<html><head><meta name="build" content="adc30013942b"></head></html>\n' > "$st/orion-badbuild/index.html"
  printf '{"version":"0.5.7","build":"ffffffffffff","stamp":"orion-web-v568"}\n' > "$st/orion-badpage/version.json"
  printf '<html><head><meta name="build" content="ffffffffffff"></head></html>\n' > "$st/orion-badpage/index.html"
  sk_run() { # <name> <version> <site> <kind> <expect rc> <expect exact stdout or ''> <expect stderr text or ''>
    local name=$1 ver=$2 site=$3 kind=$4 want_rc=$5 want_out=$6 want_err=$7 out err rc
    err=$(mktemp); out=$(bash "$0" site-shell "$ver" "$site" "$kind" 2>"$err") && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ]; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; cat "$err" | sed 's/^/    /'
    elif [ "$out" != "$want_out" ]; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: stdout '$out', wanted '$want_out'"
    elif [ -n "$want_err" ] && ! grep -qF "$want_err" "$err"; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: does not say '$want_err'"; cat "$err" | sed 's/^/    /'
    else echo "PASS self-test: $name -> exit $rc, stdout '$out'"; fi
    rm -f "$err"
  }
  # THE PAGE'S META DECIDES, AND THAT IS A MEASURED DECISION, NOT A PREFERENCE. On 2026-12-21 alhayat-room
  # 1.5.58 served a page whose meta named the shell every package carries (alhayat-room-web-1.5.58) and a
  # version.json whose "build" named the Worker's own deployment id (vbee7c28); reading the stamp first
  # compared a shell with a deployment id and refused a correct release. So the default returns the page's
  # meta when it disagrees, and the stamp only when the page names nothing. This case used to expect the
  # stamp and was left behind by that change - a stale expectation is not a fixture, and it taught nothing
  # but "this test is red", which is how a real failure hides.
  sk_run site-shell-page-meta-decides 0.5.7 "$H/orion-both" "" 0 'adc30013942b' 'the shell the site serves'
  mkdir -p "$st/orion-nopagemeta"
  printf '{"version":"0.5.7","build":"adc30013942b","stamp":"orion-web-v568"}\n' > "$st/orion-nopagemeta/version.json"
  printf '<html><head><title>no build meta here</title></head></html>\n' > "$st/orion-nopagemeta/index.html"
  sk_run site-shell-stamp-when-the-page-names-nothing 0.5.7 "$H/orion-nopagemeta" "" 0 'orion-web-v568' ''
  sk_run site-shell-content-id-returns-the-id-not-the-stamp 0.5.7 "$H/orion-both" content-id 0 'adc30013942b' 'any display stamp in version.json is not'
  sk_run site-shell-content-id-refuses-a-wrong-build-beside-the-right-stamp 0.5.7 "$H/orion-badbuild" content-id 1 '' 'two surfaces, two ids'
  # A wrong id served consistently is returned as the id it is, so the caller's comparison to what the packages carry fails.
  sk_run site-shell-content-id-returns-a-wrong-id-as-wrong 0.5.7 "$H/orion-badpage" content-id 0 'ffffffffffff' ''
  # EON'S REAL FAILURE, not a description of it: its page published the 8-hex a76bb431 and its 1.12.37
  # desktop cut built both legs green before finalize refused here on 2026-12-27.
  sk_run site-shell-content-id-refuses-an-8-hex-id 1.12.16 "$H/site-eon-eight" content-id 1 '' 'is 8 character(s) and the width declared in'
  sk_run site-shell-content-id-needs-a-hex-id 1.12.16 "$H/site" content-id 1 '' 'character(s) and the width declared in'
  # THE V PREFIX IS PART OF THE ID. Al-Hayat Room's page publishes 'vf67414e88520' and its cut built linux and
  # windows green on 2026-12-28 before this rule refused it at the last step. Measured the same night: prism,
  # ident and datum-tv publish a v-prefixed 12 too, while eon and datumhq publish 12 bare. Both shapes are ids.
  mkdir -p "$st/site-vprefix" "$st/site-seven"
  printf '<html><head><meta name="build" content="vadc30013942b"></head></html>\n' > "$st/site-vprefix/index.html"
  printf '{"version":"0.5.7","build":"vadc30013942b"}\n' > "$st/site-vprefix/version.json"
  sk_run site-shell-content-id-accepts-a-v-prefixed-id 0.5.7 "$H/site-vprefix" content-id 0 'vadc30013942b' ''
  # AND THE WIDTH IS THE PRODUCT'S, NOT THE FLEET'S. The same 7-hex page is refused under the fleet default and
  # passes when the caller names a product whose declared width is 7 - which is what lucid and cortex publish,
  # and a shipped product may not change width.
  printf '<html><head><meta name="build" content="vdf3618f"></head></html>\n' > "$st/site-seven/index.html"
  printf '{"version":"1.2.3","build":"vdf3618f"}\n' > "$st/site-seven/version.json"
  sk_run site-shell-content-id-refuses-a-7-hex-id-under-the-fleet-width 1.2.3 "$H/site-seven" content-id 1 '' 'and the width declared in'
  croot=$(mktemp -d); mkdir -p "$croot/tools/release"
  printf '{"hex":12,"products":{"fixture-seven":7}}\n' > "$croot/tools/release/content-id.json"
  seven_err=$(mktemp)
  seven_out=$(CONTENT_ID_ROOT="$croot" bash "$0" site-shell 1.2.3 "$H/site-seven" content-id fixture-seven 2>"$seven_err") && seven_rc=0 || seven_rc=$?
  n=$((n+1))
  if [ "$seven_rc" = "0" ] && [ "$seven_out" = "vdf3618f" ]; then echo "PASS self-test: site-shell-content-id-uses-the-products-width -> exit 0, stdout 'vdf3618f'"
  else bad=$((bad+1)); FAILED+=("site-shell-content-id-uses-the-products-width"); echo "SELF-TEST FAIL site-shell-content-id-uses-the-products-width: exit $seven_rc, stdout '$seven_out'"; fi
  rm -f "$seven_err"; rm -rf "$croot"
  sk_run site-shell-unknown-kind-is-refused 0.5.7 "$H/orion-both" digest 2 '' 'does not know'
  sk_run site-shell-nur-stamp-unchanged 0.1.6 "$H/site-digest" "" 0 'nur-web-v232' ''
  # The feed has no default. A caller that does not name the feed it means fails instead of measuring
  # the live one.
  n=$((n+1)); out=$(env -u FEED_BASE bash "$0" missing eon 1.12.16 mac 2>&1) && rc=0 || rc=$?
  if [ "$rc" != 2 ] || ! printf '%s' "$out" | grep -qF 'FEED_BASE is not set'; then
    bad=$((bad+1)); echo "SELF-TEST FAIL feed-base-required: exit $rc, wanted 2"; printf '%s\n' "$out" | sed 's/^/    /'
  else echo "PASS self-test: feed-base-required -> exit 2, and it said why"; fi
  # THE COMMIT THE NOTE MUST NAME, and its refusal. This is the half of cmd_write that decides whether a note can
  # be written at all: without a source commit the note would name no commit, which is the defect that 1608 of the
  # repository's tags carry today. Proved here, without a release, because a refusal nobody can run is a comment.
  n=$((n+1)); out=$(SOURCE_COMMIT=abcdef0123456789abcdef0123456789abcdef01 bash "$0" source-commit 2>&1) && rc=0 || rc=$?
  if [ "$rc" = 0 ] && [ "$out" = "abcdef0123456789abcdef0123456789abcdef01" ]; then
    echo "PASS self-test: source-commit -> the lane's SOURCE_COMMIT is the commit the note names"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL source-commit: exit $rc, stdout '$out'"
  fi
  SELF_ABS=$(cd "$(dirname "$0")" && pwd)/$(basename "$0")
  n=$((n+1)); out=$( cd "$st/empty" && env -u SOURCE_COMMIT bash "$SELF_ABS" source-commit 2>&1 ) && rc=0 || rc=$?
  if [ "$rc" = 1 ] && printf '%s' "$out" | grep -qF 'no source commit'; then
    echo "PASS self-test: source-commit-refused -> exit 1, so a note that would name no commit is never written"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL source-commit-refused: exit $rc, wanted 1"; printf '%s\n' "$out" | sed 's/^/    /'
  fi
  # The stamp reader, which is the half of this file that reads the bytes rather than the feed. Every
  # refusal in it was reachable only by shipping a broken archive: a file it has no reader for, a package
  # with no app.asar inside, a page with no build stamp, a page with two. A .deb is the archive this can
  # build here with ar and tar, and the reader greps the asar's bytes, so the fixture is a package whose
  # payload carries the meta tag and nothing else.
  mkdeb() { # <name> <asar content or -> ; '-' builds a package with no app.asar at all
    local name=$1 content=$2
    mkdir -p "$st/$name/root/opt/app"
    [ "$content" = "-" ] || printf '%s' "$content" > "$st/$name/root/opt/app/app.asar"
    ( cd "$st/$name/root" && tar czf ../data.tar.gz opt ) || return 1
    printf '2.0\n' > "$st/$name/debian-binary"
    ( cd "$st/$name" && ar rc pkg.deb debian-binary data.tar.gz ) || return 1
    printf '%s' "$st/$name/pkg.deb"
  }
  scanner="$(dirname "$0")/../tools/release/stamp-scan.mjs"
  printf 'not an archive\n' > "$st/plain.txt"
  mkdeb noasar - >/dev/null
  mkdeb nostamp 'nothing to see here' >/dev/null
  mkdeb two 'name="build" content="v1" name="build" content="v2"' >/dev/null
  mkdeb good 'name="build" content="v123" https://eon.example/download' >/dev/null
  mkdeb committed 'name="build" content="v123" committed:ferry/page' >/dev/null
  stamp_run() { # <name> <file> <expect rc> <expect text> [host]
    local name=$1 file=$2 want_rc=$3 want_text=$4 host=${5:-} out rc
    out=$(bash "$0" stamp "$file" ${host:+"$host"} 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ]; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
    elif ! printf '%s' "$out" | grep -qF "$want_text"; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: does not say '$want_text'"; printf '%s\n' "$out" | sed 's/^/    /'
    else echo "PASS self-test: $name -> exit $rc, and it said why"; fi
  }
  stamp_run stamp-no-reader-for-this-file "$st/plain.txt" 1 'no reader for'
  stamp_run stamp-package-with-no-app-asar "$st/noasar/pkg.deb" 1 'no app.asar inside'
  stamp_run stamp-page-with-no-build-stamp "$st/nostamp/pkg.deb" 1 'no build stamp inside'
  stamp_run stamp-page-with-two-build-stamps "$st/two/pkg.deb" 1 'more than one build stamp'
  stamp_run stamp-reads-the-one-stamp "$st/good/pkg.deb" 0 'v123'
  # A host the payload does not record is a count of zero, not a failed read: the caller has a line for
  # zero and none for "could not tell", and conflating them makes a package that names no address look
  # like a package whose stamp could not be read.
  stamp_run stamp-host-present "$st/good/pkg.deb" 0 'sitehits=1' 'eon.example'
  stamp_run stamp-host-absent-is-zero "$st/good/pkg.deb" 0 'sitehits=0' 'other.example'
  # A package built from a committed tree records the committed path, not a host. FERRY has no site by
  # design, and a reader that only knew how to look for a host made every site-less product unable to
  # finish a desktop release - it failed with "does not record  anywhere", a blank inside a sentence.
  stamp_run stamp-committed-address-present "$st/committed/pkg.deb" 0 'sitehits=1' 'committed:ferry/page'
  cli_run() { # <name> <want rc> <want text> <args...>
    local name=$1 want_rc=$2 want_text=$3; shift 3
    local out rc
    out=$(bash "$0" "$@" 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ]; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
    elif ! printf '%s' "$out" | grep -qF "$want_text"; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: does not say '$want_text'"; printf '%s\n' "$out" | sed 's/^/    /'
    else echo "PASS self-test: $name -> exit $rc, and it said why"; fi
  }
  # A product with no site is a shape, not a missing value: it has to fail by naming what is absent, not by
  # printing a blank inside the sentence that reports a package at fault.
  cli_run write-with-no-site-names-the-absence 1 'no site configured for this product' write tag-x ferry 0.1.5 ''
  cli_run recorded-address-of-a-url 0 'datum-dl.pages.dev' recorded-address 'https://datum-dl.pages.dev/gh/a/b'
  cli_run recorded-address-of-a-committed-tree 0 'committed:ferry/page' recorded-address 'committed:ferry/page'
  # The second half of the same shape: the version probe in finalise asked a committed path for
  # /version.json, got 000 and failed closed, so a site-less product could not finalise at all.
  cli_run site-shell-of-a-committed-path-is-could-not-run 3 'is a committed path, not a host' site-shell 1.0.0 committed:ferry/page
  # And the same reader against a real asar, which is the only shape that has files to name. A text blob
  # wearing the name app.asar cannot show whether the page is the subject or whether a doc line is being
  # counted, and that is the bug this was built for.
  mkdebas() { # <name> <asar spec...> ; each spec is PATH=CONTENT for tools/release/stamp-scan.mjs
    local name=$1; shift
    mkdir -p "$st/$name/root/opt/app"
    node "$scanner" --make-asar "$st/$name/root/opt/app/app.asar" "$@" || return 1
    ( cd "$st/$name/root" && tar czf ../data.tar.gz opt ) || return 1
    printf '2.0\n' > "$st/$name/debian-binary"
    ( cd "$st/$name" && ar rc pkg.deb debian-binary data.tar.gz ) || return 1
    printf '%s' "$st/$name/pkg.deb"
  }
  if command -v node >/dev/null 2>&1 && [ -f "$scanner" ]; then
    mkdebas asar-page-one 'renderer/index.html=<meta name="build" content="f74c6e0ac03b">' \
      'docs/BUILD-NOTES.md=a page carries <meta name="build" content="...">' >/dev/null
    mkdebas asar-page-two 'renderer/index.html=<meta name="build" content="v1"><meta name="build" content="v2">' >/dev/null
    stamp_run stamp-page-one-stamp-doc-placeholder "$st/asar-page-one/pkg.deb" 0 'f74c6e0ac03b'
    stamp_run stamp-doc-placeholder-is-named "$st/asar-page-one/pkg.deb" 0 'docs/BUILD-NOTES.md carries ...'
    stamp_run stamp-page-two-stamps-names-the-file "$st/asar-page-two/pkg.deb" 1 'renderer/index.html'
  else
    echo "SKIP self-test: no node on this machine, so the real-asar stamp fixtures did not run"
  fi
  # THE SENTENCE, FROM ITS PIECES. This is the defect that published: a caller appended the legs' commits
  # to the site, and the note read "that https://... ; built by linux <sha>; mac <sha>; windows <sha> was
  # serving when this package fetched it". Three cases: the address stays one address, the commits are their
  # own sentence, and a leg with no commit stops the note instead of being dropped.
  note_run() { # <name> <want rc> <want text> <site> [BUILT_BY]
    local name=$1 want_rc=$2 want_text=$3 site=$4 bb=${5:-} out rc
    out=$(BUILT_BY="$bb" bash "$0" note-body "Al-Hayat Room" 1.5.73 v93ee64b "$site" 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ]; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
    elif ! printf '%s' "$out" | grep -qF "$want_text"; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: does not say '$want_text': $out"
    else echo "PASS self-test: $name -> exit $rc, and it said why"; fi
  }
  note_run note-names-the-address 0 'that https://room.example was serving when this package fetched it.' 'https://room.example' ''
  note_run note-legs-are-their-own-sentence 0 'fetched it. Built by linux 1111111111111111111111111111111111111111; mac 2222222222222222222222222222222222222222.' 'https://room.example' 'linux 1111111111111111111111111111111111111111; mac 2222222222222222222222222222222222222222'
  # The published defect in one assertion: the address must never be followed by a commit inside its own
  # sentence. A note that contains 'room.example;' is the merge coming back.
  n=$((n+1))
  if BUILT_BY='linux 1111111111111111111111111111111111111111' bash "$0" note-body "Al-Hayat Room" 1.5.73 v93ee64b 'https://room.example' 2>&1 | grep -q 'room.example;'; then
    bad=$((bad+1)); echo "SELF-TEST FAIL note-address-not-merged: the address is followed by a commit inside its own sentence"
  else
    echo "PASS self-test: note-address-not-merged -> the commits are not inside the address's sentence"
  fi
  # A leg with no commit is refused before anything is downloaded, so the refusal costs no release write.
  cli_run2() { # <name> <want rc> <want text> <args...>
    local name=$1 want_rc=$2 want_text=$3; shift 3
    local out rc
    out=$(BUILT_BY="${BUILT_BY_TEST:-}" bash "$0" "$@" 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ]; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
    elif ! printf '%s' "$out" | grep -qF "$want_text"; then bad=$((bad+1)); FAILED+=("$name"); echo "SELF-TEST FAIL $name: does not say '$want_text': $out"
    else echo "PASS self-test: $name -> exit $rc, and it said why"; fi
  }
  cli_run2 site-field-is-one-address 1 'which is more than one address' write t-v1.0.0 eon 1.0.0 'https://eon.example; built by linux 1111111111111111111111111111111111111111' '*.exe'
  BUILT_BY_TEST='linux 1111' cli_run2 built-by-refuses-a-short-commit 1 'every entry in it must be' write t-v1.0.0 eon 1.0.0 'https://eon.example' '*.exe'
  BUILT_BY_TEST='linux 1111111111111111111111111111111111111111; mac' cli_run2 built-by-refuses-a-leg-with-no-commit 1 'every entry in it must be' write t-v1.0.0 eon 1.0.0 'https://eon.example' '*.exe'
  # A KNOWN FAILURE IS RECORDED, NOT EXCLUDED. The list below is empty today because this suite is green; it exists
  # so that the first case that is genuinely known-failing has a place to live that is counted rather than ignored.
  # The rule is the debt gate's: a failure that is not on the list reds the suite, and an entry on the list that
  # starts passing is printed as stale and reds it until the entry is removed, so the set may only shrink. An empty
  # list is printed as "known-failing: 0 named, 0 still failing, 0 now passing" beside the case count, because a
  # reader should never have to infer from a suite line how much of it is actually being judged.
  KNOWN_FAILING=""
  known_total=0; for k in $KNOWN_FAILING; do known_total=$((known_total+1)); done
  known_hit=0; unknown=0
  for f in "${FAILED[@]:-}"; do
    [ -n "$f" ] || continue
    case " $KNOWN_FAILING " in
      *" $f "*) known_hit=$((known_hit+1)) ;;
      *) unknown=$((unknown+1)); echo "SELF-TEST FAIL (not a known failure): $f" ;;
    esac
  done
  stale=$((known_total - known_hit))
  echo "known-failing: $known_total named, $known_hit still failing, $stale now passing"
  if [ "$stale" -gt 0 ]; then
    echo "STALE KNOWN-FAILING: $stale case(s) on the list now pass - remove them from KNOWN_FAILING, so the set may only shrink"
  fi
  [ "$unknown" -eq 0 ] || { echo "SELF-TEST FAILED: $unknown of $n cases did not behave and none of them is a known failure"; exit 1; }
  [ "$stale" -eq 0 ] || exit 1
  echo "SELF-TEST PASS: $n cases - the note's sentence names the address and puts the legs' commits in their own sentence rather than inside the address's (a leg with no commit, or an address with anything appended to it, is refused before a release is read); the stamp reader refuses a file it has no reader for, a package with no app.asar, a page with no build stamp and a page with two, reads the one stamp when there is one, reads a real asar and takes the page as its subject (a placeholder in a doc is named and not counted, two stamps in the page still fail and name the file), and reports a host the payload does not record as zero rather than as a failed read; the macOS sentence names the version the feed is actually serving, a feed that already has this version is refused, an unreadable feed is refused, a platform with no sentence is refused, the feed address is required rather than defaulted, and the site's shell for a version is read once: refused when the site cannot answer, reported with its reason when the site serves a different version (the package carries its own copy of the shell), read from the page's build meta when version.json names no build (which is how a site carrying an app updater's version file and a web stamp in the page is measured), and refused when neither surface names one"
  exit 0
fi

case "${1:-}" in
  stamp) shift; cmd_stamp "$@" ;;
  write) shift; cmd_write "$@" ;;
  # THE ONE PART OF cmd_write THAT NEEDS NO RELEASE, so its refusal can be proved from a fixture rather than
  # argued from a read of the code.
  source-commit)
    src=$(source_commit)
    [ -n "$src" ] || { echo "FAIL: no source commit (SOURCE_COMMIT is unset and git rev-parse HEAD answered nothing), so the note cannot name the commit these bytes came from"; exit 1; }
    printf '%s\n' "$src"; exit 0 ;;
  check) shift; cmd_check "$@" ;;
  missing) shift; cmd_missing "$@" ;;
  body-shell) shift; body_shell_of "${1:-}" ;;
  body-is-readable) shift; body_is_readable "${1:-}" && exit 0 || exit 1 ;;
  recorded-address) shift; recorded_address "${1:-}" ;;
  site-shell) shift; site_shell "$@" ;;
  note-body) shift; note_body "$@" ;;
  *) echo "usage: $0 stamp FILE [HOST] | write TAG PRODUCT VERSION SITE PATTERN... | check TAG | missing PRODUCT VERSION PLATFORM | body-shell TAG | body-is-readable TAG | site-shell VERSION SITE [KIND] | recorded-address SITE | note-body PRODUCT VERSION STAMP SITE" >&2; exit 2 ;;
esac
