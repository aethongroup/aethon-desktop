# What Windows itself knows about contacts.
#
# The People app and Outlook write to the WinRT contact store, and a desktop app
# can read it with AllContactsReadOnly. On a fresh machine the store is empty or
# absent; both are answers, and this script says which one it got instead of
# failing silently.
param(
  [string]$Mode = 'list'
)
$ErrorActionPreference = 'Stop'
try {
  Add-Type -AssemblyName System.Runtime.WindowsRuntime | Out-Null
  $null = [Windows.ApplicationModel.Contacts.ContactManager, Windows.ApplicationModel.Contacts, ContentType = WindowsRuntime]
  $null = [Windows.Foundation.IAsyncOperation`1, Windows.Foundation, ContentType = WindowsRuntime]

  $asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
      $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
    })[0]
  if (-not $asTaskGeneric) {
    @{ ok = $false; reason = 'no_async_bridge'; error = 'AsTask not found in System.Runtime.WindowsRuntime' } | ConvertTo-Json -Compress
    exit 0
  }
  function Await($op, $resultType) {
    $asTask = $asTaskGeneric.MakeGenericMethod($resultType)
    $task = $asTask.Invoke($null, @($op))
    if (-not $task.Wait(8000)) { throw 'contact_store_timeout' }
    return $task.Result
  }

  $access = [Windows.ApplicationModel.Contacts.ContactStoreAccessType]::AllContactsReadOnly
  $store = Await ([Windows.ApplicationModel.Contacts.ContactManager]::RequestStoreAsync($access)) ([Windows.ApplicationModel.Contacts.ContactStore])
  if (-not $store) {
    @{ ok = $false; reason = 'no_store'; error = 'RequestStoreAsync returned null' } | ConvertTo-Json -Compress
    exit 0
  }
  $list = Await ($store.FindContactsAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.ApplicationModel.Contacts.Contact]])
  $out = @()
  if ($list) {
    foreach ($c in $list) {
      $phones = @()
      if ($c.Phones) { foreach ($p in $c.Phones) { if ($p.Number) { $phones += [string]$p.Number } } }
      $emails = @()
      if ($c.Emails) { foreach ($e in $c.Emails) { if ($e.Address) { $emails += [string]$e.Address } } }
      $out += @{ name = [string]$c.DisplayName; phones = $phones; emails = $emails }
      if ($out.Count -ge 500) { break }
    }
  }
  @{ ok = $true; count = $out.Count; contacts = $out; source = 'windows_contacts' } | ConvertTo-Json -Compress -Depth 6
} catch {
  @{ ok = $false; reason = 'contacts_unavailable'; error = $_.Exception.Message } | ConvertTo-Json -Compress
}
