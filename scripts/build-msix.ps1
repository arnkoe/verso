# Fabrique le paquet MSIX de Verso pour le Microsoft Store.
#
# Prérequis : l'exécutable du build Store, produit par
#   npm run build -- --no-bundle --features store
# et le Windows SDK (makeappx.exe), présent sur les runners windows-latest.
#
# Les trois paramètres viennent de Partner Center, page « Identité du produit ».
# Le paquet sort NON signé : le Store le signe lui-même à la publication. Il ne
# peut donc pas être installé tel quel par double-clic.
param(
  [Parameter(Mandatory = $true)][string]$IdentityName,
  [Parameter(Mandatory = $true)][string]$Publisher,
  [Parameter(Mandatory = $true)][string]$PublisherDisplayName
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$tauri = Join-Path $root 'src-tauri'
$out = Join-Path $tauri 'target\msix'
$stage = Join-Path $out 'stage'

# Le Store exige une version à quatre nombres dont le dernier vaut 0.
$version = (Get-Content (Join-Path $tauri 'tauri.conf.json') -Raw | ConvertFrom-Json).version
$msixVersion = "$version.0"

$exe = Join-Path $tauri 'target\release\verso.exe'
if (-not (Test-Path $exe)) { throw "Introuvable : $exe (lancer le build Store d'abord)" }

if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage | Out-Null
Copy-Item $exe $stage

# Sous Windows, resource_dir() est le dossier de l'exécutable : on reproduit la
# disposition de bundle.resources (tauri.conf.json) à côté de verso.exe.
foreach ($pattern in @('resources\bibles\*.json', 'resources\images\*.png', 'resources\songbooks\*.json')) {
  $dest = Join-Path $stage (Split-Path -Parent $pattern)
  New-Item -ItemType Directory -Path $dest -Force | Out-Null
  Copy-Item (Join-Path $tauri $pattern) $dest
}

# Logos référencés par le manifeste (générés par `tauri icon`).
$assets = Join-Path $stage 'Assets'
New-Item -ItemType Directory -Path $assets | Out-Null
foreach ($logo in @('StoreLogo.png', 'Square44x44Logo.png', 'Square150x150Logo.png')) {
  Copy-Item (Join-Path $tauri "icons\$logo") $assets
}

$manifest = Get-Content (Join-Path $tauri 'msix\AppxManifest.xml') -Raw
$manifest = $manifest.Replace('{{IDENTITY_NAME}}', [System.Security.SecurityElement]::Escape($IdentityName))
$manifest = $manifest.Replace('{{PUBLISHER}}', [System.Security.SecurityElement]::Escape($Publisher))
$manifest = $manifest.Replace('{{PUBLISHER_DISPLAY_NAME}}', [System.Security.SecurityElement]::Escape($PublisherDisplayName))
$manifest = $manifest.Replace('{{VERSION}}', $msixVersion)
Set-Content -Path (Join-Path $stage 'AppxManifest.xml') -Value $manifest -Encoding utf8

# makeappx.exe : version la plus récente du Windows SDK installé.
$makeappx = Get-ChildItem "${env:ProgramFiles(x86)}\Windows Kits\10\bin\*\x64\makeappx.exe" |
  Sort-Object { [version]$_.Directory.Parent.Name } |
  Select-Object -Last 1
if (-not $makeappx) { throw 'makeappx.exe introuvable : installer le Windows SDK' }

$package = Join-Path $out "Verso_${msixVersion}_x64.msix"
& $makeappx.FullName pack /o /d $stage /p $package
if ($LASTEXITCODE -ne 0) { throw "makeappx a échoué ($LASTEXITCODE)" }
Write-Host "Paquet créé : $package"
