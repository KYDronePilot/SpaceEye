<#
.SYNOPSIS
  Checks whether SmartScreen still warns about an installer, by opening it the way Explorer does.

.DESCRIPTION
      .\scripts\checkSmartScreen.ps1 -Path <installer> -KnownGoodPath <trusted exe> -Open

  It is made for a build machine: SmartScreen only looks at a file as it is opened, so once the
  installer is trusted, this starts it. So it does nothing unless it is given -Open.

  Each file is marked as downloaded from the internet and opened. SmartScreen writes its verdict to
  its event log, and holds back the files it would warn about until someone answers the prompt.

  Two other files are opened first: one known to be trusted, and one built on the spot, which can't
  be. Unless SmartScreen tells those apart, its verdict on the installer is not used.

  Microsoft Defender's MpQueryFileTrustByHandle2 can answer without opening the file, but it is not
  the same answer: in December 2026 it had no trust in the installer of SpaceEye 1.2.1, which
  SmartScreen let through without a warning.

.NOTES
  Needs Windows PowerShell 5.1 (powershell.exe, not pwsh), to build the new file, and an
  administrator, to turn on the event log.

  Ends with an error if the installer is rated malicious, or if there is no verdict to go by.
#>
[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][string]$Path,
    [Parameter(Mandatory = $true)][string]$KnownGoodPath,
    # Where the files are marked as downloaded from. It is the same for all of them, so that only the
    # files themselves can make a difference.
    [string]$SourceUrl = 'about:internet',
    [int]$Attempts = 3,
    [int]$TimeoutSeconds = 30,
    [switch]$Open
)

$ErrorActionPreference = 'Stop'

$EventLog = 'Microsoft-Windows-SmartScreen/Debug'
$VerdictEventId = 1000

# Build a program that has never been seen anywhere.
function New-UnknownExe {
    $name = 'New' + [guid]::NewGuid().ToString('N')
    $file = Join-Path ([IO.Path]::GetTempPath()) "$name.exe"
    Add-Type -OutputAssembly $file -OutputType ConsoleApplication -TypeDefinition `
        "public static class $name { public static void Main() { System.Console.WriteLine(`"$name`"); } }"
    return $file
}

# Find the verdict that SmartScreen logged on a file, if it has: Allowed, Untrusted or Malicious.
function Find-Verdict {
    param([string]$FileName, [datetime]$Since)
    $entries = Get-WinEvent -LogName $EventLog -Oldest -ErrorAction SilentlyContinue |
        Where-Object { $_.Id -eq $VerdictEventId -and $_.TimeCreated -ge $Since }
    foreach ($entry in $entries) {
        $data = @{}
        foreach ($item in ([xml]$entry.ToXml()).Event.EventData.Data) { $data[$item.Name] = $item.'#text' }
        if ((Split-Path $data.FilePath -Leaf) -eq $FileName) { return $data.Experience }
    }
}

# Open a file and get SmartScreen's verdict on it, or 'None' if it doesn't give one, as when it can't
# reach Microsoft.
function Get-Verdict {
    param([string]$File)
    $name = Split-Path $File -Leaf
    for ($attempt = 1; $attempt -le $Attempts; $attempt++) {
        Set-Content -LiteralPath $File -Stream Zone.Identifier `
            -Value "[ZoneTransfer]`r`nZoneId=3`r`nHostUrl=$SourceUrl"

        # Opening a file waits for the prompt to be answered, so leave that to another process
        $started = Get-Date
        $env:FILE_TO_OPEN = $File
        $opener = Start-Process powershell.exe -PassThru -WindowStyle Hidden `
            -ArgumentList '-NoProfile -Command "Start-Process -FilePath $env:FILE_TO_OPEN"'
        $verdict = $null
        while (-not $verdict -and ((Get-Date) - $started).TotalSeconds -lt $TimeoutSeconds) {
            Start-Sleep -Seconds 1
            $verdict = Find-Verdict -FileName $name -Since $started
        }

        # Close the prompt, or the program if it was let through
        if ($verdict -eq 'Allowed') { $opener.WaitForExit(10000) | Out-Null }
        $opener | Stop-Process -Force -ErrorAction SilentlyContinue
        Get-CimInstance Win32_Process | Where-Object { $_.Name -in $name, 'smartscreen.exe' } |
            ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }

        if ($verdict) { return $verdict }
        Write-Host "No verdict on $name (attempt $attempt of $Attempts)"
    }
    return 'None'
}

if ($PSVersionTable.PSEdition -eq 'Core') { throw 'Run this with powershell.exe, not pwsh.' }
if (-not $Open) {
    throw 'This starts the installer if SmartScreen trusts it. Run it with -Open to go ahead.'
}

$installer = (Resolve-Path -LiteralPath $Path).ProviderPath
$sha256 = (Get-FileHash -LiteralPath $installer -Algorithm SHA256).Hash.ToLower()

wevtutil.exe set-log $EventLog /enabled:true /quiet:true
if ($LASTEXITCODE) { throw "Could not turn on the event log $EventLog." }

$verdicts = [ordered]@{}
$verdicts['Known to be trusted'] = Get-Verdict (Resolve-Path -LiteralPath $KnownGoodPath).ProviderPath
$verdicts['Never seen before'] = Get-Verdict (New-UnknownExe)
# Last, as it may install the app
$verdicts['Installer'] = Get-Verdict $installer

$result = 'INCONCLUSIVE'
if ($verdicts['Known to be trusted'] -eq 'Allowed' -and $verdicts['Never seen before'] -eq 'Untrusted') {
    switch ($verdicts['Installer']) {
        'Allowed' { $result = 'TRUSTED' }
        'Untrusted' { $result = 'NOT_YET' }
        'Malicious' { $result = 'FLAGGED' }
    }
}
$explanation = @{
    TRUSTED      = 'SmartScreen opens this installer without a warning.'
    NOT_YET      = 'SmartScreen still warns about this installer.'
    FLAGGED      = 'SmartScreen rates this installer as malicious.'
    INCONCLUSIVE = 'SmartScreen did not give the verdicts that this check relies on, so this says nothing about the installer.'
}[$result]

$report = @("### $result", '', $explanation, '', "- File: $(Split-Path $installer -Leaf)", "- SHA-256: $sha256",
    "- Windows: $((Get-CimInstance Win32_OperatingSystem).Caption)", '', '| File | Verdict |', '|---|---|')
foreach ($file in $verdicts.Keys) { $report += "| $file | $($verdicts[$file]) |" }
$report | Write-Host
if ($env:GITHUB_STEP_SUMMARY) { $report | Out-File $env:GITHUB_STEP_SUMMARY -Append -Encoding utf8 }
if ($env:GITHUB_OUTPUT) { "result=$result", "sha256=$sha256" | Out-File $env:GITHUB_OUTPUT -Append -Encoding ascii }

if ($result -in 'FLAGGED', 'INCONCLUSIVE') { exit 1 }
exit 0
