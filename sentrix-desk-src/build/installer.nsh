; IDENT used to be called Sentrix. Before this installer writes anything it retires a build from
; before the rename, so a person ends up with one application, one folder and one entry in
; Programs and Features instead of two copies of the same program under two names.
;
; The old data folder is carried over, not dropped: %APPDATA%\Sentrix\data holds the flows
; database (sentrix.db) and sentrix.json, and the rest is the Chromium profile behind the saved
; language and window state. It is copied to %APPDATA%\IDENT first, and only then is the old
; folder removed. Nothing is overwritten in the new folder: only files that are missing there,
; or older than the old copy, are written.

!macro customInit
  ; a running old build holds its files open
  nsExec::ExecToLog 'taskkill /IM Sentrix.exe /F'
  Pop $0

  StrCpy $R0 0
  ident_sx_hkcu:
    EnumRegKey $R1 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall" $R0
    StrCmp $R1 "" ident_sx_hklm
    ReadRegStr $R2 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "DisplayName"
    StrCpy $R3 $R2 7
    StrCmp $R3 "Sentrix" 0 ident_sx_hkcu_next
      ReadRegStr $R4 HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "UninstallString"
      StrCmp $R4 "" ident_sx_hkcu_next
        nsExec::ExecToLog '"$R4" /S'
        Pop $0
      DeleteRegKey HKCU "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1"
    ident_sx_hkcu_next:
    IntOp $R0 $R0 + 1
    Goto ident_sx_hkcu

  ident_sx_hklm:
  StrCpy $R0 0
  ident_sx_hklm_loop:
    EnumRegKey $R1 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall" $R0
    StrCmp $R1 "" ident_sx_migrate
    ReadRegStr $R2 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "DisplayName"
    StrCpy $R3 $R2 7
    StrCmp $R3 "Sentrix" 0 ident_sx_hklm_next
      ReadRegStr $R4 HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1" "UninstallString"
      StrCmp $R4 "" ident_sx_hklm_next
        nsExec::ExecToLog '"$R4" /S'
        Pop $0
      DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\Uninstall\$R1"
    ident_sx_hklm_next:
    IntOp $R0 $R0 + 1
    Goto ident_sx_hklm_loop

  ; carry the old data over before anything is removed. The old folder is only deleted when the
  ; copy came back clean: a failed copy leaves it in place, because a second folder is a fault a
  ; person can see and a lost flows database is not.
  ident_sx_migrate:
  CreateDirectory "$APPDATA\IDENT"
  nsExec::ExecToLog 'cmd /c if exist "$APPDATA\Sentrix" xcopy /E /I /H /Y /D "$APPDATA\Sentrix" "$APPDATA\IDENT"'
  Pop $0
  StrCmp $0 "0" 0 ident_sx_keep
  RMDir /r "$APPDATA\Sentrix"
  Goto ident_sx_folders

  ident_sx_keep:
  ; the copy did not finish, so the old folder stays

  ; whatever the old uninstaller left behind, now that the data has a home
  ident_sx_folders:
  RMDir /r "$LOCALAPPDATA\Programs\Sentrix"
  RMDir /r "$LOCALAPPDATA\Sentrix"
!macroend
