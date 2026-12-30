[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [string]$Tag,

    [ValidateSet("release", "debug")]
    [string]$Configuration = "release",

    [string]$OutputDir = "release-artifacts"
)

$ErrorActionPreference = "Stop"
Set-StrictMode -Version Latest
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Write-Utf8Text {
    param(
        [Parameter(Mandatory = $true)][string]$Path,
        [Parameter(Mandatory = $true)][string]$Text
    )
    [System.IO.File]::WriteAllText($Path, $Text, $utf8NoBom)
}

function Copy-RequiredFile {
    param(
        [Parameter(Mandatory = $true)][string]$Source,
        [Parameter(Mandatory = $true)][string]$Destination
    )
    if (-not (Test-Path -LiteralPath $Source -PathType Leaf)) {
        throw "找不到必需文件：$Source"
    }
    Copy-Item -LiteralPath $Source -Destination $Destination -Force
}

$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$normalizedTag = $Tag.Trim()
if ($normalizedTag -notmatch '^v(\d+\.\d+\.\d+)$') {
    throw "标签必须形如 vX.Y.Z，收到：$Tag"
}
$version = $Matches[1]

$package = Get-Content -LiteralPath (Join-Path $root "package.json") -Raw -Encoding UTF8 | ConvertFrom-Json
if ($package.version -ne $version) {
    throw "标签 $normalizedTag 与 package.json 版本 $($package.version) 不一致"
}

$targetDir = Join-Path $root "src-tauri/target/$Configuration"
$appExe = Join-Path $targetDir "anime-watchlist.exe"
if (-not (Test-Path -LiteralPath $appExe -PathType Leaf)) {
    throw "找不到应用可执行文件：$appExe。请先运行 npm run tauri build"
}

$distDir = Join-Path $root "src-tauri/dist"
if (-not (Test-Path -LiteralPath $distDir -PathType Container)) {
    throw "找不到前端产物目录：$distDir。请先运行 npm run tauri build"
}
$distIndex = Join-Path $distDir "index.html"
if (-not (Test-Path -LiteralPath $distIndex -PathType Leaf)) {
    throw "前端产物不完整，缺少：$distIndex"
}

$licenseFile = Join-Path $root "LICENSE"
if (-not (Test-Path -LiteralPath $licenseFile -PathType Leaf)) {
    throw "找不到许可证文件：$licenseFile"
}

$outPath = [System.IO.Path]::GetFullPath((Join-Path $root $OutputDir))
$rootWithSeparator = $root.TrimEnd([System.IO.Path]::DirectorySeparatorChar) + [System.IO.Path]::DirectorySeparatorChar
if (-not $outPath.StartsWith($rootWithSeparator, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "OutputDir 必须位于仓库目录内：$OutputDir"
}
if ($outPath.TrimEnd([System.IO.Path]::DirectorySeparatorChar) -eq $root.TrimEnd([System.IO.Path]::DirectorySeparatorChar)) {
    throw "OutputDir 不能是仓库根目录"
}
if (Test-Path -LiteralPath $outPath) {
    Remove-Item -LiteralPath $outPath -Recurse -Force
}
New-Item -ItemType Directory -Path $outPath | Out-Null

$portableFolderName = "anime-watchlist_$normalizedTag"
$zipName = "$portableFolderName.zip"
$portableRoot = Join-Path $outPath $portableFolderName
New-Item -ItemType Directory -Path $portableRoot | Out-Null

Copy-Item -LiteralPath $appExe -Destination (Join-Path $portableRoot "anime-watchlist.exe") -Force
Copy-Item -LiteralPath $distDir -Destination (Join-Path $portableRoot "dist") -Recurse -Force
Copy-RequiredFile -Source $licenseFile -Destination (Join-Path $portableRoot "LICENSE")

$usageText = @"
追番计划 $normalizedTag 便携版（Windows x64）

使用方法
1. 完整解压本文件夹到任意目录，保留同目录下的 dist 文件夹。
2. 双击 anime-watchlist.exe 运行，无需安装（支持 Windows 10 / 11）。

说明
- 绿色便携版：退出应用后用新版文件覆盖即可升级。
- 源代码采用 MIT License，见同目录 LICENSE。
"@
Write-Utf8Text -Path (Join-Path $portableRoot "使用说明.txt") -Text (($usageText -replace "`r`n", "`n").TrimEnd() + "`n")

$zipOut = Join-Path $outPath $zipName
Compress-Archive -LiteralPath $portableRoot -DestinationPath $zipOut -CompressionLevel Optimal
Remove-Item -LiteralPath $portableRoot -Recurse -Force

$hash = (Get-FileHash -LiteralPath $zipOut -Algorithm SHA256).Hash.ToLowerInvariant()
Write-Utf8Text -Path (Join-Path $outPath "SHA256SUMS.txt") -Text "$hash  $zipName`n"

Write-Host "Release 产物已生成：$outPath"
foreach ($name in @($zipName, "SHA256SUMS.txt")) {
    $item = Get-Item -LiteralPath (Join-Path $outPath $name)
    Write-Host ("  - {0} ({1} bytes)" -f $item.Name, $item.Length)
}
