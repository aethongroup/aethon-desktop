#!/usr/bin/env bash
# Three facts about one release, read back from the release itself, must be one fact.
#
# tools/release/gate-lessons.md records that every LUCID Android tag before this check disagreed with
# the commit its own APK was built from: 1.9.95's tag named d30f21bc while the APK was built from
# 07a0541b, 1.9.97's named c823f9f0 against 4bd8f3e5, 1.9.98's named db7d72f0 against e6967894. A tag
# that names another commit is a label on a range, and a range cannot say what was built.
#
# The build path now creates the tag at the APK's own commit (tag-exact.sh), which is the fix. This is
# the proof: it reads the tag's commit, the asset's bytes and the build identity inside the asset, from
# the release rather than from the build log, and refuses unless all three name the same commit.
#
# usage: verify-release-exact.sh --tag lucid-android-v1.10.2 [--repo owner/name] [--asset NAME] [--dir DIR]
#        [--sidecar NAME]   the digest's own asset name; defaults to <asset>.sha256
#        [--identity NAME]  an asset that records the commit the build wrote about itself, for a
#                           release whose installer cannot be opened as an APK (a desktop build)
# exit: 0 all three agree / 1 they disagree (each line names both values) / 3 could not look
#       4 not applicable: this release carries no APK, and this check reads APK bytes. A desktop
#         release is not a release this check has anything to say about, and that is a different
#         sentence from "could not look" - see the no-.apk branch below.
set -u

TAG=""; REPO="${GITHUB_REPOSITORY:-}"; ASSET=""; DIR=""; SIDECAR=""; IDENTITY_ASSET=""
while [ $# -gt 0 ]; do
  case "$1" in
    --tag) TAG="$2"; shift 2;;
    --repo) REPO="$2"; shift 2;;
    --asset) ASSET="$2"; shift 2;;
    --dir) DIR="$2"; shift 2;;
    --sidecar) SIDECAR="$2"; shift 2;;
    --identity) IDENTITY_ASSET="$2"; shift 2;;
    --selftest) SELFTEST=yes; shift;;
    *) echo "unknown argument: $1" >&2; exit 3;;
  esac
done

couldnot() { echo "COULD NOT LOOK: $*"; exit 3; }
fail() { echo "FAIL: $*"; FAILED=1; }

# WHICH KIND OF DISAGREEMENT, because one FAIL for two different faults teaches a reader to skip it.
#
# A tag whose commit is not the commit the APK names is one of two things, and they call for opposite actions:
#
#   the tag is placed AFTER the code it names. The build's commit is an ancestor of the tag's, and the commits
#     on top of it change nothing this product builds. The code at both commits is the same, so the bytes are
#     what the tag's own tree contains and the label is the part that is wrong. Measured 2026-12-29 on
#     stash-android-v1.1.6: the tag names d159c32b6, the APK was built from 150da4935, and the two commits
#     between them touch release plumbing only. Moving the tag is the fix; a re-cut is not.
#   different trees. The APK was built from code the tag does not carry. That release proves nothing, and the
#     build is the part that is wrong.
#
# Both are still a FAIL: neither proves what the release carries. What changes is that the line now says which
# one it is, so a reader knows whether to move a label or to withdraw a build.
#
# The facts are the repository's own comparison of the two commits: whether the build's commit is in the tag's
# history, how far ahead the tag is, which commits that is, and which files they changed. When that read fails
# the line says the kind was not measured, because a classification this script cannot make is not one it may
# guess at. Which files count as "what this product builds" is declared once per family in products.json
# ("source_paths"); a family that declares nothing gets the file list and a sentence saying the scope was not
# measured, rather than a guess at it.
explain_commit_gap() { # repo tag_sha build_sha family
  local repo="$1" tsha="$2" bsha="$3" fam="$4" cmp status ahead behind commits nchanged scoped pat hit
  cmp=$(gh api "repos/$repo/compare/$bsha...$tsha" 2>/dev/null) || cmp=""
  if [ -z "$cmp" ] || ! printf '%s' "$cmp" | jq -e '.status' >/dev/null 2>&1; then
    echo "WHICH KIND: not measured - the repository's comparison of the build's commit $bsha with the tag's commit $tsha could not be read, so whether this is a different tree or a tag placed after the code it names is unknown. Both commits are named above; read them before deciding what to do about this release."
    return
  fi
  status=$(printf '%s' "$cmp" | jq -r '.status // ""')
  ahead=$(printf '%s' "$cmp" | jq -r '.ahead_by // 0')
  behind=$(printf '%s' "$cmp" | jq -r '.behind_by // 0')
  commits=$(printf '%s' "$cmp" | jq -r '(.commits // [])[] | "\(.sha[0:9]) \(.commit.message | split("\n")[0])"' | paste -sd';' - | sed 's/;/; /g')
  nchanged=$(printf '%s' "$cmp" | jq -r '(.files // []) | length')
  scoped=$(jq -r --arg f "$fam" '(.source_paths[$f] // [])[]' "$IDENTITY_JSON" 2>/dev/null || true)
  # A regex of the declared prefixes, so one read answers which changed files are this product's.
  pat=""
  if [ -n "$scoped" ]; then
    pat="^($(printf '%s\n' "$scoped" | sed 's/[.[\*^$+?(){}|]/\\&/g' | paste -sd'|' -))"
  fi
  if [ "$status" = "ahead" ]; then
    echo "WHICH KIND: THE TAG IS PLACED AFTER THE CODE IT NAMES, not a different tree. $bsha is an ancestor of $tsha; the tag is $ahead commit(s) ahead of the code the APK was built from${commits:+: $commits}."
    if [ -z "$scoped" ]; then
      echo "  and whether those commits touch what this product builds was not measured: products.json declares no source_paths for '$fam'. The $nchanged file(s) they changed: $(printf '%s' "$cmp" | jq -r '(.files // [])[0:8][] | .filename' | paste -sd, - | sed 's/,/, /g')"
    else
      hit=$(printf '%s' "$cmp" | jq -r --arg p "$pat" '[(.files // [])[] | select(.filename | test($p))] | length')
      if [ "$hit" = "0" ]; then
        echo "  and nothing this product builds changed between the two commits: none of the $nchanged file(s) they changed is under $(printf '%s' "$scoped" | paste -sd, - | sed 's/,/, /g'), so the code is the same at both commits and the tag is the part that is wrong - a label to move, not a build to withdraw."
      else
        echo "  AND THE PRODUCT'S TREE DIFFERS: $hit of the $nchanged file(s) they changed is under what this product builds ($(printf '%s' "$scoped" | paste -sd, - | sed 's/,/, /g')): $(printf '%s' "$cmp" | jq -r --arg p "$pat" '[(.files // [])[] | select(.filename | test($p)) | .filename][0:8][]' | paste -sd, - | sed 's/,/, /g'). The APK was built from code the tag does not carry, so this is a build to withdraw, not a label to move."
      fi
    fi
  else
    echo "WHICH KIND: DIFFERENT TREES. The comparison says '$status' ($ahead commit(s) ahead of the build's commit, $behind behind it), so $bsha is not in $tsha's history: the APK was built from code the tag does not carry. That release proves nothing and the build is the part that is wrong."
    echo "  the file(s) that differ between them (the comparison lists at most 300): $(printf '%s' "$cmp" | jq -r '(.files // [])[0:8][] | .filename' | paste -sd, - | sed 's/,/, /g')"
  fi
}

IDENTITY_JSON=${IDENTITY_JSON:-$(dirname "${BASH_SOURCE[0]:-$0}")/products.json}

verify() { # tag repo asset dir sidecar
  local tag="$1" repo="$2" asset="$3" dir="$4" sidecar="${5:-}"
  FAILED=0
  # Both tools are read for facts here, so their absence is COULD-NOT-LOOK rather than an empty answer.
  command -v gh >/dev/null 2>&1 || couldnot "gh is not installed, so the release was not read"
  command -v jq >/dev/null 2>&1 || couldnot "jq is not installed, so the release JSON was not read"
  [ -n "$tag" ] || couldnot "no tag was given, so no release was read"
  [ -n "$repo" ] || couldnot "no repository was given, so no release was read"
  # defaulted-input-ok: a scratch directory is this script's own working space, not an input it read
  dir="${dir:-$(mktemp -d)}"; mkdir -p "$dir"

  # 1. The release, and which asset is the build.
  # A draft release has no tag on GitHub's side until it is published, and releases/tags/<tag> answers
  # 404 for it even to a token that can see it. So the by-tag read is tried first and the list is the
  # fallback: reading a draft is the whole point, because that is the state the gate publishes from.
  local rel
  rel=$(gh api "repos/$repo/releases/tags/$tag" 2>/dev/null || true)
  if ! printf '%s' "$rel" | bash "$(dirname "$0")/jqbody.sh" '.assets' >/dev/null 2>&1; then
    local all
    all=$(gh api --paginate "repos/$repo/releases?per_page=100" 2>&1) || couldnot "the release list could not be read ($(printf '%s' "$all" | head -1)), so $tag was not measured"
    rel=$(printf '%s' "$all" | jq -c --arg t "$tag" '[.[]|select(.tag_name==$t)]|first // empty' 2>/dev/null)
    [ -n "${rel:-}" ] || couldnot "there is no release $tag, draft or published, so there are no bytes to check against the tag"
  fi
  if [ -z "$asset" ]; then
    asset=$(printf '%s' "$rel" | jq -r '[.assets[].name|select(endswith(".apk"))]|first // ""')
    # A DESKTOP RELEASE WILL NEVER CARRY AN .apk, and defaulting to one made this check say "could not look"
    # about an artifact the release was never going to have. Measured on redline-desktop-v0.8.57, whose body
    # still tells every reader "COULD NOT LOOK: the release carries no .apk asset" - a true sentence produced
    # by a check aimed at the wrong thing, which is worse than no check because it trains a reader to skip it.
    # So when there is no .apk, the build artifacts the release DOES carry are named and the caller is told to
    # choose. Nothing is guessed: a release with one plausible artifact still needs --asset, because "the only
    # one that looks like a build" is an assumption about a family this script does not know.
    if [ -z "$asset" ]; then
      local others
      others=$(printf '%s' "$rel" | jq -r '[.assets[].name|select(test("\\.(exe|dmg|AppImage|deb)$"))]|join(", ")')
      if [ -n "$others" ]; then
        # NOT APPLICABLE, NOT COULD-NOT-LOOK. The check looked, and there is nothing on this release for it to
        # read: a desktop family builds no APK. Saying "could not look" there is a true sentence about the wrong
        # thing, and it produced a written claim on a public page - nur-desktop-v1.0.16's body says "Provenance:
        # NOT ESTABLISHED ... Treat its provenance as unproven" about a build nobody doubted. Exit 4 is its own
        # ending so the caller can say that in one line and record no uncertainty at all.
        echo "provenance: not applicable - this release carries no APK, and this check reads APK bytes (it carries: $others; name one with --asset to have its bytes verified against the tag)"
        exit 4
      fi
      if [ -z "$others" ]; then
        # A PAYLOAD RELEASE IS A LEGITIMATE SHAPE IN THIS FLEET AND IT CARRIES NO INSTALLER. Measured
        # 2026-12-28 on prism-payload-v1.0.159-v2722, whose assets are web.zip, web.tar.gz, desktop.tar.gz,
        # payload.json and the manifest: this check answered "carries neither an .apk nor a desktop artifact
        # this check knows, so there are no bytes to check", and the payload run refused on that sentence and
        # went red on a release that was complete. A payload is not an installed artifact - its bytes are
        # proved by its manifest and its pack, not by reading a build identity out of an installer - so the
        # ending is the same NOT APPLICABLE a desktop release without an APK gets, and it says what it saw.
        local payload
        payload=$(printf '%s' "$rel" | jq -r '[.assets[].name|select(test("(-desktop\\.tar\\.gz|-web\\.tar\\.gz|-web\\.zip|^payload\\.json$|-manifest\\.json$)"))]|join(", ")')
        if [ -n "$payload" ]; then
          echo "provenance: not applicable - this is a payload release, not an installer: it carries no APK and no desktop package, and this check reads the build identity inside an installed artifact (it carries: $payload; the payload's own bytes are verified by its manifest and its pack, not here)"
          exit 4
        fi
        # AND WHEN THE SHAPE IS GENUINELY UNKNOWN, IT IS NAMED. "neither an .apk nor a desktop artifact this
        # check knows" was true and told the reader nothing about what was actually there, so the refusal now
        # lists every asset it found and the shapes this check reads.
        local every
        every=$(printf '%s' "$rel" | jq -r '[.assets[].name]|join(", ")')
        couldnot "the release $tag carries none of the shapes this check reads - an .apk, or an .exe/.dmg/AppImage/.deb desktop package - so there are no bytes to check against the tag. It carries: ${every:-nothing at all}. Nothing was guessed at."
      fi
    fi
  fi
  local draft; draft=$(printf '%s' "$rel" | jq -r '.draft')
  echo "release $tag: draft=$draft, asset=$asset"

  # 2. The tag's own commit. An annotated tag names a tag object, which names the commit.
  local ref kind sha
  # A DRAFT RELEASE HAS NO TAG REF YET, and that is not a race - it is the order of operations. GitHub
  # creates the tag when the draft is published, and this check runs BEFORE that step deliberately: a
  # release whose provenance is wrong must not become public. Measured 2026-12-20 on almahdy-android-v1.0.31
  # and v1.0.32: the ref answered 404 on both, after 5 retries on the second, and both releases went out
  # annotated "treat its provenance as unproven" while their bytes were right. No number of retries fixes
  # an order of operations.
  #
  # So the draft case is answered from the draft's OWN record: target_commitish, the value GitHub will
  # create the tag from when this draft is published. That is a fact the release carries, not an
  # assumption about the run. When it is a branch name rather than a commit, the honest answer is
  # COULD-NOT-MEASURE naming the branch - because a tag created from a moving branch does not name the
  # commit the asset was built from, and measured 2026-12-20, almahdy-android-v1.0.32's tag ended up on
  # de4bd48 while the APK was built from 334fcda, eleven commits later on main.
  local tries=0 sha_from_ref=1 target
  while :; do
    tries=$((tries+1))
    if ref=$(gh api "repos/$repo/git/ref/tags/$tag" 2>&1); then break; fi
    if [ "$tries" -ge 3 ]; then
      target=$(printf '%s' "$rel" | jq -r '.target_commitish // ""' 2>/dev/null)
      if [ "$draft" = "true" ]; then
        case "$target" in
          *[!0-9a-f]*|"")
            couldnot "this release is still a draft, so it has no tag ref yet - the tag is created when the draft is published - and the draft's own target_commitish is '${target:-<empty>}', which is a branch and not a commit, so the commit the tag will name was not measured" ;;
          *)
            if [ "${#target}" = 40 ]; then
              sha_from_ref=0
              echo "tag $tag: this release is still a draft, so it has no tag ref yet - the tag is created when the draft is published. The draft's own target_commitish names $target, and that is the commit the asset is checked against"
              break
            fi
            couldnot "this release is still a draft and its target_commitish '${target}' is not a 40-character commit id, so the commit the tag will name was not measured" ;;
        esac
      fi
      couldnot "the tag ref $tag could not be read after $tries attempts, the last saying $(printf '%s' "$ref" | head -1), and this release is not a draft, so what commit it names was not measured"
    fi
    sleep 3
  done
  if [ "$sha_from_ref" = "0" ]; then
    kind=""; sha="$target"
  else
    [ "$tries" -eq 1 ] || echo "tag $tag: the ref answered on attempt $tries of 3"
    kind=$(printf '%s' "$ref" | jq -r '.object.type // ""' 2>/dev/null)
    sha=$(printf '%s' "$ref" | jq -r '.object.sha // ""' 2>/dev/null)
    [ -n "$sha" ] || couldnot "the tag ref $tag carries no object sha"
  fi
  if [ "$kind" = tag ]; then
    local peeled
    peeled=$(gh api "repos/$repo/git/tags/$sha" 2>&1) || couldnot "the annotated tag $tag could not be peeled ($(printf '%s' "$peeled" | head -1))"
    sha=$(printf '%s' "$peeled" | jq -r '.object.sha // ""')
    [ -n "$sha" ] || couldnot "the annotated tag $tag peeled to nothing"
  fi
  echo "tag $tag names commit $sha"

  # 3. The asset's bytes, taken from the release, against the checksum the release also carries.
  # THE ASSET ARRIVES AS EITHER A NAME OR A PATH, AND THE PATTERN NEEDS THE NAME. Measured 2026-12-30, run
  # 52646080922: forge-android.yml passed --asset "$GITHUB_WORKSPACE/FORGE-Android-1.0.60-release.apk", this
  # asked gh for an asset matching that whole path, gh matched nothing, the download failed with its stderr
  # thrown away, and the step reported "the asset ... could not be downloaded from forge-android-v1.0.60" about
  # a published release whose asset was sitting there. A caller naming a path is naming a file, not asking for
  # a pattern; basename() is what makes both callers mean the same thing, and the sidecar lookup below already
  # read it that way.
  local asset_name
  asset_name=$(basename "$asset")
  gh release download "$tag" --repo "$repo" --pattern "$asset_name" --dir "$dir" --clobber >/dev/null 2>&1 \
    || couldnot "the asset $asset_name could not be downloaded from $tag, so its bytes were not measured"
  local got want
  got=$(sha256sum "$dir/$asset_name" | cut -d' ' -f1)
  # The digest's own name is not the same across this fleet: lucid ships <asset>.sha256, eon ships
  # <stem>.sha256 and nur ships <asset>.txt. So the caller may name it, and the default stays the
  # convention this check was written against - a sidecar that cannot be found is still COULD-NOT-LOOK,
  # never a pass.
  local sc="${sidecar:-$asset_name.sha256}"
  gh release download "$tag" --repo "$repo" --pattern "$sc" --dir "$dir" --clobber >/dev/null 2>&1 \
    || couldnot "the release carries no $sc, so the asset has nothing to be checked against"
  # The first line of a sidecar is not always a hash: desktop-release.yml opens the Windows sidecar with
  # "# built on <image>/<build> at commit <sha>", and on 10 Dec a reader that took the first line's first
  # field read "#" and refused a release whose bytes were right. A sidecar is a list of hashes; the first
  # one in it is the hash. Blank lines and lines starting with # are not entries.
  # A DESKTOP SIDECAR CARRIES SEVERAL FILES. The Windows sidecar lists the installer, latest.yml and the
  # build record, so the first hash in it is not necessarily this asset's - prefer the line that names this
  # asset, and fall back to the first hash only for the one-file sidecars the Android lane ships.
  want=$(awk -v a="$(basename "$asset")" '$1 ~ /^[0-9a-fA-F]{64}$/ && ($2 == a || $2 == "*" a) {print $1; exit}' "$dir/$sc")
  [ -n "$want" ] || want=$(awk '$1 ~ /^[0-9a-fA-F]{64}$/ {print $1; exit}' "$dir/$sc")
  if [ -z "$want" ]; then
    couldnot "$sc carries no hash line, so the asset has nothing to be checked against"
  fi
  if [ "$got" != "$want" ]; then
    fail "the asset's bytes are $got and the release's own checksum says $want"
  else
    echo "asset $asset_name: $got, which is what $sc says"
  fi

  # 4. The build identity inside the APK, which is what the build wrote about itself. Which file that is
  # comes from tools/release/products.json (see its "identity" entry), so a product that writes its
  # identity somewhere else declares it once instead of this script growing a list. A family that
  # DECLARES a path and then publishes an asset without it fails: a declared identity that is absent is
  # a product that stopped writing what it promised, not an instrument that could not look.
  # products.json is the declaration, and jq is how it is read. Neither is assumed here: a comparison
  # against a value that was never read is the defect this whole file exists to catch, so jq's presence
  # and the read's exit status are both checked, and an unreadable declaration is COULD-NOT-LOOK rather
  # than "this product declares nothing" - which would quietly turn a product that promises an identity
  # into one that never promised any.
  # 4a. A DESKTOP RELEASE HAS NO APK TO OPEN, so before this the whole check answered COULD NOT LOOK on
  # every desktop release - and provenance-step.sh printed that as an accusation on a public page ("treat
  # its provenance as unproven") for builds whose bytes were right. The desktop legs write the commit they
  # built into <stem>-windows.build.txt, and that file is on the release beside the installer, so it is
  # what this reads when the caller names it. The digest in step 3 is still the installer's own.
  if [ -n "$IDENTITY_ASSET" ]; then
    gh release download "$tag" --repo "$repo" --pattern "$IDENTITY_ASSET" --dir "$dir" --clobber >/dev/null 2>&1 \
      || couldnot "the identity asset $IDENTITY_ASSET could not be downloaded from $tag, so the commit the build recorded was not measured"
    local dcommit
    dcommit=$(sed -n 's/.* at commit \([0-9a-fA-F]\{40\}\).*/\1/p' "$dir/$IDENTITY_ASSET" | head -1)
    [ -n "$dcommit" ] || couldnot "$IDENTITY_ASSET carries no 'at commit <sha>', so the commit it was built from was not measured"
    echo "the build recorded commit $dcommit in $IDENTITY_ASSET"
    if [ "$dcommit" != "$sha" ]; then
      fail "tag $tag names commit $sha and $IDENTITY_ASSET says it was built from $dcommit"
      explain_commit_gap "$repo" "$sha" "$dcommit" "$(printf '%s' "$tag" | sed -n 's/^\(.*\)-v[0-9][0-9.]*$/\1/p')"
    fi
    local tagver_d; tagver_d=$(printf '%s' "$tag" | sed -n 's/.*-v\([0-9][0-9.]*\)$/\1/p')
    [ -n "$tagver_d" ] && echo "tag $tag carries version $tagver_d"
    if [ "$FAILED" -ne 0 ]; then
      echo "RESULT: the tag and the commit this release records for its own build do not name one fact. This release does not prove what it carries."
      return 1
    fi
    echo "RESULT: tag $tag, commit $sha, asset $asset_name ($got) and the commit $IDENTITY_ASSET records all agree."
    return 0
  fi

  local ident commit version ipath ideclared fam jrc
  command -v jq >/dev/null 2>&1 || couldnot "jq is not installed, so products.json's identity declaration was not read"
  [ -r "$IDENTITY_JSON" ] || couldnot "products.json is not readable at $IDENTITY_JSON, so the identity declaration was not read"
  fam=$(printf '%s' "$tag" | sed -n 's/^\(.*\)-v[0-9][0-9.]*$/\1/p')
  ipath=""; ideclared=""
  if [ -n "$fam" ]; then
    ipath=$(jq -r --arg f "$fam" '.identity[$f] // ""' "$IDENTITY_JSON"); jrc=$?
    [ "$jrc" = 0 ] || couldnot "jq could not read the identity declaration for $fam in $IDENTITY_JSON (exit $jrc), so nothing was compared"
    [ -z "$ipath" ] || ideclared=yes
  fi
  if [ -z "$ipath" ]; then
    ipath=$(jq -r '.identity.default // ""' "$IDENTITY_JSON"); jrc=$?
    [ "$jrc" = 0 ] || couldnot "jq could not read the default identity path in $IDENTITY_JSON (exit $jrc), so nothing was compared"
  fi
  ipath=${ipath:-assets/build-identity.json}
  # THE PREREQUISITE BELONGS TO THE READ THAT NEEDS IT, NOT TO EVERY RELEASE THIS CHECK SEES. unzip was
  # required before anything was read, so a WINDOWS desktop leg - Git Bash has no unzip - answered
  # COULD-NOT-RUN on a release that carries no APK for it to open. Measured 2026-12-29 on
  # lucid-desktop-v1.10.184: the win leg built the installer, uploaded it, matched its sidecar, and then
  # stopped here, while the mac and linux legs were green; the publish gate then refused for the missing
  # identity. It is asked here instead, on the path that actually opens an APK.
  command -v "${UNZIP_BIN:-unzip}" >/dev/null 2>&1 || couldnot "unzip is not installed, so the APK's build identity was not read"
  ident=$("${UNZIP_BIN:-unzip}" -p "$dir/$asset_name" "$ipath" 2>/dev/null) || ident=""
  if [ -z "$ident" ]; then
    if [ "$ideclared" = yes ]; then
      fail "products.json declares this family's identity at $ipath and the asset does not carry it, so the commit it was built from was not measured"
      echo "RESULT: the tag and the asset's bytes agree, and the identity the product declares is missing from the asset. This release does not prove what it carries."
      return 1
    fi
    couldnot "the asset carries no $ipath, so the commit it was built from was not measured"
  fi
  # `commit` is the schema field. `source_commit` is the same fact under the name STASH's stamper writes
  # (tools/release/stash-payload-stamp.py), and it is accepted because the document is already inside a
  # published APK: renaming the field would need a re-cut, and a check that refuses the bytes a product
  # really ships is a defect in the check. Measured 2026-12-29 on stash-android-v1.1.6.
  commit=$(printf '%s' "$ident" | jq -r '.commit // .source_commit // ""' 2>/dev/null)
  # The build writes versionName; `version` is accepted because an older identity carried it.
  version=$(printf '%s' "$ident" | jq -r '.versionName // .version // ""' 2>/dev/null)
  [ -n "$commit" ] || couldnot "the APK's build identity carries no commit"
  echo "the APK says it was built from $commit, version ${version:-none}"
  if [ -z "$version" ]; then
    fail "the APK's build identity carries no version, so the tag's version has nothing to be checked against"
  fi
  if [ "$commit" != "$sha" ]; then
    fail "tag $tag names commit $sha and the APK inside it says it was built from $commit"
    explain_commit_gap "$repo" "$sha" "$commit" "$fam"
  fi
  # The tag's version and the APK's version, when the tag carries one.
  local tagver; tagver=$(printf '%s' "$tag" | sed -n 's/.*-v\([0-9][0-9.]*\)$/\1/p')
  if [ -n "$tagver" ] && [ -n "$version" ] && [ "$tagver" != "$version" ]; then
    fail "tag $tag carries version $tagver and the APK inside it says $version"
  fi

  if [ "$FAILED" -ne 0 ]; then
    echo "RESULT: the tag, the asset and the build identity do not name one fact. This release does not prove what it carries."
    return 1
  fi
  echo "RESULT: tag $tag, commit $sha, asset $asset_name ($got) and the build identity inside it all agree."
  return 0
}

if [ "${SELFTEST:-no}" = yes ]; then
  failed=0
  STUB=$(mktemp -d); FIX=$(mktemp -d)
  export STUB FIX
  cat > "$STUB/gh" <<'STUBEOF'
#!/usr/bin/env bash
case "$1 $2" in
  "api "*) p="$2"
    case "$p" in
      repos/*/releases/tags/*) cat "$FIX/release.json";;
      repos/*/git/ref/tags/*) if [ -f "$FIX/ref404" ]; then echo '{"message":"Not Found","status":"404"}' >&2; exit 1; fi; cat "$FIX/ref.json";;
      repos/*/git/tags/*) cat "$FIX/annotated.json";;
      repos/*/compare/*) if [ -f "$FIX/compare404" ]; then echo '{"message":"Not Found"}' >&2; exit 1; fi; cat "$FIX/compare.json";;
      *) echo "stub: unexpected api $p" >&2; exit 4;;
    esac;;
  "release download"*)
    tag="$2"; pat=""; dir="."
    shift 2
    while [ $# -gt 0 ]; do case "$1" in --pattern) pat="$2"; shift 2;; --dir) dir="$2"; shift 2;; --repo|--clobber) shift;; *) shift;; esac; done
    src="$FIX/$pat"
    [ -f "$src" ] || { echo "stub: no fixture for $pat" >&2; exit 1; }
    cp "$src" "$dir/";;
  *) echo "stub: unexpected $*" >&2; exit 4;;
esac
STUBEOF
  chmod +x "$STUB/gh"

  mkapk() { # commit version out
    local d; d=$(mktemp -d); mkdir -p "$d/assets"
    printf '{"commit":"%s","version":"%s"}\n' "$1" "$2" > "$d/assets/build-identity.json"
    (cd "$d" && zip -qX "$3" assets/build-identity.json); rm -rf "$d"; }

  setup() { # identcommit identversion refjson [target_commitish]
    rm -f "$FIX"/*; mkapk "$1" "$2" "$FIX/LUCID-1.10.2-release.apk"
    local s; s=$(sha256sum "$FIX/LUCID-1.10.2-release.apk" | cut -d' ' -f1); printf '%s  LUCID-1.10.2-release.apk\n' "$s" > "$FIX/LUCID-1.10.2-release.apk.sha256"
    printf '%s' "{\"tag_name\":\"lucid-android-v1.10.2\",\"draft\":true,\"target_commitish\":\"${4:-}\",\"assets\":[{\"name\":\"LUCID-1.10.2-release.apk\"},{\"name\":\"LUCID-1.10.2-release.apk.sha256\"}]}" > "$FIX/release.json"
    printf '%s' "$3" > "$FIX/ref.json"; }

  C=1111111111111111111111111111111111111111; D=2222222222222222222222222222222222222222
  # verify exits 3 for COULD-NOT-LOOK, so it runs in a subshell: an exit in the caller would end the selftest.
  run() { ( PATH="$STUB:$PATH" verify "$1" x/y "" "$(mktemp -d)" >/tmp/vre.out 2>&1 ); echo $?; }

  setup "$C" 1.10.2 "{\"object\":{\"type\":\"commit\",\"sha\":\"$C\"}}"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 0 ] || { echo "FAIL agreeing release should pass -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  # A CALLER MAY NAME A PATH, AND THE DOWNLOAD NEEDS THE NAME. Measured 2026-12-30, run 52646080922: forge passed
  # --asset "$GITHUB_WORKSPACE/FORGE-Android-1.0.60-release.apk", the pattern was that whole path, nothing
  # matched, and the step reported a published release's own asset as undownloadable. This case passes the path
  # the way the workflow does, and it fails on the old code - the stub has no fixture for a pattern that is a path.
  run_path() { ( PATH="$STUB:$PATH" verify "$1" x/y "$FIX/LUCID-1.10.2-release.apk" "$(mktemp -d)" >/tmp/vre.out 2>&1 ); echo $?; }
  setup "$C" 1.10.2 "{\"object\":{\"type\":\"commit\",\"sha\":\"$C\"}}"
  rc=$(run_path some-other-android-v1.10.2); [ "$rc" = 0 ] || { echo "FAIL a caller naming a PATH must still match the asset by name -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  # A DESKTOP RELEASE WILL NEVER CARRY AN .apk, and defaulting to one made this check say "could not look"
  # about an artifact the release was never going to have - the sentence redline-desktop-v0.8.57 still carries
  # on its public body. With no --asset it must name what the release does carry and ask which one is the
  # build; it must not guess, and it must not pretend the release is empty.
  printf '%s' '{"tag_name":"lucid-android-v1.10.2","draft":false,"assets":[{"name":"REDLINE-Setup-0.8.57.exe"},{"name":"REDLINE-0.8.57-linux.AppImage"},{"name":"REDLINE-0.8.57-linux.deb"}]}' > "$FIX/release.json"
  # THE ASSERTIONS MOVED WITH THE CODE AND HAD NOT BEEN UPDATED WITH IT: the ending for a desktop release
  # with no APK has been exit 4 (NOT APPLICABLE) since the nur-desktop and redline-desktop corrections, and
  # this case still expected exit 3 and the older wording, so it failed on every run - a test that is red for
  # a reason nobody reads is the same as no test. The ending it now asserts is the one the code gives.
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 4 ] || { echo "FAIL a release with no .apk must be NOT APPLICABLE (4), not a guess -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "it carries: REDLINE-Setup-0.8.57.exe, REDLINE-0.8.57-linux.AppImage, REDLINE-0.8.57-linux.deb" /tmp/vre.out || { echo "FAIL the ending names the artifacts the release does carry"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "name one with --asset to have its bytes verified against the tag" /tmp/vre.out || { echo "FAIL the ending asks for the asset rather than choosing one"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  # THE PREREQUISITE IS ASKED BY THE READ THAT NEEDS IT. Measured 2026-12-29 on lucid-desktop-v1.10.184: the
  # windows leg built the installer, uploaded it, matched its sidecar, and then answered COULD-NOT-RUN because
  # Git Bash has no unzip - on a release that carries no APK for unzip to open - while the mac and linux legs
  # were green. Two cases: a release with no APK must still be NOT APPLICABLE without unzip, and an APK case
  # without unzip must still be COULD-NOT-LOOK, because there the tool really is what the read needs.
  printf '%s' '{"tag_name":"lucid-android-v1.10.2","draft":false,"target_commitish":"main","assets":[{"name":"REDLINE-Setup-0.8.57.exe"},{"name":"REDLINE-0.8.57-linux.AppImage"},{"name":"REDLINE-0.8.57-linux.deb"}]}' > "$FIX/release.json"
  rc=$( ( PATH="$STUB:$PATH" UNZIP_BIN=unzip-not-here-on-this-runner verify lucid-android-v1.10.2 x/y "" "$(mktemp -d)" >/tmp/vre.out 2>&1 ); echo $? )
  [ "$rc" = 4 ] || { echo "FAIL a desktop release with no unzip on the runner must be NOT APPLICABLE (4), not a could-not-run -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "not applicable - this release carries no APK" /tmp/vre.out || { echo "FAIL the no-unzip desktop case does not say the check does not apply"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  setup "$C" 1.10.2 "{\"object\":{\"type\":\"commit\",\"sha\":\"$C\"}}"
  rc=$( ( PATH="$STUB:$PATH" UNZIP_BIN=unzip-not-here-on-this-runner verify lucid-android-v1.10.2 x/y "" "$(mktemp -d)" >/tmp/vre.out 2>&1 ); echo $? )
  [ "$rc" = 3 ] || { echo "FAIL an APK case with no unzip must be COULD-NOT-LOOK (3) - the tool is what that read needs -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "unzip is not installed, so the APK's build identity was not read" /tmp/vre.out || { echo "FAIL the APK case without unzip does not name the missing tool"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  # And a release carrying nothing this check knows is named as such, not guessed at.
  printf '%s' '{"tag_name":"lucid-android-v1.10.2","draft":false,"assets":[{"name":"notes.txt"}]}' > "$FIX/release.json"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 3 ] || { echo "FAIL a release with no artifact this check knows must be COULD-NOT-LOOK -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "carries none of the shapes this check reads" /tmp/vre.out || { echo "FAIL the refusal says what it could not find"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "It carries: notes.txt" /tmp/vre.out || { echo "FAIL the refusal names the assets the release does carry"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  # A PAYLOAD RELEASE IS A LEGITIMATE SHAPE AND IT CARRIES NO INSTALLER. Measured 2026-12-28 on
  # prism-payload-v1.0.159-v2722: this check called it "no bytes to check" and the payload run refused on
  # that, red-ing a release that was complete. The ending must be the same NOT APPLICABLE a desktop release
  # without an APK gets, and it must name what the payload carries.
  printf '%s' '{"tag_name":"lucid-android-v1.10.2","draft":false,"assets":[{"name":"prism-payload-v1.0.159-v2722-web.zip"},{"name":"prism-payload-v1.0.159-v2722-web.tar.gz"},{"name":"prism-payload-v1.0.159-v2722-desktop.tar.gz"},{"name":"payload.json"},{"name":"prism-payload-manifest.json"}]}' > "$FIX/release.json"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 4 ] || { echo "FAIL a payload release must be NOT APPLICABLE (4), not COULD-NOT-LOOK -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "this is a payload release, not an installer" /tmp/vre.out || { echo "FAIL the payload ending names the shape"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "payload.json" /tmp/vre.out || { echo "FAIL the payload ending names the assets it carries"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  setup "$D" 1.10.2 "{\"object\":{\"type\":\"commit\",\"sha\":\"$C\"}}"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 1 ] || { echo "FAIL a tag naming another commit must refuse -> $rc"; failed=$((failed+1)); }
  grep -q "names commit $C and the APK inside it says it was built from $D" /tmp/vre.out || { echo "FAIL the refusal names both commits"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  setup "$C" 1.10.2 '{"object":{"type":"tag","sha":"'$D'"}}'
  printf '%s' "{\"object\":{\"type\":\"commit\",\"sha\":\"$C\"}}" > "$FIX/annotated.json"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 0 ] || { echo "FAIL an annotated tag must peel to its commit and pass -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  # The Windows sidecar opens with a comment line. The same release must still pass, and a sidecar with
  # a header and no hash line must be COULD-NOT-LOOK rather than a mismatch.
  setup "$C" 1.10.2 "{\"object\":{\"type\":\"commit\",\"sha\":\"$C\"}}"
  { echo "# built on win22/20261207.389.1 at commit $C"; cat "$FIX/LUCID-1.10.2-release.apk.sha256"; } > "$FIX/h.sha256"
  mv "$FIX/h.sha256" "$FIX/LUCID-1.10.2-release.apk.sha256"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 0 ] || { echo "FAIL a sidecar with a '# built on' header must still pass -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  printf '# built on win22/20261207.389.1 at commit %s\n' "$C" > "$FIX/LUCID-1.10.2-release.apk.sha256"


  rc=$(run lucid-android-v1.10.2); [ "$rc" = 3 ] || { echo "FAIL a sidecar with no hash line must be COULD-NOT-LOOK, not a mismatch -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  # The identity file is declared in products.json. A family that declares one and then publishes an
  # asset without it must REFUSE, not shrug: nur-android 1.0.6 (run 48663065620) went out with its
  # provenance unread precisely because nothing knew which file to look in. A family that declares
  # nothing keeps the old COULD-NOT-LOOK, which is honest about an instrument that cannot look.
  IDENT_FIX=$(mktemp)
  printf '%s' '{"identity":{"default":"assets/build-identity.json","lucid-android":"assets/declared.json"}}' > "$IDENT_FIX"
  setup "$C" 1.10.2 "{\"object\":{\"type\":\"commit\",\"sha\":\"$C\"}}"
  rc=$(IDENTITY_JSON="$IDENT_FIX" run lucid-android-v1.10.2); [ "$rc" = 1 ] || { echo "FAIL a declared identity that is absent must refuse -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "declares this family's identity at assets/declared.json" /tmp/vre.out || { echo "FAIL the refusal names the declared path"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  setup "$C" 1.10.2 "{\"object\":{\"type\":\"commit\",\"sha\":\"$C\"}}"
  rc=$(IDENTITY_JSON="$IDENT_FIX" run some-other-android-v1.10.2); [ "$rc" = 0 ] || { echo "FAIL an undeclared family keeps the default path and passes on a good asset -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  rm -f "$IDENT_FIX"


  setup "$C" 1.9.99 "{\"object\":{\"type\":\"commit\",\"sha\":\"$C\"}}"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 1 ] || { echo "FAIL a tag whose version differs from the APK must refuse -> $rc"; failed=$((failed+1)); }
  grep -q 'carries version 1.10.2 and the APK inside it says 1.9.99' /tmp/vre.out || { echo "FAIL the version refusal names both"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  setup "$C" "" '{"object":{"type":"commit","sha":"'$C'"}}'
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 1 ] || { echo "FAIL an APK whose identity carries no version must refuse -> $rc"; failed=$((failed+1)); }
  grep -q 'carries no version' /tmp/vre.out || { echo "FAIL the missing-version refusal says so"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  setup "$C" 1.10.2 '{"object":{"type":"commit","sha":"'$C'"}}'
  printf '%s  LUCID-1.10.2-release.apk\n' "0000000000000000000000000000000000000000000000000000000000000000" > "$FIX/LUCID-1.10.2-release.apk.sha256"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 1 ] || { echo "FAIL bytes that disagree with the release's checksum must refuse -> $rc"; failed=$((failed+1)); }

  setup "$C" 1.10.2 '{"object":{"type":"commit","sha":"'$C'"}}'
  rm -f "$FIX/LUCID-1.10.2-release.apk.sha256"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 3 ] || { echo "FAIL a release with no checksum is COULD-NOT-LOOK -> $rc"; failed=$((failed+1)); }

  # A DRAFT HAS NO TAG REF. Measured twice on 2026-12-20: the ref answers 404 for a draft, and the retry
  # added for it could never have helped, because GitHub creates the tag when the draft is published and
  # this check runs before that on purpose. The draft's own target_commitish is what the tag will be
  # created from, so that is what the asset is held to - and when it is a branch rather than a commit,
  # nothing is measured and the line says which branch.
  setup "$C" 1.10.2 '{"object":{"type":"commit","sha":"'$C'"}}' "$C"
  : > "$FIX/ref404"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 0 ] || { echo "FAIL a draft whose target_commitish is the built commit must pass on that record -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q 'still a draft, so it has no tag ref yet' /tmp/vre.out || { echo "FAIL the draft pass says the tag does not exist yet"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  setup "$D" 1.10.2 '{"object":{"type":"commit","sha":"'$D'"}}' "$C"
  : > "$FIX/ref404"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 1 ] || { echo "FAIL a draft whose target names another commit than the APK must refuse -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "names commit $C and the APK inside it says it was built from $D" /tmp/vre.out || { echo "FAIL the draft refusal names both commits"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  setup "$C" 1.10.2 '{"object":{"type":"commit","sha":"'$C'"}}' main
  : > "$FIX/ref404"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 3 ] || { echo "FAIL a draft whose target is a branch must be COULD-NOT-LOOK, not a pass -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "target_commitish is 'main', which is a branch and not a commit" /tmp/vre.out || { echo "FAIL the branch case names the branch it could not use"; tail -3 /tmp/vre.out; failed=$((failed+1)); }

  setup "$C" 1.10.2 '{"object":{"type":"commit","sha":"'$C'"}}' "$C"
  printf '%s' '{"tag_name":"lucid-android-v1.10.2","draft":false,"target_commitish":"main","assets":[{"name":"LUCID-1.10.2-release.apk"},{"name":"LUCID-1.10.2-release.apk.sha256"}]}' > "$FIX/release.json"
  : > "$FIX/ref404"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 3 ] || { echo "FAIL a PUBLISHED release whose ref cannot be read is still COULD-NOT-LOOK -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q 'and this release is not a draft' /tmp/vre.out || { echo "FAIL the published case says the draft route does not apply to it"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  rm -f "$FIX/ref404"

  # A DESKTOP RELEASE HAS NO APK, so the identity comes from the build record the leg wrote beside the
  # installer and the digest from the Windows sidecar. Three endings, all measured: agree, disagree, and
  # nothing to read. The disagreeing case is the one that matters - it is the only reason to have this
  # path at all - so it is planted here rather than trusted.
  dsetup() { # <commit the build record names> <commit the tag names>
    rm -f "$FIX"/*
    printf 'not a real installer\n' > "$FIX/ROOM-1.0.0-x64.exe"
    local s; s=$(sha256sum "$FIX/ROOM-1.0.0-x64.exe" | cut -d' ' -f1)
    printf '%s *ROOM-1.0.0-x64.exe\n%s *latest.yml\n' "$s" "$s" > "$FIX/ROOM-1.0.0-windows.sha256"
    printf '# built on win22/20261213.394.1 at commit %s\n' "$1" > "$FIX/ROOM-1.0.0-windows.build.txt"
    printf '%s' "{\"tag_name\":\"room-desktop-v1.0.0\",\"draft\":false,\"assets\":[{\"name\":\"ROOM-1.0.0-x64.exe\"},{\"name\":\"ROOM-1.0.0-windows.sha256\"},{\"name\":\"ROOM-1.0.0-windows.build.txt\"}]}" > "$FIX/release.json"
    printf '%s' "{\"object\":{\"type\":\"commit\",\"sha\":\"$2\"}}" > "$FIX/ref.json"
  }
  runx() { ( PATH="$STUB:$PATH" verify "$@" >/tmp/vre.out 2>&1 ); echo $?; }
  dsetup "$C" "$C"
  rc=$(IDENTITY_ASSET=ROOM-1.0.0-windows.build.txt runx room-desktop-v1.0.0 x/y ROOM-1.0.0-x64.exe "$(mktemp -d)" ROOM-1.0.0-windows.sha256)
  [ "$rc" = 0 ] || { echo "FAIL a desktop release whose build record names the tag's commit must pass -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  # The sidecar lists latest.yml too; the digest read must be the installer's, not the first line's neighbour.
  grep -q "asset ROOM-1.0.0-x64.exe: $(sha256sum "$FIX/ROOM-1.0.0-x64.exe" | cut -d' ' -f1)" /tmp/vre.out \
    || { echo "FAIL the desktop digest was not read from the line naming the installer"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  dsetup "$D" "$C"
  rc=$(IDENTITY_ASSET=ROOM-1.0.0-windows.build.txt runx room-desktop-v1.0.0 x/y ROOM-1.0.0-x64.exe "$(mktemp -d)" ROOM-1.0.0-windows.sha256)
  [ "$rc" = 1 ] || { echo "FAIL a desktop build record naming another commit must refuse -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "names commit $C and ROOM-1.0.0-windows.build.txt says it was built from $D" /tmp/vre.out \
    || { echo "FAIL the desktop refusal names both commits"; tail -3 /tmp/vre.out; failed=$((failed+1)); }
  dsetup "$C" "$C"
  rm -f "$FIX/ROOM-1.0.0-windows.build.txt"
  rc=$(IDENTITY_ASSET=ROOM-1.0.0-windows.build.txt runx room-desktop-v1.0.0 x/y ROOM-1.0.0-x64.exe "$(mktemp -d)" ROOM-1.0.0-windows.sha256)
  [ "$rc" = 3 ] || { echo "FAIL a desktop release with no build record is COULD-NOT-LOOK -> $rc"; tail -3 /tmp/vre.out; failed=$((failed+1)); }


  # WHICH KIND. Until this case existed the check printed one FAIL for two different faults: a tag placed after
  # the code it names, and an APK built from code the tag does not carry. The first is a label to move, the
  # second is a build to withdraw, and a red that means both teaches a reader to skip it. The case is planted
  # on the release that produced it - stash-android-v1.1.6, tag d159c32b6, APK built from 150da4935.
  mkapk_stash() { # commit version out
    local d; d=$(mktemp -d); mkdir -p "$d/assets"
    printf '{"product":"stash","web_build":"none","version":"%s","source_commit":"%s"}\n' "$2" "$1" > "$d/assets/version.json"
    (cd "$d" && zip -qX "$3" assets/version.json); rm -rf "$d"; }
  ssetup() { # build_commit tag_commit comparejson
    rm -f "$FIX"/*
    mkapk_stash "$1" 1.1.6 "$FIX/stash.apk"
    local s; s=$(sha256sum "$FIX/stash.apk" | cut -d' ' -f1); printf '%s  stash.apk\n' "$s" > "$FIX/stash.apk.sha256"
    printf '%s' '{"tag_name":"stash-android-v1.1.6","draft":false,"assets":[{"name":"stash.apk"},{"name":"stash.apk.sha256"}]}' > "$FIX/release.json"
    printf '%s' "{\"object\":{\"type\":\"commit\",\"sha\":\"$2\"}}" > "$FIX/ref.json"
    printf '%s' "$3" > "$FIX/compare.json"; }

  B=150da4935d81f8e8bef254dbd6419cd4efab57b0; T=d159c32b62ef42c2565304c9a47c019e39fafd59
  ssetup "$B" "$T" '{"status":"ahead","ahead_by":2,"behind_by":0,"commits":[{"sha":"6d101899d0000000000000000000000000000000","commit":{"message":"datum-tv: one writer for the build document\n\nbody"}},{"sha":"d159c32b60000000000000000000000000000000","commit":{"message":"stash release: the digests go up with the files"}}],"files":[{"filename":"tools/release/publish-gate.sh"},{"filename":".github/workflows/stash-release.yml"},{"filename":"datum-tv/x.json"}]}'
  rc=$(run stash-android-v1.1.6)
  [ "$rc" = 1 ] || { echo "FAIL a tag placed after the code must still refuse -> $rc"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "THE TAG IS PLACED AFTER THE CODE IT NAMES" /tmp/vre.out || { echo "FAIL the tag-after-code case does not say which kind it is"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "is an ancestor of $T" /tmp/vre.out || { echo "FAIL the tag-after-code case does not name the ancestry it measured"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "the tag is 2 commit(s) ahead" /tmp/vre.out || { echo "FAIL the tag-after-code case does not say how far ahead"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "stash release: the digests go up with the files" /tmp/vre.out || { echo "FAIL the tag-after-code case does not list the commits on top"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "none of the 3 file(s) they changed is under stash-android-src/" /tmp/vre.out || { echo "FAIL the tag-after-code case does not say the product's tree is untouched"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "a label to move, not a build to withdraw" /tmp/vre.out || { echo "FAIL the tag-after-code case does not say what to do about it"; tail -4 /tmp/vre.out; failed=$((failed+1)); }

  # The same ancestry, with one of the commits touching what STASH builds: the code really is different, and the
  # sentence must say withdraw rather than move.
  ssetup "$B" "$T" '{"status":"ahead","ahead_by":2,"behind_by":0,"commits":[{"sha":"d159c32b60000000000000000000000000000000","commit":{"message":"stash release: the digests go up with the files"}}],"files":[{"filename":"stash-android-src/app/src/com/aethon/stash/Engine.java"},{"filename":"tools/release/publish-gate.sh"},{"filename":"datum-tv/x.json"}]}'
  rc=$(run stash-android-v1.1.6)
  [ "$rc" = 1 ] || { echo "FAIL an ahead tag whose commits touch the product must refuse -> $rc"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "AND THE PRODUCT'S TREE DIFFERS" /tmp/vre.out || { echo "FAIL the touched-product case does not say the tree differs"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "1 of the 3 file(s) they changed is under what this product builds" /tmp/vre.out || { echo "FAIL the touched-product case does not count the product's files"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "stash-android-src/app/src/com/aethon/stash/Engine.java" /tmp/vre.out || { echo "FAIL the touched-product case does not name the file"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "a build to withdraw, not a label to move" /tmp/vre.out || { echo "FAIL the touched-product case does not say what to do about it"; tail -4 /tmp/vre.out; failed=$((failed+1)); }

  # Neither ancestor nor descendant: the tag and the build are two different trees and no label can fix it.
  ssetup "$B" "$T" '{"status":"diverged","ahead_by":1,"behind_by":1,"commits":[{"sha":"d159c32b60000000000000000000000000000000","commit":{"message":"stash release: the digests go up with the files"}}],"files":[{"filename":"stash-android-src/app/src/com/aethon/stash/Store.java"}]}'
  rc=$(run stash-android-v1.1.6)
  [ "$rc" = 1 ] || { echo "FAIL a diverged tag must refuse -> $rc"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "WHICH KIND: DIFFERENT TREES" /tmp/vre.out || { echo "FAIL the diverged case does not say the trees differ"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "says 'diverged'" /tmp/vre.out || { echo "FAIL the diverged case does not name what the comparison said"; tail -4 /tmp/vre.out; failed=$((failed+1)); }

  # A family with no declared source paths is not guessed at: the file list is printed and the sentence says the
  # scope was not measured.
  setup "$D" 1.10.2 "{\"object\":{\"type\":\"commit\",\"sha\":\"$C\"}}"
  printf '%s' '{"status":"ahead","ahead_by":1,"behind_by":0,"commits":[{"sha":"d159c32b60000000000000000000000000000000","commit":{"message":"a commit"}}],"files":[{"filename":"tools/release/x.sh"}]}' > "$FIX/compare.json"
  rc=$(run lucid-android-v1.10.2)
  [ "$rc" = 1 ] || { echo "FAIL an ahead tag with no declared source paths must still refuse -> $rc"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "declares no source_paths for 'lucid-android'" /tmp/vre.out || { echo "FAIL the undeclared-scope case does not say the scope was not measured"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "tools/release/x.sh" /tmp/vre.out || { echo "FAIL the undeclared-scope case does not list the changed files"; tail -4 /tmp/vre.out; failed=$((failed+1)); }

  # And when the comparison cannot be read, the kind is NOT MEASURED rather than assumed either way. The FAIL
  # above it stands on its own: two commits were named and they are not one commit.
  ssetup "$B" "$T" '{}'
  : > "$FIX/compare404"
  rc=$(run stash-android-v1.1.6)
  [ "$rc" = 1 ] || { echo "FAIL an unreadable comparison must not turn the refusal into a pass -> $rc"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  grep -q "WHICH KIND: not measured" /tmp/vre.out || { echo "FAIL the unreadable-comparison case does not say the kind was not measured"; tail -4 /tmp/vre.out; failed=$((failed+1)); }
  rm -f "$FIX/compare404"

  setup "$C" 1.10.2 '{"object":{"type":"commit","sha":"'$C'"}}'
  printf '#!/usr/bin/env bash\necho "gh: 404" >&2\nexit 1\n' > "$STUB/gh"; chmod +x "$STUB/gh"
  rc=$(run lucid-android-v1.10.2); [ "$rc" = 3 ] || { echo "FAIL an unreadable release is COULD-NOT-LOOK -> $rc"; failed=$((failed+1)); }

  rm -rf "$STUB" "$FIX"
  if [ "$failed" -gt 0 ]; then echo "selftest FAILED: $failed case(s)"; exit 1; fi
  echo "selftest passed: agreeing release passes (plain and annotated tag); a release with no .apk names the artifacts it does carry instead of asking for one it never had; a DRAFT with no tag ref passes on its own target_commitish, refuses when that names another commit, and is COULD-NOT-LOOK when it names a branch - and a published release whose ref cannot be read is still COULD-NOT-LOOK; a sidecar opening with a \"# built on\" header still passes and one with no hash line is COULD-NOT-LOOK; another commit, another version and wrong bytes refuse and name both values; no checksum and an unreadable release are COULD-NOT-LOOK; and a DESKTOP release is measured from the build record the leg wrote beside the installer - agreeing passes, a record naming another commit refuses naming both, and a release with no record is COULD-NOT-LOOK; a desktop release without unzip on the runner is still NOT APPLICABLE while an APK without unzip is still COULD-NOT-LOOK; and a tag that names another commit now says WHICH KIND it is - a tag placed after the code it names with the commits listed and the product tree untouched, the same ancestry with a product file changed, two diverged trees, an undeclared source scope, and a comparison that could not be read, which is NOT MEASURED rather than guessed; and a caller naming a PATH for --asset is matched by name, not asked of gh as a path-shaped pattern"
  exit 0
fi

verify "$TAG" "$REPO" "$ASSET" "$DIR" "$SIDECAR"
