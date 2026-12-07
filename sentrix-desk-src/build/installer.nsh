; IDENT used to be called Sentrix. Before this installer writes anything it retires a build from
; before the rename, so a person ends up with one application, one folder and one entry in
; Programs and Features instead of two copies of the same program under two names.
;
; The old data folder is carried over, not dropped: %APPDATA%\Sentrix\data holds the flows
; database (sentrix.db) and sentrix.json, and the rest is the Chromium profile behind the saved
; language and window state. It is copied to %APPDATA%\IDENT first, and the old folder is only
; removed when that copy succeeded.
;
; The work is done by a script written to %TEMP% and run once, rather than by NSIS instructions
; in this hook: the installer's own registers and stack belong to electron-builder's template,
; and enumerating registry keys from inside its init routine crashed the payload.

!macro customInit
  ; $9 is a shared scratch register: keep the value across anything the hook calls
  Push $9
  FileOpen $9 "$TEMP\ident-hook.log" w
  FileWrite $9 "hook start$\r$\n"
  FileClose $9
  FileOpen $9 "$TEMP\ident-migrate.ps1" w
  FileWrite $9 "$$ErrorActionPreference='SilentlyContinue'$\r$\n"
  FileWrite $9 "Get-Process Sentrix -ErrorAction SilentlyContinue | Stop-Process -Force$\r$\n"
  FileWrite $9 "$$roots=@('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall','HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall')$\r$\n"
  FileWrite $9 "$$self=(Get-Process -Id (Get-CimInstance Win32_Process -Filter ('ProcessId='+$$PID)).ParentProcessId -ErrorAction SilentlyContinue).Path$\r$\n"
  FileWrite $9 "foreach($$r in $$roots){ Get-ChildItem $$r -ErrorAction SilentlyContinue | ForEach-Object { $$p=Get-ItemProperty $$_.PSPath -ErrorAction SilentlyContinue; if($$p -and $$p.DisplayName -like 'Sentrix*'){ $$u=''; if($$p.UninstallString){ $$u=($$p.UninstallString).Trim([char]34) }; if($$u -and $$self -and ($$u -ieq $$self)){ Write-Output ('skip uninstaller: it is this installer, '+$$u) } elseif($$u){ $$pr=Start-Process -FilePath $$u -ArgumentList '/S' -PassThru -ErrorAction SilentlyContinue; if($$pr){ if(-not $$pr.WaitForExit(60000)){ Write-Output ('uninstaller did not finish in 60s, killing it: '+$$u); try{ $$pr.Kill() }catch{} } } }; Remove-Item $$_.PSPath -Recurse -Force -ErrorAction SilentlyContinue } } }$\r$\n"
  FileWrite $9 "$$old=$$env:APPDATA+'\Sentrix'; $$new=$$env:APPDATA+'\IDENT'$\r$\n"
  FileWrite $9 "if(Test-Path $$old){ New-Item -ItemType Directory -Force $$new | Out-Null; robocopy $$old $$new /E /XO /NFL /NDL /NJH /NJS | Out-Null; if($$LASTEXITCODE -lt 8){ Remove-Item $$old -Recurse -Force -ErrorAction SilentlyContinue } }$\r$\n"
  FileWrite $9 "Remove-Item ($$env:LOCALAPPDATA+'\Programs\Sentrix') -Recurse -Force -ErrorAction SilentlyContinue$\r$\n"
  FileWrite $9 "Remove-Item ($$env:LOCALAPPDATA+'\Sentrix') -Recurse -Force -ErrorAction SilentlyContinue$\r$\n"
  FileClose $9
  Pop $9
  FileOpen $9 "$TEMP\ident-hook.log" a
  FileWrite $9 "script written, running it$\r$\n"
  FileClose $9
  nsExec::ExecToLog 'cmd /c powershell -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "$TEMP\ident-migrate.ps1" >> "$TEMP\ident-ps.log" 2>&1'
  Pop $0
  FileOpen $9 "$TEMP\ident-hook.log" a
  FileWrite $9 "script returned $0$\r$\n"
  FileClose $9
  Delete "$TEMP\ident-migrate.ps1"
!macroend
