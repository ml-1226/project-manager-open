# Point the Desktop, Start menu and taskbar shortcuts of Project Manager to the exe that is running ($env:PM_EXE);
# create the Desktop and Start menu ones when there is none.
$ErrorActionPreference = 'Stop'
$exe = $env:PM_EXE
$sh = New-Object -ComObject WScript.Shell
$desktop = [Environment]::GetFolderPath('Desktop')
$menu = [Environment]::GetFolderPath('Programs')
$pins = Join-Path $env:APPDATA 'Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar'
function Set-Target($lnk) {
  $s = $sh.CreateShortcut($lnk)
  $s.TargetPath = $exe
  $s.WorkingDirectory = Split-Path $exe
  $s.IconLocation = "$exe,0"
  $s.Save()
}
foreach ($dir in $desktop, $menu, $pins) {
  $mine = 0
  foreach ($f in Get-ChildItem -LiteralPath $dir -Filter *.lnk -ErrorAction SilentlyContinue) {
    $to = $sh.CreateShortcut($f.FullName).TargetPath
    if ($to -and [IO.Path]::GetFileName($to) -match '^Project[ .]?Manager( ?\(\d+\))?\.exe$') {
      if ($to -ne $exe) { Set-Target $f.FullName }
      $mine++
    }
  }
  if (-not $mine -and $dir -ne $pins) { Set-Target (Join-Path $dir 'Project Manager.lnk') }
}
