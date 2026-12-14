#!/usr/bin/env bash
# Does this .deb's postinst actually set the SUID sandbox helper, or does it only contain the words?
#
# The defect this exists for: the first version of this check grepped the postinst for 'chmod 4755' and passed
# any package containing that string. electron-builder's DEFAULT postinst contains it - inside the branch that
# never runs where the bug bites:
#
#   if ! { [[ -L /proc/self/ns/user ]] && unshare --user true; }; then
#       chmod 4755 '/opt/<PRODUCT>/chrome-sandbox' || true
#   else
#       chmod 0755 '/opt/<PRODUCT>/chrome-sandbox' || true
#   fi
#
# That test runs as root during the install, where user namespaces always work, so it takes the 0755 branch; the
# sandbox decision happens at runtime as the ordinary user, where Ubuntu 24.04+ restricts unprivileged user
# namespaces, and the app refuses to start. So a spelling check for the right words is green on a package that
# cannot start - proved on the published Nur-0.1.7 deb, whose postinst hits that grep and whose chrome-sandbox
# is 0755.
#
# What this requires instead, neither of which the default template can produce:
#   1. the marker line of our own after-install script (AETHON-AFTER-INSTALL-V1);
#   2. the unconditional line `chmod 4755 "$f"`, which sets the mode without asking who is running or when.
#
#   usage: deb-sandbox-gate.sh <postinst-file>          exit 0 it sets it, 1 it does not, 3 it could not be read
#          deb-sandbox-gate.sh <file.deb>               reads the control script out of the package itself
#          deb-sandbox-gate.sh --self-test [--artifact FILE.deb]
#
# --self-test proves both directions: a default-template postinst must be refused, ours must be accepted, and
# with --artifact it does the same against a real published package - the one that shipped broken.
set -uo pipefail
HERE=$(cd "$(dirname "$0")" && pwd)
MARKER='AETHON-AFTER-INSTALL-V1'
UNCOND='chmod 4755 "$f"'

check_one() { # <path to a postinst file>
  local f="$1"
  [ -r "$f" ] || { echo "COULD-NOT-RUN: $f could not be read"; return 3; }
  local has_marker=0 has_uncond=0
  grep -qF "$MARKER" "$f" && has_marker=1
  grep -qF "$UNCOND" "$f" && has_uncond=1
  if [ "$has_marker" = 1 ] && [ "$has_uncond" = 1 ]; then
    echo "OK: $f sets the sandbox helper unconditionally (marker $MARKER present, and the literal line $UNCOND)"
    return 0
  fi
  echo "FAIL: $f does not set the sandbox helper unconditionally"
  echo "      marker $MARKER present: $has_marker; literal line '$UNCOND' present: $has_uncond"
  if grep -q 'unshare --user true' "$f"; then
    echo "      it contains electron-builder's default conditional - a chmod 4755 inside that branch is the"
    echo "      branch that never runs on a modern Ubuntu, so the string alone proves nothing"
  fi
  return 1
}

extract_control() { # <deb> <outdir>
  dpkg-deb -e "$1" "$2" 2>/dev/null || return 1
  [ -f "$2/postinst" ] || return 1
  echo "$2/postinst"
}

if [ "${1:-}" = "--self-test" ]; then
  ARTIFACT=""
  prev=""
  for a in "$@"; do
    [ "$prev" = "--artifact" ] && ARTIFACT="$a"
    prev="$a"
  done
  ST=$(mktemp -d); trap 'rm -rf "$ST"' EXIT
  PASSED=0; FAILED=0
  ok() { PASSED=$((PASSED+1)); echo "selftest ok: $1"; }
  no() { FAILED=$((FAILED+1)); echo "selftest FAIL: $1"; }

  # A faithful copy of the default template's decisive lines - the shape that shipped in every one of our debs.
  cat > "$ST/default-postinst" <<'DEF'
#!/bin/bash
if ! { [[ -L /proc/self/ns/user ]] && unshare --user true; }; then
    chmod 4755 '/opt/PRODUCT/chrome-sandbox' || true
else
    chmod 0755 '/opt/PRODUCT/chrome-sandbox' || true
fi
DEF
  if check_one "$ST/default-postinst" >/dev/null; then no "the default template was accepted"; else ok "the default template is refused, although it contains 'chmod 4755'"; fi

  cp "$HERE/../../lucid-desk-src/build/after-install.sh" "$ST/ours" 2>/dev/null || true
  if [ -s "$ST/ours" ]; then
    if check_one "$ST/ours" >/dev/null; then ok "our own after-install script is accepted"; else no "our own after-install script was refused"; fi
  else
    no "our after-install script could not be found to test against"
  fi

  # A package that carries both (ours appended to the default) is accepted: the default stays, ours decides.
  cat "$ST/default-postinst" "$ST/ours" > "$ST/both" 2>/dev/null || true
  if [ -s "$ST/both" ] && check_one "$ST/both" >/dev/null; then ok "a postinst carrying the default plus our script is accepted"; else no "a postinst carrying both was refused"; fi

  # And the artifact: the gate must agree with what the package actually carries. The expectation is read
  # from the artifact's own control script here, independently of check_one, rather than assumed.
  #
  # Until 14 Dec this case asserted that the artifact was the BROKEN one. That was true while every deb
  # carried electron-builder's default postinst and false the moment a deb carried ours: run 49278398863
  # built lucid-desktop_1.10.38_amd64.deb with our after-install inside it, the gate correctly accepted it,
  # and the self-test called that a failure - "the published package was accepted, and it should not be" -
  # and the leg then refused its own verdict. A self-test that assumes the artifact is broken turns a fixed
  # product into a red gate.
  ART="$ARTIFACT"
  if [ -n "$ART" ] && [ -f "$ART" ]; then
    CTL=$(mktemp -d)
    if P=$(extract_control "$ART" "$CTL"); then
      WANT=refuse
      grep -qF "$MARKER" "$P" && grep -qF "$UNCOND" "$P" && WANT=accept
      if check_one "$P" >/dev/null; then GOT=accept; else GOT=refuse; fi
      if [ "$GOT" = "$WANT" ]; then
        ok "the package's own control script is $WANT-ed, which is what its bytes say ($ART)"
      else
        no "the gate said $GOT for $ART and the artifact's own bytes say $WANT"
      fi
      cat "$ST/ours" >> "$P"
      if check_one "$P" >/dev/null; then ok "the same package's control script with ours appended is accepted"; else no "the repaired control script was still refused"; fi
    else
      no "the artifact $ART could not be unpacked"
    fi
    rm -rf "$CTL"
  fi

  echo
  if [ "$FAILED" = 0 ]; then echo "PASS self-test: $PASSED cases"; exit 0; fi
  echo "FAIL self-test: $FAILED case(s) wrong"; exit 1
fi

TARGET="${1:-}"
[ -n "$TARGET" ] || { echo "usage: deb-sandbox-gate.sh <postinst|file.deb> | --self-test [--artifact FILE.deb]"; exit 2; }
case "$TARGET" in
  *.deb)
    CTL=$(mktemp -d)
    if P=$(extract_control "$TARGET" "$CTL"); then check_one "$P"; RC=$?; else echo "COULD-NOT-RUN: $TARGET has no readable control script"; RC=3; fi
    rm -rf "$CTL"; exit "$RC" ;;
  *) check_one "$TARGET" ;;
esac
