<#
.SYNOPSIS
  Optimizes ALL .glb files inside public\models\ in-place (with automatic backup!)
  so your 2+ GB of raw 4K models run smoothly at 60 FPS in the browser with CRISP 2K/4K textures!

.EXAMPLE
  powershell -ExecutionPolicy Bypass -File .\optimize-my-world-2k.ps1
  powershell -ExecutionPolicy Bypass -File .\optimize-my-world-2k.ps1 -TextureSize 4096
#>
param(
    [ValidateSet(2048, 4096)]
    [int]$TextureSize = 2048
)

$ErrorActionPreference = "Continue"
$env:NODE_OPTIONS = "--max-old-space-size=8192"

if (!(Get-Command gltf-transform -ErrorAction SilentlyContinue)) {
    Write-Host "Installing @gltf-transform/cli..." -ForegroundColor Yellow
    npm install -g @gltf-transform/cli
}

$modelsRoot = Join-Path $PSScriptRoot "public\models"
$backupRoot = Join-Path $PSScriptRoot "public\models-raw-backup"

if (!(Test-Path $backupRoot)) {
    Write-Host "Creating one-time backup of your untouched raw models in public\models-raw-backup ..." -ForegroundColor Cyan
    Copy-Item -Path $modelsRoot -Destination $backupRoot -Recurse -Force
}

$files = Get-ChildItem -Path $modelsRoot -Recurse -Filter *.glb
Write-Host "`n=== OPTIMIZING $($files.Count) MODELS TO CRISP ${TextureSize}px HD ===" -ForegroundColor Cyan

foreach ($f in $files) {
    $rel = $f.FullName.Substring($modelsRoot.Length + 1)
    $mb = [math]::Round($f.Length / 1MB, 1)
    $isRigged = $rel -match '^(characters|animals)\\'
    $tmp = "$($f.FullName).tmp.glb"

    if ($isRigged) {
        # Rigged Characters & Animals: NEVER simplify! Keep 100% intact bones & animations + crisp 2K/4K WebP!
        Write-Host "[RIGGED ${TextureSize}px] $rel ($mb MB)..." -ForegroundColor Green
        gltf-transform optimize "$($f.FullName)" "$tmp" --compress false --simplify false --texture-compress webp --texture-size $TextureSize
    }
    elseif ($mb -ge 80) {
        # Giant 2M-8M tri raw buildings/trees/gazebo: safe Draco + clean decimation to ~2% + crisp 2K/4K WebP!
        Write-Host "[HEAVY STATIC ${TextureSize}px] $rel ($mb MB)..." -ForegroundColor Yellow
        gltf-transform optimize "$($f.FullName)" "$tmp" --compress draco --simplify true --simplify-ratio 0.015 --simplify-error 0.008 --texture-compress webp --texture-size $TextureSize
        if ($LASTEXITCODE -ne 0 -or !(Test-Path $tmp)) {
            Write-Host "  Retrying Draco-only..." -ForegroundColor DarkYellow
            gltf-transform optimize "$($f.FullName)" "$tmp" --compress draco --simplify false --texture-compress webp --texture-size $TextureSize
        }
    }
    elseif ($mb -ge 25) {
        # Medium 400k-2M tri static models: safe Draco + light 6% decimation + crisp 2K/4K WebP!
        Write-Host "[MEDIUM STATIC ${TextureSize}px] $rel ($mb MB)..." -ForegroundColor Cyan
        gltf-transform optimize "$($f.FullName)" "$tmp" --compress draco --simplify true --simplify-ratio 0.06 --simplify-error 0.005 --texture-compress webp --texture-size $TextureSize
        if ($LASTEXITCODE -ne 0 -or !(Test-Path $tmp)) {
            gltf-transform optimize "$($f.FullName)" "$tmp" --compress draco --simplify false --texture-compress webp --texture-size $TextureSize
        }
    }
    else {
        # Light static props (<25 MB): Draco + crisp 2K/4K WebP, ZERO simplify!
        Write-Host "[LIGHT STATIC ${TextureSize}px] $rel ($mb MB)..." -ForegroundColor Gray
        gltf-transform optimize "$($f.FullName)" "$tmp" --compress draco --simplify false --texture-compress webp --texture-size $TextureSize
    }

    if (Test-Path $tmp) {
        Move-Item -Force "$tmp" "$($f.FullName)"
        $newMb = [math]::Round((Get-Item $f.FullName).Length / 1MB, 2)
        Write-Host "   -> $newMb MB" -ForegroundColor DarkGray
    }
}

$tot = (Get-ChildItem $modelsRoot -Recurse -Filter *.glb | Measure-Object Length -Sum).Sum / 1MB
Write-Host ("`nALL DONE! Total live models size: {0:N2} MB (Crisp ${TextureSize}px HD!)" -f $tot) -ForegroundColor Green
Write-Host "Now run: npm run dev  -> open http://localhost:5173 !" -ForegroundColor Cyan
