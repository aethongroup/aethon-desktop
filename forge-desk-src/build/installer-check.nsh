; GENERATED from tools/desktop/shell/nsis/installer-check.nsh by tools/release/sync-installer-check.mjs - do not edit here.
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

; The body is its own macro so a product that already defines customInit can call it from there. IDENT does:
; its customInit retires a build from before the rename, and two macros with one name is a compile error
; ("!macro: macro named customInit already exists"), which is what run 48955210953 hit the first time this
; include was compiled alongside that hook. Every other product gets the plain definition below.
!macro datumInstallerCheck
  ; A marker, so a run can prove this include is in the installer instead of inferring it from an exit
  ; code. No marker means absent; marker plus 0 means present and not refusing; marker plus a non-zero
  ; code means present and working.
  ClearErrors
  FileOpen $R8 "$TEMP\datum-installer-check.txt" w
  ${IfNot} ${Errors}
    FileWrite $R8 "customInit ran: INSTDIR=$INSTDIR$\r$\n"
    FileClose $R8
  ${EndIf}
  ${If} ${Silent}
    ; Did the installer go where it was told? A caller that names a folder with /D and gets exit 0
    ; while the app lands somewhere else has been told it succeeded and been given nothing. This
    ; checks the outcome instead of trusting that the argument was honoured, so it holds on any
    ; electron-builder version, including ones that never read /D at all.
    ${GetParameters} $R0
    ${GetOptions} $R0 "/D=" $R1
    ${IfNot} ${Errors}
      ${If} $R1 != ""
        ${If} $INSTDIR != $R1
          DetailPrint "refusing: asked to install into $R1, this installer chose $INSTDIR"
          FileOpen $R8 "$TEMP\datum-installer-check.txt" a
          ${IfNot} ${Errors}
            FileWrite $R8 "refusing 5: asked=[$R1] instdir=[$INSTDIR]$\r$\n"
            FileClose $R8
          ${EndIf}
          SetErrorLevel 5
          Quit
        ${EndIf}
      ${EndIf}
    ${EndIf}
    ; Every refusal below also writes what it saw to the marker file. On run 48957602858 all four odd-path
    ; installs and the direct probe exited 3 and the only evidence was the number, so the next run has to say
    ; which folder was asked for, which one the installer had, and which test refused. Written here, after the
    ; /D comparison, so the file write does not disturb the error flag that comparison reads.
    ClearErrors
    FileOpen $R8 "$TEMP\datum-installer-check.txt" a
    ${IfNot} ${Errors}
      FileWrite $R8 "silent run: asked=[$R1] instdir=[$INSTDIR]$\r$\n"
      FileClose $R8
    ${EndIf}
    ClearErrors
    CreateDirectory "$INSTDIR"
    ${If} ${Errors}
      DetailPrint "refusing: cannot create $INSTDIR"
      FileOpen $R8 "$TEMP\datum-installer-check.txt" a
      ${IfNot} ${Errors}
        FileWrite $R8 "refusing 3: cannot create [$INSTDIR]$\r$\n"
        FileClose $R8
      ${EndIf}
      SetErrorLevel 3
      Quit
    ${EndIf}
    ClearErrors
    FileOpen $R9 "$INSTDIR\.install-write-test" w
    ${If} ${Errors}
      DetailPrint "refusing: cannot write in $INSTDIR"
      FileOpen $R8 "$TEMP\datum-installer-check.txt" a
      ${IfNot} ${Errors}
        FileWrite $R8 "refusing 3: cannot write in [$INSTDIR]$\r$\n"
        FileClose $R8
      ${EndIf}
      SetErrorLevel 3
      Quit
    ${EndIf}
    FileClose $R9
    Delete "$INSTDIR\.install-write-test"
    DetailPrint "installing into $INSTDIR"
  ${EndIf}
!macroend

# A product with its own customInit inserts datumInstallerCheck from inside it; one without gets the hook
# electron-builder calls. Both end up running the same body once.
; !ifmacrodef, not !ifmacronotdef: the NSIS electron-builder pins (3.0.4.1) has no !ifmacronotdef and says
; "Invalid command" for it, which is how run 48956210901 failed at line 86 of this file.
!ifmacrodef customInit
  ; the product defines its own hook and inserts datumInstallerCheck from inside it
!else
  !macro customInit
    !insertmacro datumInstallerCheck
  !macroend
!endif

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
