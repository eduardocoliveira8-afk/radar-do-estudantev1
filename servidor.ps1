# Radar do Estudante - servidor local (relay seguro para SUAP e AVA)
# - Escuta SOMENTE em localhost (este computador).
# - Serve index.html, styles.css, app.js, manifest.json, sw.js, icones e repassa chamadas para suap.ifmg.edu.br e ava.betim.ifmg.edu.br.
# - Nao grava nem registra usuario/senha/token em lugar nenhum.
param([int]$Port = 8765, [switch]$Abrir)

$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName System.Net.Http

function Open-InChrome([string]$u) {
  $candidates = @(
    "$env:ProgramFiles\Google\Chrome\Application\chrome.exe",
    "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe",
    "$env:LocalAppData\Google\Chrome\Application\chrome.exe"
  )
  foreach ($c in $candidates) {
    if ($c -and (Test-Path $c)) { Start-Process -FilePath $c -ArgumentList $u; return }
  }
  Start-Process $u   # sem Chrome instalado: abre no navegador padrao
}

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Hosts = @{ suap = 'suap.ifmg.edu.br'; ava = 'ava.betim.ifmg.edu.br' }

$StaticMimeMap = @{
  '.html' = 'text/html; charset=utf-8'
  '.css'  = 'text/css; charset=utf-8'
  '.js'   = 'application/javascript; charset=utf-8'
  '.json' = 'application/json; charset=utf-8'
  '.png'  = 'image/png'
  '.svg'  = 'image/svg+xml; charset=utf-8'
  '.ico'  = 'image/x-icon'
  '.md'   = 'text/markdown; charset=utf-8'
}

$AllowedStaticFiles = @{
  'index.html'                  = 'text/html; charset=utf-8'
  'styles.css'                  = 'text/css; charset=utf-8'
  'app.js'                      = 'application/javascript; charset=utf-8'
  'manifest.json'               = 'application/manifest+json; charset=utf-8'
  'sw.js'                       = 'application/javascript; charset=utf-8'
  'logo-radar.png'              = 'image/png'
  'logo-radar.svg'              = 'image/svg+xml; charset=utf-8'
  'logo-radar-maskable.svg'     = 'image/svg+xml; charset=utf-8'
  'firebase-applet-config.json' = 'application/json; charset=utf-8'
  'firebase-messaging-sw.js'    = 'application/javascript; charset=utf-8'
}

$handler = New-Object System.Net.Http.HttpClientHandler
$handler.AutomaticDecompression = [System.Net.DecompressionMethods]::GZip -bor [System.Net.DecompressionMethods]::Deflate
$handler.UseCookies = $false
$client = New-Object System.Net.Http.HttpClient($handler)
$client.Timeout = [TimeSpan]::FromSeconds(45)

function Send-Bytes($ctx, [int]$status, [string]$type, [byte[]]$bytes) {
  $ctx.Response.StatusCode = $status
  $ctx.Response.ContentType = $type
  $ctx.Response.Headers.Add('Cache-Control', 'no-store')
  $ctx.Response.ContentLength64 = $bytes.Length
  $ctx.Response.OutputStream.Write($bytes, 0, $bytes.Length)
  $ctx.Response.OutputStream.Close()
}

function Send-Json($ctx, [int]$status, $obj) {
  $b = [Text.Encoding]::UTF8.GetBytes(($obj | ConvertTo-Json -Compress))
  Send-Bytes $ctx $status 'application/json; charset=utf-8' $b
}

# Tenta iniciar na porta padrao; se uma instancia antiga estiver presa sem servir /app.js, usa a proxima porta livre
$listener = $null
$started = $false
for ($tryOffset = 0; $tryOffset -le 5; $tryOffset++) {
  $candidatePort = $Port + $tryOffset
  $candidateUrl = "http://localhost:$candidatePort/"
  $candListener = New-Object System.Net.HttpListener
  $candListener.Prefixes.Add($candidateUrl)
  try {
    $candListener.Start()
    $Port = $candidatePort
    $Url = $candidateUrl
    $listener = $candListener
    $started = $true
    break
  } catch {
    try { $candListener.Close() } catch {}
    # Verifica se a instancia ja rodando nessa porta ja e a versao atual (que serve /app.js)
    try {
      $probe = $client.GetAsync("http://localhost:$candidatePort/app.js").GetAwaiter().GetResult()
      if ([int]$probe.StatusCode -eq 200) {
        if ($Abrir) {
          Write-Host "  O Radar ja esta aberto em $candidateUrl. Abrindo o navegador..." -ForegroundColor Yellow
          Open-InChrome $candidateUrl
          Start-Sleep -Seconds 1
          exit 0
        }
      }
    } catch {}
  }
}

if (-not $started -or -not $listener) {
  Write-Host "Nao foi possivel iniciar o servidor local nas portas $Port..$($Port + 5)." -ForegroundColor Red
  exit 1
}

Write-Host ''
Write-Host "  Radar do Estudante rodando em  $Url" -ForegroundColor Green
Write-Host '  Deixe esta janela aberta enquanto usar o site. Feche-a para encerrar.' -ForegroundColor Gray
Write-Host ''
if ($Abrir) { Open-InChrome $Url }

while ($listener.IsListening) {
  $ctx = $listener.GetContext()
  try {
    $req = $ctx.Request

    # Protecao contra DNS rebinding: so aceita Host local
    $hostHdr = [string]$req.Headers['Host']
    if ($hostHdr -notmatch '^(localhost|127\.0\.0\.1)(:\d+)?$') {
      Send-Json $ctx 403 @{ error = 'host_invalido' }
      continue
    }

    $raw = $req.RawUrl
    $cleanPath = ($raw -split '\?')[0]

    if ($cleanPath -eq '/' -or $cleanPath -eq '/index.html') {
      $file = Join-Path $Root 'index.html'
      Send-Bytes $ctx 200 'text/html; charset=utf-8' ([IO.File]::ReadAllBytes($file))
      continue
    }

    $trimmedName = $cleanPath.TrimStart('/')
    if ($AllowedStaticFiles.ContainsKey($trimmedName)) {
      $file = Join-Path $Root $trimmedName
      if (Test-Path $file -PathType Leaf) {
        Send-Bytes $ctx 200 $AllowedStaticFiles[$trimmedName] ([IO.File]::ReadAllBytes($file))
        continue
      }
    }

    if ($cleanPath -eq '/__ping') {
      Send-Json $ctx 200 @{ ok = $true }
      continue
    }

    if ($raw -match '^/relay/(suap|ava)(/[^?]*)?(\?.*)?$') {
      $target = $Matches[1]
      $upPath = $Matches[2]
      $upQuery = $Matches[3]
      if (-not $upPath) { $upPath = '/' }

      # Somente a pagina servida por este servidor pode usar o relay (sites externos nao enviam este cabecalho)
      if ([string]$req.Headers['X-Radar'] -ne '1') { Send-Json $ctx 403 @{ error = 'origem_nao_autorizada' }; continue }
      $origin = [string]$req.Headers['Origin']
      if ($origin -and $origin -notmatch '^http://(localhost|127\.0\.0\.1)(:\d+)?$') { Send-Json $ctx 403 @{ error = 'origem_nao_autorizada' }; continue }

      $method = $req.HttpMethod.ToUpper()
      if ($method -ne 'GET' -and $method -ne 'POST') { Send-Json $ctx 405 @{ error = 'metodo_nao_permitido' }; continue }

      $uri = "https://$($Hosts[$target])$upPath$upQuery"
      $msg = New-Object System.Net.Http.HttpRequestMessage([System.Net.Http.HttpMethod]::new($method), $uri)

      if ($req.HasEntityBody) {
        $ms = New-Object System.IO.MemoryStream
        $req.InputStream.CopyTo($ms)
        $bytes = $ms.ToArray()
        $msg.Content = New-Object System.Net.Http.ByteArrayContent -ArgumentList (, $bytes)
        $ct = [string]$req.Headers['Content-Type']
        if ($ct) { [void]$msg.Content.Headers.TryAddWithoutValidation('Content-Type', $ct) }
      }
      $auth = [string]$req.Headers['Authorization']
      if ($auth) { [void]$msg.Headers.TryAddWithoutValidation('Authorization', $auth) }
      $acc = [string]$req.Headers['Accept']
      if ($acc) { [void]$msg.Headers.TryAddWithoutValidation('Accept', $acc) }
      [void]$msg.Headers.TryAddWithoutValidation('User-Agent', 'RadarDoEstudante/1.0')

      $resp = $client.SendAsync($msg).GetAwaiter().GetResult()
      $body = $resp.Content.ReadAsByteArrayAsync().GetAwaiter().GetResult()
      $rct = 'application/octet-stream'
      if ($resp.Content.Headers.ContentType) { $rct = $resp.Content.Headers.ContentType.ToString() }
      Write-Host ("[{0}] {1} {2}{3} -> {4}" -f (Get-Date -Format 'HH:mm:ss'), $method, $target, $upPath, [int]$resp.StatusCode)
      Send-Bytes $ctx ([int]$resp.StatusCode) $rct $body
      continue
    }

    Send-Json $ctx 404 @{ error = 'nao_encontrado' }
  } catch {
    try { Send-Json $ctx 502 @{ error = 'falha_no_relay'; detalhe = $_.Exception.Message } } catch { }
  }
}
