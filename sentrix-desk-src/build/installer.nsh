; The app used to be called Sentrix, and electron-builder's own "close the running app" check looks for the
; executable it is about to install (IDENT.exe). A person who has the old app open - the ordinary case -
; would otherwise sit in front of a setup that waits on a file the old process still holds: the CI run on
; 2026-12-08 (48041756359) hung there for 180 s and was killed. The previous product's processes are ended
; here, before the payload installs.
!macro customInit
  nsExec::ExecToLog 'taskkill /F /IM Sentrix.exe /T'
  nsExec::ExecToLog 'taskkill /F /IM "Uninstall Sentrix.exe" /T'
!macroend
