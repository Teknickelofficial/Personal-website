# Portfolio local server
# Serves this folder at http://localhost:8787 so the YouTube app can embed and
# play TimeTicker videos in-page. No admin rights, no installs, no build step.
# Run it by double-clicking "Start Portfolio.cmd" (or run this file with PowerShell).

$ErrorActionPreference = 'Stop'

$root = [System.IO.Path]::GetFullPath((Split-Path -Parent $MyInvocation.MyCommand.Path))
$startPort = 8787
$maxPortTries = 12

$mime = @{
  '.html' = 'text/html; charset=utf-8'
  '.htm'  = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'text/javascript; charset=utf-8'
  '.mjs'  = 'text/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.txt'  = 'text/plain; charset=utf-8'
  '.md'   = 'text/plain; charset=utf-8'
  '.xml'  = 'application/xml; charset=utf-8'
  '.csv'  = 'text/csv; charset=utf-8'
  '.png'  = 'image/png'
  '.jpg'  = 'image/jpeg'
  '.jpeg' = 'image/jpeg'
  '.jfif' = 'image/jpeg'
  '.gif'  = 'image/gif'
  '.webp' = 'image/webp'
  '.avif' = 'image/avif'
  '.svg'  = 'image/svg+xml'
  '.ico'  = 'image/x-icon'
  '.bmp'  = 'image/bmp'
  '.mp3'  = 'audio/mpeg'
  '.m4a'  = 'audio/mp4'
  '.aac'  = 'audio/aac'
  '.wav'  = 'audio/wav'
  '.ogg'  = 'audio/ogg'
  '.oga'  = 'audio/ogg'
  '.flac' = 'audio/flac'
  '.mp4'  = 'video/mp4'
  '.m4v'  = 'video/mp4'
  '.webm' = 'video/webm'
  '.mov'  = 'video/quicktime'
  '.pdf'  = 'application/pdf'
  '.zip'  = 'application/zip'
  '.woff' = 'font/woff'
  '.woff2'= 'font/woff2'
  '.ttf'  = 'font/ttf'
  '.otf'  = 'font/otf'
  '.eot'  = 'application/vnd.ms-fontobject'
}

function Send-Response {
  param(
    [System.Net.Sockets.NetworkStream]$Stream,
    [int]$Status,
    [string]$Reason,
    [string]$ContentType,
    [byte[]]$Body,
    [hashtable]$Extra = @{}
  )
  if ($null -eq $Body) { $Body = [byte[]]::new(0) }
  $head = New-Object System.Text.StringBuilder
  [void]$head.Append("HTTP/1.1 $Status $Reason`r`n")
  [void]$head.Append("Server: BlgPortfolio/1.0`r`n")
  [void]$head.Append("Date: $([DateTime]::UtcNow.ToString('R'))`r`n")
  [void]$head.Append("Content-Type: $ContentType`r`n")
  [void]$head.Append("Content-Length: $($Body.Length)`r`n")
  [void]$head.Append("Accept-Ranges: bytes`r`n")
  [void]$head.Append("X-Content-Type-Options: nosniff`r`n")
  [void]$head.Append("Cache-Control: no-cache`r`n")
  [void]$head.Append("Connection: close`r`n")
  foreach ($k in $Extra.Keys) {
    [void]$head.Append("${k}: $($Extra[$k])`r`n")
  }
  [void]$head.Append("`r`n")
  $bytes = [System.Text.Encoding]::ASCII.GetBytes($head.ToString())
  $Stream.Write($bytes, 0, $bytes.Length)
  if ($Body.Length -gt 0) { $Stream.Write($Body, 0, $Body.Length) }
  $Stream.Flush()
}

function Send-Text {
  param(
    [System.Net.Sockets.NetworkStream]$Stream,
    [int]$Status,
    [string]$Reason,
    [string]$Text,
    [bool]$HeadOnly = $false
  )
  $body = [System.Text.Encoding]::UTF8.GetBytes($Text)
  if ($HeadOnly) {
    $length = $body.Length
    $body = [byte[]]::new(0)
    $head = "HTTP/1.1 $Status $Reason`r`nServer: BlgPortfolio/1.0`r`nDate: $([DateTime]::UtcNow.ToString('R'))`r`nContent-Type: text/html; charset=utf-8`r`nContent-Length: $length`r`nCache-Control: no-cache`r`nConnection: close`r`n`r`n"
    $bytes = [System.Text.Encoding]::ASCII.GetBytes($head)
    $Stream.Write($bytes, 0, $bytes.Length)
    $Stream.Flush()
    return
  }
  Send-Response -Stream $Stream -Status $Status -Reason $Reason -ContentType 'text/html; charset=utf-8' -Body $body
}

function Test-LocalPortBusy {
  param([int]$Port)
  $probe = $null
  try {
    $probe = New-Object System.Net.Sockets.TcpClient
    $iar = $probe.BeginConnect('127.0.0.1', $Port, $null, $null)
    if ($iar.AsyncWaitHandle.WaitOne(120, $false)) {
      $probe.EndConnect($iar)
      return $true
    }
    return $false
  } catch {
    return $false
  } finally {
    if ($probe) { try { $probe.Close() } catch {} }
  }
}

$listener = $null
$port = 0
for ($p = $startPort; $p -lt ($startPort + $maxPortTries); $p++) {
  $candidate = $null
  try {
    $candidate = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Loopback, $p)
    $candidate.Start()
    $listener = $candidate
    $port = $p
    break
  } catch {
    if ($candidate) { try { $candidate.Stop() } catch {} }
  }
}

if (-not $listener) {
  Write-Host ''
  Write-Host "Could not start the portfolio server: ports $startPort-$($startPort + $maxPortTries - 1) are all in use." -ForegroundColor Red
  Write-Host 'Close whatever is using them and run Start Portfolio.cmd again.'
  exit 1
}

$url = "http://localhost:$port/"
Write-Host ''
Write-Host '  Bethany''s portfolio is being served at:' -ForegroundColor Green
Write-Host "    $url" -ForegroundColor Cyan
Write-Host ''
Write-Host '  Keep this window open while you browse. Press Ctrl+C to stop the server.'
Write-Host '  (In-page YouTube playback works on this local address; index.html still opens directly too.)'
Write-Host ''

if (-not $env:BLG_NO_OPEN) { try { Start-Process $url } catch { Write-Host "Open $url in your browser." } }

try {
  while ($true) {
    $client = $listener.AcceptTcpClient()
    try {
      $client.ReceiveTimeout = 6000
      $client.SendTimeout = 15000
      $stream = $client.GetStream()
      $buf = New-Object byte[] 8192
      $sb = New-Object System.Text.StringBuilder
      $text = ''
      while ($true) {
        $n = $stream.Read($buf, 0, $buf.Length)
        if ($n -le 0) { break }
        [void]$sb.Append([System.Text.Encoding]::ASCII.GetString($buf, 0, $n))
        $text = $sb.ToString()
        if ($text.IndexOf("`r`n`r`n") -ge 0) { break }
        if ($text.Length -ge 65536) { break }
      }
      if (-not $text) { continue }

      $reqLines = $text -split "`r`n"
      $reqParts = $reqLines[0] -split ' '
      if ($reqParts.Length -lt 2) {
        Send-Text -Stream $stream -Status 400 -Reason 'Bad Request' -Text '<!doctype html><meta charset="utf-8"><title>400</title><h1>400 Bad Request</h1>'
        continue
      }
      $method = $reqParts[0].ToUpperInvariant()
      $target = $reqParts[1]
      $headOnly = ($method -eq 'HEAD')

      if ($method -ne 'GET' -and $method -ne 'HEAD') {
        Send-Text -Stream $stream -Status 405 -Reason 'Method Not Allowed' -Text '<!doctype html><meta charset="utf-8"><title>405</title><h1>405 Method Not Allowed</h1>'
        continue
      }

      $rangeHeader = ''
      for ($i = 1; $i -lt $reqLines.Length; $i++) {
        if ($reqLines[$i] -match '^(?i)Range:\s*(.+)$') { $rangeHeader = $Matches[1].Trim() }
      }

      $pathPart = $target
      $q = $pathPart.IndexOf('?')
      if ($q -ge 0) { $pathPart = $pathPart.Substring(0, $q) }
      $h = $pathPart.IndexOf('#')
      if ($h -ge 0) { $pathPart = $pathPart.Substring(0, $h) }
      try { $pathPart = [System.Uri]::UnescapeDataString($pathPart) } catch {}

      if ($pathPart -eq '/' -or $pathPart -eq '') { $pathPart = '/index.html' }
      $rel = $pathPart.TrimStart('/').Replace('/', '\')
      $full = $null
      try { $full = [System.IO.Path]::GetFullPath((Join-Path $root $rel)) } catch { $full = $null }

      $rootWithSep = $root.TrimEnd('\') + '\'
      $inside = $false
      if ($full) {
        $inside = ($full.Equals($root, [System.StringComparison]::OrdinalIgnoreCase) -or $full.StartsWith($rootWithSep, [System.StringComparison]::OrdinalIgnoreCase))
      }
      if (-not $inside) {
        Send-Text -Stream $stream -Status 403 -Reason 'Forbidden' -Text '<!doctype html><meta charset="utf-8"><title>403</title><h1>403 Forbidden</h1>' -HeadOnly $headOnly
        continue
      }
      if (Test-Path -LiteralPath $full -PathType Container) {
        $idx = Join-Path $full 'index.html'
        if (Test-Path -LiteralPath $idx -PathType Leaf) {
          $full = [System.IO.Path]::GetFullPath($idx)
        }
      }
      if (-not (Test-Path -LiteralPath $full -PathType Leaf)) {
        if ($pathPart -eq '/favicon.ico') {
          Send-Response -Stream $stream -Status 204 -Reason 'No Content' -ContentType 'image/x-icon' -Body ([byte[]]::new(0))
          continue
        }
        Send-Text -Stream $stream -Status 404 -Reason 'Not Found' -Text '<!doctype html><meta charset="utf-8"><title>404</title><body style="font-family:system-ui;padding:32px"><h1>404 Not Found</h1><p>That file is not in the portfolio folder.</p><p><a href="/">Back to the portfolio</a></p>' -HeadOnly $headOnly
        continue
      }

      $ext = [System.IO.Path]::GetExtension($full).ToLowerInvariant()
      $ctype = $mime[$ext]
      if (-not $ctype) { $ctype = 'application/octet-stream' }

      $fi = New-Object System.IO.FileInfo($full)
      $length = [int64]$fi.Length
      $start = [int64]0
      $end = $length - 1
      $partial = $false
      $rangeBad = $false

      if ($rangeHeader -and $rangeHeader -match '^(?i)bytes=(\d*)-(\d*)$') {
        $a = $Matches[1]
        $b = $Matches[2]
        if ($a -eq '' -and $b -eq '') {
          $rangeBad = $true
        } elseif ($a -eq '') {
          $suffix = [int64]$b
          if ($suffix -le 0) { $rangeBad = $true }
          else {
            $start = [Math]::Max([int64]0, $length - $suffix)
            $end = $length - 1
            $partial = $true
          }
        } else {
          $start = [int64]$a
          if ($b -ne '') { $end = [int64]$b }
          if ($end -ge $length) { $end = $length - 1 }
          if ($start -ge $length -or $start -gt $end -or $length -eq 0) { $rangeBad = $true }
          else { $partial = $true }
        }
      } elseif ($rangeHeader) {
        $rangeBad = $true
      }

      if ($rangeBad) {
        $lenBytes = [System.Text.Encoding]::ASCII.GetBytes("HTTP/1.1 416 Range Not Satisfiable`r`nServer: BlgPortfolio/1.0`r`nContent-Range: bytes */$length`r`nContent-Length: 0`r`nConnection: close`r`n`r`n")
        $stream.Write($lenBytes, 0, $lenBytes.Length)
        $stream.Flush()
        continue
      }

      if ($length -eq 0) {
        $start = 0
        $end = -1
        $partial = $false
      }
      $count = if ($length -eq 0) { [int64]0 } else { $end - $start + 1 }

      $head = New-Object System.Text.StringBuilder
      if ($partial) {
        [void]$head.Append("HTTP/1.1 206 Partial Content`r`n")
        [void]$head.Append("Content-Range: bytes $start-$end/$length`r`n")
      } else {
        [void]$head.Append("HTTP/1.1 200 OK`r`n")
      }
      [void]$head.Append("Server: BlgPortfolio/1.0`r`n")
      [void]$head.Append("Date: $([DateTime]::UtcNow.ToString('R'))`r`n")
      [void]$head.Append("Content-Type: $ctype`r`n")
      [void]$head.Append("Content-Length: $count`r`n")
      [void]$head.Append("Accept-Ranges: bytes`r`n")
      [void]$head.Append("X-Content-Type-Options: nosniff`r`n")
      [void]$head.Append("Cache-Control: no-cache`r`n")
      [void]$head.Append("Connection: close`r`n")
      [void]$head.Append("`r`n")
      $headBytes = [System.Text.Encoding]::ASCII.GetBytes($head.ToString())
      $stream.Write($headBytes, 0, $headBytes.Length)

      if (-not $headOnly -and $count -gt 0) {
        $fs = [System.IO.File]::Open($full, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
        try {
          [void]$fs.Seek($start, [System.IO.SeekOrigin]::Begin)
          $remaining = $count
          $chunk = New-Object byte[] 65536
          while ($remaining -gt 0) {
            $want = [int][Math]::Min([int64]$chunk.Length, $remaining)
            $read = $fs.Read($chunk, 0, $want)
            if ($read -le 0) { break }
            $stream.Write($chunk, 0, $read)
            $remaining -= $read
          }
        } finally {
          $fs.Close()
        }
      }
      $stream.Flush()
    } catch {
      # Client closed early or sent a broken request: keep the server running.
    } finally {
      try { $client.Close() } catch {}
    }
  }
} finally {
  try { $listener.Stop() } catch {}
}
