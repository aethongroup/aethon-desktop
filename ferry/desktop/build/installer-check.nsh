# installer-check.nsh - a silent install either installs where it was told or it says it did not
#
# WHY THIS EXISTS
# ---------------
# Measured on a clean windows-2022 machine (run 48776214245): alhayat 2.6.13, nur 0.1.5, orion 0.5.3 and
# redline 0.8.41 all installed with "/S" alone, and all four exited 0 having installed nothing at all when
# the caller named a folder with "/S /D=C:\Program Files\<name>". A deployment tool reads exit 0 as success,
# so the worst case is not a failed install - it is a machine that reports the app as deployed and does not
# have it.
#
# /D IS NOT THE THING THAT IS BROKEN. electron-builder 26.18.0 reads it (templates/nsis/multiUser.nsh,
# GetDParameter, "allow /D switch to override installation path") and copies it into $INSTDIR before this
# macro runs. What fails is the write: these installers are oneClick and per-user (perMachine is not set in
# the shell's package.json), so they never elevate, and a per-user install cannot create a folder under
# Program Files. SetOutPath then fails inside the install section, NSIS aborts with the error level still
# at 0, and the caller is told it worked.
#
# Two things follow, and this file does both:
#   - a folder that can be created and written is used as named, with no change to what the installer does;
#   - a folder that cannot be created or written stops the install BEFORE anything is extracted, with a
#     non-zero exit code, instead of leaving the machine untouched and reporting success.
#
# EXIT CODES FROM A SILENT RUN
#   0  installed
#   3  the install folder could not be created or written, so nothing was installed
#   4  the folder was writable but the app's own executable is not in it afterwards
#   5  the caller named a folder with /D and the installer installed somewhere else
#
# Only silent runs are preflighted. An interactive install has a person in front of it and the installer's
# own error dialog, and a writability test on a folder the user is still choosing would be noise.
!include "FileFunc.nsh"

!macro customInit
  ; A marker, so a run can prove this include is in the installer instead of inferring it from an exit
  ; code. No marker means the include is absent; marker plus 0 means present and not refusing; marker
  ; plus a non-zero code means present and working. The path is fixed and readable from outside.
  StrCpy $R7 "interactive"
  ${If} ${Silent}
    StrCpy $R7 "silent"
  ${EndIf}
  ClearErrors
  FileOpen $R8 "$TEMP\ferry-installer-check.txt" w
  ${IfNot} ${Errors}
    FileWrite $R8 "customInit ran: mode=$R7 INSTDIR=$INSTDIR CMDLINE=$CMDLINE$\r$\n"
    FileClose $R8
  ${EndIf}

  ; A folder the caller named is an instruction, and it is checked whether or not this run is silent.
  ; Measured 2026-12-11 on FERRY: with /S the installer exited 0 and installed nothing anywhere, and
  ; the marker showed why - ${Silent} was false, so a preflight that only ran when silent never ran.
  ${GetParameters} $R0
  ${GetOptions} $R0 "/D=" $R1
  StrCpy $R3 ""
  ${IfNot} ${Errors}
    ${If} $R1 != ""
      StrCpy $R3 $R1
    ${EndIf}
  ${EndIf}
  ${If} $R3 != ""
    ${If} $INSTDIR != $R3
      DetailPrint "refusing: asked to install into $R3, this installer chose $INSTDIR"
      SetErrorLevel 5
      Quit
    ${EndIf}
    ClearErrors
    CreateDirectory "$R3"
    ${If} ${Errors}
      DetailPrint "refusing: cannot create $R3"
      SetErrorLevel 3
      Quit
    ${EndIf}
    ClearErrors
    FileOpen $R9 "$R3\.install-write-test" w
    ${If} ${Errors}
      DetailPrint "refusing: cannot write in $R3"
      SetErrorLevel 3
      Quit
    ${EndIf}
    FileClose $R9
    Delete "$R3\.install-write-test"
  ${EndIf}
  ${If} ${Silent}
    ; Did the installer go where it was told? A caller that names a folder with /D and gets exit 0
    ; while the app lands somewhere else has been told it succeeded and been given nothing. Check the
    ; outcome, not the argument: if /D was passed and $INSTDIR is not that folder, refuse with 5.
    ; This does not depend on which electron-builder version reads /D.
    ${GetParameters} $R0
    ${GetOptions} $R0 "/D=" $R1
    ${IfNot} ${Errors}
      ${If} $R1 != ""
        ${If} $INSTDIR != $R1
          DetailPrint "refusing: asked to install into $R1, this installer chose $INSTDIR"
          SetErrorLevel 5
          Quit
        ${EndIf}
      ${EndIf}
    ${EndIf}
    ClearErrors
    CreateDirectory "$INSTDIR"
    ${If} ${Errors}
      DetailPrint "refusing: cannot create $INSTDIR"
      SetErrorLevel 3
      Quit
    ${EndIf}
    ClearErrors
    FileOpen $R9 "$INSTDIR\.install-write-test" w
    ${If} ${Errors}
      DetailPrint "refusing: cannot write in $INSTDIR"
      SetErrorLevel 3
      Quit
    ${EndIf}
    FileClose $R9
    Delete "$INSTDIR\.install-write-test"
    DetailPrint "installing into $INSTDIR"
  ${EndIf}
!macroend

# The preflight proves the folder was writable at the start; this proves the app arrived in it. A disk that
# fills up mid-extract, or an antivirus that eats the executable, would otherwise still exit 0 through
# quitSuccess, which runs after this macro.
!macro customInstall
  !ifdef APP_EXECUTABLE_FILENAME
    ${IfNot} ${FileExists} "$INSTDIR\${APP_EXECUTABLE_FILENAME}"
      DetailPrint "the app's executable is not in $INSTDIR after the install"
      SetErrorLevel 4
      Quit
    ${EndIf}
  !endif
!macroend
