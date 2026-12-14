$ErrorActionPreference='Stop'
$record=Join-Path $PSScriptRoot 'data\server.pid'
if(-not(Test-Path -LiteralPath $record)){Write-Output 'No RealSignal Cast process is recorded.';return}
$savedPid=[int](Get-Content -LiteralPath $record -Raw).Trim()
$expected=Join-Path $PSScriptRoot 'server.cjs'
$candidate=Get-CimInstance Win32_Process -Filter "ProcessId = $savedPid"
if($candidate -and $candidate.CommandLine.Contains($expected)){Stop-Process -Id $savedPid;Remove-Item -LiteralPath $record;Write-Output 'Stopped RealSignal Cast.'}else{Write-Output 'The recorded process is not this companion. Nothing was stopped.'}
