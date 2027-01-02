#!/usr/bin/env bash
# Which release family owns a product's download row: "channel" or "store".
#
# Measured 2026-12-29 in ident-android run 52436349249: the STORE build at 2.2.100 refused to publish because the
# feed's ident/android row carried 2.2.97, the CHANNEL build's number - "the feed carries ident android-store at a
# version that is not 2.2.100 ... this stops". Both families map to the same product+platform row, so a store
# build could never publish while a channel row existed.
#
# The row is what a person downloads from the site, and a store build is not downloaded from there, so the row
# belongs to the channel build and a store publish must not be compared against it. This decides that from the
# family name alone - the same family rule publish-platforms.sh and feed-target-for-family.sh already use.
#
# Exit: 0 with "channel" or "store" on stdout, 2 bad usage. It never exits 3: every family is one or the other,
# and a family it cannot place is a usage error rather than a silent skip.
set -uo pipefail

owner_of() {
  case "$1" in
    '') return 2 ;;
    *-android-store|*-store) echo store ;;
    *) echo channel ;;
  esac
}

if [ "${1:-}" = "--self-test" ]; then
  bad=0
  case_of() {  # $1 family, $2 expected
    got=$(owner_of "$1")
    if [ "$got" = "$2" ]; then echo "ok   $1 -> $got"; else echo "FAIL $1 -> $got (expected $2)"; bad=$((bad+1)); fi
  }
  case_of ident-android-store store
  case_of ident-android channel
  case_of prism-web channel
  case_of alhayat-room-android channel
  case_of maktab-library-desktop channel
  case_of lucid-store store
  # A store family must never be read as the channel's, and a channel family must never be skipped.
  # BOTH SIDES ARE READS: two families that both resolved to nothing compared equal and the case read as "they
  # resolve differently" only because it compared the empty answers.
  _so=$(owner_of ident-android-store); _co=$(owner_of ident-android)
  if [ -z "$_so" ] || [ -z "$_co" ]; then echo "FAIL store and channel resolved to '$_so' and '$_co' - one of them owns nothing"; bad=$((bad+1));
  elif [ "$_so" = "$_co" ]; then echo "FAIL store and channel resolve alike"; bad=$((bad+1)); else echo "ok   store and channel resolve differently"; fi
  if [ "$bad" = 0 ]; then echo "self-test: every family lands on one owner, and the two IDENT families land on different ones"; exit 0; fi
  echo "self-test: FAILED on $bad case(s)"; exit 1
fi

if [ $# -ne 1 ]; then echo "usage: feed-row-owner.sh <family> | --self-test" >&2; exit 2; fi
owner_of "$1" || exit 2
