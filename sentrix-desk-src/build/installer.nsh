; Which /D form this payload parses, declared inside the payload as a version key the setup host reads
; before it installs anything. The build writes build/dform.nsh from gate-common/nsis-template-guard.sh
; --classify, so the value is the template that build actually resolved rather than a claim about it:
;   aethon-dform=raw       electron-builder 26.12.0+ parses /D itself and keeps any quote marks, so the
;                          host passes /S /D=<dir> unquoted and last
;   aethon-dform=stdutils  25.x reads /D with StdUtils.GetParameter, which strips quotes and cuts an
;                          unquoted path at the first space, so the host passes /S /D="<dir>"
; A payload without this key is refused by the host by name (kit v9). That is the point: an unmarked
; payload is one whose /D form nobody established, and installing it on a guess is how the 26.12.0
; payload installed nothing and reported success (run 48683111375).
!include "dform.nsh"

; IDENT used to be called Sentrix. Before this installer writes anything it retires a build from
; before the rename, so a person ends up with one application, one folder and one entry in
; Programs and Features instead of two copies of the same program under two names.
;
; The old data folder is carried over, not dropped: %APPDATA%\Sentrix\data holds the flows
; database (sentrix.db) and sentrix.json, and the rest is the Chromium profile behind the saved
; language and window state. It is copied to %APPDATA%\IDENT first, and the old folder is only
; removed only when the new folder holds at least as many files and at least as many bytes as the
; old one, since a count alone passes a copy that arrived truncated.
;
; The old uninstaller is run from a copy in %TEMP%, so it is not deleting the directory it is
; executing out of. It is bounded: 120s for the uninstaller and 180s for robocopy, each killed as
; a process tree if it overruns, so an uninstaller that stops to ask something cannot hang the
; install. Anything it leaves in the uninstall keys is removed directly, once, with the reason
; logged, instead of being retried by running the uninstaller again.
;
; Every stage writes a whole line with a timestamp before it starts and after it ends, to
; %TEMP%\ident-migrate.log, and the hook folds that log into %TEMP%\ident-hook.log when the
; script returns. A run that stops partway therefore says which stage it was in: the previous
; hook wrote its log in a way that left two half lines and no stage, which is why the 2.2.24
; failure could not be placed.
;
; The work is done by a script written to %TEMP% and run once, rather than by NSIS instructions
; in this hook: the installer's own registers and stack belong to electron-builder's template.

; The silent-install preflight from installer-check.nsh runs first: it refuses with 3, 4 or 5 before this hook
; touches anything, so a run that named a folder it cannot write, or one the installer will not use, stops
; before the migration below moves a single file. It is inserted here rather than defined here because that
; file's body is shared with four other products and the name customInit can only be defined once.
!macro customInit
  !insertmacro datumInstallerCheck
  Push $0
  Push $1
  Push $8
  Push $9
  FileOpen $9 "$TEMP\ident-hook.log" w
  FileWrite $9 "hook start$\r$\n"
  FileClose $9

  FileOpen $9 "$TEMP\ident-migrate.ps1" w
  FileWrite $9 "$$ErrorActionPreference='SilentlyContinue'$\r$\n"
  FileWrite $9 "$$log=$$env:TEMP+'\ident-migrate.log'$\r$\n"
  FileWrite $9 "$$sw=[Diagnostics.Stopwatch]::StartNew()$\r$\n"
  FileWrite $9 "function L([string]$$m){ Add-Content -LiteralPath $$log -Value ('['+$$sw.Elapsed.TotalSeconds.ToString('0.0')+'s] '+$$m) -Encoding UTF8 }$\r$\n"
  FileWrite $9 "L 'migrate start'$\r$\n"
  ; Who the hook is decides which hive it reads. On 9 Dec the hook logged "old entries found: 0"
  ; while the harness, at the same second, read one HKCU entry for Sentrix 2.2.12 - and HKCU is
  ; not redirected, so the two readers were not looking at two views of one hive, they were
  ; looking at two hives. Under SYSTEM, or any token that is not the user who installed the old
  ; app, HKCU is that other user's hive and %APPDATA% is that other user's profile, which explains
  ; both zeros at once. So the hook names itself before it reads anything.
  FileWrite $9 "$$who=''; try{ $$who=(whoami) }catch{ $$who='whoami failed: '+$$_.Exception.Message }; L ('identity: whoami '+$$who)$\r$\n"
  FileWrite $9 "$$whoU=''; try{ $$whoU=[Environment]::UserName }catch{ $$whoU='failed: '+$$_.Exception.Message }; L ('identity: [Environment]::UserName '+$$whoU)$\r$\n"
  FileWrite $9 "L ('identity: USERPROFILE '+$$env:USERPROFILE)$\r$\n"
  FileWrite $9 "L ('identity: APPDATA '+$$env:APPDATA)$\r$\n"
  FileWrite $9 "L ('identity: whoami /user '+((whoami /user 2>&1) -join ' '))$\r$\n"
  FileWrite $9 "$$bits='32'; if([Environment]::Is64BitProcess){ $$bits='64' }; L ('identity: process bitness '+$$bits)$\r$\n"
  ; Which process asks is only half of it: a 32-bit reader is shown WOW6432Node for HKLM\SOFTWARE even
  ; when it asks the same path, and a 64-bit reader never sees that view at all. So every read below is
  ; made through an explicit RegistryView for both hives, and each view prints its own count. The path
  ; form is kept only for the human-readable dump; the answers come from the views.
  FileWrite $9 "$$sub='Software\Microsoft\Windows\CurrentVersion\Uninstall'$\r$\n"
  FileWrite $9 "function KeysIn([string]$$hive,[int]$$view){$\r$\n"
  FileWrite $9 "  if($$hive -eq 'HKCU'){ $$h=[Microsoft.Win32.RegistryHive]::CurrentUser } else { $$h=[Microsoft.Win32.RegistryHive]::LocalMachine }$\r$\n"
  FileWrite $9 "  if($$view -eq 64){ $$v=[Microsoft.Win32.RegistryView]::Registry64 } else { $$v=[Microsoft.Win32.RegistryView]::Registry32 }$\r$\n"
  FileWrite $9 "  $$b=[Microsoft.Win32.RegistryKey]::OpenBaseKey($$h,$$v); $$out=@()$\r$\n"
  FileWrite $9 "  $$k=$$b.OpenSubKey($$sub)$\r$\n"
  FileWrite $9 "  if($$k){ foreach($$n in $$k.GetSubKeyNames()){ $$sk=$$k.OpenSubKey($$n); if($$sk){ $$out+=[pscustomobject]@{Hive=$$hive;View=$$view;Name=$$n;DisplayName=$$sk.GetValue('DisplayName');Un=$$sk.GetValue('UninstallString')}; $$sk.Close() } }; $$k.Close() }$\r$\n"
  FileWrite $9 "  $$b.Close(); return @($$out) }$\r$\n"
  FileWrite $9 "function AllEntries(){ $$o=@(); foreach($$hv in 'HKCU','HKLM'){ foreach($$vw in 64,32){ $$o+=@(KeysIn $$hv $$vw) } }; return @($$o) }$\r$\n"
  FileWrite $9 "function SentrixKeys(){ return @(AllEntries | Where-Object { $$_.DisplayName -like 'Sentrix*' }) }$\r$\n"
  ; The count alone cannot say why a reader saw nothing: the same query can be answered from two
  ; registry views, and a filter can reject an entry that is right there. So every root is printed
  ; with how many subkeys it returned and every DisplayName in brackets, by a reader that names its
  ; own bitness. On 9 Dec this hook logged "old entries found: 0" while the 64-bit harness had just
  ; installed the old build and read one entry from HKCU, and nothing in the log could say which of
  ; those explanations it was.
  FileWrite $9 "L ('powershell: '+(Get-Host).Version+' 64bit-process '+[Environment]::Is64BitProcess+' user '+(whoami))$\r$\n"
  FileWrite $9 "foreach($$hv in 'HKCU','HKLM'){ foreach($$vw in 64,32){ $$ks=@(KeysIn $$hv $$vw); L ('view '+$$hv+' '+$$vw+'-bit : '+$$ks.Count+' subkey(s)'); foreach($$s in $$ks){ L ('  '+$$s.Name+' DisplayName=['+$$s.DisplayName+']') } } }$\r$\n"
  FileWrite $9 "Get-Process Sentrix -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue$\r$\n"
  FileWrite $9 "L 'sentrix processes stopped'$\r$\n"
  FileWrite $9 "$$self=(Get-Process -Id (Get-CimInstance Win32_Process -Filter ('ProcessId='+$$PID)).ParentProcessId -ErrorAction SilentlyContinue).Path$\r$\n"
  FileWrite $9 "L ('this installer: '+$$self)$\r$\n"
  FileWrite $9 "$$found=@()$\r$\n"
  FileWrite $9 "$$found=@(SentrixKeys | ForEach-Object { [pscustomobject]@{Hive=$$_.Hive;View=$$_.View;Name=$$_.Name;Key=($$_.Hive+' '+$$_.View+'-bit '+$$_.Name);Un=$$_.Un} })$\r$\n"
  FileWrite $9 "L ('old entries found: '+$$found.Count)$\r$\n"
  FileWrite $9 "foreach($$e in $$found){ L ('entry: '+$$e.Name+' | '+$$e.Un) }$\r$\n"
  FileWrite $9 "if($$found.Count -gt 0){$\r$\n"
  FileWrite $9 "  $$e=$$found[0]$\r$\n"
  FileWrite $9 "  $$u=''$\r$\n"
  FileWrite $9 "  if($$e.Un){ $$u=($$e.Un).Trim([char]34) }$\r$\n"
  FileWrite $9 "  if($$u -match '^(.+?[.]exe)'){ $$u=$$Matches[1] }$\r$\n"
  FileWrite $9 "  if($$u -and $$self -and ($$u -ieq $$self)){ L ('skip: this installer, '+$$u) }$\r$\n"
  FileWrite $9 "  elseif($$u){$\r$\n"
  FileWrite $9 "    $$tmp=$$env:TEMP+'\sentrix-old-uninstall.exe'$\r$\n"
  FileWrite $9 "    Copy-Item -LiteralPath $$u -Destination $$tmp -Force -ErrorAction SilentlyContinue$\r$\n"
  FileWrite $9 "    if(-not (Test-Path $$tmp)){ $$tmp=$$u }$\r$\n"
  FileWrite $9 "    L ('uninstaller: '+$$tmp)$\r$\n"
  FileWrite $9 "    $$out=$$env:TEMP+'\sentrix-old-uninstall.out'$\r$\n"
  FileWrite $9 "    $$pr=Start-Process -FilePath $$tmp -ArgumentList '/S' -PassThru -RedirectStandardOutput $$out -RedirectStandardError ($$out+'.err') -ErrorAction SilentlyContinue$\r$\n"
  FileWrite $9 "    if($$pr){$\r$\n"
  FileWrite $9 "      L ('uninstaller started pid '+$$pr.Id)$\r$\n"
  FileWrite $9 "      if($$pr.WaitForExit(120000)){ L ('uninstaller exit '+$$pr.ExitCode) }$\r$\n"
  FileWrite $9 "      else{$\r$\n"
  FileWrite $9 "        L 'uninstaller still running at 120s, killing the tree'$\r$\n"
  FileWrite $9 "        & taskkill /T /F /PID $$pr.Id 2>&1 | ForEach-Object { L ('taskkill: '+$$_) }$\r$\n"
  FileWrite $9 "        L ('uninstaller killed, exit '+$$pr.ExitCode)$\r$\n"
  FileWrite $9 "      }$\r$\n"
  FileWrite $9 "      L ('uninstaller output tail: '+((Get-Content -LiteralPath $$out -Tail 5 -ErrorAction SilentlyContinue) -join ' / '))$\r$\n"
  FileWrite $9 "    } else { L 'uninstaller did not start' }$\r$\n"
  FileWrite $9 "  } else { L 'entry has no UninstallString, nothing to run' }$\r$\n"
  FileWrite $9 "} else { L 'no old entry, nothing to uninstall' }$\r$\n"
  FileWrite $9 "$$left=@()$\r$\n"
  FileWrite $9 "$$left=@(SentrixKeys | ForEach-Object { $$_.Hive+' '+$$_.View+'-bit '+$$_.Name })$\r$\n"
  FileWrite $9 "L ('entries left after uninstaller: '+$$left.Count)$\r$\n"
  FileWrite $9 "foreach($$e in @(SentrixKeys)){ L ('removing stale key directly: '+$$e.Hive+' '+$$e.View+'-bit '+$$e.Name)$\r$\n"
  FileWrite $9 "  if($$e.Hive -eq 'HKCU'){ $$h=[Microsoft.Win32.RegistryHive]::CurrentUser } else { $$h=[Microsoft.Win32.RegistryHive]::LocalMachine }$\r$\n"
  FileWrite $9 "  if($$e.View -eq 64){ $$v=[Microsoft.Win32.RegistryView]::Registry64 } else { $$v=[Microsoft.Win32.RegistryView]::Registry32 }$\r$\n"
  FileWrite $9 "  $$b=[Microsoft.Win32.RegistryKey]::OpenBaseKey($$h,$$v); $$k2=$$b.OpenSubKey($$sub,$$true)$\r$\n"
  FileWrite $9 "  if($$k2){ try{ $$k2.DeleteSubKeyTree($$e.Name); L ('deleted '+$$e.Hive+' '+$$e.View+'-bit '+$$e.Name) }catch{ L ('delete failed: '+$$_.Exception.Message) }; $$k2.Close() } else { L 'key not openable for delete' }; $$b.Close() }$\r$\n"
  FileWrite $9 "$$left2=@()$\r$\n"
  FileWrite $9 "$$left2=@(SentrixKeys | ForEach-Object { $$_.Hive+' '+$$_.View+'-bit '+$$_.Name })$\r$\n"
  FileWrite $9 "L ('entries left after direct removal: '+$$left2.Count)$\r$\n"
  FileWrite $9 "$$old=$$env:APPDATA+'\Sentrix'; $$new=$$env:APPDATA+'\IDENT'$\r$\n"
  FileWrite $9 "if(Test-Path $$old){$\r$\n"
  FileWrite $9 "  New-Item -ItemType Directory -Force $$new | Out-Null$\r$\n"
  FileWrite $9 "  L ('copy start '+$$old+' -> '+$$new)$\r$\n"
  FileWrite $9 "  $$rc=Start-Process -FilePath 'robocopy' -ArgumentList @($$old,$$new,'/E','/XO','/NFL','/NDL','/NJH','/NJS','/R:1','/W:1') -PassThru -WindowStyle Hidden -ErrorAction SilentlyContinue$\r$\n"
  FileWrite $9 "  if($$rc){$\r$\n"
  FileWrite $9 "    if($$rc.WaitForExit(180000)){ L ('robocopy exit '+$$rc.ExitCode) }$\r$\n"
  FileWrite $9 "    else{ L 'robocopy still running at 180s, killing it'; & taskkill /T /F /PID $$rc.Id 2>&1 | ForEach-Object { L ('taskkill: '+$$_) }; L 'robocopy killed' }$\r$\n"
  FileWrite $9 "  } else { L 'robocopy did not start' }$\r$\n"
  FileWrite $9 "  $$oldF=@(Get-ChildItem $$old -Recurse -File -ErrorAction SilentlyContinue)$\r$\n"
  FileWrite $9 "  $$newF=@(Get-ChildItem $$new -Recurse -File -ErrorAction SilentlyContinue)$\r$\n"
  FileWrite $9 "  $$oldN=$$oldF.Count; $$newN=$$newF.Count$\r$\n"
  FileWrite $9 "  $$oldB=[int64](($$oldF | Measure-Object -Property Length -Sum).Sum); $$newB=[int64](($$newF | Measure-Object -Property Length -Sum).Sum)$\r$\n"
  FileWrite $9 "  if(-not $$oldB){ $$oldB=0 }; if(-not $$newB){ $$newB=0 }$\r$\n"
  FileWrite $9 "  L ('files and bytes: old '+$$oldN+' file(s) / '+$$oldB+' bytes, new '+$$newN+' file(s) / '+$$newB+' bytes')$\r$\n"
  FileWrite $9 "  if($$newN -ge $$oldN -and $$newB -ge $$oldB -and $$newB -gt 0){ L 'copy verified on count and bytes, keeping the old folder as Sentrix.old'; if(Test-Path ($$old+'.old')){ Remove-Item ($$old+'.old') -Recurse -Force -ErrorAction SilentlyContinue }; Rename-Item $$old 'Sentrix.old' -ErrorAction SilentlyContinue; L ('old folder kept: '+($$old+'.old')) }$\r$\n"
  FileWrite $9 "  else { L ('copy not verified, old folder kept: new is '+$$newN+' file(s) / '+$$newB+' bytes against old '+$$oldN+' / '+$$oldB) }$\r$\n"
  FileWrite $9 "} else { L 'no old data folder' }$\r$\n"
  FileWrite $9 "Remove-Item ($$env:LOCALAPPDATA+'\Programs\Sentrix') -Recurse -Force -ErrorAction SilentlyContinue$\r$\n"
  FileWrite $9 "L 'old program folder removed'$\r$\n"
  FileWrite $9 "Remove-Item ($$env:LOCALAPPDATA+'\Sentrix') -Recurse -Force -ErrorAction SilentlyContinue$\r$\n"
  ; Again at the end: if anything the hook runs changes its own identity, the two readings differ
  ; and the log says so rather than leaving one reading to be trusted.
  FileWrite $9 "$$who2=''; try{ $$who2=(whoami) }catch{ $$who2='failed' }; L ('identity after: whoami '+$$who2+' | APPDATA '+$$env:APPDATA)$\r$\n"
  FileWrite $9 "L ('migrate done in '+$$sw.Elapsed.TotalSeconds.ToString('0.0')+'s')$\r$\n"
  FileClose $9

  FileOpen $9 "$TEMP\ident-hook.log" a
  FileWrite $9 "script written to $TEMP\ident-migrate.ps1, running it$\r$\n"
  FileClose $9
  ; A 32-bit setup process resolves `powershell` through a redirected System32 and gets the 32-bit
  ; PowerShell, which reads the 32-bit registry view. Sysnative exists only for a 32-bit process and
  ; resolves to the real System32, so the hook runs 64-bit where that is possible and falls back to
  ; System32 where it is already 64-bit. The choice is made in a wrapper script so it is made at run
  ; time by the process that is actually running, not guessed here.
  FileOpen $8 "$TEMP\ident-run.cmd" w
  FileWrite $8 "@echo off$\r$\n"
  FileWrite $8 "set $\"PSEXE=%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe$\"$\r$\n"
  FileWrite $8 "if exist $\"%SystemRoot%\Sysnative\WindowsPowerShell\v1.0\powershell.exe$\" set $\"PSEXE=%SystemRoot%\Sysnative\WindowsPowerShell\v1.0\powershell.exe$\"$\r$\n"
  FileWrite $8 "echo launching %PSEXE% >> $\"%TEMP%\ident-ps.log$\"$\r$\n"
  FileWrite $8 "$\"%PSEXE%$\" -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File $\"%TEMP%\ident-migrate.ps1$\" >> $\"%TEMP%\ident-ps.log$\" 2>&1 < NUL$\r$\n"
  FileWrite $8 "exit /b %ERRORLEVEL%$\r$\n"
  FileClose $8
  nsExec::ExecToLog 'cmd /c "$TEMP\ident-run.cmd"'
  Pop $0

  FileOpen $9 "$TEMP\ident-hook.log" a
  FileWrite $9 "script returned code $0$\r$\n"
  ; Fold the migration log in, line by line, so the evidence the gate collects carries the stage
  ; the script reached without anyone having to find %TEMP%\ident-migrate.log on the host.
  ClearErrors
  FileOpen $8 "$TEMP\ident-migrate.log" r
  ident_migrate_copy:
    ClearErrors
    FileRead $8 $1
    IfErrors ident_migrate_done
    FileWrite $9 $1
    Goto ident_migrate_copy
  ident_migrate_done:
  FileClose $8
  FileWrite $9 "hook end$\r$\n"
  FileClose $9

  Delete "$TEMP\ident-migrate.ps1"
  Delete "$TEMP\ident-run.cmd"
  Pop $9
  Pop $8
  Pop $1
  Pop $0
!macroend

!include "installer-check.nsh"
