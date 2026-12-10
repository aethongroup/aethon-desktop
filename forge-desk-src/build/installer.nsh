; FORGE uninstaller: remove the empty install folder.
;
; Measured on a clean windows-latest runner (run 48519383813, FORGE 1.0.20): the uninstaller exits 0,
; leaves no Un_A process, and the install directory holds 0 entries afterwards - but the directory
; itself is still there. PRISM, built from the same electron-builder 25.1.8, removes its folder in 2s
; on the same runner (run 48520652918), and the one difference in the two configs is that PRISM
; installs oneClick:true while FORGE installs oneClick:false. So the leftover is a property of the
; assisted installer's uninstall section, not of the files: everything is gone except the directory
; the uninstaller was running out of, which it cannot delete while it is still in it.
;
; This hook writes a small command file and starts it detached, so the removal happens a few seconds
; after the uninstaller has exited and deleted itself. It does not touch %APPDATA%\FORGE: a person's
; projects are their data, and the uninstaller's own "delete app data" choice still owns that.

!macro customUnInstall
  Push $0
  FileOpen $0 "$TEMP\forge-uninst.cmd" w
  FileWrite $0 'ping -n 5 127.0.0.1 >nul$\r$\n'
  FileWrite $0 'rmdir /s /q "$INSTDIR"$\r$\n'
  FileWrite $0 'del "%~f0"$\r$\n'
  FileClose $0
  nsExec::Exec 'cmd /c start "" /min "$TEMP\forge-uninst.cmd"'
  Pop $0
!macroend
