# Builds the fork and packs it, with the Dockerfile, into actual-nexi.tar.gz.
# -SkipBuild packs what was built last.
param([switch]$SkipBuild)
$ErrorActionPreference = 'Stop'

$root = Split-Path $PSScriptRoot
$staging = Join-Path $PSScriptRoot 'out'
$archive = Join-Path $PSScriptRoot 'actual-nexi.tar.gz'
$yarn = Join-Path $root '.yarn/releases/yarn-4.17.1.cjs'

Push-Location $root
try {
  if (-not $SkipBuild) {
    # The same translations as in the official build
    if (-not (Test-Path packages/desktop-client/locale)) {
      git clone --depth 1 https://github.com/actualbudget/translations packages/desktop-client/locale
      if ($LASTEXITCODE) { throw 'Downloading the translations failed' }
      node packages/desktop-client/bin/remove-untranslated-languages
    }
    $env:NODE_OPTIONS = '--max_old_space_size=8192'
    node $yarn lage build:browser --to=@actual-app/web
    if ($LASTEXITCODE) { throw 'The web build failed' }
    node $yarn workspace @actual-app/sync-server build
    if ($LASTEXITCODE) { throw 'The server build failed' }
  }

  # The type check writes its own files into the server build, which would break the image
  if (Test-Path packages/sync-server/build/src) { throw 'The server build was overwritten by the type check. Run this again without -SkipBuild.' }

  if (Test-Path $staging) { Remove-Item $staging -Recurse -Force }
  New-Item -ItemType Directory $staging | Out-Null
  Copy-Item packages/desktop-client/build "$staging/web" -Recurse
  Copy-Item packages/sync-server/build "$staging/server" -Recurse
  Get-ChildItem $staging -Recurse -File -Filter *.map | Remove-Item
  Copy-Item "$PSScriptRoot/Dockerfile" $staging

  tar -czf $archive -C $staging .
  if ($LASTEXITCODE) { throw 'Packing failed' }
  Remove-Item $staging -Recurse -Force
  Write-Output "Created $archive"
} finally {
  Pop-Location
}
