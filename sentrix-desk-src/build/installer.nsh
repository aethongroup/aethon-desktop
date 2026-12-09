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

!macro customInit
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
  FileWrite $9 "$$script:oldPid=0$\r$\n"
  FileWrite $9 "function L([string]$$m){ Add-Content -LiteralPath $$log -Value ('['+$$sw.Elapsed.TotalSeconds.ToString('0.0')+'s] '+$$m) -Encoding UTF8 }$\r$\n"
  FileWrite $9 "L 'migrate start'$\r$\n"
  ; A 32-bit reader of HKLM\Software is redirected to WOW6432Node, and this hook's PowerShell is 32-bit
  ; because its cmd is SysWOW64\cmd.exe. So the view an entry is written to is not necessarily the view
  ; this script lands in: name all four explicitly instead of trusting the redirection.
  FileWrite $9 "$$roots=@('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall','HKCU:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall','HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall','HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall')$\r$\n"
  FileWrite $9 "Get-Process Sentrix -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue$\r$\n"
  FileWrite $9 "L 'sentrix processes stopped'$\r$\n"
  ; This used to be the Path of the parent of the PowerShell process, and PowerShell is started by
  ; cmd, so it resolved to C:\Windows\SysWOW64\cmd.exe and the 'skip: this installer' guard could
  ; never be true. The installer's own path is written in from NSIS instead, and only if that is empty
  ; does the script walk up past cmd and powershell to the process that owns it.
  FileWrite $9 "$$self='$EXEPATH'$\r$\n"
  FileWrite $9 "if(-not $$self){ $$q=Get-CimInstance Win32_Process -Filter ('ProcessId='+$$PID) -ErrorAction SilentlyContinue; while($$q -and $$q.Name -match '^(cmd|powershell|pwsh|conhost)[.]exe$$'){ $$q=Get-CimInstance Win32_Process -Filter ('ProcessId='+$$q.ParentProcessId) -ErrorAction SilentlyContinue }; if($$q){ $$self=$$q.ExecutablePath } }$\r$\n"
  FileWrite $9 "L ('this installer: '+$$self)$\r$\n"
  FileWrite $9 "$$found=@()$\r$\n"
  FileWrite $9 "foreach($$r in $$roots){ Get-ChildItem $$r -ErrorAction SilentlyContinue | ForEach-Object { $$p=Get-ItemProperty $$_.PSPath -ErrorAction SilentlyContinue; if($$p -and $$p.DisplayName -like 'Sentrix*'){ $$found+=[pscustomobject]@{Key=$$_.PSPath;Name=$$p.DisplayName;Un=$$p.UninstallString} } } }$\r$\n"
  FileWrite $9 "foreach($$r in $$roots){ $$names=@(Get-ChildItem $$r -ErrorAction SilentlyContinue | ForEach-Object { (Get-ItemProperty $$_.PSPath -ErrorAction SilentlyContinue).DisplayName } | Where-Object { $$_ }); L ('view '+$$r+': '+$$names.Count+' named, '+($$names -join ' | ')) }$\r$\n"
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
  ; The pid plus the start time is the identity of the process this hook started. A name is not:
  ; "sentrix-old-uninstall" is a string the hook chose, not a thing only this hook can own.
  FileWrite $9 "    if($$pr){ try{ $$script:oldPid=$$pr.Id; $$script:oldStart=$$pr.StartTime }catch{ $$script:oldPid=0 } }$\r$\n"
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
  FileWrite $9 "foreach($$r in $$roots){ Get-ChildItem $$r -ErrorAction SilentlyContinue | ForEach-Object { $$p=Get-ItemProperty $$_.PSPath -ErrorAction SilentlyContinue; if($$p -and $$p.DisplayName -like 'Sentrix*'){ $$left+=$$_.PSPath } } }$\r$\n"
  FileWrite $9 "L ('entries left after uninstaller: '+$$left.Count)$\r$\n"
  FileWrite $9 "foreach($$k in $$left){ L ('removing stale key directly: '+$$k); Remove-Item -LiteralPath $$k -Recurse -Force -ErrorAction SilentlyContinue }$\r$\n"
  FileWrite $9 "$$left2=@()$\r$\n"
  FileWrite $9 "foreach($$r in $$roots){ Get-ChildItem $$r -ErrorAction SilentlyContinue | ForEach-Object { $$p=Get-ItemProperty $$_.PSPath -ErrorAction SilentlyContinue; if($$p -and $$p.DisplayName -like 'Sentrix*'){ $$left2+=$$_.PSPath } } }$\r$\n"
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
  FileWrite $9 "  if($$newN -ge $$oldN -and $$newB -ge $$oldB -and $$newB -gt 0){ L 'copy verified on count and bytes, removing old folder'; Remove-Item $$old -Recurse -Force -ErrorAction SilentlyContinue }$\r$\n"
  FileWrite $9 "  else { L ('copy not verified, old folder kept: new is '+$$newN+' file(s) / '+$$newB+' bytes against old '+$$oldN+' / '+$$oldB) }$\r$\n"
  FileWrite $9 "} else { L 'no old data folder' }$\r$\n"
  FileWrite $9 "Remove-Item ($$env:LOCALAPPDATA+'\Programs\Sentrix') -Recurse -Force -ErrorAction SilentlyContinue$\r$\n"
  FileWrite $9 "L 'old program folder removed'$\r$\n"
  FileWrite $9 "Remove-Item ($$env:LOCALAPPDATA+'\Sentrix') -Recurse -Force -ErrorAction SilentlyContinue$\r$\n"
  ; A grandchild that outlives the script keeps whatever handles it inherited, and an installer
  ; waiting on those handles waits forever with a window up and nothing written. So if the copy of the
  ; old uninstaller this hook started is still alive, kill it - by the pid recorded when it was
  ; started, and only if the process at that pid still has the start time recorded then. A name
  ; would be a guess about identity, and a kill by name can take down something this hook never
  ; started on a machine where the person has other things running.
  FileWrite $9 "if($$script:oldPid){$\r$\n"
  FileWrite $9 "  $$q=Get-Process -Id $$script:oldPid -ErrorAction SilentlyContinue$\r$\n"
  FileWrite $9 "  if(-not $$q){ L ('leftover check: pid '+$$script:oldPid+' is gone, nothing to kill') }$\r$\n"
  FileWrite $9 "  else{$\r$\n"
  FileWrite $9 "    $$same=$$false; try{ $$same=( $$q.StartTime -eq $$script:oldStart ) }catch{ $$same=$$false }$\r$\n"
  FileWrite $9 "    if($$same){ L ('leftover check: pid '+$$script:oldPid+' is still the uninstaller this hook started, killing that pid and its tree'); & taskkill /T /F /PID $$script:oldPid 2>&1 | ForEach-Object { L ('leftover kill: '+$$_) } }$\r$\n"
  FileWrite $9 "    else{ L ('not killing pid '+$$script:oldPid+': alive, but its start time is not the one recorded, so it is not the process this hook started') }$\r$\n"
  FileWrite $9 "  }$\r$\n"
  FileWrite $9 "} else { L 'leftover check: no uninstaller pid was recorded, nothing to kill' }$\r$\n"
  FileWrite $9 "L ('migrate done in '+$$sw.Elapsed.TotalSeconds.ToString('0.0')+'s')$\r$\n"
  FileClose $9

  FileOpen $9 "$TEMP\ident-hook.log" a
  FileWrite $9 "script written to $TEMP\ident-migrate.ps1, running it$\r$\n"
  FileClose $9
  ; nsExec::ExecToLog reads the child's output through a pipe until end of file, so it waits for every
  ; process that inherited the writing end - including a grandchild the migration started and did not
  ; finish. That is a setup sitting at a visible window, idle, with nothing written, for as long as the
  ; survivor lives. ExecWait waits for the process it started and nothing else; the output still goes to
  ; ident-ps.log, and a small cmd file keeps the invocation out of nested quoting.
  FileOpen $9 "$TEMP\ident-hook-run.cmd" w
  FileWrite $9 "@echo off$\r$\n"
  FileWrite $9 'powershell -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "%TEMP%\ident-migrate.ps1" >> "%TEMP%\ident-ps.log" 2>&1 < NUL$\r$\n'
  FileWrite $9 "exit /b %ERRORLEVEL%$\r$\n"
  FileClose $9
  ExecWait '"$SYSDIR\cmd.exe" /C "$TEMP\ident-hook-run.cmd"' $0
  Delete "$TEMP\ident-hook-run.cmd"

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
  Pop $9
  Pop $8
  Pop $1
  Pop $0
!macroend
