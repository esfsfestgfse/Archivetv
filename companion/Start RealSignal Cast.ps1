param([int]$Port=8787,[string]$DeviceAddress='192.168.1.99',[switch]$NoBrowser)
$ErrorActionPreference='Stop'
$nodeCommand=Get-Command node -ErrorAction SilentlyContinue
$nodePath=if($nodeCommand){$nodeCommand.Source}else{'C:\Program Files\WindowsApps\OpenAI.CodexPrimaryRuntime.v26-1130-87-0_26.1130.87.0_x64__3k8sg7r9htsxt\dependencies\node\bin\node.exe'}
if(-not(Test-Path -LiteralPath $nodePath)){throw 'Install Node.js 22 or later, then start RealSignal Cast again.'}
$dataDir=Join-Path $PSScriptRoot 'data'
New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
$base="http://127.0.0.1:$Port"
$ready=$false
try{$current=Invoke-RestMethod "$base/api/bootstrap" -TimeoutSec 2;$ready=$current.app -eq 'RealSignal Cast';if(-not$ready){throw 'Another app is using this port. Stop the previous Hub TV companion or use -Port with a free port.'}}catch{if($_.Exception.Message -like 'Another app*'){throw}}
if(-not$ready){
 $oldPort=$env:SIGNAL_CAST_PORT;$oldDevice=$env:SIGNAL_CAST_DEVICE
 try{
  $env:SIGNAL_CAST_PORT=[string]$Port
  if($PSBoundParameters.ContainsKey('DeviceAddress')){$env:SIGNAL_CAST_DEVICE=$DeviceAddress}
  $entry=Join-Path $PSScriptRoot 'server.cjs'
  $child=Start-Process -FilePath $nodePath -ArgumentList @("`"$entry`"") -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -RedirectStandardOutput (Join-Path $dataDir 'server.log') -RedirectStandardError (Join-Path $dataDir 'error.log') -PassThru
 }finally{$env:SIGNAL_CAST_PORT=$oldPort;$env:SIGNAL_CAST_DEVICE=$oldDevice}
 for($i=0;$i-lt 24;$i++){try{$current=Invoke-RestMethod "$base/api/bootstrap" -TimeoutSec 1;if($current.app-eq'RealSignal Cast'){$ready=$true;break}}catch{};Start-Sleep -Milliseconds 250}
 if(-not$ready){throw 'RealSignal Cast did not start. See data/error.log.'}
 Set-Content -LiteralPath (Join-Path $dataDir 'server.pid') -Value $child.Id
}
Write-Output "RealSignal Cast: $($current.settings.localUrl)"
if(-not$NoBrowser){Start-Process $base -WindowStyle Hidden}
