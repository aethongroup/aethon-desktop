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
  # THE ARTIFACT CASE ASKED THE GATE TO AGREE WITH ITSELF. Until 2026-12-14 the expectation was read out of
  # the package's own bytes with the same two greps the gate uses, so the case could not fail whatever the
  # package carried: it asserted that the gate agrees with its own predicate. That is the shape of a check
  # that keeps answering confidently while the thing it checks drifts out from under it.
  #
  # The expectation is independent now: a package built from this tree must carry OUR after-install script,
  # so it must be accepted. A deb whose postinst is electron-builder's template - 4755 only inside the userns
  # branch, which always takes 0755 when it runs as root during an install - is the defect this gate exists
  # for, and this case names it instead of agreeing with it.
  ART="$ARTIFACT"
  if [ -n "$ART" ] && [ -f "$ART" ]; then
    CTL=$(mktemp -d)
    if P=$(extract_control "$ART" "$CTL"); then
      if check_one "$P" >/dev/null; then
        ok "the package's control script carries our after-install script ($ART)"
      else
        no "the package $ART does not carry our after-install script, so every app it installs starts with chrome-sandbox at 0755; its postinst is:"
        sed 's/^/      /' "$P" | head -20
      fi
      cat "$ST/ours" >> "$P"
      if check_one "$P" >/dev/null; then ok "the same package's control script with ours appended is accepted"; else no "the repaired control script was still refused"; fi
    else
      no "the artifact $ART could not be unpacked"
    fi
    rm -rf "$CTL"
  fi

  # THE GATE'S OWN EXIT CODES, through the entry point rather than through check_one: a self-test that only
  # calls the function proves the function and says nothing about what a workflow sees. These are the three
  # codes a leg reads.
  bash "$HERE/deb-sandbox-gate.sh" "$ST/ours" >/dev/null 2>&1; rc=$?
  if [ "$rc" = 0 ]; then ok "the gate exits 0 for our script"; else no "the gate exited $rc for our script, not 0"; fi
  bash "$HERE/deb-sandbox-gate.sh" "$ST/default-postinst" >/dev/null 2>&1; rc=$?
  if [ "$rc" = 1 ]; then ok "the gate exits 1 for the template shape, so it has been seen red through its own entry point"; else no "the gate exited $rc for the template shape, not 1"; fi
  bash "$HERE/deb-sandbox-gate.sh" "$ST/no-such-postinst" >/dev/null 2>&1; rc=$?
  if [ "$rc" = 3 ]; then ok "the gate exits 3 for a postinst it cannot read"; else no "the gate exited $rc for an unreadable postinst, not 3"; fi

  # THE BROKEN FIXTURE HAS TO STAY BROKEN, or the refuse case above becomes a test of nothing and still
  # prints ok. Its decisive lines are asserted here, so a repaired fixture is a loud failure.
  if grep -qF 'unshare --user true' "$ST/default-postinst" &&
     grep -qF "chmod 4755 '/opt/PRODUCT/chrome-sandbox'" "$ST/default-postinst"; then
    ok "the broken fixture still carries the template shape: 4755 inside the userns branch"
  else
    no "the broken fixture no longer carries the template shape, so the refuse case above proves nothing"
  fi

  # EVERY COPY OF THE SCRIPT IN THIS TREE, because the copy the self-test reads is not the one every product
  # ships: assemble.mjs installs tools/desktop/shell/deb-after-install.sh, and the product trees carry their
  # own. A product that drifts back to the template shape is caught here by name.
  for c in "$HERE/../desktop/shell/deb-after-install.sh" \
           "$HERE/../../prism/desk-src/build/after-install.sh" \
           "$HERE/../../forge-desk-src/build/after-install.sh" \
           "$HERE/../../lucid-desk-src/build/after-install.sh"; do
    if [ -f "$c" ]; then
      if check_one "$c" >/dev/null; then ok "$c sets the sandbox helper unconditionally"; else no "$c does not set the sandbox helper unconditionally"; fi
    fi
  done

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
