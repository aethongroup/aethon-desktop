#!/usr/bin/env bash
# Does the .deb this build just made leave chrome-sandbox usable by the person who installs it?
#
# The postinst electron-builder generates decides the mode by testing unprivileged user namespaces:
#
#   if ! { [[ -L /proc/self/ns/user ]] && unshare --user true; }; then chmod 4755 ...; else chmod 0755 ...; fi
#
# Run as root during the install, that test always succeeds, so the package always takes 0755 and the
# ordinary user's Electron dies with "The SUID sandbox helper binary was found, but is not configured
# correctly". Four published products shipped like that (EON 1.12.23, PRISM 1.0.127, Nur 0.1.7, FORGE)
# because nothing looked inside the package.
#
# The rule: the postinst has to set chrome-sandbox to 4755 and must not set it to 0755 anywhere. A file
# that mentions 4755 in a branch that never runs is not a pass - that is exactly what the published 1.12.23
# package does.
#
#   check-deb-sandbox.sh <file.deb>     exit 0 pass, 1 fail, 3 could not read the package
#   check-deb-sandbox.sh --selftest     proves all three answers on packages built here
set -uo pipefail

postinst_of() { # <deb> <dir> -> prints the postinst path, or nothing
  local f="$1" d="$2" ctrl
  ( cd "$d" && ar x "$f" ) >/dev/null 2>&1 || return 1
  ctrl=$(ls "$d"/control.tar.* 2>/dev/null | head -1 || true)
  [ -n "$ctrl" ] || return 1
  tar -xf "$ctrl" -C "$d" >/dev/null 2>&1 || true
  [ -f "$d/postinst" ] && printf '%s' "$d/postinst"
}

judge() { # <deb>
  local f="$1" d post n4755 n0755 live
  d=$(mktemp -d)
  post=$(postinst_of "$f" "$d") || { rm -rf "$d"; echo "COULD-NOT-RUN: $f is not a package this can read, so its postinst was not examined"; return 3; }
  if [ -z "$post" ]; then
    rm -rf "$d"
    echo "FAIL: $(basename "$f") carries no postinst, so nothing sets chrome-sandbox and the installed app cannot start"
    return 1
  fi
  # Comments are prose about the defect, not instructions the installer runs; count only live lines.
  live=$(grep -vE '^[[:space:]]*#' "$post")
  n4755=$(printf '%s\n' "$live" | grep -E 'chmod[[:space:]]+0?4755' | grep -c 'chrome-sandbox\|\$sb' || true)
  n0755=$(printf '%s\n' "$live" | grep -E 'chmod[[:space:]]+0?755' | grep -c 'chrome-sandbox' || true)
  if [ "${n4755:-0}" -ge 1 ] && [ "${n0755:-0}" -eq 0 ]; then
    rm -rf "$d"
    echo "PASS: $(basename "$f") sets chrome-sandbox to 4755 unconditionally (no 0755 branch)"
    return 0
  fi
  echo "FAIL: $(basename "$f") leaves chrome-sandbox unusable: $n4755 unconditional 4755 chmod(s), $n0755 chmod(s) to 0755"
  grep -n 'chrome-sandbox' "$post" | sed 's/^/  postinst: /'
  rm -rf "$d"
  return 1
}

make_deb() { # <dir> <postinst body>
  local d="$1" body="$2"
  mkdir -p "$d/ctrl"
  printf 'Package: probe\nVersion: 1.0\nArchitecture: amd64\nMaintainer: x <x@example.com>\nDescription: probe\n' > "$d/ctrl/control"
  printf '%s\n' "$body" > "$d/ctrl/postinst"; chmod 755 "$d/ctrl/postinst"
  ( cd "$d/ctrl" && tar -czf "$d/control.tar.gz" ./* ) >/dev/null 2>&1
  printf '2.0\n' > "$d/debian-binary"
  ( cd "$d" && ar rc "$d/probe.deb" debian-binary control.tar.gz ) >/dev/null 2>&1
}

if [ "${1:-}" = "--selftest" ]; then
  base=$(mktemp -d); fails=0
  # the shape electron-builder actually produced for the published packages
  make_deb "$base/generated" 'if ! { [[ -L /proc/self/ns/user ]] && unshare --user true; }; then
    chmod 4755 '"'"'/opt/P/chrome-sandbox'"'"' || true
else
    chmod 0755 '"'"'/opt/P/chrome-sandbox'"'"' || true
fi'
  # the same file after the fix
  make_deb "$base/fixed" 'ln -sf '"'"'/opt/P/P'"'"' '"'"'/usr/bin/P'"'"'
for sb in /opt/*/chrome-sandbox; do
    [ -e "$sb" ] || continue
    chmod 4755 "$sb" || true
done'
  if out=$(judge "$base/generated/probe.deb"); then echo "FAIL self-test: the generated shape (0755 branch last) was accepted"; fails=$((fails+1)); else echo "PASS self-test: the generated shape is refused"; fi
  if out=$(judge "$base/fixed/probe.deb"); then echo "PASS self-test: a postinst whose last chmod is 4755 is accepted"; else echo "FAIL self-test: the fixed shape was refused: $out"; fails=$((fails+1)); fi
  if out=$(judge "$base/fixed/nothing.deb"); then echo "FAIL self-test: an unreadable file was accepted"; fails=$((fails+1)); else echo "PASS self-test: a file that is not a package is could-not-run"; fi
  rm -rf "$base"
  [ "$fails" = 0 ] && { echo "self-test: 3/3"; exit 0; }
  echo "self-test FAILED: $fails case(s)"; exit 1
fi

[ $# -ge 1 ] || { echo "usage: check-deb-sandbox.sh <file.deb> | --selftest"; exit 2; }
judge "$1"
