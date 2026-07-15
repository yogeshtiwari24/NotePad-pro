<#
.SYNOPSIS
    Build, package and install Notepad Mode Pro STRICTLY into a single VS Code
    profile - nothing touches your Default / dev profile.

.DESCRIPTION
    Everything here is scoped with `code --profile "<name>"`, so the extension,
    its companion extensions (theme, icons, spell-check) and all settings live in
    that one profile only. The profile is created first if it does not exist
    (`--install-extension` cannot create a profile; opening a folder with
    `--profile` can).

.EXAMPLE
    ./build/install.ps1
    ./build/install.ps1 -ProfileName "Notepad" -NotesFolder "D:\notes"
    ./build/install.ps1 -SkipCompanions
#>
[CmdletBinding()]
param(
    # The dedicated profile everything is installed into. Never use "Default".
    [string]$ProfileName = "Notepad",
    # A folder to open when creating the profile (also handy as your notebook).
    [string]$NotesFolder = (Join-Path $HOME "Notes"),
    # Skip installing the theme / icon / spell-check companions.
    [switch]$SkipCompanions,
    # Only build the .vsix (do not touch any profile). Handy for sharing the file.
    [switch]$PackageOnly
)

$ErrorActionPreference = "Stop"

if ($ProfileName -eq "Default") {
    throw "Refusing to install into the Default profile. Pick a dedicated profile name."
}

$projectDir = Split-Path -Parent $PSScriptRoot
Set-Location $projectDir

function Require-Command($name) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
        throw "'$name' is not on PATH. Install it / add it and retry."
    }
}
Require-Command node
if (-not $PackageOnly) {
    Require-Command code
}

# --- 1. Build ------------------------------------------------------------------
Write-Host "==> Building (node build/build.js)" -ForegroundColor Cyan
node build/build.js
if ($LASTEXITCODE -ne 0) { throw "Build failed." }

# --- 2. Read package metadata --------------------------------------------------
$pkg = Get-Content (Join-Path $projectDir "package.json") -Raw | ConvertFrom-Json
$version   = $pkg.version
$publisher = $pkg.publisher
$name      = $pkg.name
$extId     = "$publisher.$name"
$vsix      = Join-Path $projectDir "$name-$version.vsix"

# --- 3. Package the .vsix (hand-rolled zip, no vsce needed) ---------------------
Write-Host "==> Packaging $name-$version.vsix" -ForegroundColor Cyan
$stage = Join-Path ([System.IO.Path]::GetTempPath()) ("npmp-" + [System.Guid]::NewGuid().ToString("N"))
$extDir = Join-Path $stage "extension"
New-Item -ItemType Directory -Path $extDir -Force | Out-Null

# Extension payload: package.json + docs + compiled JS + media (no sources/maps).
Copy-Item (Join-Path $projectDir "package.json") $extDir
foreach ($doc in @("README.md", "CHANGELOG.md", "INSTALL.md")) {
    $p = Join-Path $projectDir $doc
    if (Test-Path $p) { Copy-Item $p $extDir }
}
New-Item -ItemType Directory -Path (Join-Path $extDir "out") -Force | Out-Null
Get-ChildItem (Join-Path $projectDir "out") -Filter *.js | Copy-Item -Destination (Join-Path $extDir "out")
if (Test-Path (Join-Path $projectDir "media")) {
    Copy-Item (Join-Path $projectDir "media") $extDir -Recurse
}

# extension.vsixmanifest (built from package.json so version/publisher stay in sync).
$descr = [System.Security.SecurityElement]::Escape($pkg.description)
$manifest = @"
<?xml version="1.0" encoding="utf-8"?>
<PackageManifest Version="2.0.0" xmlns="http://schemas.microsoft.com/developer/vsx-schema/2011" xmlns:d="http://schemas.microsoft.com/developer/vsx-schema-design/2011">
  <Metadata>
    <Identity Language="en-US" Id="$name" Version="$version" Publisher="$publisher" />
    <DisplayName>$($pkg.displayName)</DisplayName>
    <Description xml:space="preserve">$descr</Description>
    <Tags>notepad,notes,plaintext</Tags>
    <Categories>Other</Categories>
    <GalleryFlags>Public</GalleryFlags>
    <Properties>
      <Property Id="Microsoft.VisualStudio.Code.Engine" Value="$($pkg.engines.vscode)" />
    </Properties>
  </Metadata>
  <Installation>
    <InstallationTarget Id="Microsoft.VisualStudio.Code" />
  </Installation>
  <Dependencies />
  <Assets>
    <Asset Type="Microsoft.VisualStudio.Code.Manifest" Path="extension/package.json" Addressable="true" />
  </Assets>
</PackageManifest>
"@
$utf8 = New-Object System.Text.UTF8Encoding($false)
[System.IO.File]::WriteAllText((Join-Path $stage "extension.vsixmanifest"), $manifest, $utf8)

$contentTypes = @"
<?xml version="1.0" encoding="utf-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="json" ContentType="application/json" />
  <Default Extension="js" ContentType="application/javascript" />
  <Default Extension="md" ContentType="text/markdown" />
  <Default Extension="txt" ContentType="text/plain" />
  <Default Extension="svg" ContentType="image/svg+xml" />
  <Default Extension="png" ContentType="image/png" />
</Types>
"@
[System.IO.File]::WriteAllText((Join-Path $stage "[Content_Types].xml"), $contentTypes, $utf8)

if (Test-Path $vsix) { Remove-Item $vsix -Force }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[System.IO.Compression.ZipFile]::CreateFromDirectory($stage, $vsix)
Remove-Item $stage -Recurse -Force
Write-Host "    -> $vsix" -ForegroundColor DarkGray

if ($PackageOnly) {
    Write-Host ""
    Write-Host "Packaged only. Share this file: $vsix" -ForegroundColor Green
    return
}

# --- 4. Ensure the profile exists (opening a folder with --profile creates it) --
Write-Host "==> Ensuring profile '$ProfileName' exists" -ForegroundColor Cyan
if (-not (Test-Path $NotesFolder)) { New-Item -ItemType Directory -Path $NotesFolder -Force | Out-Null }
# This launches a window in the profile, creating it if missing. Harmless if it
# already exists. We give VS Code a moment to register a freshly-created profile.
Start-Process code -ArgumentList @("--profile", $ProfileName, "`"$NotesFolder`"")
Start-Sleep -Seconds 5

# --- 5. Install companions + the extension, all scoped to the profile ----------
if (-not $SkipCompanions) {
    $companions = @(
        "zhuangtongfa.material-theme",
        "pkief.material-icon-theme",
        "streetsidesoftware.code-spell-checker"
    )
    foreach ($id in $companions) {
        Write-Host "==> Installing companion $id -> profile '$ProfileName'" -ForegroundColor Cyan
        code --profile $ProfileName --install-extension $id --force
    }
}

Write-Host "==> Installing $extId -> profile '$ProfileName'" -ForegroundColor Cyan
code --profile $ProfileName --install-extension $vsix --force
if ($LASTEXITCODE -ne 0) {
    throw "Install failed. If it said the profile was not found, it was not created yet - re-run the script."
}

Write-Host ""
Write-Host "Done. Everything is installed in the '$ProfileName' profile only." -ForegroundColor Green
Write-Host "In that VS Code window: Command Palette -> 'Developer: Reload Window'," -ForegroundColor Green
Write-Host "then click 'Apply' on the one-time Notepad-look prompt." -ForegroundColor Green
