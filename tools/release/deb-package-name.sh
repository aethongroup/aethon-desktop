#!/usr/bin/env bash
# Name the dpkg package a .deb installed, from the artifact's own control file, cross-checked against dpkg.
#
# Why this exists: the linux self-update proof could be given no package name, and it answered the question
# by diffing dpkg's package list around the install and taking the first line of the diff. A .deb that pulls
# dependencies puts them in that diff too, and `head -1` of a sorted list picks whichever name sorts first.
# On 2026-12-21 (run 50808204559, MAJLIS linux) the install worked - majlis 1.0.1 unpacked, set up, and
# linked /usr/bin/majlis from /opt/Majlis/majlis - and the row failed with "dpkg says
# 12.10.1+20.10.20200706.1-0ubuntu5 and this run asked for 1.0.1", because the name it had picked was
# libappindicator3-1, a dependency. The check graded the wrong package, so the product was never measured.
#
# The .deb knows its own name. This reads it there (Package: in the control file), and uses the diff only to
# confirm dpkg saw it arrive, printing the dependencies in the same breath so a reader can see what else
# came with it. It never picks a name out of the diff.
#
# Usage: tools/release/deb-package-name.sh <deb> <dpkg-list-before> <dpkg-list-after>
#   stdout  the package name alone, so the caller can assign it
#   stderr  the narration, which the runner shows
#   exit 0 named; 1 the artifact and dpkg disagree, or the install added nothing; 3 the control file could
#   not be read, so nothing here can name the package
set -uo pipefail

DEB=${1:-}; BEFORE=${2:-}; AFTER=${3:-}
[ -n "$DEB" ] || { echo "FAIL: deb-package-name.sh needs the .deb it is naming" >&2; exit 1; }
[ -f "$DEB" ] || { echo "COULD-NOT-RUN: $DEB is not on disk, so this row cannot read the package's own control file" >&2; exit 3; }

NAMED=$(dpkg-deb -f "$DEB" Package 2>/dev/null || true)
if [ -z "$NAMED" ]; then
  WHY=$(dpkg-deb -f "$DEB" Package 2>&1 | tail -1 || true)
  echo "COULD-NOT-RUN: dpkg-deb read no Package field from $DEB (it answered: ${WHY:-nothing}), so this row cannot name the package it installed" >&2
  exit 3
fi

NEW=""
if [ -n "$BEFORE" ] && [ -f "$BEFORE" ] && [ -n "$AFTER" ] && [ -f "$AFTER" ]; then
  NEW=$(comm -13 <(sort -u "$BEFORE") <(sort -u "$AFTER") 2>/dev/null || true)
fi
[ -n "$NEW" ] || { echo "FAIL: the install added no package dpkg lists, so this row cannot say it installed anything ($DEB names $NAMED)" >&2; exit 1; }

case "$(printf '%s\n' "$NEW")" in
  *"$NAMED"*) : ;;
  *) echo "FAIL: $DEB names $NAMED and dpkg's before/after diff does not list it as newly installed; the diff was: $(printf '%s' "$NEW" | paste -sd, -)" >&2; exit 1 ;;
esac

OTHERS=$(printf '%s\n' "$NEW" | grep -vx -- "$NAMED" | paste -sd, - || true)
echo "the installed package is $NAMED, read from the .deb's own control file (Package:) and listed by dpkg as newly installed" >&2
[ -z "$OTHERS" ] || echo "the same install also brought in: $OTHERS" >&2
printf '%s\n' "$NAMED"
