name: ORION Android build, gate and publish
run-name: ${{ inputs.plant_icon_difference == '1' && '[PLANTED PROOF - a difference is expected, nothing publishes] ' || '' }}${{ github.workflow }} #${{ github.run_number }}
# ORION for Android: the ORION shell bundled in the APK, upright and phone-shaped
# (portrait-locked, phone-width viewport, the shell's own phone layout), with the
# app updating itself in place.
#
# Signing: the APK is signed from the dedicated ORION release key secrets
# (ORION_KEYSTORE_BASE64, ORION_KEYSTORE_PASSWORD, ORION_KEY_ALIAS,
# ORION_KEY_PASSWORD). That key is ORION's own, never a shared one, because an
# app can only install an update over itself with the same key. Without it the
# run refuses to build at all. There is no debug path: a debug-signed APK cannot
# install over a release-signed ORION, so building one would produce a file that
# looks like ORION, installs on nothing, and has to be found by a person. The
# signer step below is unconditional because every APK this workflow makes is
# now signed by ORION's key or the run has already stopped.
#
# The web the APK carries is fetched from the live site at build time, so the
# app always starts from the build the site is serving, and the fetched
# index.html hash is recorded in the release notes.
concurrency:
  group: release-${{ github.workflow }}-${{ github.run_id }}
  cancel-in-progress: false

permissions:
  contents: write
  # The updater and release-gate jobs read this run's own job list to find out whether the publish step
  # ran at all. Without actions: read that call answers 403, the answer reads as "unknown", and the wait
  # goes on for twenty minutes for a release that cannot come - which is exactly what run 48512556354
  # did while its android job was already red. A permission the row depends on is part of the row.
  # actions: write, not read: the feed dispatch at the end of this workflow is `gh workflow run` with
  # GITHUB_TOKEN, and a dispatch needs write on actions. With read, the call answers 403 and the step
  # swallows it - which is why this was read until 2026-12-12, when the repository default stopped
  # covering it.
  actions: write

on:
  workflow_dispatch:
    inputs:
      plant_icon_difference:
        # THE GATE MUST BE ABLE TO REFUSE. One script makes the plant for every product
        # (tools/release/icon-plant.sh, which paints with tools/release/icon-paint.py; fixture
        # tools/ci/icon-plant.test.sh): it paints one pixel in the committed icon set, refuses if the bytes did
        # not change, and looks only for a launcher icon. A planted run must fail at the icon gate and cannot
        # publish - the publish step refuses the input, and the already-published row steps aside only when
        # BOTH this input and publish=false say the run publishes nothing.
        description: 'Set to 1 to paint one pixel in the committed icon set and require the icon gate to refuse it. A planted run cannot publish.'
        required: false
        default: ''
        type: string
      plant_route_sha256:
        description: "Plant a sha256 the download route can never name, to prove the route check refuses while the release stays public (blank = off). 64 hex characters, not a commit."
        required: false
        default: ""
      expect_cert_sha256:
        description: "Plant a different certificate SHA-256 fingerprint to prove this check refuses (blank = the recorded one). 64 hex characters, not a commit."
        required: false
        default: ''
      version:
        # NO DEFAULT, ON PURPOSE. It used to default to 0.4.0, a leftover from an earlier cut, so a bare
        # dispatch asked for 0.4.0 while the tree said 0.6.9 and the run refused at the version step
        # (2026-12-24, run 51477613915). The tree is the source; an input is only a second opinion, and a
        # second opinion with a stale default is a third number for one product.
        description: versionName the APK must carry - leave empty to take the tree's
        required: false
        default: ''
        type: string
      version_code:
        # NO DEFAULT, for the same reason as `version` above: it defaulted to 400, so the run that was
        # supposed to read the number from the tree refused itself with "this dispatch asks for versionCode
        # 400 but orion-android-src/app/build.gradle says 611" (2026-12-24, run 51478053093).
        description: versionCode the APK must carry - leave empty to take the tree's
        required: false
        default: ''
        type: string
      site:
        description: URL of the live ORION web the APK carries
        required: true
        default: 'https://orion-2t5.pages.dev'
        type: string
      publish:
        description: Publish the signed APK to its release. Leave false to keep it as a run artifact only.
        required: true
        default: 'true'
        type: string
      prove_update_from:
        description: Optional. A published tag (for example orion-android-v0.4.0) to install and update from, to prove the in-app updater.
        required: false
        default: ''
        type: string
      record_contrast:
        description: "Record the contrast baseline from this run instead of judging against it. Off by default: a baseline the row writes for itself cannot catch a regression, which is what run 48950563762 showed. The file leaves as ev/contrast-baseline.json in the run artifact and a person commits it."
        required: false
        default: false
        type: boolean
      scrim:
        description: "Apply the proposed label scrim before the contrast captures. Off by default: this is a proposal for a look change, not a shipped one, and the frames it produces are the before/after pair. On a dark wallpaper the scrim is dark on dark and invisible by design, so a pair taken there proves nothing; take it on the light theme."
        required: false
        default: false
        type: boolean
      release_note:
        description: "One paragraph for the release body, when this cut needs to say something the generated notes cannot: why it exists, or what it makes agree. Empty means only the generated notes."
        required: false
        default: ""
        type: string
      record_reason:
        description: "Why this run is recording the baseline. Required when record_contrast is on: the gate refuses --record with no reason, because the easiest way to make a contrast regression disappear is to regenerate the baseline on a day the row is red. Put the same sentence in the commit that carries the new file."
        required: false
        default: ""

env:
  DL_WORKER_HOST: ${{ vars.DL_WORKER_HOST }}

jobs:
  android:
    permissions:
      id-token: write
      contents: write
      actions: write
    # Reads its keystore from the `signing` environment: main only, no required reviewer, so a dispatch
    # still signs without a person. The same names also exist at repo scope today; this declaration is what
    # applies the branch restriction, and it becomes the only source when those copies are removed.
    environment: signing
    runs-on: ubuntu-latest
    timeout-minutes: 75
    env:
      SITE: ${{ inputs.site || 'https://orion-2t5.pages.dev' }}
      PUBLISH: ${{ inputs.publish || 'false' }}
    steps:
      - name: The Worker host is configured
        shell: bash
        run: ': "${DL_WORKER_HOST:?DL_WORKER_HOST is not set - set the repository variable before this workflow can build a download URL}"'
        env:
          DL_WORKER_HOST: ${{ vars.DL_WORKER_HOST }}
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.sha }}
      - name: The token this job needs, read before it is used
        # A lane that cannot read its token must refuse, not report clean. tools/ci/require-secret.sh
        # exits 3 naming the secret and this reason when the value is empty or its probe fails, and
        # leaves a marker the last step of this run asserts.
        env:
          RELEASE_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why "the release this job publishes"
      - uses: actions/checkout@v4
        with:
          # THE HARNESS, FROM THIS RUN'S OWN COMMIT. The composite actions that run this product's gates take
          # their scripts from whatever workspace called them, so the harness has to be in it: the action
          # copies harness/tools over tools/ and refuses to run a checker it cannot vouch for.
          ref: ${{ github.sha }}
          path: harness
      - name: The tree is the commit this run was created for
        shell: bash
        run: |
          HEAD_SHA=$(git rev-parse HEAD)
          if [ "$HEAD_SHA" != "$GITHUB_SHA" ]; then
            echo "::error::FAIL: the tree on disk is $HEAD_SHA and this run was created for $GITHUB_SHA"
            exit 1
          fi
          echo "building $GITHUB_SHA, which is what the run record says"

      - name: The site is an address, not a name
        shell: bash
        # Measured 2026-12-20: a dispatch passed site=cortex-datum and the run spent a whole build before
        # dying in "Failed to parse URL from cortex-datum/manifest-files.json". The version input already
        # refuses early when it disagrees with the tree; this is the same refusal for the address, and it
        # runs before anything is built.
        run: |
          set -e
          bash tools/ci/require-url.sh --self-test
          bash tools/ci/require-url.sh site '${{ inputs.site }}'
      - name: The version comes from the tree, and a dispatch cannot disagree with it
        shell: bash
        run: |
          # The workflow took versionName/versionCode as inputs, wrote them into
          # orion-android-src/app/build.gradle, built, then asserted the APK against those same
          # inputs. That check could not fail, and a bare dispatch silently built the workflow's own
          # default (0.4.0) while the tree said something else. The gradle file is the product's own
          # declaration of what it is; it is read here, and an input is only a second opinion.
          set -e
          G=orion-android-src/app/build.gradle
          VN=$(sed -n -E 's/.*versionName "([^"]+)".*/\1/p' "$G" | head -1)
          VC=$(sed -n -E 's/.*versionCode ([0-9]+).*/\1/p' "$G" | head -1)
          if [ -z "$VN" ] || [ -z "$VC" ]; then
            echo "FAIL: $G does not declare both versionName and versionCode."; exit 1
          fi
          echo "tree says: versionName=$VN versionCode=$VC (read from $G)"
          WANT_VN='${{ inputs.version }}'
          WANT_VC='${{ inputs.version_code }}'
          if [ -n "$WANT_VN" ] && [ "$WANT_VN" != "$VN" ]; then
            echo "FAIL: this dispatch asks for versionName $WANT_VN but $G says $VN."
            echo "      The tree is the source. Set $G to the version you mean, then dispatch again."
            exit 1
          fi
          if [ -n "$WANT_VC" ] && [ "$WANT_VC" != "$VC" ]; then
            echo "FAIL: this dispatch asks for versionCode $WANT_VC but $G says $VC."
            echo "      The tree is the source. Set $G to the version you mean, then dispatch again."
            exit 1
          fi
          # AND THE TREE IS NOT THE AUTHORITY BY ITSELF: THE SITE IS. ORION's page and its APK are one
          # product with one number, and on 2026-12-25 they had three - the page served 0.6.38, this gradle
          # said 0.6.37, and the desktop said 0.6.32 - so an APK could be cut from a tree that agreed with
          # nothing and nothing would say so. The site is what a person reads about the product, and the
          # behind-gate compares the APK's packaged web build against it, so the site's own version.json is
          # read here and a gradle that disagrees is refused by name. The read is done with curl and not from
          # inside a script: Cloudflare answers python-urllib with 403 on these pages, which is how a healthy
          # site turned into a COULD-NOT-RUN on the desktop legs (2026-12-24, run 51617263380).
          SITE_VERSION=""
          VJSON=$(mktemp)
          if ! curl -fsS -H 'cache-control: no-cache' --max-time 30 "${SITE:-${{ inputs.site }}}/version.json" -o "$VJSON" 2>/dev/null; then
            echo "COULD-NOT-RUN: ${SITE:-${{ inputs.site }}}/version.json could not be read, so whether this tree carries the number the site serves was not measured (exit 3)."
            exit 3
          fi
          SITE_VERSION=$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("version",""))' "$VJSON" 2>/dev/null || true)
          [ -n "$SITE_VERSION" ] || { echo "COULD-NOT-RUN: ${SITE:-${{ inputs.site }}}/version.json carries no version field, so the comparison below cannot be made (exit 3)."; exit 3; }
          echo "site says: version=$SITE_VERSION (read from ${SITE:-${{ inputs.site }}}/version.json)"
          if [ "$VN" != "$SITE_VERSION" ]; then
            echo "FAIL: $G says versionName $VN and the site serves version $SITE_VERSION."
            echo "      ORION's page and its APK are one product with one number, and the site is what a person reads. Move $G to $SITE_VERSION in the commit that carries the page, then dispatch again - a number typed here would only be a third opinion."
            exit 1
          fi
          echo "VERSION=$VN" >> "$GITHUB_ENV"
          echo "VCODE=$VC" >> "$GITHUB_ENV"

      - uses: actions/setup-java@v4
        with:
          distribution: temurin
          java-version: '17'
          cache: gradle

      - name: Check the dispatch inputs before spending a build
        shell: bash
        run: |
          set -e
          # A dispatch with publish=true and no prove_update_from used to get all the way through the
          # build and fail on the update pair, which costs half an hour and teaches nothing. Say it
          # here, before anything is built, and say what to pass.
          echo "dispatch inputs (second opinions only): version=${{ inputs.version }} version_code=${{ inputs.version_code }} site=${{ inputs.site }} publish=${{ inputs.publish }} prove_update_from=${{ inputs.prove_update_from }}"
          echo "this run builds: versionName=$VERSION versionCode=$VCODE (read from orion-android-src/app/build.gradle)"
          # version_code is optional now; when it is given it must be a whole number. An empty input
          # means "whatever the tree says" and has nothing to validate.
          if [ -n "${{ inputs.version_code }}" ]; then
            case "${{ inputs.version_code }}" in
              *[!0-9]*) echo "FAIL: version_code must be a whole number, got '${{ inputs.version_code }}'"; exit 1 ;;
            esac
          fi
          if [ "${{ inputs.publish }}" = "true" ] && [ -z "${{ inputs.prove_update_from }}" ]; then
            # The first ORION APK has nothing to update from. The proof needs an older published
            # build to install and a newer side in the version list to reach, and neither can exist
            # until one APK is published - so requiring the proof for the first cut would mean the
            # product can never publish at all, and the person has no ORION he can run. The first
            # cut is allowed, it says in the run that the in-app update is not proven by it, and the
            # next cut proves the updater from this tag. Any later cut still needs the tag.
            PUBLISHED=$(curl -sS -H "Authorization: Bearer ${{ github.token }}" -H "Accept: application/vnd.github+json" \
              "https://api.github.com/repos/${{ github.repository }}/releases?per_page=100" \
              | jq -r '[.[] | select(.draft == false) | select(.tag_name | startswith("orion-android-v"))] | length' 2>/dev/null || echo unreadable)
            if [ "$PUBLISHED" = "0" ]; then
              echo "FIRST ORION ANDROID RELEASE: no orion-android-v* release is published, so there is no older build to install and no newer side in the version list. The in-app update is NOT proven by this run; the next cut proves it from orion-android-v$VERSION."
              echo "FIRST_CUT=1" >> "$GITHUB_ENV"
            else
              echo "FAIL: publish=true needs prove_update_from - the published tag to install and update from, for example orion-android-v0.5.1. Without it the in-app update is never proven. For a measurement-only cut that publishes nothing, pass publish=false. ($PUBLISHED published orion-android-v* release(s) exist.)"
              exit 1
            fi
          fi

      - name: Take the live ORION web and check its viewport
        shell: bash
        run: |
          set -e
          WWW=orion-android-src/app/src/main/assets/www
          rm -rf "$WWW" && mkdir -p "$WWW"
          python3 orion-android-src/gate/fetch-web.py "$SITE" "$WWW"
          test -f "$WWW/index.html" || { echo "FAIL: the site served no index.html"; exit 1; }
          python3 orion-android-src/gate/viewport.py "$WWW/index.html"
          # A package may only carry a page that names the version it is cut at. Measured 2026-12-24 on
          # the published 0.6.9 APK: assets/build-identity.json said 0.6.9 and assets/www/version.json said
          # 0.5.77, so one package carried two numbers and nothing compared them. The selftest runs first:
          # a check that cannot be shown to refuse is not a check.
          python3 orion-android-src/gate/page-version.py --selftest
          python3 orion-android-src/gate/page-version.py "$WWW" "$VERSION"
          grep -qi 'ORION' "$WWW/index.html" || { echo "FAIL: the fetched page is not ORION"; exit 1; }
          echo "index.html is $(stat -c%s "$WWW/index.html") bytes"
          # Which site build an APK carries is a property of the artifact, not of the log: fetch-web
          # pulls the live site at cut time, so the page inside the APK can differ from the tree the
          # APK was cut beside, and nothing in the artifact used to say which one it got. The page's
          # own stamp and the sha256 of the exact bytes fetched go into the bundle as
          # assets/www/BUILD-STAMP.json and are printed here.
          PAGE_STAMP=$(sed -n 's/.*<meta name="build" content="\([^"]*\)".*/\1/p' "$WWW/index.html" | head -1 || true)
          test -n "$PAGE_STAMP" || { echo "FAIL: the fetched page carries no build stamp, so the APK could not say which site build it holds"; exit 1; }
          PAGE_SHA=$(sha256sum "$WWW/index.html" | cut -d' ' -f1)
          PAGE_BYTES=$(stat -c%s "$WWW/index.html")
          printf '{"site":"%s","stamp":"%s","index_sha256":"%s","index_bytes":%s,"fetched_at":"%s"}\n' "$SITE" "$PAGE_STAMP" "$PAGE_SHA" "$PAGE_BYTES" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > "$WWW/BUILD-STAMP.json"
          # The package's own identity, beside the site's. BUILD-STAMP.json above names the site build and
          # the page bytes - the site's identity, which says nothing about which commit cut this package.
          # The fleet reads assets/build-identity.json (tools/release/products.json, identity default) to
          # bind the bytes a person downloads to the commit they were built from, and until this step
          # existed ORION's package carried the site's identity in the place that file belongs.
          ID=orion-android-src/app/src/main/assets/build-identity.json
          printf '{"product":"orion","version":"%s","versionCode":%s,"build":"v%s","commit":"%s","builtAt":"%s","runId":"%s","site":"%s"}\n' \
            "$VERSION" "$VCODE" "${GITHUB_SHA:0:7}" "$GITHUB_SHA" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$GITHUB_RUN_ID" "$SITE" > "$ID"
          cat "$ID"
          echo "apk page: $SITE -> $PAGE_BYTES byte index.html, shell stamp $PAGE_STAMP, sha256 $PAGE_SHA"
          # The picker promises every language the site offers. Inside the APK the
          # page cannot fetch, so the corpus has to be in the bundle or 96 of the
          # 98 languages silently answer in English.
          # The packs ship as files and the page fetches the one it needs. They used to be inlined
          # into a 4,978,825-byte blocking lang-bundle.js in front of the app's first script; the
          # page already had a lazy langLoad() that fetches lang/<code>.json and falls back to
          # English, so the bundle was five megabytes of parse on every launch for nothing.
          grep -q 'langLoad' "$WWW/index.html" || { echo "FAIL: the page has no langLoad(), so the packs would never be read and every locale would answer in English"; exit 1; }
          test ! -f "$WWW/lang-bundle.js" || { echo "FAIL: a lang-bundle.js was produced again; the packs ship as files now"; exit 1; }
          LANGS=$(ls "$WWW"/lang/*.json 2>/dev/null | wc -l)
          test "$LANGS" -ge 90 || { echo "FAIL: the bundle carries $LANGS language tables, expected the site's set"; exit 1; }
          echo "language tables: $LANGS files, $(du -sb "$WWW/lang" | cut -f1) bytes, none inlined"
          # The verdict first, the text second: `sha256sum ... | tee` reads tee's status, so a hash that
          # failed to compute would go by unremarked. Caught by the pipe-status lint on its first run over
          # this lane (2026-12-14).
          WEB_SUM=$(sha256sum "$WWW/index.html") || { echo "FAIL: the packaged page's hash could not be computed, so which page this APK carries is unknown"; exit 1; }
          printf '%s\n' "$WEB_SUM" | tee /tmp/web.sha256
          du -sh "$WWW"
          # The APK carries a frozen copy of the site, so the only honest moment to check the two agree
          # is here. 0.5.1 shipped orion-web-v280 while the live site was on v308: the gap was measured
          # at 23 builds and then at 28, and nothing in the pipeline could see it. The build now names
          # both numbers and refuses to package a page the site has already moved past.
          LIVE_BUILD=$(curl -fsS "${SITE%/}/version.json" | python3 -c "import json,sys;print((json.load(sys.stdin) or {}).get('build',''))" 2>/dev/null || true)
          PKG_BUILD=$(python3 -c "import json;print((json.load(open('$WWW/version.json')) or {}).get('build',''))" 2>/dev/null || true)
          echo "--- packaged web build: ${PKG_BUILD:-none} | live web build: ${LIVE_BUILD:-unknown}"
          test -n "$PKG_BUILD" || { echo "FAIL: the bundled page carries no build number, so drift cannot be measured at all"; exit 1; }
          test -n "$LIVE_BUILD" || { echo "FAIL: the live site reported no build number, so the packaged one cannot be compared to it"; exit 1; }
          test "$PKG_BUILD" = "$LIVE_BUILD" || {
            echo "FAIL: this APK would package $PKG_BUILD while the live web is $LIVE_BUILD - the site moved during the build, so the package is behind before it ships"
            exit 1; }
          echo "PASS: the APK packages the live web build ($PKG_BUILD)"

      - name: The dispatch and the tree carry the same version, or nothing is built
        # Measured 2026-12-17: nur-android-src/app/build.gradle said 10006 / "1.0.6" while the published APK was
        # 10013 / "1.0.13". The stamp step below rewrites the tree in the runner's workspace and never commits it,
        # so the tree drifted while every run read green - and the same evening a read-back dispatch asked ORION
        # for 0.5.5 because somebody typed the next number instead of reading the tree, which says 0.5.4. This
        # step is that reading, in front of every build: the commit that cuts a release moves the tree with
        # `tools/release/version-agrees.py --set`, so a dispatch that disagrees with the tree is a dispatch that
        # skipped the cut, and it is refused here rather than shipped as a build nobody can name.
        shell: bash
        # VERSION and VCODE come from the step above that read them out of the tree, never from the dispatch.
        # The inputs have no defaults any more, so a dispatch that passes nothing is the normal case - and
        # with ${{ inputs.version }} here this step refused itself with "--tree, --version and --version-code
        # are all required, so nothing was compared" (run 51479941115), which is a could-not-run over a tree
        # that declares both values.
        run: python3 tools/release/version-agrees.py --tree orion-android-src/app/build.gradle --version "$VERSION" --version-code "$VCODE"
      - name: Stamp the version the APK must carry
        shell: bash
        run: |
          set -e
          G=orion-android-src/app/build.gradle
          sed -i -E "s/versionCode [0-9]+/versionCode $VCODE/" "$G"
          sed -i -E "s/versionName \"[^\"]*\"/versionName \"$VERSION\"/" "$G"
          grep -E "versionCode $VCODE|versionName \"$VERSION\"" "$G" || { echo "FAIL: the version did not land in build.gradle"; exit 1; }
          echo "stamped versionName $VERSION versionCode $VCODE"

      - name: Cut the opening mark from the site's own icon
        run: |
          set -e
          # The runner image has shipped without ImageMagick; ORION's first run died here.
          #
          # AND ON 2026-12-17 IT DIED HERE AGAIN, FOR A REASON THAT HAS NOTHING TO DO WITH ORION. The runner
          # moved to ubuntu 26.04 (resolute), and the Microsoft repo that image ships answers 403:
          # "Failed to fetch https://packages.microsoft.com/ubuntu/26.04/prod/dists/resolute/InRelease 403
          # Forbidden ... The repository is no longer signed". apt-get update then fails, ImageMagick never
          # installs, and the step reports COULD-NOT-RUN before the gate has run a single row. A step that
          # installs a tool must not depend on an unrelated third-party repo a runner image happens to carry:
          # the Microsoft source is moved aside for the duration of this update and put back afterwards, and
          # the check below is unchanged - if ImageMagick still cannot be installed the step still says so.
          command -v magick >/dev/null || command -v convert >/dev/null || { MS=$(ls /etc/apt/sources.list.d/microsoft* 2>/dev/null || true); for f in $MS; do sudo mv "$f" "$f.disabled-for-imagemagick"; done; sudo apt-get update -qq; sudo apt-get install -y -qq imagemagick || true; for f in $MS; do sudo mv "$f.disabled-for-imagemagick" "$f"; done; }
          # The committed splash_mark was a plated mark while the site serves the petals bare, and
          # ORION was the one product whose opening no gate looked at. Cutting it here, from the same
          # icon the page shows, is what makes the two the same picture by construction.
          #
          # Two sizes, and they are different on purpose. 108 dp is the ink inside the 288 dp canvas
          # that Android 12+ draws; the platform scales that canvas down when it draws it (0.871,
          # measured on the API 33 gate), so the launch drawable an older device paints 1:1 carries
          # 94.1 dp. One number for both was ORION's defect until 2026-12-12: the cover was cut at the
          # canvas size and popped 32 px wider than the splash it replaces. The ratio is the rule;
          # 94.1 is only what it gives for 108 dp of ink, and the check below is told both numbers.
          curl -fsS --max-time 60 -o /tmp/orion-icon-512.png "$SITE/icon-512.png"
          bash tools/splash/splash-mark.sh /tmp/orion-icon-512.png \
            orion-android-src/app/src/main/res 108 288 94.1

      - name: The permission file and the manifest agree, before anything is built
        # Two lists that must agree drifted on EON this afternoon: the manifest gained a permission with the
        # feature behind it and the gate's own list had never heard of it, so every build failed on a permission
        # the app uses. One file decides both now (orion-android-src/permissions.json), the manifest's block is
        # generated from it, and this runs before the build so a disagreement costs seconds.
        run: node tools/android/permissions-agree.mjs --spec orion-android-src/permissions.json --manifest orion-android-src/app/src/main/AndroidManifest.xml

      - name: Record this public build as in progress
        if: ${{ inputs.publish == 'true' }}
        shell: bash
        env:
          DATUM_BUILD_PRODUCT: orion
          DATUM_BUILD_PLATFORMS: android
        run: |
          DATUM_BUILD_VERSION="$VERSION" node "$GITHUB_WORKSPACE/tools/release/write-build-lease.mjs" begin cut

      - name: Build the APK
        id: build
        shell: bash
        env:
          KEYSTORE_B64: ${{ secrets.ORION_KEYSTORE_BASE64 }}
          KEYSTORE_PASSWORD: ${{ secrets.ORION_KEYSTORE_PASSWORD }}
          KEY_ALIAS: ${{ secrets.ORION_KEY_ALIAS }}
          KEY_PASSWORD: ${{ secrets.ORION_KEY_PASSWORD }}
        run: |
          set -e
          cd orion-android-src
          chmod +x gradlew
          # The gate's own codes, so a build that never measured the app says so instead of reddening the
          # product row. On 10 Dec this step failed with "Could not resolve
          # com.google.errorprone:error_prone_annotations:2.3.1 ... Received status code 429 from server:
          # Too Many Requests" - Maven Central rate-limiting the runner, nothing to do with ORION - and
          # the row read as a verdict on the app.
          . ../tools/gate/verdict.sh
          # One retry, then the distinction that matters: a dependency host that answered 429 or a 5xx is
          # could-not-run, and any other failure is a real one and stays a red.
          gradle_build() {
            local task=$1 rc=0
            ./gradlew --no-daemon "$task" 2>&1 | tee /tmp/gradle.log || rc=$?
            if [ "$rc" -ne 0 ] && grep -qE 'status code (429|5[0-9][0-9]) from server|Could not (GET|HEAD) .*status code (429|5[0-9][0-9])' /tmp/gradle.log; then
              echo "the dependency host answered with a rate-limit or a server error; retrying once before deciding"
              sleep 20
              rc=0
              ./gradlew --no-daemon "$task" 2>&1 | tee -a /tmp/gradle.log || rc=$?
              if [ "$rc" -ne 0 ] && grep -qE 'status code (429|5[0-9][0-9]) from server|Could not (GET|HEAD) .*status code (429|5[0-9][0-9])' /tmp/gradle.log; then
                gate_could_not_run "the build could not resolve its dependencies: the repository host answered 429 or 5xx twice, so nothing about ORION was compiled or measured. That is not a verdict on the app."
              fi
            fi
            return "$rc"
          }
          if [ -n "$KEYSTORE_B64" ]; then
            echo "$KEYSTORE_B64" | base64 -d > /tmp/orion-release.keystore
            cat >> app/build.gradle <<'GRADLE'

          android {
              signingConfigs {
                  release {
                      storeFile file('/tmp/orion-release.keystore')
                      storePassword System.getenv('KEYSTORE_PASSWORD')
                      keyAlias System.getenv('KEY_ALIAS')
                      keyPassword System.getenv('KEY_PASSWORD')
                  }
              }
              buildTypes {
                  release { signingConfig signingConfigs.release }
              }
          }
          GRADLE
            gradle_build assembleRelease
            # `|| true` because `ls` exits 2 when nothing matched, and with pipefail that would kill the
            # step before the test below could say which task produced nothing.
            APK=$(ls app/build/outputs/apk/release/*.apk 2>/dev/null | head -1 || true)
            echo "signed=release" >> "$GITHUB_OUTPUT"
          else
            # The debug path is dead, deliberately. A debug-signed APK cannot install over a
            # release-signed ORION, so it is not a test build of this product - it is a file that
            # looks like ORION, installs on nothing, and has to be found by a person. Run
            # 48911928535 is why the branch existed at all: it built release-signed and correct,
            # and a reader of this file could not tell whether a run without the secret would
            # still publish. It cannot publish and now it cannot build either.
            echo "FAIL: no ORION keystore reached this step, so no APK was built."
            echo "      ORION's key is ORION_KEYSTORE_BASE64, ORION_KEYSTORE_PASSWORD, ORION_KEY_ALIAS and"
            echo "      ORION_KEY_PASSWORD in the signing environment. A debug-signed APK cannot install"
            echo "      over the ORION on the phone, so this run refuses rather than producing one."
            exit 1
          fi
          test -n "$APK" || { echo "FAIL: no APK was produced"; exit 1; }
          SUFFIX=release  # no debug path: a run without ORION's key stopped above
          OUT="$GITHUB_WORKSPACE/ORION-Android-$VERSION-$SUFFIX.apk"
          cp "$APK" "$OUT"
          ls -l "$GITHUB_WORKSPACE"/*.apk
          test -s "$OUT" || { echo "FAIL: the build wrote no APK to $OUT"; exit 1; }
          echo "APK=$OUT" >> "$GITHUB_ENV"
          echo "the steps below read $OUT ($(stat -c%s "$OUT") bytes)"

      # THE BUILD MAY NOT CHANGE THE ICONS THIS COMMIT CARRIES. The generator above writes into a tracked res

      # directory, so the committed file is a build output the build overwrites: the package then cannot be rebuilt

      # from its commit, and the icon gate below would compare the APK against whatever the generator just wrote

      # rather than against a committed fact. This refuses that, naming the files (tools/release/icon-tree-clean.sh).

      - name: The generator produced the icons this commit carries

        shell: bash

        run: |
          set -uo pipefail
          # THE CAPTURE HAS TO RUN ON FAILURE, OR THE GATE CANNOT SPEAK. Under `set -e` the form
            # `out=$(cmd); rc=$?` never reaches the capture when cmd fails: the step dies on the
            # substitution, and whatever guard reads $rc below never says why. Measured by
            # tools/ci/lint-workflow-shell.py on 2026-12-30, in four products at once.
            rc=0; out=$(bash tools/release/icon-tree-clean.sh orion-android-src/app/src/main/res 2>&1) || rc=$?
          printf '%s\n' "$out"
          case "$rc" in
            0) echo "PASS: the build did not change the icons this commit carries" ;;
            1) echo "::error title=The build changed the icons this commit carries::$(printf '%s' "$out" | sed -n 2p)" | tee -a "$GITHUB_STEP_SUMMARY"; exit 1 ;;
            *) echo "::error title=The icon check could not run::$(printf '%s' "$out" | head -1)" | tee -a "$GITHUB_STEP_SUMMARY"; exit 1 ;;
          esac

      - name: "The launcher icon inside the built APK is the product's mark ${{ inputs.plant_icon_difference == '1' && '(PLANTED PROOF RUN - a difference is expected, and this step is meant to fail)' || '(a difference fails this job, and so does a cut that could not measure)' }}"
        id: icon_gate
        # A GATE, AND ITS NAME SAYS WHAT IT GATES. This step fails the job when the icon inside the
        # built APK is not the product's mark. It does not fail the job when it could not measure: the
        # tool exits 0 equal, 1 different, 3 could-not-run, and only 1 is a defect in the product.
        #
        # IT BECAME A GATE WHEN A CUT PRINTED EQUAL. Measured 2026-12-28 in runs 52350342736 (almahdy)
        # and 52354892239 (alhayat-room): layers compared 10 (10 equal, 0 different), one layer not
        # pixel-comparable because it is XML, verdict=equal. Until that reading existed the step was
        # report-only, because a checker that had never agreed with a correct build cannot be trusted
        # to refuse one.
        #
        # THE PRODUCT'S OWN ARTIFACT OR NOTHING. On 2026-12-28 run 52294114147 measured a committed
        # Al-Hayat self-update APK against ./nur-android-src and printed "verdict=different" about EON,
        # a product it never opened. The fallback that took any .apk in the workspace and the tree
        # discovered by pattern are both gone: a check opens the product's own artifact or it says it
        # could not.
        #
        # THE REPORT REACHES THE SUMMARY AND THE CODE COMES FROM THE TOOL, NOT FROM THE PIPE. Measured
        # 2026-12-28 in the same two runs: the first version ran the tool inside a brace group piped to
        # tee, the group is a subshell, so the exit code never reached the case, the default arm fired
        # and two publishes went red with "COULD-NOT-RUN" over a report that said verdict=equal.
        if: always()
        env:
          PLANT: ${{ inputs.plant_icon_difference }}
        shell: bash
        run: |
          set +e
          apk="$GITHUB_WORKSPACE"/orion-android-src/app/build/outputs/apk/release/app-release.apk
          if [ ! -f "$apk" ]; then
            echo "COULD-NOT-RUN: $apk is not in this checkout, so this cut's icon was not measured" | tee -a "$GITHUB_STEP_SUMMARY"
            echo "::error title=No built APK for this product::the icon in $apk was not measured"
            exit 3
          fi
          tree="$GITHUB_WORKSPACE/orion-android-src"
          if [ ! -d "$tree" ]; then
            echo "COULD-NOT-RUN: orion-android-src is not in this checkout, so the icon in $apk has no source to be compared to" | tee -a "$GITHUB_STEP_SUMMARY"
            echo "::error title=orion-android-src is not in this checkout::the icon in $apk has no source to be compared to"
            exit 3
          fi

          # THE PLANT IS ONE SCRIPT FOR EVERY PRODUCT, and it refuses if the paint changed no bytes: a plant that
          # paints nothing hands the comparison a tree identical to the committed one, and a green would prove the
          # opposite of what the run was dispatched to prove.
          if [ "${PLANT:-}" = "1" ]; then
            bash "$GITHUB_WORKSPACE/tools/release/icon-plant.sh" --tree "$tree" --plant | tee -a "$GITHUB_STEP_SUMMARY"
            [ "${PIPESTATUS[0]}" = "0" ] || { echo "COULD-NOT-RUN: the plant could not be made, so the gate's ability to refuse a difference was not proved" | tee -a "$GITHUB_STEP_SUMMARY"; exit 3; }
          fi
                    # THE INSTRUMENT IS PROVED BEFORE IT IS TRUSTED. maktab-android.yml does this and the ten did not.
          python3 "$GITHUB_WORKSPACE/tools/release/apk-launcher-icon.py" --self-test
          # THE EXIT CODE MUST SURVIVE THE TEE. Measured 2026-12-28 in runs 52350342736 and 52354892239: the
          # first version of this gate ran the tool inside a brace group piped to tee, the group is a subshell,
          # so ICON_RC never reached the case below, the case fell to its default arm and both publishes went
          # red with "COULD-NOT-RUN: the icon check exited , so nothing is claimed" over a report that said
          # verdict=equal on ten of ten layers. The report goes to a file first and the code is read from the
          # tool, not from the pipe.
          ICON_OUT="$RUNNER_TEMP/icon-report.txt"
          { echo "### Launcher icon in $apk"
            echo "tree: $tree (named by this step, not discovered)"
          } | tee -a "$GITHUB_STEP_SUMMARY"
          python3 "$GITHUB_WORKSPACE/tools/release/apk-launcher-icon.py" --apk "$apk" --tree "$tree" > "$ICON_OUT" 2>&1
          ICON_RC=$?
          tee -a "$GITHUB_STEP_SUMMARY" < "$ICON_OUT"
          # A MEASURED DIFFERENCE IS A FAILURE; AN INABILITY TO MEASURE IS NOT. The tool exits 0 equal,
          # 1 different, 3 could-not-run, so the two are separated here rather than both reding a publish.
          case "$ICON_RC" in
            0) if [ "${PLANT:-}" = "1" ]; then
                 echo "FAIL: a pixel was planted in the committed set and the comparison still said equal, so this check cannot see a difference it was given" | tee -a "$GITHUB_STEP_SUMMARY"; exit 1
               fi
               echo "PASS: the launcher icon in $apk is the mark in $tree" | tee -a "$GITHUB_STEP_SUMMARY" ;;
            1) if [ "${PLANT:-}" = "1" ]; then
                 echo "FAIL (PLANTED, DELIBERATE): this run's own plant_icon_difference input painted one pixel in the committed icon set, and the comparison caught it. This red is the proof that the gate refuses a difference - it is not a defect in the product, the icons on main are untouched, and the publish step refuses a planted run." | tee -a "$GITHUB_STEP_SUMMARY"
                 echo "::error title=Planted difference, deliberate red::the icon gate caught the one painted pixel, which is what this run was dispatched to prove"
                 exit 1
               fi
               echo "FAIL: the launcher icon in $apk is not the mark in $tree - the report above names every layer that differs" | tee -a "$GITHUB_STEP_SUMMARY"; exit 1 ;;
            *) echo "COULD-NOT-RUN: the icon check exited $ICON_RC, so nothing is claimed about this icon" | tee -a "$GITHUB_STEP_SUMMARY" ; exit 3 ;;
          esac

      - name: Prove the launcher icon judge, then judge the icon
        shell: bash
        run: |
          set -e
          # The audit that reads each APK measured ORION's launcher icon at 49 percent
          # fully opaque against EON 2, LUCID 12, PRISM 6: ORION's legacy icons were cut
          # full bleed, so the icon read as a filled tile rather than a mark. The judge
          # proves itself first - it must accept these icons and reject a plated copy -
          # because a gate that fails a good build is worse than no gate.
          python3 -c "import PIL" 2>/dev/null || pip install pillow --quiet
          python3 orion-android-src/gate/icon-shape.py --selftest orion-android-src/app/src/main/res
          python3 orion-android-src/gate/icon-shape.py orion-android-src/app/src/main/res

      - name: Prove the splash gate itself before it judges a build
        run: |
          set -e
          # A gate that fails a good build is worse than no gate. This one proves itself first: it
          # cuts a strip from the site's own icon and requires its own verdict to PASS that, then
          # builds a plated control and requires its own verdict to FAIL it. Its control is cut with
          # the same two sizes as the build, so it proves itself on the shape it is about to judge.
          bash tools/splash/splash-check.sh --selftest /tmp/orion-icon-512.png 108 288 94.1

      - name: The opening mark in the APK is the site's petals, nothing behind them
        run: |
          set -e
          APK=$(ls "$GITHUB_WORKSPACE"/ORION-Android-*.apk 2>/dev/null | head -1 || true)
          test -f "$APK" || { echo "FAIL: no ORION APK to read"; ls -l "$GITHUB_WORKSPACE" | head; exit 1; }
          test -f /tmp/orion-icon-512.png || { echo "FAIL: the site icon was not fetched in this run"; exit 1; }
          # The cut's own files are the reference, at the same size as the asset being judged: a
          # correct EON mark scored 0.883 at 213 px against a 512 px icon and 0.996 at 320 px.
          #
          # The cover size is the fifth argument, and it is what lets this gate fail: told only the
          # canvas size it measures the cover against 108 dp and passes a tree whose cover was cut at
          # the canvas size (proved 2026-12-12 - the same APK that reports 5 failures with 94.1 here
          # reports PASS without it).
          SPLASH_RES=orion-android-src/app/src/main/res bash tools/splash/splash-check.sh "$APK" /tmp/orion-icon-512.png 108 288 94.1

      - name: Read the APK back with aapt2 and check the signature
        shell: bash
        run: |
          set -e
          APK=$(ls "$GITHUB_WORKSPACE"/ORION-Android-*.apk 2>/dev/null | head -1 || true)
          test -f "$APK" || { echo "FAIL: the build produced no ORION APK in the workspace"; ls -l "$GITHUB_WORKSPACE" | head; exit 1; }
          AAPT=$(ls "$ANDROID_HOME"/build-tools/*/aapt2 | sort -V | tail -1)
          "$AAPT" dump badging "$APK" > /tmp/badging.txt
          head -4 /tmp/badging.txt
          grep -q "package: name='com.aethon.orion'" /tmp/badging.txt || { echo "FAIL: the APK is not com.aethon.orion"; exit 1; }
          grep -q "versionName='$VERSION'" /tmp/badging.txt || { echo "FAIL: the APK does not carry versionName $VERSION"; exit 1; }
          grep -q "versionCode='$VCODE'" /tmp/badging.txt || { echo "FAIL: the APK does not carry versionCode $VCODE"; exit 1; }
          grep -q "application-label:'ORION'" /tmp/badging.txt || { echo "FAIL: the APK is not labelled ORION"; exit 1; }
          # The document this run wrote has to be inside the package, and it has to be this run's. Each
          # field is asserted non-empty before it is compared, because two empty reads agreeing is a match
          # between two absences rather than a statement about the package.
          ID_PATH=$(jq -r '.identity["orion-android"] // .identity.default // empty' tools/release/products.json)
          test -n "$ID_PATH" || { echo "FAIL: tools/release/products.json declares no identity path for orion-android"; exit 1; }
          unzip -p "$APK" "$ID_PATH" > /tmp/apk-identity.json 2>/dev/null \
            || { echo "FAIL: the APK carries no $ID_PATH, so nothing in its bytes says which commit built it"; unzip -l "$APK" | grep -i identity | head -3; exit 1; }
          ID_PRODUCT=$(jq -r '.product // empty' /tmp/apk-identity.json)
          ID_VERSION=$(jq -r '.version // empty' /tmp/apk-identity.json)
          ID_CODE=$(jq -r '.versionCode // empty' /tmp/apk-identity.json)
          ID_COMMIT=$(jq -r '.commit // empty' /tmp/apk-identity.json)
          test -n "$ID_PRODUCT" -a -n "$ID_VERSION" -a -n "$ID_CODE" -a -n "$ID_COMMIT" \
            || { echo "FAIL: the identity inside the APK is missing a field: $(cat /tmp/apk-identity.json)"; exit 1; }
          test "$ID_PRODUCT" = orion || { echo "FAIL: the identity inside the APK names product $ID_PRODUCT"; exit 1; }
          test "$ID_VERSION" = "$VERSION" || { echo "FAIL: the APK names version $ID_VERSION, this run is $VERSION"; exit 1; }
          test "$ID_CODE" = "$VCODE" || { echo "FAIL: the APK names versionCode $ID_CODE, the manifest says $VCODE"; exit 1; }
          test "$ID_COMMIT" = "$GITHUB_SHA" || { echo "FAIL: the APK names commit $ID_COMMIT, this run built $GITHUB_SHA"; exit 1; }
          echo "identity in the APK: $(cat /tmp/apk-identity.json)"
          # grep -q closes the pipe as soon as it matches, and with -o pipefail that kills
          # unzip with SIGPIPE: run 47949072197 failed this step with "grep: write error:
          # Broken pipe" on a page that was perfectly fine. Read the page out once, then grep
          # the file, so a match cannot be reported as a failure.
          unzip -p "$APK" assets/www/index.html > /tmp/apk-index.html
          test -s /tmp/apk-index.html || { echo "FAIL: the APK carries no page"; exit 1; }
          # The stamp the build wrote, read back out of the installed artifact and held to the page
          # that is actually in it: a stamp file that describes some other page is worse than none.
          unzip -p "$APK" assets/www/BUILD-STAMP.json > /tmp/apk-stamp.json 2>/dev/null || true
          test -s /tmp/apk-stamp.json || { echo "FAIL: the APK carries no assets/www/BUILD-STAMP.json, so which site build it holds cannot be answered from the artifact"; exit 1; }
          echo "APK build stamp: $(cat /tmp/apk-stamp.json)"
          STAMP_SHA=$(python3 -c "import json;print(json.load(open('/tmp/apk-stamp.json')).get('index_sha256',''))" 2>/dev/null || true)
          APK_PAGE_SHA=$(sha256sum /tmp/apk-index.html | cut -d' ' -f1)
          echo "APK page sha256 $APK_PAGE_SHA (the stamp file names $STAMP_SHA)"
          test -n "$STAMP_SHA" && test "$STAMP_SHA" = "$APK_PAGE_SHA" || { echo "FAIL: the stamp file does not describe the page in this APK ($STAMP_SHA vs $APK_PAGE_SHA)"; exit 1; }
          grep -q 'device-width' /tmp/apk-index.html || { echo "FAIL: the bundled page lost its device-width viewport"; exit 1; }
          grep -q 'langLoad' /tmp/apk-index.html || { echo "FAIL: the APK's page has no langLoad(), so its language packs would never be read"; exit 1; }
          APKLANGS=$(unzip -l "$APK" | grep -c 'assets/www/lang/.*\.json')
          test "$APKLANGS" -ge 90 || { echo "FAIL: the APK carries $APKLANGS language tables, expected the site's set"; exit 1; }
          echo "APK language tables: $APKLANGS files"
          # Same trap as the greps above: head closes the pipe after eight lines and
          # -o pipefail fails the step on a listing that is only there to be read. Write
          # the listing out, then read it, and count what is in it while we are here.
          unzip -l "$APK" > /tmp/apk-list.txt
          grep "assets/www/" /tmp/apk-list.txt | head -8 || true
          echo "files under assets/www: $(grep -c 'assets/www/' /tmp/apk-list.txt)"
          echo "icon files in the APK: $(grep -c 'assets/www/assets/' /tmp/apk-list.txt)"
          APKSIGNER=$(ls "$ANDROID_HOME"/build-tools/*/apksigner | sort -V | tail -1)
          "$APKSIGNER" verify --print-certs -v "$APK" | tee /tmp/certs.txt
          grep -i "verified using" /tmp/certs.txt || true
          sha256sum "$APK" | tee /tmp/apk.sha256

      - name: The APK's permissions are the ones this product decided on
        uses: ./.github/actions/apk-permissions
        with:
          product: ORION
          apk: ${{ github.workspace }}/ORION-Android-*.apk
          expected: .github/android-permissions/orion.txt
          source-manifest: orion-android-src/app/src/main/AndroidManifest.xml

      - name: The update must not lose a permission the installed app has
        env:
          GH_TOKEN: ${{ github.token }}
          GITHUB_TOKEN: ${{ github.token }}
        run: |
          set -e
          APK=$(ls "$GITHUB_WORKSPACE"/ORION-Android-*.apk 2>/dev/null | head -1 || true)
          test -f "$APK" || { echo "FAIL: the build produced no ORION APK in the workspace"; ls -l "$GITHUB_WORKSPACE" | head; exit 1; }
          BASE="$RUNNER_TEMP/baseline.apk"
          # A first publish has no installed build, so there is no permission this APK could lose.
          # That is a check that cannot run, not a product failure: it is reported NOT MEASURED with
          # the reason, and it is a hard FAIL again the moment a release is fetchable.
          #
          # The token was read as $GITHUB_TOKEN while the step only set GH_TOKEN, so the API call went
          # out with an empty Bearer and the release list came back empty - which is why this looked
          # like "no baseline exists" when a release did. Both names are set now.
          #
          # The fetch has two routes - the REST asset and the download route - and both are retried
          # with backoff, because the route answered HTTP 429 "error code: 1027" five times tonight.
          # If neither yields a zip, this says NOT MEASURED with that exact reason: a build must not
          # ship because the network was busy, and a rate limit is not a lost permission.
          TAG=$(curl -sS -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" \
                  "https://api.github.com/repos/${{ github.repository }}/releases?per_page=100" \
                  | jq -r '[.[] | select(.draft == false) | select(.tag_name | startswith("orion-android-v"))]
                           | sort_by(.published_at) | last | .tag_name // empty' || true)
          # THREE different facts used to arrive here as one line, and the line said "not measured" and
          # then exited 0 - a comment wearing a check's clothes. They are separated now, because they
          # are not the same thing and only one of them is good news:
          #   no published release at all -> the first cut; there is genuinely no predecessor, and that
          #     is a fact that passes rather than a measurement that failed;
          #   the list could not be read -> nothing is known, which is exit 3;
          #   releases exist but no tag resolved -> a published predecessor exists and could not be
          #     named, which is also exit 3.
          COUNT=$(curl -sS -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" \
                  "https://api.github.com/repos/${{ github.repository }}/releases?per_page=100" \
                  | jq -r '[.[] | select(.draft == false) | select(.tag_name | startswith("orion-android-v"))] | length' 2>/dev/null || echo unreadable)
          if [ "$COUNT" = "unreadable" ]; then
            echo "COULD-NOT-RUN: the release list could not be read, so whether this APK has a published predecessor - and therefore whether it can lose a permission - was not established."
            exit 3
          fi
          if [ "$COUNT" = "0" ]; then
            echo "PASS: first ORION Android release - no published orion-android-v* predecessor exists, so there is no installed build whose permissions this APK could lose. That is a fact about a first cut, not a measurement that failed; the comparison starts with the next cut."
            exit 0
          fi
          if [ -z "$TAG" ]; then
            echo "COULD-NOT-RUN: $COUNT published orion-android-v* release(s) exist and none could be resolved to a tag, so the permissions this APK must keep were not compared."
            exit 3
          fi
          echo "baseline: the newest published release is $TAG"
          URL=$(curl -sS -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" \
                  "https://api.github.com/repos/${{ github.repository }}/releases/tags/$TAG" \
                  | jq -r '.assets[] | select(.name | endswith(".apk")) | .url' | head -1 || true)
          echo "baseline: asset ${URL:-none from the API, so the download route only}"
          ok=0
          for attempt in 1 2 3 4 5 6; do
            for src in api route; do
              if [ "$src" = api ]; then
                [ -n "$URL" ] || continue
                code=$(curl -sSL --max-time 120 -H "Authorization: Bearer $GITHUB_TOKEN" \
                         -H "Accept: application/octet-stream" -w '%{http_code}' -o "$BASE" "$URL" || true)
              else
                code=$(curl -sSL --max-time 60 -w '%{http_code}' -o "$BASE" \
                         https://datum-dl.pages.dev/dl/orion/android || true)
              fi
              size=$(stat -c%s "$BASE" 2>/dev/null || echo 0)
              if [ "$size" -gt 100000 ] && [ "$(head -c2 "$BASE" 2>/dev/null)" = "PK" ]; then
                ok=1; echo "baseline attempt $attempt via $src: http=$code, $size bytes, zip magic present"; break 2
              fi
              echo "baseline attempt $attempt via $src: http=$code, $size bytes, not an APK: $(head -c 80 "$BASE" 2>/dev/null | tr -d '\n')"
            done
            sleep $((attempt*10))
          done
          if [ "$ok" != 1 ]; then
            echo "NOT MEASURED: release $TAG is published but neither the REST asset nor the download"
            echo "              route served an APK in 6 attempts with backoff, so the permission"
            echo "              comparison could not run. That is the network, not the build, and it is"
            echo "              not a pass: the next run compares against $TAG."
            exit 0
          fi
          echo "baseline: $(stat -c%s "$BASE") bytes, sha256 $(sha256sum "$BASE" | cut -d' ' -f1)"
          ALLOW=""
          python3 tools/release/manifest-drift.py --new "$APK" --baseline "$BASE" \
            --label "ORION $VERSION" $ALLOW

      - name: The bridge probe's one dependency
        run: |
          set -e
          # The four bridge checks ask from the page's own JavaScript over the app's DevTools
          # socket, which needs a websocket client on the runner. Installed here, before the
          # emulator, so a missing package fails in seconds instead of after a boot.
          python3 -c "import websocket" 2>/dev/null || pip install websocket-client --quiet
          python3 -c "import websocket; print('websocket-client', websocket.__version__)"
          # The contrast judge reads the pixels behind each label, which needs an image
          # library. Installed here for the same reason: fail in seconds, not after a boot.
          python3 -c "import PIL" 2>/dev/null || pip install pillow --quiet
          python3 -c "import PIL; print('pillow', PIL.__version__)"

      # The certificate is the app's identity: Android installs an update only when the key
      # matches, so a build signed by another key cannot install over the app on the phone - the
      # phone says "App not installed" and the old app stays. Recorded value and evidence line are in
      # tools/release/signing-identity.md; a dispatch can plant a different one to prove this refuses.
      # A name that reads like a commit collects commits. Run 49999638936 died with a 40-character
      # commit hash in this field and the failure read as a signing problem. The field wants the
      # certificate's SHA-256 fingerprint, which is 64 hex characters, so the length alone separates
      # the two and the refusal costs nothing.
      - name: The planted fingerprint is a certificate, not a commit
        shell: bash
        env:
          EXPECT: ${{ inputs.expect_cert_sha256 }}
        run: |
          set -e
          if [ -z "$EXPECT" ]; then
            echo "PASS: no fingerprint planted, so the recorded one is used"
            exit 0
          fi
          if printf '%s' "$EXPECT" | grep -Eq '^[0-9a-fA-F]{40}$'; then
            echo "FAIL: this field wants the certificate's SHA-256 fingerprint - 64 hex characters - and it got 40 hex characters: $EXPECT. That is a commit hash, and a commit is not a certificate. Blank the field to use the recorded fingerprint, or pass the certificate's SHA-256."
            exit 1
          fi
          if ! printf '%s' "$EXPECT" | grep -Eq '^[0-9a-fA-F]{64}$'; then
            echo "FAIL: this field wants the certificate's SHA-256 fingerprint - 64 hex characters - and it got this instead: $EXPECT"
            exit 1
          fi
          echo "PASS: the planted fingerprint is 64 hex characters, which is a certificate SHA-256"

      - name: The APK is signed by ORION's recorded key
        shell: bash
        env:
          EXPECT: ${{ inputs.expect_cert_sha256 || 'd7794091de8f72e505f37b35fe34bda79b5b9316fdc68990a611ed2c01a8e180' }}
        run: |
          set -e
          # The file the build step wrote, by name. A search for the newest *.apk in the workspace
          # can return a committed one - gate-input/ holds fifteen APKs - and the check would then
          # validate a file this run did not build. LUCID's signer check failed exactly that way.
          APK="${APK:?the build step did not name the APK it wrote}"
          test -s "$APK" || { echo "FAIL: the build step named $APK and there is no file there, so there is nothing to check the signer of"; exit 1; }
          echo "the APK this run built: $APK"
          rc=0
          bash tools/release/check-signer.sh "$APK" "$EXPECT" > /tmp/signer.txt 2>&1 || rc=$?
          cat /tmp/signer.txt
          # Through the adapter: the signer check can answer 3 when it cannot read the key or the APK,
          # and a 3 read as a red says the app is signed wrong when nothing was compared.
          bash tools/release/gate-exit.sh "the APK's signing key" "$rc" /tmp/signer.txt || exit $?
      - name: The published pair the in-app update is proven on
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          set -e
          if [ "${FIRST_CUT:-0}" = "1" ]; then
            echo "PASS: first ORION Android release - there is no published build to install and no newer side in the version list to reach, so there is nothing for this run to update from. The in-app update is proven by the next cut, from orion-android-v$VERSION."
            exit 0
          fi
          # His rule, 2026-12-07: every update lands inside the app, and nothing
          # publishes before that path is proven on a device. The emulator installs the
          # release before the one the feed serves, the version list already offers the
          # newer one, and the app has to update itself from its own prompt.
          #
          # The pair is no longer written into this file: it went stale every release
          # (0.4.7 could not be read by the dump, then 0.4.11 became the release before
          # the feed's). The newer side is whatever the feed is serving right now, and
          # the older side is the dispatch input. A missing input is a FAIL, not a
          # skipped proof: an update path nobody proved is not an update path.
          # The static feed, not the Worker: the Worker's allowance is spent and it answers 429, and a
          # rate limit must never be the reason a version gate fails a good build (routes agent, 2bd1c2b4).
          LIVE=$(curl -fsS "https://datum-dl.pages.dev/versions.json" \
            | python3 -c "import json,sys;d=json.load(sys.stdin);o=(d.get('products') or {}).get('orion') or {};print(((o.get('platforms') or {}).get('android') or {}).get('version','') or o.get('version',''))")
          echo "the version list offers ORION android ${LIVE:-nothing}"
          test -n "$LIVE" || { echo "FAIL: the version list names no ORION android build, so the proof has no newer side"; exit 1; }
          TO="$LIVE"
          FROM="${{ inputs.prove_update_from }}"
          if [ -z "$FROM" ]; then
            if [ "${{ inputs.publish }}" = "true" ]; then
              echo "FAIL: this dispatch named no prove_update_from, so the in-app update would not be proven"
              echo "  pass the published tag immediately before $TO (for example orion-android-v0.5.1)"
              exit 1
            fi
            # A measurement-only cut publishes nothing, so there is no newer side for an update to
            # reach. That is a proof that cannot run, not a build that failed.
            echo "NOT MEASURED: publish=false and no prove_update_from, so the in-app update was not proven"
            exit 0
          fi
          echo "the older side is $FROM, the newer side the list offers is $TO"
          # The newer side is whatever the list offers, and right after a release that is
          # the same version as the older side. Installing 0.5.0 and asking it to update to
          # 0.5.0 compares a version with itself and passes without proving anything - a
          # vacuous pass, which is worse than a skip because it looks like a proof. Say so
          # and leave the device leg to the updater job, which runs after this publishes.
          FROM_VER="${FROM#orion-android-v}"
          if [ "$TO" = "$FROM_VER" ]; then
            echo "SKIP: the version list offers $TO, the same version as $FROM"
            echo "  an install of $FROM updating to $TO would compare a version with itself"
            echo "  the in-app update is proven after this run publishes, in the updater job, from $FROM to $VERSION"
          else
            echo "proving the in-app update from $FROM to $TO"
            mkdir -p /tmp/old
            gh release download "$FROM" --repo ${{ github.repository }} --pattern '*.apk' --dir /tmp/old
            ls -l /tmp/old
            echo "PRE_PUBLISH_UPDATE_FROM=$FROM" >> "$GITHUB_ENV"
            echo "PRE_PUBLISH_UPDATE_TO=$TO" >> "$GITHUB_ENV"
          fi

      - name: The contrast judge proves itself, and says which tolerance it will use
        shell: bash
        run: |
          set -e
          # No device needed: the tolerance selection and the theme rule are pure. This is the cheapest place
          # to catch a tolerance that silently became a default, and it runs before the emulator so a broken
          # judge costs seconds rather than a guest.
          python3 orion-android-src/gate/contrast.py --self-test

      - name: The pin floor proves it moves with the launcher's own default count
        shell: bash
        run: |
          set -e
          # No device needed: the floor is arithmetic on four numbers the row reads. The case that matters is
          # one reading - 8 tiles back out of 24 seeded pins - judged twice, PASS on a five-tile default and
          # FAIL on an eight-tile one. That is the constant 9 this row used to carry, retired: on 2026-12-19
          # the default set grew to eight and left one tile of margin between "a default launcher" and "the
          # pins came back". Runs before the emulator, so a floor that stopped moving costs seconds.
          bash orion-android-src/gate/pins-floor-test.sh
          # And the row itself, with the probes stubbed: on 2026-12-19 four dispatches died six minutes in
          # on `DEFAULT_TILES: unbound variable`, because the read was written and never wired. This runs
          # the row out of run.sh under the same set -u and proves it reaches a verdict on both paths.
          bash orion-android-src/gate/pin-row-test.sh
          # The +N chip is the row that replaced the grid's chevron after the grid became the app list, so its
          # judge proves itself the same way: a dock that fits draws no chip, one that overflows draws one whose
          # number is the pins it is hiding, and each failure has its own case.
          bash orion-android-src/gate/dock-chip-test.sh

      - name: Install, open and prove the landscape desktop layout on an emulator
        timeout-minutes: 45
        uses: ./.github/actions/android-emu
        with:
          # CEILING 20 min: 2x this lane's last green run (run 47961616712, 7 min), rounded up, and a 20-minute
          # floor because an emulator boot is minutes on its own. A gate that trips this wrongly prints
          # COULD-NOT-RUN rather than a red, which is honest but costs somebody an hour to read.
          gate-timeout-minutes: 20
          # The composite action launches with -noaudio by default, so the emulator has no audio
          # device, and something in the app asks for one when the shell boots: the request fails
          # as NotReadableError ("Could not start audio source") and takes the gate with it, with
          # the layout assertion never reached. This gate proves the layout, so it gets a working
          # audio device rather than a removed assertion - the emulator answers the way a phone
          # does and the proof still proves what it says. If a run dies here on audio again, the
          # code asking for it is the defect, not this flag.
          audio: true
          # audio: true gives the emulator an audio device; it does not give it an audio INPUT. Run
          # 48311891393 recorded the split exactly: the camera passed ("the page asked for the camera and
          # the wrapper answered with a video track") and the microphone came back
          # NotReadableError "Could not start audio source", because there was nothing to read from.
          # -allow-host-audio is what lets the guest open a microphone input. The camera needs no flag:
          # the same run shows a camera device and a video track, so adding -camera-back would change a
          # path that already works.
          extra-emulator-options: -allow-host-audio
          # 4096, the same guest RAM CORTEX's gate runs on. ORION ran at the action's 3072 default and
          # run 48926743958 lost the app two seconds in - com.aethon.orion killed with reason=12
          # (DEPENDENCY DIED) because com.google.android.gms.persistent died under it - after four kill
          # lines had already been logged before the app started. Memory is not proven to be the cause,
          # which is why the script below now records whether the subject was alive, rather than
          # trusting the number alone.
          memory: 4096
          # default, not google_apis: ORION is a local shell and needs no Google service to draw a grid, and the
          # Play Services process on the image has now killed this app twice - run 48926743958 and run
          # 48940423466 attempt 1, both exit-info reason=12 (DEPENDENCY DIED) with a provider in
          # com.google.android.gms.persistent. The app is then gone before the first row, and the gate spends an
          # emulator to report that the image died. The action's own note on this input is the rule: a gate that
          # does not need Play services passes target: default, because an app that needs none cannot be killed by
          # them. This changes the image the app is measured on, nothing a person sees.
          target: default
          # THE TILE BUDGET, WHICH IS NOT GUEST RAM. Three facts cost most of a night on 2026-12-17 and
          # are recorded here so they are not re-learned:
          #   1. chromium's "tile memory limits exceeded" is the renderer's own tile budget. Guest RAM does
          #      not buy it back (measured 2026-12-12). Run 49973438044 had -memory 4096, the guest reported
          #      MemTotal 3915 MB, and the app was still killed with the budget exhausted.
          #   2. The WebView renderer flag file is INERT on this image: the gate writes
          #      --force-gpu-mem-available-mb=2048 --disable-gpu-rasterization --disable-oop-rasterization,
          #      and the renderer's own command line carries none of them (com.android.webview 101.0.4951.61,
          #      API 33, target: default). No flag set here can move that budget.
          #   3. The lever that works is the panel: tile count scales with the pixels the guest draws. 720x1280
          #      at 280dpi is the profile's own 411dp at 2.25 times fewer pixels, so every layout row measures
          #      the same layout on a renderer with room to draw it. The action's own note on `panel` says the
          #      same, and warns that changing the dpi without changing the size moves every layout row.
          # A panel that made the screen small enough for nothing to overflow would buy a green by shrinking the
          # instrument; the fit judge's own control (CTRL_SIZE 1280x740, a grid the control makes scrollable) is
          # what keeps that honest, and it runs inside this same gate on this same panel.
          panel: '720x1280@280'
          # One line, not a block: reactivecircus runs each line of a script: block as its own sh -c,
          # so a block here would lose rc, and the exit-info would never be written at all because the
          # first line failing ends the step. This action's own comments record that trap twice.
          script: bash orion-android-src/gate/run.sh; rc=$?; mkdir -p ev; adb shell dumpsys activity exit-info com.aethon.orion > ev/exit-info.txt 2>&1 || true; adb shell pidof com.aethon.orion > ev/alive-at-end.txt 2>&1 || true; exit $rc
          logcat-declared: none
        env:
          # A dispatch input, not an ambient variable: recording a baseline is a deliberate act, and
          # the gate reads "false" as off so a present-but-false env var cannot record anything.
          RECORD_CONTRAST: ${{ inputs.record_contrast }}
          RECORD_REASON: ${{ inputs.record_reason }}
          # The proposed label scrim, off unless a run asks for it: the frames that pair is made of are the
          # only evidence a look change should be decided on, and a frame with it on a dark wallpaper would
          # look identical to one without it.
          SCRIM: ${{ inputs.scrim }}
          # The update feed this gate reads, named here rather than defaulted inside the gate: a host that
          # stands in when nobody named one is a plausible answer to a question nobody asked.
          LIST_URL: ${{ vars.DL_WORKER_HOST }}/version/orion/

      - name: No check in this lane pipes its verdict into a filter
        # A pipeline's exit status is its last command's, so `check | sed` reads sed's zero and the refusal the
        # check printed can never fire. This lane runs the rule over its own files only: a shared tree-wide job
        # would turn other lanes' findings into this lane's red, and a frozen list would make the rule mean
        # nothing. Its own findings, in front of the person who can fix them.
        shell: bash
        run: |
          python3 tools/ci/lint-pipe-status.py --only orion-android-src --only .github/workflows/orion-android.yml --only tools/release/apk-install-proof.sh

      - name: If the app was not running, say so instead of leaving layout rows to be read as findings
        if: failure()
        shell: bash
        run: |
          set -e
          # EVERY BRANCH HERE USED TO EXIT 0, so a step that exists to stop dead-subject rows being read as
          # findings could not itself fail. Two of the three states are not a pass: no record at all is an
          # unknown, and a dead app is a measurement of a dead subject. Both are exit 3 with the reason,
          # which is what run.sh's anr_trap already does on its own path - this step must not turn that
          # back into a green. Only "the app was still running" is a pass, and it says so.
          # A POST-CHECK MUST NOT SPEAK FOR A GATE THAT NEVER STARTED. On run 49383830306 the step before the
          # gate failed (one icon file, dropped connection), every gate step was skipped, and this step then
          # reported "the gate left no exit-info, so whether the app was alive at the end was not recorded" -
          # a sentence about a run of the app that never happened, sitting in the failure list beside the real
          # cause. The frames step already asks whether the gate started before judging its output; this one
          # now does the same, and says which step it was that stopped the gate instead of guessing about the
          # app.
          if [ ! -s ev/gate-started.txt ]; then
            echo "NOT MEASURED: the gate never started, so there is no exit-info to read and nothing to say about"
            echo "whether the app was alive at the end. The step above that stopped the gate is the finding here."
            exit 3
          fi
          if [ ! -s ev/exit-info.txt ]; then
            echo "COULD-NOT-RUN: the gate started and left no exit-info, so whether the app was alive at the end was not recorded."
            exit 3
          fi
          ALIVE=$(cat ev/alive-at-end.txt 2>/dev/null | tr -d '\r' | head -1)
          if [ -n "$ALIVE" ]; then
            echo "PASS: the app was still running at the end of the gate (pid $ALIVE), so the rows above measured a live subject."
            exit 0
          fi
          echo "COULD-NOT-RUN: the app was not running when the gate finished, so any row it reported after the"
          echo "process died measured a dead subject. This is not a layout finding. The platform's own record:"
          grep -E 'process=com.aethon.orion|reason=|timestamp=' ev/exit-info.txt | tail -8 | sed 's/^/    /' || true
          exit 3

      - name: Publish the APK to its release
        # WHY THIS NAMES THE PLANT EXPLICITLY: GitHub adds an implicit success() to a step condition ONLY when the
        # condition carries no status function. A publish step conditioned on inputs.publish alone therefore runs on
        # a job that failed earlier, and a proof run would publish. Spelling success() out and naming the plant keeps
        # that from depending on a rule nobody reads; removing either one puts a release inside a proof.
        if: steps.build.outputs.signed == 'release' && env.PUBLISH == 'true' && inputs.plant_icon_difference != '1'
        shell: bash
        env:
          # RELEASE_TOKEN, not the automatic token: the automatic token is refused here with
          # "HTTP 403: Resource not accessible by integration" on /releases (measured 2026-12-17, run
          # 50005454755), while the desktop lane in this same repository publishes with this secret.
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
          # THE STEP THAT WRITES THE NOTES IS THE STEP THAT NEEDS THE NOTE. Measured 2026-12-25 on run
          # 51775895260: this input was passed on the dispatch and it reached the run, but it was read by a
          # different step's env, so the body published without the paragraph and the release claimed nothing
          # about why it existed. Through env, never interpolated into the script: an input is a string a
          # person types, and a string spliced into a shell line is code.
          RELEASE_NOTE: ${{ inputs.release_note }}
        run: |
          set -e
          TAG="orion-android-v$VERSION"
          APK="ORION-Android-$VERSION-release.apk"
          sha256sum "$APK" > "$APK.sha256"
          cat "$APK.sha256"
          CERT=$(grep -m1 'certificate SHA-256 digest' /tmp/certs.txt || true)
          WEB=$(cat /tmp/web.sha256)
          # The build stamp has to be readable from the running app, and the release is
          # where a stranger looks first, so read it out of the APK that is about to be
          # published rather than trusting the source tree.
          STAMP=$(unzip -p "$APK" assets/www/index.html | grep -o 'orion-web-v[0-9]\+' | head -1 || true)
          test -n "$STAMP" || { echo "FAIL: the packaged page carries no orion-web-vNNN build stamp"; exit 1; }
          echo "packaged build stamp: $STAMP"
          # THE PAYLOAD'S TWO OTHER FACTS, read out of the APK rather than the tree, because they
          # describe the bytes a stranger will install: the web's own version number, and the moment
          # the payload was taken from the live site. Without them the notes named one number
          # (orion-web-v760) with no word that it was the WEB's, beside an app version (0.6.5) that
          # reads like the same counter ten builds ahead. They are two counters: versionName counts
          # Android cuts, the web version counts web stamps, and a package carries the web as it was
          # at cut time and never again. An audit on 2026-12-21 read the gap as drift for exactly
          # this reason, so the notes now label both and date the payload.
          WEBVER=$(unzip -p "$APK" assets/www/version.json 2>/dev/null | python3 -c "import json,sys;print((json.load(sys.stdin) or {}).get('version',''))" 2>/dev/null || true)
          TAKEN=$(unzip -p "$APK" assets/www/BUILD-STAMP.json 2>/dev/null | python3 -c "import json,sys;print((json.load(sys.stdin) or {}).get('fetched_at',''))" 2>/dev/null || true)
          echo "app versionName $VERSION versionCode $VCODE; web payload $STAMP${WEBVER:+ (web version $WEBVER)}${TAKEN:+, taken $TAKEN}"
          NOTES=$(mktemp)
          {
            echo "ORION for Android $VERSION."
            echo ""
            echo "The ORION shell is bundled inside the APK and laid out at the phone's own portrait width, so the app runs the phone layout: portrait only, no sideways scrolling at 360 or 390 px. It opens with no network."
            echo "The app checks for its own updates and installs them inside the app."
            echo ""
            echo "app: versionName $VERSION, versionCode $VCODE"
            echo "web payload: $STAMP${WEBVER:+, web version $WEBVER}${TAKEN:+, taken from the live site at $TAKEN}"
            echo "web index.html: $WEB"
            echo "signing: $CERT"
            echo ""
            echo "The app version and the web version are two different counters. The payload is the live site at the moment this package was cut, so it does not move after the APK is built; a newer web build reaches this phone only in a newer APK."
            if [ -n "${RELEASE_NOTE:-}" ]; then
              echo ""
              printf '%s\n' "$RELEASE_NOTE"
            fi
          } > "$NOTES"
          # A publish gate must never gate an asset that already exists under the version it is
          # about to publish (REDLINE, 2026-12-07: a re-run gated the draft's old installer and then
          # uploaded the new one over it, so the bytes at the public URL were never the bytes the gate
          # tested). So: read what is already on the release first. Identical bytes are a re-run of the
          # same build and may proceed; different bytes stop the run with both digests printed; a
          # release that cannot be read is not a release we vouch for, so it exits non-zero.
          if gh release view "$TAG" --repo ${{ github.repository }} >/dev/null 2>&1; then
            echo "release $TAG exists; reading what it already carries"
            # The jq program is a constant and the asset name stays data. Until 2026-12-12 this built the
            # program by interpolating the name into it, so an asset name holding a quote changed the program
            # instead of the value it compares against. The three outcomes are kept: the name when the release
            # has it, empty when it does not, "__unreadable__" when the read itself failed.
            NAMES=$(gh release view "$TAG" --repo ${{ github.repository }} --json assets \
              --jq '.assets[].name' 2>/dev/null || echo "__unreadable__")
            if [ "$NAMES" = "__unreadable__" ]; then HAVE="__unreadable__"
            else HAVE=$(printf '%s\n' "$NAMES" | awk -v want="$APK" '$0 == want { print; exit }'); fi
            if [ "$HAVE" = "__unreadable__" ]; then
              echo "FAIL: could not read the assets of $TAG; refusing to publish over a release this run cannot see"
              exit 1
            fi
            if [ -n "$HAVE" ]; then
              rm -rf /tmp/have && mkdir -p /tmp/have
              gh release download "$TAG" --repo ${{ github.repository }} --pattern "$APK" --dir /tmp/have || {
                echo "FAIL: $TAG carries $APK but it could not be downloaded to compare"; exit 1; }
              WANT=$(cut -d' ' -f1 "$APK.sha256")
              GOT=$(sha256sum "/tmp/have/$APK" | cut -d' ' -f1)
              if [ "$WANT" != "$GOT" ]; then
                echo "FAIL: $TAG already carries $APK with different bytes."
                echo "  this run built: $WANT"
                echo "  already there:  $GOT"
                echo "Publishing would replace bytes a gate may already have tested with bytes it did not."
                echo "Delete that asset (or the release) and re-run, or publish a new version. Nothing was uploaded."
                exit 1
              fi
              echo "identical bytes already on $TAG ($WANT); nothing to upload"
              SKIP_UPLOAD=1
            fi
          else
            # Draft, not published. Nothing a stranger can download, and nothing an installed app is
            # offered, until the updater proof has passed and the release gate promotes it.
            #
            # --target is kept because it creates the ref, not because the draft needs it. This comment
            # used to say that without it gh creates a draft whose tag is a placeholder, citing run
            # 48928791740's log line "releases/tag/untagged-5987f63ffc0af1ef31c2". Measured 2026-12-13 on
            # gh 2.104.0, that reading was wrong: with the tag present, absent, with --verify-tag and with
            # --target, the release was recorded with the tag that was asked for every time, and
            # `gh release view <tag>` found it every time. The untagged-<hash> string is what gh PRINTS and
            # an alias path that answers for the draft; it is not the release's tag. What actually made
            # the release invisible to that run was GET /releases/tags/<tag>, which answers 404 for a
            # draft while the same release answers under its alias. The fix is by-id resolution, which
            # publish-release-asset.sh already does.
            # THE OBJECT THIS RUN IS ABOUT TO FILL MUST NOT ALREADY EXIST UNLESS IT SAYS IT MEANS TO REUSE
            # IT. The check is in the shared writer (tools/release/provenance-step.sh --preflight) so every
            # publish lane gets it without remembering it: measured 2026-12-28, a release object was created
            # by the shared PAT seven minutes before the run that filled it, and the row that said so was printed
            # and ignored. A re-run that means to reuse an object sets PROVENANCE_REUSE_OBJECT=1.
            bash tools/release/provenance-step.sh "$TAG" --preflight --repo "${GITHUB_REPOSITORY}"
            # A PRERELEASE, NOT A DRAFT, AND NOT A RELEASE. A draft cannot be fetched, so no proof could read the
            # bytes this run built; a public release is offered to everybody before anything has proved it, which
            # is how 0.6.94 went out on 2026-12-30 with its layout and updater proofs red. A prerelease is the only
            # state that is both: downloadable, and offered by nothing - the feed resolves a row from releases where
            # prerelease is false (tools/release/feed-row-rules.mjs prepareReleases), GitHub's /releases/latest
            # ignores it, and a live probe on 2026-12-30 read every one of those consumers without moving.
            gh release create "$TAG" --repo ${{ github.repository }} --prerelease --target "$GITHUB_SHA" \
              --title "ORION Android $VERSION" --notes-file "$NOTES"
          fi
          if [ "${SKIP_UPLOAD:-0}" != "1" ]; then
            # Through the publisher, not a bare upload: it holds the one copy of the rule that a
            # published release's bytes are immutable, and it anchors its own path so a step that has
            # cd'd somewhere else cannot turn this into "file not found".
            bash "$GITHUB_WORKSPACE/tools/release/publish-release-asset.sh" "$TAG" "$APK" "$APK.sha256"
          fi

          bash tools/release/provenance-step.sh $TAG
      - name: Verify the published bytes
        if: steps.build.outputs.signed == 'release' && env.PUBLISH == 'true' && inputs.plant_icon_difference != '1'
        shell: bash
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          # The rule lives in tools/release/published-bytes.sh so it can be read and proven without a
          # runner. The served asset is held to the digest this run built, never to a size, and the two
          # non-green endings are distinct: 1 measured, 3 nothing measured (the release unreadable).
          APK="ORION-Android-$VERSION-release.apk"
          bash tools/release/published-bytes.sh \
            --tag "orion-android-v$VERSION" \
            --asset "$APK" \
            --want "$APK.sha256"
      - name: Advertise this candidate, then prove the feed carries it and the candidate is served
        # The pin path is the design: nothing goes public until the candidate has been proven reachable. It
        # never worked, and the reason was one suffix - the poll read /version/orion/android.json, which the
        # router answers with 404 bad_path, so every round parsed a 404 body and printed "? error". Twenty
        # rounds could not have passed whatever the feed carried. The feed's pin field was never missing: it
        # is written by apply-pin.mjs when a page run is dispatched with the pin inputs, and a feed with no
        # advertised key is a feed with no live pin, which is the designed end state.
        # So: dispatch with the pin, then assert the feed carries advertised.pin for THIS run and that the
        # candidate route serves the APK - and print the route and the body on every failure, because a gate
        # that fails without showing what it read is why this took until now to find.
        if: steps.build.outputs.signed == 'release' && env.PUBLISH == 'true' && inputs.plant_icon_difference != '1'
        shell: bash
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          set -e
          TAG="orion-android-v$VERSION"
          APK="ORION-Android-$VERSION-release.apk"
          SHA=$(cut -d' ' -f1 "$APK.sha256")
          SIZE=$(stat -c%s "$APK")
          EXP=$(date -u -d '+25 minutes' +%Y-%m-%dT%H:%M:%SZ)
          PIN=$(python3 -c 'import json,sys,datetime; tag,apk,sha,size,exp,run,ver=sys.argv[1:8]; print(json.dumps({"product":"orion","os":"android","version":ver,"tag":tag,"file":apk,"url":"https://github.com/aethongroup/aethon-desktop/releases/download/"+tag+"/"+apk,"sha256":sha,"size":int(size),"published":datetime.datetime.utcnow().strftime("%Y-%m-%dT%H:%M:%SZ"),"run_id":run,"expires":exp}))' "$TAG" "$APK" "$SHA" "$SIZE" "$EXP" "${{ github.run_id }}" "$VERSION")
          # The feed as it stands before the pin. The release gate compares against this afterwards, so a
          # mistake in the pin cannot quietly become the feed's permanent state.
          curl -fsS https://datum-dl.pages.dev/versions.json -o feed-before-pin.json
          echo "pin: $PIN"
          # THIS ONE IS ALREADY A WRITER, AND THAT IS WHY IT CARRIES NO writer=1. downloads-page's decide job treats
          # a non-empty pin or candidate_run_id as a writer, and its mark job requires both to be empty - so the
          # payload inputs ARE the request for a generation, and no mark can carry a pin. A reader who sees the
          # other call sites gain writer=1 should not add it here: it would change nothing and would suggest the
          # pin is not what makes this run generate.
          gh workflow run downloads-page.yml --repo ${{ github.repository }} --ref main \
            -f pin="$PIN" -f candidate_run_id="${{ github.run_id }}" \
            -f candidate_artifact="orion-android-$VERSION-release"
          ROUNDS=40   # 40 rounds x 15 s = ten minutes, two feed rebuilds
          i=0
          BODY=""
          while [ "$i" -lt "$ROUNDS" ]; do
            i=$((i + 1))
            if ! BODY=$(curl -fsS "https://datum-dl.pages.dev/versions.json?cb=$RANDOM"); then
              echo "feed round $i/$ROUNDS: versions.json could not be read, which is not a feed that says no"
              sleep 15
              continue
            fi
            GOT=$(printf '%s' "$BODY" | python3 -c "import json,sys;d=json.load(sys.stdin);a=((((d.get('products') or {}).get('orion') or {}).get('platforms') or {}).get('android') or {}).get('advertised') or {};print(a.get('pin',''),a.get('run_id',''))" 2>/dev/null || echo "")
            echo "feed round $i/$ROUNDS: advertised.pin/run_id = ${GOT:-unreadable} wanted $VERSION ${{ github.run_id }}"
            if [ "$GOT" = "$VERSION ${{ github.run_id }}" ]; then
              CAND="${{ vars.DL_WORKER_HOST }}/candidate/${{ github.run_id }}/$APK"
              CODE=$(curl -s -o /dev/null -w '%{http_code}' -r 0-0 "$CAND" || echo 000)
              echo "candidate: $CAND answered $CODE"
              if [ "$CODE" = "200" ] || [ "$CODE" = "206" ]; then
                echo "PASS: the feed carries $VERSION as a pin for this run, and the candidate route serves the APK"
                # THE PUBLIC WINDOW OPENS HERE, and only here: the assets are on the release and their
                # bytes were verified in the step above, so nothing empty can go public. The updater proof
                # and the feed assertion both read a published release by design, and the release-gate job
                # reverts this to a draft if either fails - automatically, because a revert that needs
                # somebody to notice is not a revert.
                bash tools/release/promote-release.sh "$TAG" --repo ${{ github.repository }}
                echo "PUBLIC WINDOW OPENED: $TAG is public at $(date -u +%Y-%m-%dT%H:%M:%SZ), for the length of one proof"
                exit 0
              fi
              echo "FAIL: the feed advertises the candidate but $CAND answers $CODE, so an app could not fetch it"
              exit 1
            fi
            sleep 15
          done
          echo "FAIL: the feed never carried this run's pin, so the updater proof would measure a feed that never offered this build"
          echo "      route called: https://datum-dl.pages.dev/versions.json"
          echo "      last body: $(printf '%s' "$BODY" | head -c 2000)"
      - name: Tell the web tree which Android build exists, and stamp the row it moves
        # AFTER THE RELEASE IS PUBLIC, NOT BEFORE IT. This step used to run two steps earlier, and on
        # 2026-12-25 that cost two deploys: it wrote the row at 09:32 naming orion-android-v0.6.36 while that
        # release was still a draft, and the ORBIT ship refused with "android: says 0.6.36 while the newest
        # published release is 0.6.32"; the release went public at 10:40, and the next ship refused the other
        # way, "says 0.6.36 while the newest published release is 0.6.37", because nothing had restamped the
        # row after the cut published. A row that names a release before the release is public is a row no
        # ship can grade, whichever side of the publication it is read on. So the row is written here, after
        # the promotion, and the stamp runs in the same step: the committed row and the published release
        # name the same version in the same commit, or this step fails.
        #
        # ORION's version.json carries a surfaces block with web, simulator and android. Web and simulator
        # it derives from its own bytes; android it cannot, because no Android version lives in orion-web at
        # all. So the cut writes it, here, after the release is published - never by hand, and never with a
        # number somebody guessed. The reader refuses a file with no build id in it, and treats a file older
        # than the APK release it names as a red rather than a pass: a missing file says "not known", a
        # stale one says a confident wrong thing, which is worse.
        if: steps.build.outputs.signed == 'release' && env.PUBLISH == 'true' && inputs.plant_icon_difference != '1'
        shell: bash
        env:
          RELEASE_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: |
          set -euo pipefail
          BUILD=$(python3 -c "import json;print((json.load(open('orion-android-src/app/src/main/assets/www/version.json')) or {}).get('build',''))" 2>/dev/null || true)
          test -n "$BUILD" || { echo "FAIL: the packaged tree carries no build id, so android-build.json would name no build and was not written"; exit 1; }
          TAG="orion-android-v$VERSION"
          test -n "${RELEASE_TOKEN:-}" || { echo "COULD NOT WRITE: this run holds no RELEASE_TOKEN, so orion-web/android-build.json was not written and ORION's surfaces.android stays 'not known'"; exit 3; }
          printf '{\n  "product": "orion",\n  "version": "%s",\n  "build": "%s",\n  "built_at": "%s",\n  "release_tag": "%s",\n  "written_by": "orion-android.yml run %s"\n}\n' \
            "$VERSION" "$BUILD" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$TAG" "$GITHUB_RUN_ID" > /tmp/android-build.json
          python3 -c "import json;d=json.load(open('/tmp/android-build.json'));assert d['build'] and d['version'] and d['release_tag'], d" || { echo "FAIL: the file this step built does not carry a version, a build id and a release tag"; exit 1; }
          WORK=$(mktemp -d)
          bash "$GITHUB_WORKSPACE/tools/release/git-auth.sh" "${RELEASE_TOKEN}" clone --quiet --depth 1 "https://github.com/aethongroup/orion-web" "$WORK/orion-web" 2>/tmp/clone.err \
            || { echo "COULD NOT WRITE: this run's token cannot clone aethongroup/orion-web, so android-build.json was not written: $(tail -1 /tmp/clone.err)"; exit 3; }
          cp /tmp/android-build.json "$WORK/orion-web/android-build.json"
          cd "$WORK/orion-web"
          # THE CUT MOVES THE TREE, SO IT MOVES THE FILE LIST WITH IT. On 2026-12-25 this step wrote
          # android-build.json and nothing else, and the ORBIT deploy that followed refused the ship in its own
          # words: "the writers that run before the grade moved tracked files this commit does not carry:
          # manifest-files.json". manifest-files.json hashes every deployed path, and android-build.json is one
          # of them, so a commit that changes it without regenerating the list leaves the web tree ungradeable
          # and blocks every deploy behind it. The writer runs here, in the same clone, so the two land in one
          # commit and no run can produce that refusal again.
          test -f tools/files-list.mjs || { echo "FAIL: orion-web has no tools/files-list.mjs, so the file list this commit moves cannot be regenerated and android-build.json was not written"; exit 1; }
          test -f tools/stamp-build-orbit.mjs || { echo "FAIL: orion-web has no tools/stamp-build-orbit.mjs, so the android row cannot be stamped and android-build.json was not written"; exit 1; }
          # THE STAMP IS THE POINT, and it regenerates the file list itself: it derives the row from
          # android-build.json, rewrites the pages and the build record, and rehashes every deployed path.
          # ORBIT_STAMP_SAME is deliberately NOT set - the page really did change, so the build id must move
          # with it rather than being held to keep a number still.
          node tools/stamp-build-orbit.mjs 2>&1 | tail -3
          ROW=$(python3 -c "import json;d=json.load(open('version.json'));a=[s for s in d['surfaces'] if s['surface']=='android'][0];print(a.get('version',''),a.get('release',''),a.get('status',''))")
          echo "committed row: $ROW"
          case "$ROW" in
            "$VERSION orion-android-v$VERSION read") ;;
            *) echo "FAIL: the stamped row reads '$ROW' and not '$VERSION orion-android-v$VERSION read', so the commit this step would make names a different build than the release it just published"; exit 1 ;;
          esac
          git add android-build.json version.json build.json manifest-files.json files.txt tools/build-stamps.json \
                  index.html boot.html motion.html opening.html probe.html sw.js
          if git diff --cached --quiet; then
            echo "android-build.json already names $VERSION / $BUILD and the file list already hashes the tree; nothing to write"
            exit 0
          fi
          git -c user.name="orion-android-cut" -c user.email="ci@aethongroup.com" \
            commit -q -m "orion android: the cut records which Android build exists ($VERSION, $BUILD)" \
                     -m "manifest-files.json is regenerated in the same commit: the cut moves a deployed path, and a ship whose writer output the tree does not hold is ungradeable."
          bash "$GITHUB_WORKSPACE/tools/release/git-auth.sh" "${RELEASE_TOKEN}" push -q "https://github.com/aethongroup/orion-web.git" HEAD:main 2>/tmp/push.err \
            || { echo "COULD NOT WRITE: aethongroup/orion-web refused this run's push, so android-build.json was not written and ORION's surfaces.android stays 'not known': $(tail -1 /tmp/push.err)"; exit 3; }
          echo "wrote orion-web/android-build.json, stamped version.json, and regenerated manifest-files.json: android row $VERSION, tag $TAG"

      - name: A build asked to publish must have published, and a tag must have a release
        # The defect this closes is run 48911928535: dispatched publish=true, prove_update_from=0.5.1, the
        # build ran, and the APK came out debug-signed because no keystore reached the step - so the
        # publish step's own condition (signed == 'release' && PUBLISH == 'true') was false and it
        # skipped. A skipped step is neither green nor red, so the run went red on the updater job
        # instead and nothing anywhere said "0.5.2 was never published". This judges the outcome, from
        # the API, after everything above it passed - the only way a skipped step can be seen at all.
        if: success()
        shell: bash
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          set -e
          TAG="orion-android-v$VERSION"
          SIGNED='${{ steps.build.outputs.signed }}'
          REL=no; TAG_EXISTS=no
          gh release view "$TAG" --repo "$GITHUB_REPOSITORY" > /dev/null 2>&1 && REL=yes
          gh api "repos/$GITHUB_REPOSITORY/git/ref/tags/$TAG" > /dev/null 2>&1 && TAG_EXISTS=yes
          echo "this build: version=$VERSION publish=${PUBLISH:-false} signed=$SIGNED tag=$TAG tag_exists=$TAG_EXISTS release_exists=$REL"
          if [ "$TAG_EXISTS" = yes ] && [ "$REL" = no ]; then
            echo "FAIL: tag $TAG exists and no release carries it, so the tag promises a download that does not exist"
            exit 1
          fi
          if [ "${PUBLISH:-false}" = "true" ] && [ "$REL" = no ]; then
            if [ "$SIGNED" != "release" ]; then
              echo "FAIL: this build was dispatched with publish=true and its APK is signed '$SIGNED', so the publish step was excluded by its own condition and no release was made."
              echo "      A $SIGNED-signed APK cannot install over a release-signed ORION, so this is the one skip that must never be quiet."
              echo "      ORION's keystore belongs in the signing environment as ORION_KEYSTORE_BASE64, ORION_KEYSTORE_PASSWORD, ORION_KEY_ALIAS and ORION_KEY_PASSWORD."
            else
              echo "FAIL: publish=true, the APK was release-signed, and no release exists for $TAG - the publish step skipped or died without failing the job"
            fi
            exit 1
          fi
          if [ "${PUBLISH:-false}" = "true" ]; then
            echo "PASS: publish was asked for, and $TAG is a release with its bytes verified"
          else
            echo "PASS: this build was not asked to publish, and it made no tag and no release"
          fi

      - name: The layout proof must have produced frames, or it is not a proof
        # Run 48930021133 uploaded nothing and this job's upload step reported success: "No files were
        # found with the provided path: ev/fit-*.png ... No artifacts will be uploaded" is a warning, not
        # a failure, so a run that measured no layout looked partly green. A gate that produces no frames
        # has not shown anyone the layout, whatever its rows say - so the absence is the failure here.
        if: always()
        shell: bash
        run: |
          set -e
          # The frames the fit judgement is made from are the bare-*.png captures - one per viewport per theme,
          # taken by the gate with bridges.py shot and read beside the fit JSON by contrast.py. The glob here was
          # ev/fit-*.png, and the gate has never written a file by that name: the fit reading is fit-<size>-<theme>.json
          # and the picture is bare-<size>-<theme>.png, so this step counted zero on every run that reached it,
          # including the runs where five fit readings and their frames were on disk (48948169549: "comparing:
          # ev/fit-native.json ev/fit-360x800.json ev/fit-390x844.json ev/fit-844x390.json ev/fit-800x360.json").
          # A red nobody can clear is a red nobody reads.
          # Two different absences, and only one of them is a red. A gate that ran and produced no frames has
          # not shown anyone the layout, and that is the failure this step exists for. A gate that never ran -
          # the build died on a 429, the emulator never booted - wrote nothing at all to ev/, and counting zero
          # there is counting the absence of a run: on 48950821172 this step went red with "0 frames" one step
          # after the build step had already said COULD-NOT-RUN, so the run carried two reds for one cause and
          # the second one looked like a product fault.
          # The question is whether the gate ran, not whether ev/ happens to be empty. The tree tracked
          # ev/install.txt, so every checkout began with ev/ holding a "Success" line from an install no run
          # performed: on run 49285635990 the build died on a Maven 429, the directory test above saw that
          # non-empty ev/ and this step went red with "no fit frames" one step after the build had already
          # said COULD-NOT-RUN - two reds for one cause, the second looking like a product fault. That file
          # is out of the tree and ignored now; the marker stays the instrument, because a directory that
          # other things may write to cannot answer whether this script started. run.sh writes
          # ev/gate-started.txt before it measures anything.
          if [ ! -s ev/gate-started.txt ]; then
            echo "NOT MEASURED: the gate never started (ev/gate-started.txt is absent or empty), so there are no rows and no frames to judge - the step above says why. A frame count here would be counting the absence of a run, not a layout nobody looked at."
            exit 0
          fi
          N=$(ls ev/bare-*.png ev/fit-*.png 2>/dev/null | wc -l || true)
          echo "fit frames on disk: $N"
          if [ "$N" -eq 0 ]; then
            echo "FAIL: the layout proof produced no fit frames, so the rows it reported cannot be looked at."
            echo "      A step that uploads an empty subject and reports success is a green on nothing."
            exit 1
          fi
          # A FRAME ON DISK IS NOT A FRAME THAT SHOWS ANYTHING. A blank screen writes bare-*.png too, so
          # counting files passed a step whose whole purpose is to prove something was drawn. Each frame
          # is read now, with the rule tools/release/frame-content.py already carries for FERRY's window:
          # a real page holds thousands of distinct colours, a flat or blank surface holds a handful.
          # --min-accent 0 is deliberate - ORION's accent is not declared in this file, so this row
          # decides on the colour count alone rather than asserting a colour it was never given.
          # THE SCALE, so 200 is not a number someone later moves blind: real ORION frames measured
          # 4892 and 4379 distinct colours at 1600x813 and 390x844, and a flat 400x400 surface
          # measured 1. The floor sits two orders of magnitude below a real frame and one above a
          # blank one, which is where a floor belongs.
          FLAT=0
          for f in ev/bare-*.png ev/fit-*.png; do
            [ -f "$f" ] || continue
            rc=0
            python3 tools/release/frame-content.py --frame "$f" --min-accent 0 --min-colours 200 || rc=$?
            if [ "$rc" = "1" ]; then
              FLAT=$((FLAT+1))
            elif [ "$rc" != "0" ]; then
              echo "COULD-NOT-RUN: $f could not be read, so whether it shows a layout was not measured."
              exit 3
            fi
          done
          if [ "$FLAT" -gt 0 ]; then
            echo "FAIL: $FLAT of $N frame(s) are a flat or blank surface, so they are not a proof of the layout."
            echo "      A frame on disk is not a frame that shows anything: a blank screen writes one too."
            exit 1
          fi
          echo "PASS: $N fit frame(s) on disk for the artifact, and every one of them was read: each holds more than 200 distinct colours, so each is a picture of something"

      - name: Upload the fit frames, so a layout verdict can be looked at and not only read
        # The gate's own artifact excludes every image, so a row that says the grid's last tile cannot
        # be brought into view arrives as text with no picture. On 2026-12-10 the same failure was read
        # one way from the numbers and had to be settled from a frame. These are the frames the fit
        # judgement is made from, at each viewport it measures: the bare page, the flat render and the
        # one with labels, for every viewport in the run.
        if: always()
        uses: actions/upload-artifact@v4
        with:
          name: orion-android-fit-frames
          path: |
            ev/fit-*.png
            ev/lit-*.png
            ev/bare-*.png
            ev/flat-*.png
            # The recorded baseline, when a run was asked to record one. The gate writes it and says so
            # ("this run recorded baselines: ev/contrast-baseline.json in the artifact is the file to
            # commit"), and until now the artifact did not carry it: run 49237566184 recorded 5 labels at
            # 844x390 dark and light and at 800x360, and all three artifacts held 60 PNGs and no JSON, so
            # the file to commit was named by a step that could not deliver it.
            ev/contrast-baseline.json
          if-no-files-found: warn
          retention-days: 7

      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: orion-android-${{ env.VERSION }}-${{ steps.build.outputs.signed }}
          path: |
            ORION-Android-*.apk
            ev/
            !ev/**/*.png
            !ev/**/*.jpg
            !ev/**/*.jpeg
            !ev/**/*.mp4
            feed-before-pin.json
            /tmp/badging.txt
            /tmp/certs.txt
          compression-level: 0
          if-no-files-found: warn

          retention-days: 7

      - name: Every secret this job needed was read through the guard
        if: always() && steps.build.outputs.signed == 'release' && env.PUBLISH == 'true'
        # The marker the guard leaves is in this job's temp directory and does not cross a job
        # boundary, so this step sits in the job that called it. In any other job it exits 3 on
        # every run - a real check measuring a job that cannot satisfy it.
        run: bash tools/ci/require-secret.sh --assert-guarded RELEASE_TOKEN

      - name: Stop this job's build status lease
        if: ${{ always() }}
        shell: bash
        run: node "$GITHUB_WORKSPACE/tools/release/write-build-lease.mjs" finish cut

  updater:
    # Proves the in-app updater on a real Android runtime: install the older published build, let the
    # app find this run's newer release by itself, and read the installed version back afterwards.
    #
    # IT DEPENDS ON THE RELEASE, AND READS THAT JOB'S RESULT RATHER THAN A CLOCK. The twenty-minute wait
    # this replaces was a timer standing in for a dependency: on 2026-12-19 run 50473117984 it spent the
    # full twenty minutes on a release the android job had not made yet and reported "never appeared" -
    # a red about the updater for a build that was still running. A wait that exists to cover a race is a
    # race that has not been fixed.
    #
    # The 2026-12-09 lesson (a viewport check in an unrelated step deciding whether the updater ran) is
    # the reason this is not a bare `needs:`. The distinction it taught is still respected: the android
    # job's own red is named where it happens, with its own step, and this job no longer invents a second
    # verdict for it. What it must never do is report a red of its own for a build that has not finished.
    needs: [android]
    if: needs.android.result == 'success'
    runs-on: ubuntu-latest
    timeout-minutes: 45
    env:
      {}
    steps:
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.sha }}
      - uses: actions/checkout@v4
        with:
          # THE HARNESS, FROM THIS RUN'S OWN COMMIT. The composite actions that run this product's gates take
          # their scripts from whatever workspace called them, so the harness has to be in it: the action
          # copies harness/tools over tools/ and refuses to run a checker it cannot vouch for.
          ref: ${{ github.sha }}
          path: harness
      - name: The tree is the commit this run was created for
        shell: bash
        run: |
          HEAD_SHA=$(git rev-parse HEAD)
          if [ "$HEAD_SHA" != "$GITHUB_SHA" ]; then
            echo "::error::FAIL: the tree on disk is $HEAD_SHA and this run was created for $GITHUB_SHA"
            exit 1
          fi
          echo "building $GITHUB_SHA, which is what the run record says"

      - name: The version this proof looks for is the tree's, not a dispatch default
        shell: bash
        run: |
          # This job looks for orion-android-v$VERSION in the version list. It used to take that
          # version from the dispatch input (default 0.4.0); it now reads the same gradle file the
          # android job builds from, so a bare dispatch cannot make the two disagree.
          set -e
          G=orion-android-src/app/build.gradle
          VN=$(sed -n -E 's/.*versionName "([^"]+)".*/\1/p' "$G" | head -1)
          if [ -z "$VN" ]; then echo "FAIL: $G does not declare a versionName."; exit 1; fi
          echo "tree says: versionName=$VN (read from $G)"
          echo "VERSION=$VN" >> "$GITHUB_ENV"

      - name: The version list must already offer this build
        shell: bash
        env:
          GH_TOKEN: ${{ github.token }}
          GITHUB_TOKEN: ${{ github.token }}
        run: |
          set -e
          # The app reads the versions list, and the host caches it for 600s. If this run's
          # release is not in that list yet, the installed build honestly reports "up to date"
          # about a stale list, and the proof below fails for the wrong reason - or worse,
          # passes for one. So the list must name this version before the emulator boots.
          # A published release is what makes the feed name this version, so first check that the
          # release exists at all: if the android job did not publish, waiting is pointless and the
          # reason is that, not a stale list.
          # Three states, not two, and the third one is only safe because of the pairing written here.
          # A run that passed publish=false published nothing, so there is no newer build for the
          # installed one to find and this assertion had no subject. Nothing was attempted, so the
          # honest word is NOT MEASURED, not a pass and not a failure. What keeps that from quietly
          # becoming the permanent state: the release-gate job requires this proof to be MEASURED and
          # passing on every run that publishes, and fails the run when it is not. The run that ships
          # is the one that has to prove it, so this line can never be green in the run that matters.
          if [ "${{ inputs.publish || 'false' }}" != "true" ]; then
            echo "NOT MEASURED: this run passed publish=false, so orion-android-v$VERSION was never published"
            echo "      and the installed build has no newer release to find. Nothing was attempted here."
            echo "      Paired rule: a run that publishes must have this MEASURED and passing, enforced by"
            echo "      the release-gate job, so this state cannot become permanent."
            exit 0
          fi
          # The four helpers that used to live here - jobs_json, publish_state, first_red and
          # stop_if_no_publish - existed to answer one question inside the twenty-minute wait: has the
          # android job's publish step already ended without publishing? With the dependency in place
          # that question is answered by the dependency itself, and this job does not start unless the
          # android job was green. They are removed rather than left unused, because a function that
          # describes a wait this file no longer performs reads like the wait is still there.
          # THIS WAITS, AND IT HAS TO. The android job builds and leaves the release as a DRAFT; the
          # release-gate job is what publishes it, and that job is not a dependency of this one - so on a
          # release whose gate is slower than this proof, the proof read a draft and failed the run for a
          # release that went public two minutes later. Measured 2026-12-21 on orion-android-v0.6.8: this
          # step read draft=true at 21:25:23, the gate published at 21:27:10, and the run went red over a
          # correct publish. A gate whose reds are not real teaches everyone to ignore reds.
          # So: bounded rounds, a sentence for each state it sees, and a named failure when the rounds run
          # out - a genuinely missing or unpublishable release still fails loudly instead of hanging.
          # THE POLL SURFACE, MEASURED AND CHANGED. This asked /releases/tags/<tag>, which does not answer for a
          # DRAFT: on 2026-12-24 the draft existed with its APK attached at 23:26:46Z and this step read
          # "draft=missing, apk=none, sha256 asset=none" for all forty rounds, while the same release was visible
          # as draft:true in the releases LIST. A waiter polling a surface that cannot show the object it waits
          # for cannot be made right by waiting longer. The list shows drafts, so the list is what it reads.
          #
          # AND THE BOUND COMES FROM THE MEASUREMENT, not from a round number picked when it was written. The
          # APK was attached 23:26:46Z and the release-gate published it 23:58:43Z - 31m57s - while this step
          # was allowed 600s and gave up at 23:57:40Z, sixty-three seconds before the publish it was waiting
          # for. v0.6.8 was the same shape at a smaller scale: draft read at 21:25:23, gate published 21:27:10.
          # 32 minutes observed, so the bound is 45 minutes and the failure names the measured worst case.
          ROUNDS=180
          got=0
          MISSING=0
          for attempt in $(seq 1 $ROUNDS); do
            # THREE PAGES, because one is not enough: measured 2026-12-25 at 00:28Z, orion-android-v0.6.22 was
            # on page TWO of the release list twenty-nine minutes after it published - the fleet creates more
            # than a hundred releases in half an hour. A poll that reads page one only would report a release
            # that exists as missing, which is the same class of wrong answer as the by-tag endpoint.
            JSON=$( { for pg in 1 2 3; do
                         curl -sS -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/vnd.github+json" \
                           "https://api.github.com/repos/${{ github.repository }}/releases?per_page=100&page=$pg" || true
                         printf '\n'
                       done; } \
                     | jq -c -s --arg t "orion-android-v$VERSION" '[.[][] | select(.tag_name==$t)] | first // empty' 2>/dev/null || true)
            DRAFT=$(printf '%s' "$JSON" | jq -r 'if .tag_name then (.draft|tostring) else empty end' 2>/dev/null || true)
            ANAME=$(printf '%s' "$JSON" | jq -r '.assets[]? | select(.name | test("^ORION-Android-.*\\.apk$")) | select(.size > 0) | .name' 2>/dev/null | head -1 || true)
            AURL=$(printf '%s' "$JSON" | jq -r '.assets[]? | select(.name | test("^ORION-Android-.*\\.apk$")) | select(.size > 0) | .url' 2>/dev/null | head -1 || true)
            SURL=$(printf '%s' "$JSON" | jq -r '.assets[]? | select(.name | endswith(".apk.sha256")) | select(.size > 0) | .url' 2>/dev/null | head -1 || true)
            if [ "$DRAFT" = "false" ] && [ -n "$ANAME" ] && [ -n "$AURL" ] && [ -n "$SURL" ]; then
              curl -sSL --max-time 180 -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/octet-stream" -o /tmp/pub.apk "$AURL" || true
              curl -sSL --max-time 60 -H "Authorization: Bearer $GITHUB_TOKEN" -H "Accept: application/octet-stream" -o /tmp/pub.sha256 "$SURL" || true
              GOT=$(sha256sum /tmp/pub.apk 2>/dev/null | cut -d' ' -f1 || true)
              WANT=$(cut -d' ' -f1 /tmp/pub.sha256 2>/dev/null || true)
              if [ -z "$GOT" ] || [ -z "$WANT" ]; then
                echo "attempt $attempt: release and asset are there, but the download or its .sha256 did not arrive (got='${GOT:-none}' want='${WANT:-none}')"
              elif [ "$GOT" != "$WANT" ]; then
                echo "FAIL: the published $ANAME hashes to $GOT and the .sha256 the build wrote beside it says $WANT."
                echo "      Those two must be the same bytes, and the release is public, so this is a red now rather than later."
                exit 1
              else
                echo "PASS: orion-android-v$VERSION is published with $ANAME, and its sha256 ($GOT) is the one written beside it"
                got=1
                break
              fi
            else
              if [ "$DRAFT" = "true" ]; then
                echo "attempt $attempt of $ROUNDS: orion-android-v$VERSION is a DRAFT (apk=${ANAME:-none}); the release-gate job publishes it, so this waits rather than calling the publish a failure"
              else
                echo "attempt $attempt of $ROUNDS: the release reads draft=${DRAFT:-missing}, apk=${ANAME:-none}, sha256 asset=$([ -n "$SURL" ] && echo present || echo none) - the release-gate job has not created or published it yet"
                # A WAIT NEEDS A SUBJECT. If the tag is on none of the three pages, no round of this loop can
                # succeed: the release object does not exist, so there is nothing for the gate to publish and
                # nothing for the installed build to find. Measured 2026-12-25 on run 51761984808 - the android
                # job's own publish check had already read {"message":"Not Found"} for this tag, and this job
                # then slept its full 45 minutes on an object that was never created. Four rounds is the grace
                # a release needs to appear after the job that creates it has finished; past that the wait is
                # blind, and a red that names the tag costs a minute instead of forty-five.
                MISSING=$((MISSING + 1))
                if [ "$MISSING" -ge 4 ]; then
                  echo "FAIL: orion-android-v$VERSION is on none of the first three pages of"
                  echo "      https://api.github.com/repos/${{ github.repository }}/releases?per_page=100 after $MISSING rounds,"
                  echo "      so no release object exists for the tag and no round of this wait can succeed."
                  echo "      Release page: https://github.com/${{ github.repository }}/releases/tag/orion-android-v$VERSION"
                  echo "      Feed the app reads: https://datum-dl.pages.dev/versions.json"
                  echo "      The android job's own publish check reported the same Not Found for this tag, so the"
                  echo "      publish step is what to read - not this wait."
                  exit 1
                fi
              fi
            fi
            sleep 15
          done
          if [ "$got" -ne 1 ]; then
            echo "FAIL: $ROUNDS rounds over $((ROUNDS * 15))s and orion-android-v$VERSION is still not a published"
            echo "      release with an APK and its sha256 (draft=${DRAFT:-missing}, apk=${ANAME:-none}," 
            echo "      sha256 asset=$([ -n "$SURL" ] && echo present || echo none)). The android job built the"
            echo "      bytes; the release-gate job is what publishes them, so read that job's run for this tag."
            exit 1
          fi
          # THE RELEASE IS THE AUTHORITY; THE FEED IS CONFIRMED, NOT REQUIRED.
          # This used to wait up to twenty minutes for the generated document to name $VERSION and fail
          # otherwise. That document carries a 90-minute window (measured 2026-12-18: generated
          # 14:17:44Z, staleAfter 15:47:44Z), so a build published between two rebuilds could not pass
          # however correct it was - the proof failed, the job reverted the release to a draft, and the
          # version was never published. That is how orion-android v0.5.3, v0.5.4 and v0.5.7 became
          # drafts with assets and no way for anyone to install them.
          # A gate may read a release. It may not require a generated document with a staleness window to
          # have caught up: a proof that cannot pass reverts correct releases, which is worse than none.
          # So the feed is read once and reported, and the release check above is the verdict.
          FEED_ROUNDS=120
          i=0
          while [ "$i" -lt "$FEED_ROUNDS" ]; do
            i=$((i + 1))
            curl -fsS "https://datum-dl.pages.dev/versions.json" -o /tmp/versions.json
            SEEN=$(python3 -c "import json;d=json.load(open('/tmp/versions.json'));o=(d.get('products') or {}).get('orion') or {};print(((o.get('platforms') or {}).get('android') or {}).get('version','') or o.get('version',''))" 2>/dev/null || echo "")
            echo "attempt $i: the version list says orion android ${SEEN:-nothing} (want $VERSION)"
            if [ "$SEEN" = "$VERSION" ]; then
              echo "PASS: the version list already offers $VERSION"
              exit 0
            fi
            sleep 10
          done
          if [ "$i" -ne "$FEED_ROUNDS" ]; then
            echo "FAIL: the feed wait ran $i of $FEED_ROUNDS round(s), so it did not wait as long as it says."
            exit 1
          fi
          # Not a failure: the release is published with its APK and its hash, which is what makes the
          # bytes downloadable and what the installed build fetches. The feed names it when it next
          # regenerates, and that is a document's timing, not this build's correctness.
          echo "NOTE: the version list still says orion android ${SEEN:-nothing} after $FEED_ROUNDS round(s)."
          echo "      The release is published with its APK and sha256, so the bytes are downloadable; the"
          echo "      generated document catches up on its own rebuild. Not a red."
          exit 0

      - name: Which release to prove
        id: from
        shell: bash
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          set -euo pipefail
          FROM='${{ inputs.prove_update_from }}'
          if [ -z "$FROM" ]; then
            # ASKED OF THE TAGS, NOT OF A PAGE OF RELEASES. This used to read `gh release list --limit 40` and
            # filter it to orion-android-v*. That is the forty newest releases of every family, and on
            # 2026-12-22 - 1766 published releases, ORION not cut for hours because its tag was blocked by the
            # account's ceiling - none of them was ORION's, so the filter returned nothing and this step
            # printed "PASS: first ORION Android release". A green about a family with published releases.
            # tools/release/newest-published-tag.sh reads every tag and confirms the release per tag, and it
            # keeps four answers apart: 0 a published tag (printed), 4 the family has no tags at all, 5 tagged
            # but never published, 3 the read failed. Its self-test plants the false pass.
            echo "no prove_update_from given, so this asks the tag list for the newest published orion-android-v* release"
            rc=0
            for _ in $(seq 1 40); do
              FROM=$(bash tools/release/newest-published-tag.sh --prefix orion-android-v --repo "${{ github.repository }}") && { rc=0; break; }
              rc=$?
              if [ "$rc" -eq 3 ]; then
                echo "::error::COULD-NOT-RUN - the tag list or the release for orion-android-v* could not be read, so there is no older build to install and nothing to update from"
                exit 3
              fi
              if [ "$rc" -ne 4 ] && [ "$rc" -ne 5 ]; then
                echo "::error::COULD-NOT-RUN - newest-published-tag.sh exited $rc, which it does not document, so what shipped is unknown"
                exit 3
              fi
              FROM=''
              sleep 15
            done
          fi
          if [ -z "$FROM" ]; then
            # A FIRST CUT IS A KNOWN FACT, NOT AN UNMEASURED ROW - but it is only a first cut when the family
            # has NO TAGS AT ALL. Tags with no published release are a different sentence, and neither is
            # allowed to be read off a page of other families' releases.
            bash tools/release/newest-published-tag.sh --prefix orion-android-v --repo "${{ github.repository }}" >/dev/null 2>"$RUNNER_TEMP/npt.err" || rc=$?
            rc=${rc:-0}
            case "$rc" in
              4)
                echo "PASS: first ORION Android release - orion-android-v* has never been tagged, so there is no older build to install and nothing to update from. The in-app update is proven by the next cut, from orion-android-v$VERSION."
                echo "from=" >> "$GITHUB_OUTPUT"
                exit 0 ;;
              5)
                echo "::error::COULD-NOT-RUN - $(head -1 "$RUNNER_TEMP/npt.err")"
                exit 3 ;;
              *)
                echo "::error::COULD-NOT-RUN - no published orion-android-v* release could be resolved and the reason was not one this step knows (exit $rc): $(head -1 "$RUNNER_TEMP/npt.err")"
                exit 3 ;;
            esac
          fi
          echo "proving the updater from $FROM"
          echo "from=$FROM" >> "$GITHUB_OUTPUT"

      - name: Take the older published build
        if: steps.from.outputs.from != ''
        shell: bash
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          set -e
          mkdir -p /tmp/old
          gh release download "${{ steps.from.outputs.from }}" --repo ${{ github.repository }} --pattern '*.apk' --dir /tmp/old
          ls -l /tmp/old

      - name: Install it and let the app update itself
        if: steps.from.outputs.from != ''
        timeout-minutes: 30
        uses: ./.github/actions/android-emu
        with:
          script: bash orion-android-src/gate/updater-proof.sh "${{ steps.from.outputs.from }}" "$VERSION"

          logcat-declared: none
      - uses: actions/upload-artifact@v4
        if: always()
        with:
          name: orion-updater-proof
          path: |
            ev/
            !ev/**/*.png
            !ev/**/*.jpg
            !ev/**/*.jpeg
            !ev/**/*.mp4
          compression-level: 0
          if-no-files-found: warn

          retention-days: 14

  release-gate:
    # The pairing that keeps the updater job's NOT MEASURED from becoming permanent. On a run that passed
    # publish=false the updater says NOT MEASURED, because nothing was published for the installed build to
    # find and the assertion had no subject. That is only safe because of this job: a run that publishes
    # must have the updater proof MEASURED and passing, and this job fails the run when it is not.
    #
    # The gap this comment used to describe is closed, and it was fixable all along. The android job now creates
    # the release as a PRERELEASE - downloadable, offered by nothing - and this job's promotion step runs only
    # when the android job and the updater job both ended success. A red proof leaves a prerelease, not a public
    # build: run 52772455908 published 0.6.94 from a red run because the flip carried always().
    needs: [android, updater]
    if: always()
    runs-on: ubuntu-latest
    # This job's last step dispatches downloads-page.yml, so it needs actions: write and nothing else
    # here does. It was actions: read at the file level, which is right for the jobs that only read this
    # run's own job list - and it is why the dispatch answered "HTTP 403: Resource not accessible by
    # integration" on runs 48911928535 and 48928791740. The grant is scoped to this job because the
    # permission belongs to the one function that needs it, not to the workflow.
    permissions:
      contents: write
      actions: write
    steps:
      # The last step in this job runs tools/release/feed-diff.mjs, and a job's workspace starts empty: with
      # no checkout the file is not there and the shell says "No such file or directory". The step is gated on
      # a publishing run with a passing updater proof, which is why it had never run before the check found it.
      - uses: actions/checkout@v4
        with:
          ref: ${{ github.sha }}
      - uses: actions/checkout@v4
        with:
          # THE HARNESS, FROM THIS RUN'S OWN COMMIT. The composite actions that run this product's gates take
          # their scripts from whatever workspace called them, so the harness has to be in it: the action
          # copies harness/tools over tools/ and refuses to run a checker it cannot vouch for.
          ref: ${{ github.sha }}
          path: harness
      - name: The token this job needs, read before it is used
        # This job reads the secret and refuses when it is empty; the guard is the same refusal in one
        # place, and it leaves the marker the assertion at the end of this job asks for. Both are in this
        # job because a marker does not cross a job boundary.
        if: inputs.publish == 'true'
        shell: bash
        working-directory: harness
        env:
          RELEASE_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: bash tools/ci/require-secret.sh RELEASE_TOKEN --why "the release this job writes and reads, which the job token cannot"
      - name: The tree is the commit this run was created for
        shell: bash
        run: |
          HEAD_SHA=$(git rev-parse HEAD)
          if [ "$HEAD_SHA" != "$GITHUB_SHA" ]; then
            echo "::error::FAIL: the tree on disk is $HEAD_SHA and this run was created for $GITHUB_SHA"
            exit 1
          fi
          echo "building $GITHUB_SHA, which is what the run record says"

      - name: The tag this gate names is the tree's version
        shell: bash
        run: |
          # The release gate promotes and checks orion-android-v$VERSION. Reading that version from a
          # dispatch input (default 0.4.0) let a bare dispatch name a tag the build never produced;
          # it comes from the same gradle file the android job builds from.
          set -e
          G=orion-android-src/app/build.gradle
          VN=$(sed -n -E 's/.*versionName "([^"]+)".*/\1/p' "$G" | head -1)
          if [ -z "$VN" ]; then echo "FAIL: $G does not declare a versionName."; exit 1; fi
          echo "tree says: versionName=$VN (read from $G)"
          echo "VERSION=$VN" >> "$GITHUB_ENV"

      - name: A publishing run must have measured the updater proof
        shell: bash
        env:
          PUBLISH: ${{ inputs.publish || 'false' }}
          UPDATER: ${{ needs.updater.result }}
          ANDROID: ${{ needs.android.result }}
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          set -e
          echo "android: $ANDROID, updater: $UPDATER, publish: $PUBLISH"
          if [ "$PUBLISH" != "true" ]; then
            echo "NOT MEASURED: this run published nothing (publish=$PUBLISH), so there is no release whose"
            echo "      updater behaviour this gate could require. The updater job says the same for the same reason."
            exit 0
          fi
          # "publish=true" is a request, not an event. On 10 Dec this row printed "this run published
          # orion-android-v0.5.2" when the android job had died at the emulator row before its publish
          # step ran, and no such tag or release existed anywhere. A row asserting an event that did not
          # happen is worse than a wrong verdict: it writes a false statement into the record. So read the
          # publish step's own outcome first, and hold the run to the updater proof only when it published.
          STATE=$(curl -sS -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/vnd.github+json" \
            "https://api.github.com/repos/${{ github.repository }}/actions/runs/${{ github.run_id }}/jobs?per_page=100" \
            | jq -r '[.jobs[]? | select(.name=="android") | .steps[]? | select(.name=="Publish the APK to its release")][0] | (.conclusion // .status // "unknown")' 2>/dev/null || echo unknown)
          echo "the publish step ended as: $STATE"
          if [ "$STATE" != "success" ]; then
            echo "NOT MEASURED: this run asked to publish (publish=$PUBLISH) but the publish step ended as"
            echo "      '$STATE', so orion-android-v$VERSION was never published and there is no shipped build"
            echo "      whose updater behaviour this gate could require. The reason is the red in the android"
            echo "      job, not the updater proof: nothing was published, so nothing shipped."
            exit 0
          fi
          # What the updater job actually did, read from its own steps. On a first cut it states the fact
          # and the two steps that need a published predecessor are skipped, so "the updater proof passed"
          # would be a claim about a proof that never ran.
          PROOF=$(curl -sS -H "Authorization: Bearer $GH_TOKEN" -H "Accept: application/vnd.github+json" \
            "https://api.github.com/repos/${{ github.repository }}/actions/runs/${{ github.run_id }}/jobs?per_page=100" \
            | jq -r '[.jobs[]? | select(.name=="updater") | .steps[]? | select(.name=="Take the older published build")][0] | (.conclusion // .status // "unknown")' 2>/dev/null || echo unknown)
          echo "the updater job's proof step ended as: $PROOF"
          if [ "$PROOF" = "skipped" ]; then
            echo "PASS: first ORION Android release - the run published orion-android-v$VERSION and there was no published build to update from, so the in-app update is not proven by this run. The next cut proves it from this tag."
            exit 0
          fi
          if [ "$UPDATER" != "success" ]; then
            echo "FAIL: this run published orion-android-v$VERSION and the updater proof was $UPDATER, so the"
            echo "      in-app update is unproven for the build that shipped. A publishing run may not pass on an"
            echo "      unmeasured updater. Cut measurement-only builds with publish=false."
            exit 1
          fi
          echo "PASS: the run published and the updater proof passed on this build"

      - name: Promote the prerelease, now that every proof has passed
        # THE FLIP IS THE DECISION, SO IT RUNS ONLY WHEN THE PROOFS PASSED. This step used to be "Close the pin,
        # and leave the release public whatever the proof said", with `always()` - and always() is the whole defect
        # in one word: on 2026-12-30 run 52772455908 published orion-android-v0.6.94 from a run that was red on
        # "The layout proof must have produced frames" and on "A publishing run must have measured the updater
        # proof". Nothing was ever going to stop it. The proofs run before this job (the layout proof in the
        # android job, the updater proof in its own job), so a red in either leaves this step unrun and the
        # release a prerelease: downloadable, offered by nothing, and named as such by the step below.
        #
        # The pin close is NOT gated here, because a pin left behind advertises a candidate forever whatever the
        # proofs said - it moved to the step below, which keeps always() for that reason alone.
        if: ${{ inputs.publish == 'true' && needs.android.result == 'success' && needs.updater.result == 'success' }}
        shell: bash
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
        run: |
          set -e
          TAG="orion-android-v$VERSION"
          bash tools/release/promote-release.sh "$TAG" --repo ${{ github.repository }} --prerelease=false
          echo "PROMOTED: $TAG is public - the layout proof and the updater proof both passed at $(date -u +%Y-%m-%dT%H:%M:%SZ)"

      - name: Close the pin, and say plainly what a failed proof left behind
        # Runs whatever happened above, because a pin left behind is the whole risk of advertising a candidate.
        # It does not promote anything: the promotion is the step above, and it is gated on the proofs.
        if: always() && inputs.publish == 'true'
        shell: bash
        env:
          GH_TOKEN: ${{ secrets.RELEASE_TOKEN }}
          UPDATER: ${{ needs.updater.result }}
          ANDROID: ${{ needs.android.result }}
        run: |
          set -e
          TAG="orion-android-v$VERSION"
          # WHICH OF THE THREE IT WAS, IN WORDS. "the updater proof ended skipped" reads to someone who was not
          # here as a stuck prerelease rather than a refusal, and skipped is the one word that does not say
          # whether the build is bad or the run was odd. A skipped proof is still a refusal - a proof that did
          # not run has not passed - so the condition is unchanged; only the sentence says what happened.
          say() {
            case "$2" in
              success)   echo "passed" ;;
              failure)   echo "ended failed" ;;
              cancelled) echo "ended cancelled" ;;
              skipped)   echo "never ran because its condition was not met" ;;
              "")        echo "never ran and reported no result" ;;
              *)         echo "ended $2" ;;
            esac
          }
          LAYOUT=$(say "layout" "$ANDROID")
          UPD=$(say "updater" "$UPDATER")
          if [ "$ANDROID" != "success" ] || [ "$UPDATER" != "success" ]; then
            echo "::error::$TAG stays a PRERELEASE and is not offered: the layout proof $LAYOUT and the updater proof $UPD. The bytes are downloadable from the prerelease at https://github.com/${{ github.repository }}/releases/tag/$TAG, no feed row and no downloads page offers them, and the next cut carries the fix."
            echo "NOT OFFERED: $TAG is a prerelease nobody is offered. The layout proof $LAYOUT, the updater proof $UPD."
          else
            echo "PUBLIC: $TAG was promoted by the step above - both proofs passed."
          fi
          # NO DISPATCH FROM THIS STEP. It used to ask downloads-page.yml for a mark and then wait for the clock
          # to generate, which is two ownerships of one thing: feed-due.yml is the only writer, and a mark is
          # what it reads. The promotion above is itself a release event, and that arrival marks the feed and
          # nudges the poller without help - measured 2026-12-31, run 53037716132 (writer, generates) and
          # 53037716623 (release - arrival, marks only) one second apart, both from the same promote. So the
          # dispatch added nothing except a second caller to keep correct, and it was not correct: a dispatch to
          # downloads-page.yml that carries no input is red by design ("It marked nothing and returned. writer=1
          # is the generation path; mark_only=true is how a caller asks for the mark alone"), which is the shape
          # runs 53002530570 and 53029566539 were red in: both failed at that guard step, and that step runs only
          # when mark_only is not 'true'. The pin itself was applied
          # by the writer this run dispatched earlier, with the pin inputs; what is left for this step is to
          # watch the pin leave the feed, not to ask for a second generation.
          CLEAR_ROUNDS=40
          i=0
          while [ "$i" -lt "$CLEAR_ROUNDS" ]; do
            i=$((i + 1))
            # The pin, read as a field. This asked whether the body contained the string "advertised",
            # which the live feed does not carry at all today (its keys are generated, staleAfter,
            # generator, version_parity, products, parts) - so the loop exited on its first round every
            # time and the wait it describes never happened. A failed read is COULD-NOT-RUN, not "the pin
            # has gone": the two used to be the same answer.
            if ! curl -fsS "https://datum-dl.pages.dev/versions.json?cb=$RANDOM" -o /tmp/pin-feed.json; then
              echo "CANNOT MEASURE: the feed could not be read on attempt $i, so whether the pin has left it is unknown"; exit 3
            fi
            PINS=$(node tools/release/feed-pin-count.mjs /tmp/pin-feed.json)
            if [ "${PINS:-unread}" = "0" ]; then
              echo "the feed carries no pin any more (attempt $i)"; exit 0
            fi
            echo "the feed still advertises ${PINS:-an unreadable number of} pin(s) (attempt $i/$CLEAR_ROUNDS)"
            echo "waiting for the pin to leave the feed ($i/$CLEAR_ROUNDS)"; sleep 15
          done
          if [ "$i" -ne "$CLEAR_ROUNDS" ]; then
            echo "FAIL: the pin-clearing wait ran $i of $CLEAR_ROUNDS round(s), so it did not wait the ten minutes it says."
            exit 1
          fi
          echo "FAIL: the feed still advertises a pin ten minutes after this run promoted the release that removes it"
          exit 1

      - name: Nothing but the promoted entry moved in the feed
        if: ${{ inputs.publish == 'true' && needs.android.result == 'success' && needs.updater.result == 'success' }}
        shell: bash
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          set -e
          gh run download "${{ github.run_id }}" --repo ${{ github.repository }} \
            -n "orion-android-$VERSION-release" -p feed-before-pin.json -D /tmp/before
          curl -fsS "https://datum-dl.pages.dev/versions.json?cb=$RANDOM" -o /tmp/after.json
          node tools/release/feed-diff.mjs --before /tmp/before/feed-before-pin.json --after /tmp/after.json \
            --product orion --os android --expect "$VERSION"

      - name: What a person's app reads names this build, or the feed is named as the thing that has not caught up
        # The proof that matters is the route an installed app actually reads. It is asserted after the
        # promotion, not before it, so it measures what was published rather than predicting it. A failure
        # here is a red naming the feed, and the release stays public: see the note at the exit.
        if: ${{ inputs.publish == 'true' && needs.android.result == 'success' && needs.updater.result == 'success' }}
        shell: bash
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          set -e
          TAG="orion-android-v$VERSION"
          gh run download "${{ github.run_id }}" --repo ${{ github.repository }} \
            -n "orion-android-$VERSION-release" -p "ORION-Android-$VERSION-release.apk.sha256" -D /tmp/built
          SHA=$(cut -d' ' -f1 "/tmp/built/ORION-Android-$VERSION-release.apk.sha256")
          ROUTE="${{ vars.DL_WORKER_HOST }}/version/orion/android"
          # THE PLANT. A route that has not caught up cannot be asked to stay behind on demand, so this input
          # makes the check require a sha256 the route can never carry - the same shape as expect_cert_sha256
          # above, and the only way to prove on a real release that a red here leaves the release public.
          PLANT='${{ inputs.plant_route_sha256 }}'
          WANT="$SHA"
          if [ -n "$PLANT" ]; then
            WANT="$PLANT"
            echo "PLANTED: this run requires the route to name sha256 $WANT, which is not this build's ($SHA) - the route check must go red and the release must stay public"
          fi
          ROUNDS=40
          i=0
          BODY=""
          while [ "$i" -lt "$ROUNDS" ]; do
            i=$((i + 1))
            if ! BODY=$(curl -fsS "$ROUTE?cb=$RANDOM"); then
              echo "route round $i/$ROUNDS: $ROUTE could not be read, which is not a route that says no"
              sleep 15
              continue
            fi
            GOT=$(printf '%s' "$BODY" | python3 -c "import json,sys;d=json.load(sys.stdin);print(d.get('version',''),d.get('sha256',''))" 2>/dev/null || echo "")
            echo "route round $i/$ROUNDS: version/sha256 = ${GOT:-unreadable} wanted $VERSION $WANT"
            if [ "$GOT" = "$VERSION $WANT" ]; then
              echo "PASS: $ROUTE offers $VERSION at the sha256 this run built"
              exit 0
            fi
            sleep 15
          done
          # The fixture tools/ci/prove-route-no-revert.py runs this step's own code against a stub route and
          # asserts three things: it exits non-zero, the red names the route and says the release stays
          # published, and no `gh release edit --draft` appears anywhere in this step. One thing it cannot
          # exercise: the `${{ inputs.plant_route_sha256 }}` substitution, which only Actions performs - a
          # whole-workflow dispatch refuses a version the tree does not declare, so that substitution stays
          # unproven until a real publish run carries a plant. It is named here rather than left to look
          # proven, and it carries its date: unproven as of 2026-12-19. When the first real publish run
          # carries a plant, delete this paragraph rather than leaving a stale caveat in the file.
          #
          # NOTHING IS UN-PUBLISHED HERE, AND THAT IS DELIBERATE. This step used to revert the release to a
          # draft when the route had not caught up - so a build whose bytes were correct and downloadable
          # was made undownloadable to satisfy a document downstream of it. The route and the feed are
          # downstream of the release: their staleness is a fact about them, not about the artifact. A draft
          # is a silent loss - v0.5.3, v0.5.4 and v0.5.7 are all drafts with assets and no way for anyone to
          # install them - while a red that names the feed is actionable by whoever owns the feed.
          echo "::error::orion-android-v$VERSION is published and stays published; what has not caught up is the route: $ROUTE still does not name $VERSION at this run's sha256 after ten minutes. The release is untouched. The feed rebuild is downloads-page.yml, which this run's promotion fires and feed-due.yml generates, and the route is what reads its output."
          echo "FAIL: $ROUTE never named $VERSION at this run's sha256, so what a person would be offered is not what this run made"
          echo "      route called: $ROUTE"
          echo "      last body: $(printf '%s' "$BODY" | head -c 2000)"
          exit 1
      - name: The feed a person's app reads names the build this release published
        # THIS RUNS AFTER THE PROMOTION, and that is the whole point. The same assertion used to live in the
        # android job, which runs before release-gate publishes: the release is a draft there by design, so
        # there is no publish time to compare against and the step could never pass on a real cut. It spent
        # ten minutes comparing the feed's generation against a {"message":"Not Found"} body and then named
        # that 404 as the publish time (run 51761984808); once it was made to read the release list it said
        # COULD-NOT-RUN on the draft every time (run 51775895260). A guard that cannot pass is not a guard,
        # it teaches everyone to ignore the job. The feed can only be judged once the release is public.
        if: ${{ inputs.publish == 'true' }}
        shell: bash
        env:
          GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        run: |
          set -uo pipefail
          TAG="orion-android-v$VERSION"
          FEED="https://datum-dl.pages.dev/versions.json"
          ROUNDS=40
          i=0; LAST=""
          while [ "$i" -lt "$ROUNDS" ]; do
            i=$((i + 1))
            if ! BODY=$(curl -fsS "$FEED?cb=$RANDOM" 2>/dev/null); then
              LAST="unreadable"
              echo "feed round $i/$ROUNDS: $FEED could not be read, which is not a feed that says no"
              sleep 15
              continue
            fi
            LAST=$(printf '%s' "$BODY" | python3 -c "import json,sys; d=json.load(sys.stdin); o=(d.get('products') or {}).get('orion') or {}; print((((o.get('platforms') or {}).get('android') or {}).get('version')) or '')" 2>/dev/null || echo "unreadable")
            echo "feed round $i/$ROUNDS: the document says orion android ${LAST:-nothing} (want $VERSION)"
            if [ "$LAST" = "$VERSION" ]; then
              echo "PASS: $FEED names orion android $VERSION, the version $TAG published"
              exit 0
            fi
            sleep 15
          done
          if [ "$LAST" = "unreadable" ]; then
            echo "COULD-NOT-RUN: $FEED could not be read for $ROUNDS round(s), so whether it names $VERSION was not measured"
            exit 3
          fi
          echo "::error::$TAG is published and stays published; what has not caught up is the feed: $FEED still says orion android ${LAST:-nothing} after $((ROUNDS * 15))s. The release is untouched."
          echo "FAIL: $FEED does not name $VERSION, so a person's app would not be offered the build this run published"
          echo "      feed called: $FEED"
          echo "      last value: ${LAST:-nothing}"
          exit 1
      - name: Every secret this job needed was read through the guard
        working-directory: harness
        shell: bash
        if: always() && inputs.publish == 'true'
        run: bash tools/ci/require-secret.sh --assert-guarded RELEASE_TOKEN

