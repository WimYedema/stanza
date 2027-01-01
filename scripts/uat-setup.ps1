<#
  Sets up a fresh environment for an acceptance test by hand (`npm run uat`): builds and installs
  the extension, and copies the example projects technical-note, risk-register, classic-cover and
  imported-report and the docs project into a folder of their own, without their build output. It
  also makes the empty folders `new` and `first` for new projects, `other-files` with files and no
  project, and `samples`, the project of the acceptance test of 0.8.0 with its DOCX files built; the
  sample DOCX files of the Word spikes in `spike`; and a copy of imported-report under a new name
  each run, which counts as last opened with 0.6.0. Each run empties that folder and fills it again,
  so a test run can always start over. Nothing in the repository changes.
#>
param([string]$Folder = (Join-Path $env:USERPROFILE 'stanza-uat'))

$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
Set-Location $repo

Write-Host "Building and packaging the extension..."
npm run package
if ($LASTEXITCODE -ne 0) { throw 'npm run package failed; nothing was set up.' }

if ($null -eq (Get-Command code -ErrorAction SilentlyContinue)) {
  throw 'The command "code" is not found; run this from a terminal in VS Code.'
}
code --install-extension packages/vscode/stanza.vsix --force
if ($LASTEXITCODE -ne 0) { throw 'Installing the extension failed.' }

# Only a folder this script made, which holds the marker file, or an empty one is emptied. The
# folder itself stays, since VS Code may have it open, and the marker goes last, so that a run that
# stops halfway can be run again.
$marker = Join-Path $Folder '.stanza-uat'
if (Test-Path $Folder) {
  $inside = @(Get-ChildItem $Folder -Force)
  if ($inside.Count -gt 0 -and -not (Test-Path $marker)) {
    throw "$Folder exists but was not made by this script. Remove it yourself, or pass -Folder."
  }
  foreach ($item in $inside | Where-Object { $_.Name -ne '.stanza-uat' }) {
    try {
      Remove-Item $item.FullName -Recurse -Force
    } catch {
      throw "Could not remove $($item.FullName): a file in it is open, perhaps a DOCX in Word. Close it and run again."
    }
  }
} else {
  New-Item -ItemType Directory $Folder | Out-Null
}
Set-Content $marker 'Made by scripts/uat-setup.ps1, which empties this folder and fills it again.' -Encoding utf8

Copy-Item examples\technical-note (Join-Path $Folder 'technical-note') -Recurse
Copy-Item examples\risk-register (Join-Path $Folder 'risk-register') -Recurse
Copy-Item examples\classic-cover (Join-Path $Folder 'classic-cover') -Recurse
Copy-Item examples\imported-report (Join-Path $Folder 'imported-report') -Recurse
Copy-Item docs (Join-Path $Folder 'docs') -Recurse
New-Item -ItemType Directory (Join-Path $Folder 'new') | Out-Null
New-Item -ItemType Directory (Join-Path $Folder 'first') | Out-Null

# For the acceptance test of 0.8.0: a folder with files and no project (T-38), and the samples.
$other = Join-Path $Folder 'other-files'
New-Item -ItemType Directory $other | Out-Null
Set-Content (Join-Path $other 'notes.md') "# Pump notes`n`nThe pump runs at night." -Encoding ascii
Set-Content (Join-Path $other 'count.py') 'print(1 + 1)' -Encoding ascii
$samples = Join-Path $Folder 'samples'
Copy-Item fixtures\acceptance-0-8 $samples -Recurse

# A project that looks last opened with 0.6.0, for T-16 of the acceptance test of 0.7.0. The
# version that last said a document's new hints is kept in VS Code's state of the workspace, and a
# document with none counts as opened by 0.6.0. A folder with a new name each run has none. The table
# of its document has a hint that is new in 0.7.0 (B-412).
$old = "old-imported-report-$(Get-Date -Format 'yyyyMMdd-HHmmss')"
Copy-Item examples\imported-report (Join-Path $Folder $old) -Recurse

# No DOCX from before, so a build that writes nothing cannot look current; no reviews.
$copies = 'technical-note', 'risk-register', 'classic-cover', 'imported-report', 'docs', $old
foreach ($left in @($copies | ForEach-Object { "$_\build" }) + 'docs\reviews') {
  $path = Join-Path $Folder $left
  if (Test-Path $path) { Remove-Item $path -Recurse -Force }
}

# One Word document with every new look of 0.8.0, for T-60.
if (Test-Path (Join-Path $samples 'build')) { Remove-Item (Join-Path $samples 'build') -Recurse -Force }
node packages/cli/dist/main.js build $samples
if ($LASTEXITCODE -ne 0) { throw 'Building the samples of the acceptance test failed.' }

# The sample files of the Word spikes, T-22 and T-23 of the acceptance test of 0.7.0.
node scripts/spike-samples.mjs (Join-Path $Folder 'spike')
if ($LASTEXITCODE -ne 0) { throw 'Making the samples of the Word spikes failed.' }

Write-Host ""
Write-Host "Ready in $Folder"
Write-Host "Reload VS Code (Ctrl+Shift+P, Developer: Reload Window), then open the folder a test names."
