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
cd "$(dirname "$0")/../.." || exit 2
DOC=tools/release/signing-identity.md
FAIL=0
say() { printf '%s\n' "$*"; }
bad() { FAIL=1; say "FAIL: $*"; }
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
PUB_RE='publish|upload|hand back|keep both|release'

for f in .github/workflows/*.yml; do
  base=$(basename "$f" .yml)
  grep -qE 'KEYSTORE_BASE64|KEYSTORE_B64|KEYSTORE_PASSWORD' "$f" || continue
  case " $ALLOW " in *" $base "*) say "skip: $base (allowed: it answers a different question)"; continue;; esac

  n_script=$(grep -c 'check-signer.sh' "$f")
  [ "$n_script" -le 1 ] || { bad "$base has $n_script check-signer blocks, expected at most 1"; continue; }
  if [ "$n_script" -eq 1 ]; then
    line=$(grep -n 'check-signer.sh' "$f" | head -1 | cut -d: -f1)
    pin=$(grep -oE "inputs\.expect_sha \|\| '[0-9a-f]{64}'" "$f" | head -1 | grep -oE '[0-9a-f]{64}')
    how="check-signer.sh"
  else
    line=$(grep -nE "^[^#]*[0-9a-f]{64}" "$f" | grep -viE "sha256sum|Get-FileHash" | head -1 | cut -d: -f1)
    pin=$(sed -n "${line}p" "$f" | grep -oE "[0-9a-f]{64}" | head -1)
    how="an inline fingerprint comparison"
  fi
  [ -n "${pin:-}" ] || { bad "$base restores a keystore and never compares what it signs to a recorded certificate"; continue; }

  before_fail=$FAIL
  slug=$(printf '%s' "$base" | sed 's/-android.*//; s/-build.*//; s/-src-gate.*//; s/-publish.*//; s/-desktop.*//')
  want=$(pin_for "$slug")
  if [ -n "$want" ] && [ "$want" != "$pin" ]; then bad "$base pins $pin but $DOC records $want for $slug"; fi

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
  [ "$build_last" -gt 0 ] || { bad "$base: the check has no build step above it, so there is nothing for it to read"; continue; }
  if [ -n "${pub_first:-}" ] && [ "$pub_first" -lt "$mine" ]; then
    bad "$base: the check sits after a publish step, so it would publish before it checked (check at $mine, publish at $pub_first)"
  fi
  [ "$FAIL" -eq "$before_fail" ] && ok "$base: $how pins ${pin:0:12}... after build '$bname'${pname:+, before publish '$pname'}"
done

if [ "$FAIL" -ne 0 ]; then say "the pin wiring is not what it claims"; exit 1; fi
say "every keystore-restoring workflow pins its certificate after its build and before it publishes"
