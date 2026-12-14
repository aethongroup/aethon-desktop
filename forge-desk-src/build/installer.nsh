; FORGE uninstaller: remove the empty install folder, and log what happened.
;
; The uninstaller exits 0, leaves no Un_A process and empties the folder, but cannot remove the
; directory it is running out of (measured: FORGE 1.0.20 run 48519383813, EON 1.12.14 run 48522722928).
; The shared cleanup in tools/release/nsis/uninstall-cleanup.nsh does the removal from a detached
; command after the uninstaller has gone, and writes %TEMP%\forge-uninst.log so the installer run
; check can print what it did instead of inferring it. %APPDATA%\FORGE is untouched: a person's
; projects are their data and the uninstaller's own app-data choice owns that.

!define DATUM_UNINST_LOG "forge-uninst.log"
!include "uninstall-cleanup.nsh"

!macro customUnInstall
  !insertmacro datumUninstallCleanup "${DATUM_UNINST_LOG}"
!macroend

!include "installer-check.nsh"
