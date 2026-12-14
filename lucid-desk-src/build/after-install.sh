#!/bin/bash
# AETHON-AFTER-INSTALL-V1 - this marker is what the build gate looks for. electron-builder's default
# postinst also contains "chmod 4755", inside a branch that never runs on a modern Ubuntu, so the gate requires
# this marker and the unconditional line below rather than a string that can appear by accident.
# The SUID sandbox helper must be root-owned and 4755, whatever the install-time test thinks.
#
# Measured 2026-12-14 on clean Ubuntu runners: every one of our .debs ships chrome-sandbox as 0755, and the app
# refuses to start with
#   FATAL:setuid_sandbox_host.cc(158)] The SUID sandbox helper binary was found, but is not configured
#   correctly ... make sure that /opt/<PRODUCT>/chrome-sandbox is owned by root and has mode 4755.
# electron-builder's default postinst decides the mode with `unshare --user true`, run as root during the
# install, where user namespaces always work - so it takes the 0755 branch. The sandbox decision then happens
# at runtime as the ordinary user, where Ubuntu 24.04+ restricts unprivileged user namespaces for unconfined
# binaries: Electron cannot use the namespace sandbox, falls back to the SUID helper, finds it 0755, and stops.
#
# A check made by one user in one condition was deciding a question about another. Chrome's own .deb ships this
# helper 4755 for the same reason. Setting it unconditionally costs a SUID binary Electron already expects; the
# alternative is an app that does not start on a current desktop.
#
# The glob is deliberate: this script is copied into each product's build/ directory, and it must not depend on
# remembering that product's directory name.
set -e
found=0
for f in /opt/*/chrome-sandbox; do
  [ -f "$f" ] || continue
  found=1
  chown root:root "$f" || true
  chmod 4755 "$f" || true
  echo "after-install: $f is $(stat -c '%U:%G %a' "$f")"
done
[ "$found" = 1 ] || echo "after-install: no chrome-sandbox under /opt/* - nothing to configure, and that is itself worth knowing"
exit 0
