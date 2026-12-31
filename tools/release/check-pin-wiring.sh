#!/usr/bin/env bash
# check-pin-wiring.sh - every product that restores a keystore must also refuse a build signed by
# another key, with the recorded fingerprint, after it has built and before it publishes.
#
# tools/release/check-signer.sh is proved against the shipped APKs (all eight products' files,
# 2026-12-11: recorded pin exits 0, planted pin exits 1). What is left is that each workflow runs a
# check like it, on the right value, in the right place. That is a property of the file, so it is
# checked here with no runner - and it keeps working for the next product that gets a pin.
#
# Fails when:
#   1. a workflow restores a keystore and carries neither check-signer.sh nor a recorded fingerprint,
#      unless it is named in ALLOW below with a reason;
#   2. the check appears more than once;
#   3. its fingerprint is not the one recorded for this product in tools/release/signing-identity.md;
#   4. it sits before the last build step in the job, or after the first publish/upload step that
#      follows that build - either way the check would be looking at nothing, or too late.
set -u
cd "$(dirname "$0")/../.." || { echo "CALLED WRONG (exit 2): this script could not reach the repo root from $(dirname "$0"), so no path it holds means anything" >&2; exit 2; }
DOC=tools/release/signing-identity.md
FAIL=0
# A GATE THAT DOES NOT KNOW AN INSTRUMENT IS NOT REPORTING A DEFECT. Until 2026-12-25 this counter did not exist and
# an instrument the guard could not classify went through bad(), so the run was red and read as "this workflow is
# wrong" when it meant "I do not know this one". Measured on redline-android-release: it signs with
# apk-release-audit.sh against redline-android-gate/signer-sha256.txt, which the guard now reads, but the class of
# defect remains - a gate that says "I do not know this one" is useful, and a gate that says "this workflow is
# wrong" when it means that is what trains people to ignore reds.
CANNOT=0
say() { printf '%s\n' "$*"; }
# THE FINDING SHAPE gate-vs-base READS IS "path:line  objection", path first and the position a real number. This
# printed "FAIL: <workflow> ..." with no line at all, so nothing could attribute its findings; the line it knows is passed
# in, and 0 is the honest token for a finding about the file as a whole.
bad() { FAIL=1; say "$1:${2:-0}  $3"; }
ok()  { say "ok: $*"; }

# keystore-check answers "does this keystore open" - a different question, and it must keep being able
# to fail for its own reason. keyid reports fingerprints and builds nothing to check.
ALLOW="keystore-check keyid"

pin_for() {
  awk -v p="$1" 'index(tolower($0), "/dl/" p "/android") || tolower($0) ~ ("^\\| " p " \\|") {
      for (i = 1; i <= NF; i++) if ($i ~ /^[0-9a-f]{64}$/) { print $i; exit }
    }' "$DOC" | head -1
}

BUILD_RE='build|package|assemble|sign'
# A publish step is one that puts the bytes in front of people. The bare word "upload" is not enough:
# nur-android has a step called "The emulator row's last line, written before the big upload" which
# copies logcat lines to a small file and publishes nothing, and matching it made this guard report the
# check as sitting after a publish when it sits before the only publish in the job. Measured 2026-12-14.
PUB_RE='publish|release|hand back|keep both|upload the apk|upload the assets|upload the bytes|action-gh-release'

for f in .github/workflows/*.yml; do
  base=$(basename "$f" .yml)
  grep -qE 'KEYSTORE_BASE64|KEYSTORE_B64|KEYSTORE_PASSWORD' "$f" || continue
  case " $ALLOW " in *" $base "*) say "skip: $base (allowed: it answers a different question)"; continue;; esac

  # Two scripts do this job: check-signer.sh for the APKs built here, and apk-release-audit.sh for REDLINE,
  # which reads the manifest and the certificate out of the file. A guard that only knew the first called
  # REDLINE unpinned while it was auditing every build.
  # Comments do not count: redline names the audit script in a comment three lines above the call, and
  # counting that made the file look like it had two checks.
  n_script=$(grep -vE '^[[:space:]]*#' "$f" | grep -cE 'check-signer\.sh|apk-release-audit\.sh')
  [ "$n_script" -le 1 ] || { bad "$base" 0 "$base has $n_script check-signer blocks, expected at most 1"; continue; }
  if [ "$n_script" -eq 1 ]; then
    line=$(grep -nE 'check-signer\.sh|apk-release-audit\.sh' "$f" | grep -vE ':[[:space:]]*#' | head -1 | cut -d: -f1)
    # Any input name, not just expect_sha: a product may call its pin expected_cert, and the recorded
    # value after the `||` is what makes a dispatch unable to run without one.
    pin=$(grep -oE "inputs\.[A-Za-z0-9_]+ \|\| '[0-9a-f]{64}'" "$f" | head -1 | grep -oE '[0-9a-f]{64}')
    how="check-signer.sh"
    # A product may keep its accepted certificate in a file beside its source instead of in the
    # workflow - alhayat does, and alhayat-android-src/publish/accepted-signer.txt is the only place
    # that value lives. Reading the file is not a weaker check: it is the same 64-hex, and this guard
    # proves the file exists and carries one, so a missing or emptied file fails here rather than
    # passing as "a check with no pin". Measured 2026-12-14, when the guard called alhayat unpinned.
    if [ -z "$pin" ]; then
      signer_file=$(grep -oE '[A-Za-z0-9_./-]*accepted-signer\.txt' "$f" | head -1)
      if [ -n "$signer_file" ] && [ -f "$signer_file" ]; then
        # The file writes it the way apksigner prints it - uppercase, colon separated - so it is
        # normalised to the lowercase 64-hex every other pin in this guard is compared as.
        pin=$(grep -oE '([0-9A-F]{2}:){31}[0-9A-F]{2}|[0-9a-fA-F]{64}' "$signer_file" | tail -1 | tr 'A-F' 'a-f' | tr -d ':')
        how="check-signer.sh against $signer_file"
      fi
    fi
    # And a product may keep its accepted certificate in the shared record instead of a file beside its
    # source. CORTEX does: tools/android/published-signers.txt holds one line per product, and the step reads
    # it with the product's own key. The guard called that "never compares", which was the guard not knowing
    # where the pin lives - measured 2026-12-15 on cortex-android-build, whose check reads the file and
    # compares, refuses a dispatch that passes another value, and goes through gate-exit.
    # REDLINE hands the whole comparison to tools/android/apk-release-audit.sh with a value it reads from a file
    # beside its own gate: WANT_CERT="$(cat redline-android-gate/signer-sha256.txt)" when the input is empty. The
    # instrument was recognised by the count above but not by this extraction, so the guard fell through to "cannot
    # classify" while the workflow did exactly the right thing - measured 2026-12-25 on run 51725955260.
    if [ -z "$pin" ]; then
      pin_file=$(grep -oE '[A-Za-z0-9_./-]*(signer-sha256|accepted-signer)\.txt' "$f" | head -1)
      if [ -n "$pin_file" ] && [ -f "$pin_file" ]; then
        pin=$(grep -oE '([0-9A-F]{2}:){31}[0-9A-F]{2}|[0-9a-fA-F]{64}' "$pin_file" | tail -1 | tr 'A-F' 'a-f' | tr -d ':')
        [ -n "$pin" ] && how="apk-release-audit.sh against $pin_file"
      fi
    fi
    if [ -z "$pin" ]; then
      sig_key=$(grep -oE 'toupper\(\$1\)=="[A-Za-z0-9_-]+"' "$f" | head -1 | sed 's/.*"\(.*\)"/\1/')
      if [ -n "$sig_key" ] && [ -f tools/android/published-signers.txt ]; then
        pin=$(awk -v k="$sig_key" '/^[[:space:]]*#/{next} NF>=2 && toupper($1)==k {print tolower($2); exit}' tools/android/published-signers.txt)
        pin=$(printf '%s' "$pin" | grep -oE '^[0-9a-f]{64}$' || true)
        [ -n "$pin" ] && how="check-signer.sh against tools/android/published-signers.txt ($sig_key)"
      fi
    fi
  else
    # The literal pin in the file comes first: a workflow that writes the 64-hex down is already pinned,
    # whatever else it also calls.
    line=$(grep -nE "^[^#]*[0-9a-f]{64}" "$f" | grep -viE "sha256sum|Get-FileHash" | head -1 | cut -d: -f1)
    pin=$(sed -n "${line}p" "$f" | grep -oE "[0-9a-f]{64}" | head -1)
    [ -n "${pin:-}" ] && how="an inline fingerprint comparison"
    # A product may instead hand the whole comparison to tools/release/signer-identity.py, which reads the
    # shared record with the product's own key. ALHAYAT-ROOM does: its step runs `signer-identity.py --apk
    # ... --product ALHAYAT-ROOM`, fails closed with exit 3 when the record or the digest is missing, and
    # refuses a digest that is not the recorded one - and this guard called that "never compares", which
    # was the guard not knowing the instrument. Same class as 2026-12-14, when it called alhayat unpinned
    # for keeping its pin in a file beside its source. The same shape covers DATUM Hub, DATUM TV and the
    # fleet signing probe, which were failing for the same reason.
    if [ -z "${pin:-}" ]; then
      ident_key=$(grep -oE 'signer-identity\.py[^|]*--product[[:space:]]+[A-Za-z0-9_-]+' "$f" | head -1 | sed 's/.*--product[[:space:]]*//')
      if [ -n "$ident_key" ] && [ -f tools/android/published-signers.txt ]; then
        pin=$(awk -v k="$ident_key" '/^[[:space:]]*#/{next} NF>=2 && $1==k {print tolower($2); exit}' tools/android/published-signers.txt)
        pin=$(printf '%s' "$pin" | grep -oE '^[0-9a-f]{64}$' || true)
        if [ -n "$pin" ]; then
          how="signer-identity.py against tools/android/published-signers.txt ($ident_key)"
          # The check's own line, so "the build above it" and "the publish below it" are measured from the
          # step that does the comparing rather than from line 0. Without this the guard found no build
          # above the check and called a workflow that does the right thing unpinned-in-the-wrong-place.
          line=$(grep -nE 'signer-identity\.py' "$f" | head -1 | cut -d: -f1)
        fi
      fi
    fi
  fi
  if [ -z "${pin:-}" ]; then
    # AN INSTRUMENT THE GUARD DOES NOT KNOW IS NOT AN ACCUSATION. This guard has now cried wolf three
    # times on workflows that do compare - alhayat's pin in a file beside its source (2026-12-14),
    # CORTEX's in the shared record (2026-12-15), ALHAYAT-ROOM's through signer-identity.py (2026-12-20)
    # - because it concluded "never compares" from the absence of a name it recognised. Absence of a
    # known name is not absence of a check. So a workflow that carries a signing instrument this guard
    # cannot classify gets a red that says exactly that, names the instrument, and tells the next person
    # what to do; only a workflow with no signing step at all is called unpinned.
    unknown=$(grep -oE 'apksigner|signer-identity\.py|check-signer\.sh|apk-release-audit\.sh|apksig|keytool|jarsigner' "$f" | head -1)
    if [ -n "$unknown" ]; then
      CANNOT=$((CANNOT + 1))
      say "COULD-NOT-RUN: $base signs with $unknown, which this guard cannot classify, so whether the APK is pinned was NOT MEASURED here - teach check-pin-wiring.sh this instrument. This is not a finding about the workflow."
    else
      bad "$base" 0 "$base restores a keystore and never compares what it signs to a recorded certificate"
    fi
    continue
  fi

  before_fail=$FAIL
  slug=$(printf '%s' "$base" | sed 's/-android.*//; s/-build.*//; s/-src-gate.*//; s/-publish.*//; s/-desktop.*//')
  want=$(pin_for "$slug")
  if [ -n "$want" ] && [ "$want" != "$pin" ]; then bad "$base" 0 "$base pins $pin but $DOC records $want for $slug"; fi

  # every step in the file, as "line<TAB>name", plus the job each belongs to
  steps=$(awk '/^      - name:/ {sub(/^      - name: */,""); print NR"\t"$0}' "$f")
  # the step that carries the check, then the build above it and the publish below it. The check's own
  # step is never a build: its name says "signed by ... recorded key", which would otherwise match.
  mine=$(printf '%s\n' "$steps" | awk -F'\t' -v L="$line" '$1 < L {m=$1} END {print m+0}')
  build_last=$(printf '%s\n' "$steps" | awk -F'\t' -v M="$mine" -v re="$BUILD_RE"       'tolower($2) ~ re && tolower($2) !~ /recorded key/ && $1 < M {b=$1} END {print b+0}')
  # The first publish step AFTER THE BUILD, not after the check: with `$1 > M` this value was always
  # greater than the check's line, so the refusal below could never fire - a refusal nobody had ever seen
  # fire, guarding the numbers on the site. Found while writing its case: the case could not fail the
  # script, because the script could not fail.
  pub_first=$(printf '%s\n' "$steps" | awk -F'\t' -v B="$build_last" -v re="$PUB_RE" 'tolower($2) ~ re && $1 > B {print $1; exit}')
  bname=$(printf '%s\n' "$steps" | awk -F'\t' -v B="$build_last" '$1==B {print $2}')
  pname=$(printf '%s\n' "$steps" | awk -F'\t' -v P="${pub_first:-0}" '$1==P {print $2}')
  [ "$build_last" -gt 0 ] || { bad "$base" "${line:-0}" "$base: the check has no build step above it, so there is nothing for it to read"; continue; }
  if [ -n "${pub_first:-}" ] && [ "$pub_first" -lt "$mine" ]; then
    bad "$base" "${line:-0}" "$base: the check sits after a publish step, so it would publish before it checked (check at $mine, publish at $pub_first)"
  fi
  [ "$FAIL" -eq "$before_fail" ] && ok "$base: $how pins ${pin:0:12}... after build '$bname'${pname:+, before publish $pname}"
done

if [ "$FAIL" -ne 0 ]; then say "the pin wiring is not what it claims"; exit 1; fi
if [ "$CANNOT" -ne 0 ]; then
  say "COULD-NOT-RUN: $CANNOT workflow(s) sign with an instrument this guard cannot classify, so this run did not measure them. Nothing here says those workflows are wrong, and nothing here says they are right."
  exit 3
fi
say "every keystore-restoring workflow pins its certificate after its build and before it publishes"
