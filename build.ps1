# Builds Photon Setup.exe. Needs the unpacked engine and WebView2 files:
#   .\build.ps1 -Engine <folder with qbittorrent.exe> -WebView <unpacked Microsoft.Web.WebView2 package>
param([Parameter(Mandatory)][string]$Engine, [Parameter(Mandatory)][string]$WebView, [string]$Out = "$PSScriptRoot\build")
$ErrorActionPreference = 'Stop'; Add-Type -AssemblyName System.Drawing, System.IO.Compression, System.IO.Compression.FileSystem
$csc = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"; $src = "$PSScriptRoot\app"; $stage = "$Out\Photon"
New-Item -ItemType Directory -Force $stage, "$stage\engine", "$stage\ui" | Out-Null

# icon: the same drawing as ui\private\img\photon.svg
$png = foreach ($n in 256, 128, 64, 48, 32, 24, 20, 16) {
  $b = New-Object Drawing.Bitmap $n, $n; $g = [Drawing.Graphics]::FromImage($b); $g.SmoothingMode = 'AntiAlias'; $g.ScaleTransform($n / 64, $n / 64)
  $p = New-Object Drawing.Drawing2D.GraphicsPath; $p.AddArc(2, 2, 34, 34, 180, 90); $p.AddArc(28, 2, 34, 34, 270, 90); $p.AddArc(28, 28, 34, 34, 0, 90); $p.AddArc(2, 28, 34, 34, 90, 90); $p.CloseFigure()
  $l = New-Object Drawing.Drawing2D.LinearGradientBrush (New-Object Drawing.PointF 0, 0), (New-Object Drawing.PointF 64, 64), ([Drawing.Color]::White), ([Drawing.Color]::Black); $c = New-Object Drawing.Drawing2D.ColorBlend 3
  $c.Colors = [Drawing.ColorTranslator]::FromHtml('#8fe3ff'), [Drawing.ColorTranslator]::FromHtml('#3f8cff'), [Drawing.ColorTranslator]::FromHtml('#6a4df5'); $c.Positions = 0, 0.48, 1; $l.InterpolationColors = $c; $g.FillPath($l, $p)
  $w = New-Object Drawing.Pen ([Drawing.Color]::White), $(if ($n -le 24) { 7.5 } else { 6 }); $w.StartCap = $w.EndCap = 'Round'; $w.LineJoin = 'Round'; $g.DrawLine($w, 32, 13, 32, 40); $g.DrawLines($w, [Drawing.PointF[]]@((New-Object Drawing.PointF 20.5, 30.5), (New-Object Drawing.PointF 32, 42), (New-Object Drawing.PointF 43.5, 30.5))); $g.FillEllipse([Drawing.Brushes]::White, 28.6, 48.1, 6.8, 6.8)
  $m = New-Object IO.MemoryStream; $b.Save($m, 'Png'); $g.Dispose(); $b.Dispose(); , @($n, $m.ToArray())
}
$ico = New-Object IO.MemoryStream; $bw = New-Object IO.BinaryWriter $ico; $bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]$png.Count); $at = 6 + 16 * $png.Count
foreach ($i in $png) { $bw.Write([byte]($i[0] % 256)); $bw.Write([byte]($i[0] % 256)); $bw.Write([uint16]0); $bw.Write([uint16]1); $bw.Write([uint16]32); $bw.Write([uint32]$i[1].Length); $bw.Write([uint32]$at); $at += $i[1].Length }; foreach ($i in $png) { $bw.Write([byte[]]$i[1]) }; [IO.File]::WriteAllBytes("$Out\photon.ico", $ico.ToArray())

$lib = (Get-ChildItem "$WebView\lib" -Directory | Where-Object Name -like 'net4*' | Select-Object -First 1).FullName
Copy-Item "$lib\Microsoft.Web.WebView2.Core.dll", "$lib\Microsoft.Web.WebView2.WinForms.dll", "$WebView\runtimes\win-x64\native\WebView2Loader.dll" $stage -Force
$common = '/nologo', '/optimize+', '/platform:x64', '/target:winexe', '/codepage:65001', "/win32icon:$Out\photon.ico", "/win32manifest:$src\app.manifest", '/r:System.dll,System.Core.dll,System.Drawing.dll,System.Windows.Forms.dll,Microsoft.CSharp.dll'
& $csc $common "/r:$stage\Microsoft.Web.WebView2.Core.dll" "/r:$stage\Microsoft.Web.WebView2.WinForms.dll" '/r:System.Web.Extensions.dll' "/out:$stage\Photon.exe" "$src\Program.cs" "$src\Engine.cs"; if ($LASTEXITCODE) { throw 'Photon.exe did not compile' }
& $csc $common '/r:System.IO.Compression.dll,System.IO.Compression.FileSystem.dll' "/out:$stage\Uninstall.exe" "$src\Setup.cs" "$src\SetupWindow.cs" "$src\Look.cs"; if ($LASTEXITCODE) { throw 'Uninstall.exe did not compile' }
Copy-Item "$PSScriptRoot\ui\*" "$stage\ui" -Recurse -Force; Copy-Item "$PSScriptRoot\licenses" $stage -Recurse -Force; Copy-Item "$Engine\qbittorrent.exe", "$Engine\qt.conf" "$stage\engine" -Force -ErrorAction SilentlyContinue
if (-not (Test-Path "$stage\engine\qbittorrent.exe")) { 'Compiled. The engine is missing, so no installer was made.'; return }
$zip = "$Out\payload.zip"; if (Test-Path $zip) { Remove-Item -LiteralPath $zip }; [IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip)
& $csc $common '/r:System.IO.Compression.dll,System.IO.Compression.FileSystem.dll' "/resource:$zip,payload.zip" "/out:$Out\Photon Setup.exe" "$src\Setup.cs" "$src\SetupWindow.cs" "$src\Look.cs"; if ($LASTEXITCODE) { throw 'The installer did not compile' }
"Built $Out\Photon Setup.exe, $([math]::Round((Get-Item "$Out\Photon Setup.exe").Length / 1MB)) MB"
