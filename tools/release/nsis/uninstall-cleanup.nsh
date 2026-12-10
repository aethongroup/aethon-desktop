; Shared NSIS uninstall cleanup: remove the install directory, and say why when it will not go.
;
; Why it exists: electron-builder's uninstaller deletes every file and leaves the install directory
; behind. Measured twice on clean windows-latest runners - FORGE 1.0.20 (run 48519383813) and EON
; 1.12.14 (run 48522722928): uninstaller exit 0, no Un_A left running, 0 entries in the folder, folder
; still there. The uninstaller cannot remove the directory it is running out of, so the removal has to
; happen after it has exited.
;
; Usage, in a product's build/installer.nsh:
;     !define DATUM_UNINST_LOG "forge-uninst.log"
;     !include "uninstall-cleanup.nsh"
;     !macro customUnInstall
;       !insertmacro datumUninstallCleanup "${DATUM_UNINST_LOG}"
;     !macroend
;
; customUnInstall runs early in the uninstall, so the cleanup waits ~10s for the uninstaller to finish
; and then retries for up to ~60s: measured on 1.0.22 (run 48524592381) the uninstaller exited 19s after
; it started, and five attempts 2s apart had already given up by then.
;
; The cleanup writes %TEMP%\<log> before it tries anything, logs every attempt with its errorlevel and
; the listing it saw, and gives up after 20 attempts about 2s apart (measured: attempt 1 removed the
; folder in run 48528759603; the give-up line is "gave up after 20 attempts", so the window is the ~10s
; wait plus 20 attempts, roughly a minute, and the log says which of the 20 it stopped at). A locked
; file, a missing path and a permission denial are three different bugs, so the log names which one each
; attempt hit. The log is never suppressed: a run that finds no log has found that the hook never ran,
; which is a different finding from a hook that ran and failed.

!macro datumUninstallCleanup LOGNAME
  Push $0
  Push $1
  StrCpy $1 "$TEMP\${LOGNAME}"

  ; Write the command file the cleanup runs. If it cannot be opened the hook cannot report anything,
  ; so it leaves a marker instead of failing silently: a reader then sees "the hook could not write",
  ; which is a different finding from a hook that ran and did nothing.
  ClearErrors
  FileOpen $0 "$TEMP\${LOGNAME}.cmd" w
  IfErrors datum_ucl_nolog

  FileWrite $0 '@echo off$\r$\n'
  ; start outside the target: a process whose current directory is $INSTDIR holds the directory
  ; itself open, and rmdir then fails with "The process cannot access the file because it is being
  ; used by another process" while still returning errorlevel 0 (measured: run 48526288499).
  FileWrite $0 'cd /d "%TEMP%"$\r$\n'
  FileWrite $0 'set LOG=%TEMP%\${LOGNAME}$\r$\n'
  FileWrite $0 'echo [%DATE% %TIME%] uninstall cleanup start, INSTDIR=$INSTDIR >> "%LOG%"$\r$\n'
  FileWrite $0 'ping -n 11 127.0.0.1 >nul$\r$\n'
  FileWrite $0 'set N=0$\r$\n'
  FileWrite $0 ':again$\r$\n'
  FileWrite $0 'set /a N+=1$\r$\n'
  FileWrite $0 'if exist "$INSTDIR" goto try$\r$\n'
  FileWrite $0 'echo [%DATE% %TIME%] attempt %N%: folder already gone >> "%LOG%"$\r$\n'
  FileWrite $0 'goto end$\r$\n'
  FileWrite $0 ':try$\r$\n'
  FileWrite $0 'rmdir /s /q "$INSTDIR" 2>>"%LOG%"$\r$\n'
  FileWrite $0 'if not exist "$INSTDIR" (echo [%DATE% %TIME%] attempt %N%: removed, errorlevel %ERRORLEVEL% >> "%LOG%" & goto end)$\r$\n'
  FileWrite $0 'echo [%DATE% %TIME%] attempt %N%: still there, errorlevel %ERRORLEVEL% >> "%LOG%"$\r$\n'
  FileWrite $0 'dir /a /b "$INSTDIR" >> "%LOG%" 2>&1$\r$\n'
  FileWrite $0 'if %N% GEQ 20 (echo [%DATE% %TIME%] gave up after %N% attempts >> "%LOG%" & goto end)$\r$\n'
  FileWrite $0 'ping -n 3 127.0.0.1 >nul$\r$\n'
  FileWrite $0 'goto again$\r$\n'
  FileWrite $0 ':end$\r$\n'
  FileWrite $0 'echo [%DATE% %TIME%] uninstall cleanup end, folder exists:  >> "%LOG%"$\r$\n'
  FileWrite $0 'if exist "$INSTDIR" (echo yes >> "%LOG%") else (echo no >> "%LOG%")$\r$\n'
  FileWrite $0 'del "%~f0"$\r$\n'
  FileClose $0

  nsExec::Exec 'cmd /c start "" /min "$TEMP\${LOGNAME}.cmd"'
  Goto datum_ucl_done

datum_ucl_nolog:
  ClearErrors
  FileOpen $0 "$TEMP\${LOGNAME}.nolog" w
  IfErrors datum_ucl_done
  FileWrite $0 "the hook could not open its own log in %TEMP%, so nothing here can say what it did$\r$\n"
  FileClose $0

datum_ucl_done:
  Pop $1
  Pop $0
!macroend
