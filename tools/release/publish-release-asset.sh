#!/usr/bin/env bash
# Publish assets onto a release, and refuse to replace bytes that are already published.
#
# On 2026-12-10 a release cut the day before (cortex-desktop-v5.87.0, published 2026-12-09T10:35:09Z) had
# its two macOS dmgs re-uploaded at 14:07:39Z under the same tag. Nothing refused it. For the four minutes
# until the feed was regenerated, the feed row described the previous file and the door served the new one,
# and the only reason anyone knows is that a size check compared the two. A tag that can name different
# bytes on two days is not an identity, and every consumer of it - the feed, the door, a checksum file, a
# person who wrote the hash down - is then describing a file that no longer exists.
#
# So: a published release's assets are immutable. If the file is the same bytes as the one already there,
# this is a retry and it succeeds without touching anything. If the bytes differ, it refuses and says cut a
# new version - because a changed binary IS a new version, and the version number is the only thing that
# lets anyone tell the two files apart.
#
#   tools/release/publish-release-asset.sh <tag> <file> [<file> ...]
#
# Uses GH_TOKEN / GITHUB_REPOSITORY like gh does. A draft release is not published, so its assets may be
# replaced freely - that is what drafts are for.
set -euo pipefail

# --self-test: both states, on purpose, with a stub gh. The fault this file was fixed for is one that
# only shows up when a draft's binary and its sidecar change together, so the draft case is here in its
# own right and the published case is here to prove it did not move.
if [ "${1:-}" = "--self-test" ]; then
  st=$(mktemp -d) || { echo "SELF-TEST: no temp dir, so neither state was exercised"; exit 3; }
  trap 'rm -rf "$st"' EXIT
  mkdir -p "$st/bin"
  cat > "$st/bin/gh" <<'STUB'
#!/usr/bin/env bash
set -u
if [ "${1:-}" = "api" ]; then cat "${RELJSON:?}"; exit 0; fi
if [ "${1:-}" = "release" ] && [ "${2:-}" = "view" ]; then printf '4242\n'; exit 0; fi
if [ "${1:-}" = "release" ] && [ "${2:-}" = "upload" ]; then shift 2; for a in "$@"; do case "$a" in --*) ;; *) printf '%s\n' "$a" >> "${UPLOADS:?}";; esac; done; exit 0; fi
echo "stub gh: unhandled: $*" >&2; exit 1
STUB
  chmod +x "$st/bin/gh"
  export PATH="$st/bin:$PATH"
  bad=0; n=0
  # The release carries the OLD pair: the binary it was first published with, and the sidecar that
  # described it. A rebuild changes both, which is exactly the case that could not land.
  oldbin=$(printf 'A' | sha256sum | cut -d' ' -f1)
  newbin=$(printf 'B' | sha256sum | cut -d' ' -f1)
  release_json() { # <draft true|false> <extra sidecar hash or empty> <sidecar states this hash for app.bin>
    printf '{"draft":%s,"assets":[{"name":"app.bin","digest":"sha256:%s"}%s]}\n' \
      "$1" "$oldbin" \
      "$( [ -n "$2" ] && printf ',{"name":"app.bin.sha256","digest":"sha256:%s"}' "$2" )"
  }
  case_run() { # <name> <rel.json> <expect rc> <expect text> <files...>
    local name=$1 rel=$2 want_rc=$3 want_text=$4; shift 4
    local d="$st/$name"; mkdir -p "$d"
    cp "$rel" "$d/rel.json"; : > "$d/uploads"
    local out rc
    out=$(RELJSON="$d/rel.json" UPLOADS="$d/uploads" bash "$0" v9 "$@" 2>&1) && rc=0 || rc=$?
    n=$((n+1))
    if [ "$rc" != "$want_rc" ]; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: exit $rc, wanted $want_rc"; printf '%s\n' "$out" | sed 's/^/    /'
    elif ! printf '%s' "$out" | grep -qF "$want_text"; then
      bad=$((bad+1)); echo "SELF-TEST FAIL $name: the output does not say '$want_text'"; printf '%s\n' "$out" | sed 's/^/    /'
    else
      echo "PASS self-test: $name -> exit $rc, and it said why"
    fi
  }
  # the sidecar files each case uploads, built where the case can name them
  mk() { mkdir -p "$st/$1"; printf '%s' "$2" > "$st/$1/app.bin"; printf '%s  app.bin\n' "$3" > "$st/$1/app.bin.sha256"; }

  release_json true  "$oldbin" > "$st/rel-draft-sidecar.json"     # the draft already carries the old pair
  release_json true  ""        > "$st/rel-draft-binary.json"      # a draft that carries only the binary
  release_json false "$oldbin" > "$st/rel-pub-sidecar.json"       # a published release with the old pair
  release_json false ""        > "$st/rel-pub-binary.json"
  printf '{"draft":false,"assets":[]}\n' > "$st/rel-pub-empty.json"   # created published, no asset on it yet

  # 1. a rebuild on a draft: the binary changes and its sidecar changes with it - the pair goes up
  mk draft-rebuild B "$newbin"
  case_run draft-rebuild "$st/rel-draft-sidecar.json" 0 "the pair goes up together (draft release" \
    "$st/draft-rebuild/app.bin" "$st/draft-rebuild/app.bin.sha256"
  # 2. a draft whose sidecar still states the old hash: refused, and the message names the side it read
  mk draft-stale B "$oldbin"
  case_run draft-stale-sidecar "$st/rel-draft-sidecar.json" 1 "must agree before either goes up" \
    "$st/draft-stale/app.bin" "$st/draft-stale/app.bin.sha256"
  # 3. a published release: a changed binary is refused, exactly as it was before this change
  mk pub-binary B "$newbin"
  case_run published-binary "$st/rel-pub-binary.json" 1 "A published release's assets are immutable" \
    "$st/pub-binary/app.bin"
  # 4. a published release: a sidecar that disagrees with the published bytes is refused
  mk pub-stale A "$newbin"
  case_run published-stale-sidecar "$st/rel-pub-sidecar.json" 1 "is not a repair" \
    "$st/pub-stale/app.bin.sha256"
  # 5. a published release: the same sidecar corrected to describe the published bytes is allowed
  mk pub-repair A "$oldbin"
  case_run published-repair "$st/rel-pub-sidecar.json" 0 "(published release: the sidecar describes the bytes the release holds)" \
    "$st/pub-repair/app.bin.sha256"
  # 6. a sidecar naming a file that is neither in this upload nor on the release checksums nothing
  mk names-nothing B "$newbin"
  printf '%s  other.bin\n' "$newbin" > "$st/names-nothing/app.bin.sha256"
  case_run sidecar-names-nothing "$st/rel-draft-binary.json" 1 "neither in this upload nor on" \
    "$st/names-nothing/app.bin.sha256"
  # 7. a release that was created published and still carries nothing: the pair is its first upload, so
  #    the sidecar describes the file beside it. Run 48584005629 refused exactly this, and by then the
  #    release was already public with no asset on it.
  mk pub-first-upload B "$newbin"
  case_run published-first-upload "$st/rel-pub-empty.json" 0 "goes up with them" \
    "$st/pub-first-upload/app.bin" "$st/pub-first-upload/app.bin.sha256"
  # 8. and the same empty release still refuses a sidecar naming a file nobody has
  mk pub-empty-nothing B "$newbin"
  printf '%s  other.bin\n' "$newbin" > "$st/pub-empty-nothing/app.bin.sha256"
  case_run published-empty-names-nothing "$st/rel-pub-empty.json" 1 "neither in this upload nor on" \
    "$st/pub-empty-nothing/app.bin.sha256"

  # 9. the shape a build uses when it hashes in a subdirectory: the dmgs are in dist/ and the sidecar
  #    sits in the parent, naming them by basename. CORTEX's 5.87.1 mac job did exactly this and every
  #    dmg was reported as "neither in this upload nor on the release" after both had built, been
  #    verified and been hashed - the release was left with no macOS build at all.
  mkdir -p "$st/mac-shape/dist"
  printf 'B' > "$st/mac-shape/dist/CORTEX-macOS-arm64.dmg"
  printf '%s  CORTEX-macOS-arm64.dmg\n' "$newbin" > "$st/mac-shape/CORTEX-5.87.1-mac.sha256"
  case_run mac-sidecar-in-parent "$st/rel-pub-empty.json" 0 "goes up with them" \
    "$st/mac-shape/dist/CORTEX-macOS-arm64.dmg" "$st/mac-shape/CORTEX-5.87.1-mac.sha256"

  # 10. a sidecar that carries prose beside its checksums: CORTEX's mac file also records a
  #     "bundle <hash>  CORTEX.app (arm64)" line for the app inside the dmg. Reading its second field as
  #     a file name made the gate refuse both dmgs for naming a file called 5a2882b3...
  mkdir -p "$st/mac-prose/dist"
  printf 'B' > "$st/mac-prose/dist/CORTEX-macOS-arm64.dmg"
  {
    echo "# CORTEX 5.87.1 for macOS"
    echo "# bundle = the .app inside it"
    printf '%s  CORTEX-macOS-arm64.dmg\n' "$newbin"
    echo "bundle 5a2882b3eaa5ee773722ff9beb0f905d7fae6c10502eb2003f84fc71f7fd2f67  CORTEX.app (arm64)"
  } > "$st/mac-prose/CORTEX-5.87.1-mac.sha256"
  case_run mac-sidecar-with-prose "$st/rel-pub-empty.json" 0 "goes up with them" \
    "$st/mac-prose/dist/CORTEX-macOS-arm64.dmg" "$st/mac-prose/CORTEX-5.87.1-mac.sha256"
  if grep -q 'CORTEX-macOS-arm64.dmg' "$st/mac-sidecar-with-prose/uploads" 2>/dev/null; then
    echo "PASS self-test: the prose case uploaded the dmg too"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL mac-sidecar-with-prose: exited 0 without uploading the file it verified"
  fi

  # 11. a sidecar made only of prose describes nothing, and must not pass by skipping every line
  printf 'bundle %s  CORTEX.app (arm64)\n' "$newbin" > "$st/mac-prose/only-prose.sha256"
  case_run sidecar-only-prose "$st/rel-pub-empty.json" 1 "carries no checksum line" \
    "$st/mac-prose/only-prose.sha256"

  # A gate that only ever refuses is indistinguishable from a gate that cannot allow anything. Exit 0
  # is not enough: this asserts the positive case actually uploaded the file it verified, read back from
  # the stub's own record of the gh calls. An exit code says the gate was satisfied; the upload says it
  # published.
  if grep -q 'CORTEX-macOS-arm64.dmg' "$st/mac-sidecar-in-parent/uploads" 2>/dev/null; then
    echo "PASS self-test: the mac case uploaded the dmg it verified, not only exited 0"
  else
    bad=$((bad+1)); echo "SELF-TEST FAIL mac-sidecar-in-parent: exited 0 without uploading the file it verified"
  fi

  if [ "$bad" -ne 0 ]; then echo "SELF-TEST FAILED: $bad of $n cases did not behave"; exit 1; fi
  echo "SELF-TEST PASS: $n cases - a draft's rebuilt pair lands, a draft's stale sidecar does not, a sidecar naming nothing is refused, a published release still refuses a changed binary and a lying sidecar while allowing a repair, and a release created published and empty takes its first pair"
  exit 0
fi

# Assert the tools this script cannot work without, once, for every caller. Without this a runner that
# has no gh fails with whatever gh's absence happens to print ("command not found" inside a pipeline,
# or an empty release that reads as "no release tagged X"), and the caller has to work out which of the
# two it was. A missing tool is not a verdict about a release.
command -v gh >/dev/null 2>&1 || { echo "FAIL [publish-asset]: gh is not on PATH, so nothing was published and nothing about the release was measured"; exit 2; }
command -v jq >/dev/null 2>&1 || { echo "FAIL [publish-asset]: jq is not on PATH, so nothing was published and nothing about the release was measured"; exit 2; }
command -v sha256sum >/dev/null 2>&1 || { echo "FAIL [publish-asset]: sha256sum is not on PATH, so no file could be hashed and nothing was published"; exit 2; }

tag="${1:?usage: publish-release-asset.sh <tag> <file> [<file> ...]}"
shift
[ "$#" -ge 1 ] || { echo "FAIL [publish-asset]: no files named"; exit 2; }
repo="${GITHUB_REPOSITORY:-aethongroup/aethon-desktop}"

# Resolve the release by id, not by the tag endpoint. GET /releases/tags/<tag> answers 404 for a DRAFT
# release, and a draft is exactly what the desktop path publishes onto before it is public - so the tag
# endpoint made every draft publish fail with "no release tagged X" while the release sat right there.
# Run 48566933243 (EON desktop 1.12.15) died on all three platforms that way on 2026-12-10.
relid=$(gh release view "$tag" --repo "$repo" --json databaseId --jq '.databaseId' 2>/dev/null) || {
  echo "FAIL [publish-asset]: no release tagged $tag in $repo, so there is nothing to publish onto"; exit 1; }
[ -n "$relid" ] || { echo "FAIL [publish-asset]: $repo answered for $tag without a release id, so nothing about it was measured"; exit 1; }
release=$(gh api "repos/$repo/releases/$relid" 2>/dev/null) || {
  echo "FAIL [publish-asset]: could not read release $relid ($tag) in $repo"; exit 1; }
draft=$(printf '%s' "$release" | jq -r '.draft')

for f in "$@"; do
  [ -f "$f" ] || { echo "FAIL [publish-asset]: $f does not exist"; exit 1; }
  name=$(basename "$f")
  mine=$(sha256sum "$f" | cut -d' ' -f1)
  there=$(printf '%s' "$release" | jq -r --arg n "$name" '.assets[] | select(.name == $n) | (.digest // "")' | head -1)
  is_sidecar=no
  case "$name" in
    *.sha256|SHA256SUMS|SHA256SUMS.txt) is_sidecar=yes ;;
  esac
  # A sidecar that is not on the release yet is still checked: it is a claim about files, and a claim
  # that names nothing that exists is wrong whether or not the release has seen a sidecar before. Every
  # caller in this repo uploads a sidecar in the same invocation as the files it names.
  if [ -z "$there" ] && [ "$is_sidecar" = no ]; then
    continue   # not on the release yet: an ordinary first upload
  fi
  if [ -n "$there" ]; then
    there=${there#sha256:}
    if [ "$there" = "$mine" ]; then
      echo "publish-asset: $name is already on $tag with these exact bytes ($mine), so this is a retry and nothing is replaced"
      continue
    fi
  fi
  # A checksum file is derived, not built: its truth is checkable against the asset it names. lucid-build-win
  # exists to repair a sidecar that is missing or wrong, and refusing that would leave a published release
  # carrying a checksum that lies about its own binary. So a .sha256 / SHA256SUMS file may be replaced on a
  # published release - but only when every hash in it matches the digest the release already holds for the
  # asset it names. A sidecar that disagrees with the published bytes is refused like any other change.
  case "$name" in
    *.sha256|SHA256SUMS|SHA256SUMS.txt)
      derived=ok
      seen=0
      while read -r h n; do
        # A sidecar may carry a header line. The Windows one opens with "# built on <image> at commit <sha>"
        # so the machine travels with the file; a reader that took its first word for a hash looked for an
        # asset called "on" and refused EON's 1.12.16 Windows installer for describing nothing.
        case "${h:-}" in '#'*|'') continue ;; esac
        [ -n "${h:-}" ] || continue
        # Only a line whose first field is a sha256 can be a checksum. CORTEX's mac sidecar also records
        # a "bundle <hash>  CORTEX.app (arm64)" line for the app inside the dmg, and this reader took its
        # second field for a file name - so the gate refused both dmgs for naming a file called
        # 5a2882b3... (2026-12-11, the third refusal in that publish step in one night, each one real and
        # each one behind the last). Prose in a sidecar is allowed; it is simply not a checksum.
        case "${h:-}" in *[!0-9a-fA-F]*) continue ;; esac
        [ ${#h} -eq 64 ] || continue
        [ -n "${n:-}" ] || continue
        n=${n#\*}
        seen=$((seen + 1))
        # What the sidecar must agree with depends on the state of the release, and there are three
        # states, not two - each asking a different question:
        #   a draft                  - the pair goes up together, so the truth is the file in this same
        #                              upload if it is here. Reading the draft's old digest instead made
        #                              a rebuild impossible to land: the new sidecar stated the new
        #                              hash, the check compared it against the old one, and it exited 1
        #                              before anything uploaded - so a draft, the one place a binary is
        #                              meant to be allowed to change, was the one place it could never be.
        #   published, carries n     - unchanged. The sidecar may only be corrected to describe the
        #                              bytes the release already holds; a published asset must not
        #                              silently become a different file.
        #   published, carries no n - the pair is going up for the first time. `gh release create`
        #                              without --draft publishes the release before a single asset is on
        #                              it, so the release is public and empty while its first files are
        #                              validated, and the only truth available is the upload beside the
        #                              sidecar. Run 48584005629 (EON Android 1.12.16) died here: the
        #                              release had just been created, the APK was in the upload and not
        #                              yet on the release, and the sidecar was refused for describing
        #                              nothing - after the release had already gone public with no APK.
        # The file a sidecar names is looked for among the files in this upload, not only beside the
        # sidecar. A build that hashes in a subdirectory and publishes from the parent - which is what
        # CORTEX's mac job does, dist/*.dmg beside a sidecar written to work/ - had every one of its
        # dmgs reported as "neither in this upload nor on the release", after the dmgs had built and
        # been verified. The upload is the list of files given to this script; that is where a name is
        # resolved, and the sidecar's own directory is only the last place to look.
        local_file=""
        for cand in "$@"; do
          if [ "$(basename "$cand")" = "$(basename "$n")" ]; then local_file=$cand; break; fi
        done
        [ -n "$local_file" ] || local_file="$(dirname "$f")/$(basename "$n")"
        rel_want=$(printf '%s' "$release" | jq -r --arg n "$n" '.assets[] | select(.name == $n) | (.digest // "")' | head -1)
        rel_want=${rel_want#sha256:}
        if [ -n "$rel_want" ] && [ "$draft" = "false" ]; then
          want=$rel_want
          source="$tag"
        elif [ -f "$local_file" ]; then
          want=$(sha256sum "$local_file" | cut -d' ' -f1)
          source="this upload"
        else
          want=$rel_want
          source="$tag"
        fi
        if [ -z "$want" ]; then
          echo "FAIL [publish-asset]: $name names $n, which is neither in this upload nor on $tag, so this checksum describes nothing"
          exit 1
        fi
        if [ "$want" != "$h" ]; then
          if [ "$draft" = "false" ]; then
            echo "FAIL [publish-asset]: $name states $h for $n, but $tag holds $want for it - a checksum that disagrees with the published bytes is not a repair"
          else
            echo "FAIL [publish-asset]: $name states $h for $n, but $source holds $want for it - a sidecar and the file it names must agree before either goes up"
          fi
          exit 1
        fi
      done < "$f"
      # A sidecar with no checksum line in it checksums nothing, and passing it silently is the same
      # defect in the other direction: a reader that skips everything it does not understand reports a
      # pass about nothing at all.
      [ "$seen" -gt 0 ] || { echo "FAIL [publish-asset]: $name carries no checksum line, so it describes nothing"; exit 1; }
      if [ -z "$there" ]; then
        echo "publish-asset: $name is new on $tag and agrees with every file it names in this upload, so it goes up with them"
      elif [ "$draft" = "false" ]; then
        echo "publish-asset: $name is a checksum of assets already on $tag and agrees with every one of them, so it may be corrected (published release: the sidecar describes the bytes the release holds)"
      else
        echo "publish-asset: $name agrees with every file it names in this upload and on the draft $tag, so the pair goes up together (draft release: the sidecar describes the bytes being uploaded with it)"
      fi
      continue
      ;;
  esac
  if [ "$draft" = "false" ]; then
    echo "FAIL [publish-asset]: $tag is published and already carries $name, with different bytes."
    echo "      published: $there"
    echo "      this file: $mine"
    echo "      A published release's assets are immutable. A binary that changed is a new version: cut a new"
    echo "      version and a new tag, and let this one keep naming the bytes it was published with."
    exit 1
  fi
  echo "publish-asset: $name differs, but $tag is still a draft, so replacing it is allowed"
done

# Only the files that are not already there with the same bytes are uploaded, so a retry never rewrites an
# asset and never moves its updated_at.
upload=()   # first uploads, and anything on a draft
repair=()   # a derived checksum that agrees with the published bytes and has to be corrected
for f in "$@"; do
  name=$(basename "$f")
  mine=$(sha256sum "$f" | cut -d' ' -f1)
  there=$(printf '%s' "$release" | jq -r --arg n "$name" '.assets[] | select(.name == $n) | (.digest // "")' | head -1)
  [ "${there#sha256:}" = "$mine" ] && continue
  case "$name" in
    *.sha256|SHA256SUMS|SHA256SUMS.txt) repair+=("$f") ;;
    *) upload+=("$f") ;;
  esac
done
[ "${#upload[@]}" -gt 0 ] || [ "${#repair[@]}" -gt 0 ] || { echo "publish-asset: every file is already published with these bytes; nothing to do"; exit 0; }
# --clobber only where it is wanted. A published release's binaries are uploaded WITHOUT it, so a publish
# landing between the check above and this line makes the API refuse a same-name upload instead of quietly
# replacing it (measured: HTTP 422 "ReleaseAsset.name already exists"). A draft keeps --clobber because
# replacing its own assets is what a draft is for, and a checksum already verified line by line above is
# derived, so correcting it replaces no binary.
if [ "${#upload[@]}" -gt 0 ]; then
  if [ "$draft" = "false" ]; then
    gh release upload "$tag" "${upload[@]}" --repo "$repo"
  else
    gh release upload "$tag" "${upload[@]}" --repo "$repo" --clobber
  fi
fi
if [ "${#repair[@]}" -gt 0 ]; then
  gh release upload "$tag" "${repair[@]}" --repo "$repo" --clobber
fi
