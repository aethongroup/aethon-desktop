#!/bin/bash
# The SUID sandbox helper must be root-owned and 4755, whatever the install-time test thinks.
#
# Measured 2026-12-14 on a clean Ubuntu runner: the .deb shipped chrome-sandbox as 0755 and the app refused to
# start with
#   FATAL:setuid_sandbox_host.cc(158)] The SUID sandbox helper binary was found, but is not configured
#   correctly ... make sure that /opt/LUCID/chrome-sandbox is owned by root and has mode 4755.
# electron-builder's own postinst decides the mode with `unshare --user true`, run as root during the install,
# where user namespaces always work - so it takes the 0755 branch. The sandbox decision then happens at runtime
# as the ordinary user, where Ubuntu 24.04+ restricts unprivileged user namespaces for unconfined binaries, so
# Electron cannot use the namespace sandbox, falls back to the SUID helper, finds it 0755, and refuses to start.
#
# The check was made by one user in one condition to decide a question about another. Chrome's own .deb ships
# this helper 4755 for the same reason. Setting it unconditionally costs a SUID binary that Electron already
# expects; the alternative is an app that does not start on a current desktop.
set -e
for f in /opt/LUCID/chrome-sandbox /opt/lucid/chrome-sandbox; do
  [ -f "$f" ] || continue
  chown root:root "$f" || true
  chmod 4755 "$f" || true
  echo "after-install: $f is $(stat -c '%U:%G %a' "$f")"
done
exit 0
