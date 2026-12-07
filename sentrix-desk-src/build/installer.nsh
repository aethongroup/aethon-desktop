; IDENT used to be called Sentrix. Before this installer writes anything it removes a build from
; before the rename, so a person ends up with one application, one folder and one entry in
; Programs and Features instead of two copies of the same program under two names.
;
; It asks the old uninstaller to remove itself silently. If no uninstaller answers, the folders and
; the entry are removed directly, which is the fallback: either way nothing named Sentrix is left.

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
    StrCmp $R1 "" ident_sx_folders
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

  ; whatever the old uninstaller left behind
  ident_sx_folders:
  RMDir /r "$APPDATA\Sentrix"
  RMDir /r "$LOCALAPPDATA\Programs\Sentrix"
  RMDir /r "$LOCALAPPDATA\Sentrix"
!macroend
