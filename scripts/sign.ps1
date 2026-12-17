# Code signing of one file – called by the release workflow (Tauri bundle.windows.signCommand) and by hand:
#   pwsh scripts/sign.ps1 <file>
# Which service signs is chosen by the repository secrets (set them in GitHub → Settings → Secrets → Actions):
#   Azure Artifact Signing:  AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET, AZURE_SIGN_ENDPOINT,
#                            AZURE_SIGN_ACCOUNT, AZURE_SIGN_PROFILE
#   Own certificate (.pfx):  SIGN_PFX_BASE64 (the .pfx as base64), SIGN_PFX_PASSWORD
# Without any of them the file stays unsigned (a warning, not an error) – the build works the same.
param([Parameter(Mandatory)][string]$File)
$ErrorActionPreference = 'Stop'
$stamp = 'http://timestamp.digicert.com'
$signtool = { Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin" -Recurse -Filter signtool.exe | Where-Object FullName -match 'x64' | Select-Object -Last 1 -ExpandProperty FullName }

if ($env:AZURE_SIGN_ACCOUNT -and $env:AZURE_CLIENT_SECRET) {
  # signtool + the Artifact Signing dlib (dotnet tool "Microsoft.ArtifactSigning.Client" / NuGet, see README "Code signing")
  $dlib = $env:AZURE_SIGN_DLIB
  if (-not $dlib -or -not (Test-Path $dlib)) { throw 'AZURE_SIGN_DLIB must point to Azure.CodeSigning.Dlib.dll' }
  $meta = Join-Path $env:RUNNER_TEMP 'sign-metadata.json'
  @{ Endpoint = $env:AZURE_SIGN_ENDPOINT; CodeSigningAccountName = $env:AZURE_SIGN_ACCOUNT; CertificateProfileName = $env:AZURE_SIGN_PROFILE } | ConvertTo-Json | Set-Content $meta
  & (& $signtool) sign /v /fd SHA256 /tr 'http://timestamp.acs.microsoft.com' /td SHA256 /dlib $dlib /dmdf $meta $File
  if ($LASTEXITCODE) { throw "signing failed: $File" }
}
elseif ($env:SIGN_PFX_BASE64) {
  $pfx = Join-Path ($env:RUNNER_TEMP ?? $env:TEMP) 'sign.pfx'
  [IO.File]::WriteAllBytes($pfx, [Convert]::FromBase64String($env:SIGN_PFX_BASE64))
  try {
    & (& $signtool) sign /fd SHA256 /f $pfx /p $env:SIGN_PFX_PASSWORD /tr $stamp /td SHA256 $File
    if ($LASTEXITCODE) { throw "signing failed: $File" }
  } finally { Remove-Item $pfx -Force -ErrorAction SilentlyContinue }
}
else { Write-Warning "no signing secrets – $File stays unsigned" }
