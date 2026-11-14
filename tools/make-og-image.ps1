# Generates assets/og.jpg — the preview card WhatsApp shows for the link.
# Re-run after changing names/date:  powershell -File tools\make-og-image.ps1
param(
  [string]$Groom = "Ikhmal",
  [string]$Bride = "Tasha",
  [string]$Date = "13 . 03 . 2027"
)

Add-Type -AssemblyName System.Drawing
$W = 1200; $H = 630
$bmp = New-Object System.Drawing.Bitmap $W, $H
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = "AntiAlias"
$g.TextRenderingHint = "AntiAliasGridFit"
$g.InterpolationMode = "HighQualityBicubic"

function Color($hex, $a = 255) {
  $c = [System.Drawing.ColorTranslator]::FromHtml($hex)
  [System.Drawing.Color]::FromArgb($a, $c)
}
$gold = Color "#c9a45c"; $goldLight = Color "#e8d39f"; $ivory = Color "#f8f2e4"

# Background: radial-ish emerald glow
$g.Clear((Color "#0b2a21"))
$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$path.AddEllipse(-200, -260, $W + 400, $H + 520)
$glow = New-Object System.Drawing.Drawing2D.PathGradientBrush $path
$glow.CenterColor = Color "#1a5a47"
$glow.SurroundColors = @((Color "#0b2a21"))
$g.FillRectangle($glow, 0, 0, $W, $H)

# Diamond lattice
$lattice = New-Object System.Drawing.Pen ((Color "#c9a45c" 18)), 1
for ($k = -$H; $k -lt $W + $H; $k += 34) {
  $g.DrawLine($lattice, $k, 0, $k + $H, $H)
  $g.DrawLine($lattice, $k, 0, $k - $H, $H)
}

# Arch frame (double line)
function Arch($x, $y, $w, $h, $r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $p.AddArc($x, $y, $w, $w, 180, 180)
  $p.AddLine($x + $w, $y + $w / 2, $x + $w, $y + $h - $r)
  $p.AddArc($x + $w - 2 * $r, $y + $h - 2 * $r, 2 * $r, 2 * $r, 0, 90)
  $p.AddArc($x, $y + $h - 2 * $r, 2 * $r, 2 * $r, 90, 90)
  $p.CloseFigure()
  $p
}
$aw = 400; $ax = ($W - $aw) / 2; $ay = 40; $ah = 550
$fill = New-Object System.Drawing.SolidBrush ((Color "#0b2a21" 110))
$outer = Arch $ax $ay $aw $ah 18
$g.FillPath($fill, $outer)
$g.DrawPath((New-Object System.Drawing.Pen $gold, 2), $outer)
$g.DrawPath((New-Object System.Drawing.Pen ((Color "#c9a45c" 110)), 1), (Arch ($ax + 12) ($ay + 12) ($aw - 24) ($ah - 24) 10))

# Text helpers
$center = New-Object System.Drawing.StringFormat
$center.Alignment = "Center"; $center.LineAlignment = "Center"

function Spaced($text, $font, $brush, $cy, $spacing) {
  $chars = $text.ToCharArray()
  $widths = $chars | ForEach-Object { $g.MeasureString([string]$_, $font, 1000, [System.Drawing.StringFormat]::GenericTypographic).Width }
  $total = ($widths | Measure-Object -Sum).Sum + $spacing * ($chars.Count - 1)
  $x = ($W - $total) / 2
  for ($i = 0; $i -lt $chars.Count; $i++) {
    $g.DrawString([string]$chars[$i], $font, $brush, $x, $cy, [System.Drawing.StringFormat]::GenericTypographic)
    $x += $widths[$i] + $spacing
  }
}

$serifSmall = New-Object System.Drawing.Font "Garamond", 17, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$script = New-Object System.Drawing.Font "Edwardian Script ITC", 118, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$amp = New-Object System.Drawing.Font "Edwardian Script ITC", 70, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$serifDate = New-Object System.Drawing.Font "Garamond", 24, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)

Spaced "WALIMATUL URUS" $serifSmall (New-Object System.Drawing.SolidBrush $gold) 196 7

$ivoryBrush = New-Object System.Drawing.SolidBrush $ivory
$g.DrawString($Groom, $script, $ivoryBrush, (New-Object System.Drawing.RectangleF 0, 240, $W, 120), $center)
$g.DrawString("&", $amp, (New-Object System.Drawing.SolidBrush $gold), (New-Object System.Drawing.RectangleF 0, 322, $W, 80), $center)
$g.DrawString($Bride, $script, $ivoryBrush, (New-Object System.Drawing.RectangleF 0, 382, $W, 120), $center)

# Divider: line — diamond — line
$pen = New-Object System.Drawing.Pen $gold, 1.5
$dy = 512
$g.DrawLine($pen, 520, $dy, 584, $dy); $g.DrawLine($pen, 616, $dy, 680, $dy)
$goldBrush = New-Object System.Drawing.SolidBrush $gold
$g.FillPolygon($goldBrush, [System.Drawing.PointF[]]@(
  (New-Object System.Drawing.PointF 600, ($dy - 8)), (New-Object System.Drawing.PointF 608, $dy),
  (New-Object System.Drawing.PointF 600, ($dy + 8)), (New-Object System.Drawing.PointF 592, $dy)))

Spaced $Date $serifDate (New-Object System.Drawing.SolidBrush $goldLight) 530 4

# JPEG keeps it well under WhatsApp's ~300 KB preview limit
$out = (Resolve-Path (Join-Path $PSScriptRoot "..\assets")).Path + "\og.jpg"
$jpeg = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
$params = New-Object System.Drawing.Imaging.EncoderParameters 1
$params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 88L
$bmp.Save($out, $jpeg, $params)
$g.Dispose(); $bmp.Dispose()
"Saved assets/og.jpg"
