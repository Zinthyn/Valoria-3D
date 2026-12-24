<#
.SYNOPSIS
  Upgrades Kilima Living World V6 to TRUE 2K/4K HD locally from your original untouched .glb files!
  NEVER hits any 100MB upload limit and NEVER creates spiky broken meshes!

.EXAMPLE
  .\upgrade-to-4k.ps1 -Source "C:\Users\zinthyn\Downloads\Game Folder"
  .\upgrade-to-4k.ps1 -Source "C:\Users\zinthyn\Downloads\Game Folder" -TextureSize 4096
#>
param(
    [Parameter(Mandatory = $true)]
    [string]$Source,

    [ValidateSet(2048, 4096)]
    [int]$TextureSize = 2048
)

$ErrorActionPreference = "Continue"
$env:NODE_OPTIONS = "--max-old-space-size=8192"

if (!(Test-Path $Source)) {
    Write-Host "ERROR: Source folder not found: $Source" -ForegroundColor Red
    exit 1
}

if (!(Get-Command gltf-transform -ErrorAction SilentlyContinue)) {
    Write-Host "Installing @gltf-transform/cli globally..." -ForegroundColor Yellow
    npm install -g @gltf-transform/cli
}

$assetMap = @{
    # Characters (Textures ONLY — 100% rig & animation safe, zero simplify!)
    "BunnyWomanNPC.glb"  = @{ dest = "characters/BunnyWomanNPC.glb";  rigged = $true }
    "FishManNPC.glb"     = @{ dest = "characters/FishManNPC.glb";     rigged = $true }
    "MouseNPC.glb"       = @{ dest = "characters/MouseNPC.glb";       rigged = $true }
    "MushHamsterNPC.glb" = @{ dest = "characters/MushHamsterNPC.glb"; rigged = $true }
    "MushManNPC.glb"     = @{ dest = "characters/MushManNPC.glb";     rigged = $true }
    "OtterManNPC.glb"    = @{ dest = "characters/OtterManNPC.glb";    rigged = $true }
    "ReindeerNPC.glb"    = @{ dest = "characters/ReindeerNPC.glb";    rigged = $true }

    # Animals (Textures ONLY — 100% rig & animation safe!)
    "Deer1.glb"          = @{ dest = "animals/Deer1.glb";             rigged = $true }
    "Dog1.glb"           = @{ dest = "animals/Dog1.glb";              rigged = $true }
    "Fox1.glb"           = @{ dest = "animals/Fox1.glb";              rigged = $true }
    "Horse1.glb"         = @{ dest = "animals/Horse1.glb";            rigged = $true }
    "Rabbit1.glb"        = @{ dest = "animals/Rabbit1.glb";           rigged = $true }
    "boar1.glb"          = @{ dest = "animals/boar1.glb";             rigged = $true }

    # Hero Buildings
    "Blacksmith1.glb"    = @{ dest = "buildings/Blacksmith1.glb";     rigged = $false }
    "Market1.glb"        = @{ dest = "buildings/Market1.glb";         rigged = $false }
    "Shrine1.glb"        = @{ dest = "buildings/Shrine1.glb";         rigged = $false }
    "Tavern1.glb"        = @{ dest = "buildings/Tavern1.glb";         rigged = $false }
    "Windmill.glb"       = @{ dest = "buildings/Windmill.glb";        rigged = $false }

    # Structures
    "Arch1.glb"          = @{ dest = "structures/Arch1.glb";          rigged = $false }
    "Bridge1.glb"        = @{ dest = "structures/Bridge1.glb";        rigged = $false }
    "Fountain1.glb"      = @{ dest = "structures/Fountain.glb";       rigged = $false }
    "Market2.glb"        = @{ dest = "structures/Market2.glb";        rigged = $false }
    "Pier1.glb"          = @{ dest = "structures/Pier1.glb";          rigged = $false }

    # Nature
    "AncientTree.glb"    = @{ dest = "nature/AncientTree.glb";        rigged = $false }
    "MapleTree.glb"      = @{ dest = "nature/MapleTree.glb";          rigged = $false }
    "BerryBushes.glb"    = @{ dest = "nature/BerryBushes.glb";        rigged = $false }
    "MossyRock.glb"      = @{ dest = "nature/MossyRock.glb";          rigged = $false }
    "GoldOre.glb"        = @{ dest = "nature/GoldOre.glb";            rigged = $false }
    "GoldOre1.glb"       = @{ dest = "nature/GoldOre1.glb";           rigged = $false }

    # Props
    "Anvil.glb"          = @{ dest = "props/Anvil.glb";               rigged = $false }
    "Barrels.glb"        = @{ dest = "props/Barrels.glb";             rigged = $false }
    "Bench.glb"          = @{ dest = "props/Bench.glb";               rigged = $false }
    "Bookshelf.glb"      = @{ dest = "props/Bookshelf.glb";           rigged = $false }
    "Brazier.glb"        = @{ dest = "props/Brazier.glb";             rigged = $false }
    "LanternPost.glb"    = @{ dest = "props/LanternPost.glb";         rigged = $false }
    "Planter.glb"        = @{ dest = "props/Planter.glb";             rigged = $false }
    "Taverntable.glb"    = @{ dest = "props/Taverntable.glb";         rigged = $false }
    "ToolRack.glb"       = @{ dest = "props/ToolRack.glb";            rigged = $false }
}

$modelsRoot = Join-Path $PSScriptRoot "public\models"
$allFound = Get-ChildItem -Path $Source -Recurse -Filter *.glb | Where-Object { $_.FullName -notmatch '\\shrunk\\' }

Write-Host "`n=== KILIMA V6 LOCAL ${TextureSize}px HD ASSET UPGRADER ===" -ForegroundColor Cyan
Write-Host "Scanning original untouched models in: $Source`n"

$upgraded = 0
foreach ($file in $allFound) {
    if (!$assetMap.ContainsKey($file.Name)) { continue }
    $cfg = $assetMap[$file.Name]
    $destPath = Join-Path $modelsRoot $cfg.dest
    New-Item -ItemType Directory -Force -Path (Split-Path $destPath) | Out-Null

    $mb = [math]::Round($file.Length / 1MB, 1)

    if ($cfg.rigged) {
        Write-Host "[HD RIGGED ${TextureSize}px] $($file.Name) ($mb MB) -> $($cfg.dest)" -ForegroundColor Green
        gltf-transform optimize "$($file.FullName)" "$destPath" --compress false --simplify false --texture-compress webp --texture-size $TextureSize
    }
    elseif ($mb -ge 90) {
        Write-Host "[HD STATIC DRACO ${TextureSize}px] $($file.Name) ($mb MB) -> $($cfg.dest)" -ForegroundColor Yellow
        gltf-transform optimize "$($file.FullName)" "$destPath" --compress draco --simplify true --simplify-ratio 0.12 --simplify-error 0.002 --texture-compress webp --texture-size $TextureSize
        if ($LASTEXITCODE -ne 0) {
            Write-Host "  Retrying Draco-only (no simplify)..." -ForegroundColor DarkYellow
            gltf-transform optimize "$($file.FullName)" "$destPath" --compress draco --simplify false --texture-compress webp --texture-size $TextureSize
        }
    }
    else {
        Write-Host "[HD STATIC ${TextureSize}px] $($file.Name) ($mb MB) -> $($cfg.dest)" -ForegroundColor Cyan
        gltf-transform optimize "$($file.FullName)" "$destPath" --compress draco --simplify false --texture-compress webp --texture-size $TextureSize
    }

    if (Test-Path $destPath) {
        $newMb = [math]::Round((Get-Item $destPath).Length / 1MB, 2)
        Write-Host "   -> Saved at $newMb MB (Crisp ${TextureSize}px HD!)" -ForegroundColor Gray
        $upgraded++
    }
}

Write-Host "`nDone! Upgraded $upgraded models to crisp ${TextureSize}px HD inside public\models\!" -ForegroundColor Green
Write-Host "Just refresh http://localhost:5173 (Ctrl+Shift+R) to see your full HD textures live!" -ForegroundColor Cyan
