# Shared release helpers

## uninstall-cleanup.nsh

One NSIS macro, `datumUninstallCleanup LOGNAME`, that removes the install directory after the
uninstaller has exited, and writes a log saying why when it will not go. Include it from a product's
`build/installer.nsh` inside `customUnInstall`:

```nsis
!define DATUM_UNINST_LOG "forge-uninst.log"
!include "uninstall-cleanup.nsh"
!macro customUnInstall
  !insertmacro datumUninstallCleanup "${DATUM_UNINST_LOG}"
!macroend
```

electron-builder's uninstaller deletes the files and leaves the directory behind, on every shape of
installer: measured on FORGE 1.0.20 (run 48519383813) and on EON 1.12.14 (run 48522722928, oneClick
default). So this is not a property of a per-user/per-machine choice and no product should change
`oneClick` to get a clean uninstall: the hook is the fix.

What it does, in the numbers the code uses: writes `%TEMP%\<log>.cmd`, starts it detached, and the
command file waits ~10s (`ping -n 11`) for the uninstaller to exit, `cd`s out of the install directory
first (a process whose current directory is `$INSTDIR` holds the directory open, and `rmdir` then fails
while still returning errorlevel 0), then retries `rmdir /s /q` up to **20** times about 2s apart
(`ping -n 3`), logging every attempt with its errorlevel and the listing it saw. On success the log line
is `attempt N: removed, errorlevel 0`; on exhaustion it is `gave up after 20 attempts`; the last line is
always `uninstall cleanup end, folder exists: no|yes`. So the whole window is roughly a minute, and the
log says which attempt it stopped at. It deletes its own command file on its last line. If it cannot
open its log it writes `%TEMP%\<log>.nolog` instead of failing silently.

Reading it: the log's last line is `uninstall cleanup end, folder exists: no|yes`. A command file
still in `%TEMP%` means the cleanup stopped before its last line. A missing command file on its own
means nothing, because a finished run deletes it.

Consumers: `aethon-desktop` `forge-desk-src/build/installer.nsh` includes it and the FORGE build
fails when the copy is missing. Any other product's uninstall path that leaves its folder should
include the same macro rather than growing its own copy.
