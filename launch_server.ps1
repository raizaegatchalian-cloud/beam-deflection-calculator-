# BeamStudio 3D — Zero-Dependency Local HTTP Server + Secure Backend AI Endpoint
# Runs using Windows built-in PowerShell (.NET HttpListener) — no Node.js or Python needed!
# Reads GEMINI_API_KEY and GEMINI_MODEL strictly from local .env (never exposed to browser).
param(
    [int]$Port = 8080,
    [switch]$NoBrowser
)

$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Prefix = "http://localhost:$Port/"

# Load backend credentials from .env (fallback to process environment variables)
$BackendApiKey = $env:GEMINI_API_KEY
$BackendModel = if ($env:GEMINI_MODEL) { $env:GEMINI_MODEL } else { "gemini-3.5-flash-lite" }

$EnvPath = Join-Path $Root ".env"
if (Test-Path $EnvPath -PathType Leaf) {
    foreach ($line in Get-Content $EnvPath -Encoding UTF8) {
        $trimmed = $line.Trim()
        if (-not $trimmed -or $trimmed.StartsWith("#")) { continue }
        $eqIdx = $trimmed.IndexOf("=")
        if ($eqIdx -gt 0) {
            $k = $trimmed.Substring(0, $eqIdx).Trim()
            $v = $trimmed.Substring($eqIdx + 1).Trim().Trim('"').Trim("'")
            if ($k -eq "GEMINI_API_KEY" -and $v) { $BackendApiKey = $v }
            elseif ($k -eq "GEMINI_MODEL" -and $v) { $BackendModel = $v }
        }
    }
}

function Send-JsonResponse {
    param($Response, [int]$StatusCode, [string]$JsonString)
    $Bytes = [System.Text.Encoding]::UTF8.GetBytes($JsonString)
    $Response.StatusCode = $StatusCode
    $Response.ContentType = "application/json; charset=utf-8"
    $Response.Headers.Add("Cache-Control", "no-store")
    $Response.ContentLength64 = $Bytes.Length
    $Response.OutputStream.Write($Bytes, 0, $Bytes.Length)
    $Response.Close()
}

$Listener = New-Object System.Net.HttpListener
$Listener.Prefixes.Add($Prefix)
$Listener.Start()

Write-Host ""
Write-Host "==========================================================" -ForegroundColor Magenta
Write-Host "  BeamStudio 3D running at $Prefix" -ForegroundColor Cyan
if ($BackendApiKey) {
    Write-Host "  Backend AI: Connected (Google Gemini · $BackendModel)" -ForegroundColor Green
} else {
    Write-Host "  Backend AI: No GEMINI_API_KEY found in .env" -ForegroundColor Yellow
}
Write-Host "  Press Ctrl+C in this window to stop the server." -ForegroundColor Gray
Write-Host "==========================================================" -ForegroundColor Magenta
Write-Host ""

if (-not $NoBrowser) {
    Start-Process $Prefix
}

$MimeTypes = @{
    ".html" = "text/html; charset=utf-8"
    ".css"  = "text/css; charset=utf-8"
    ".js"   = "application/javascript; charset=utf-8"
    ".json" = "application/json; charset=utf-8"
    ".svg"  = "image/svg+xml"
    ".png"  = "image/png"
    ".jpg"  = "image/jpeg"
    ".ico"  = "image/x-icon"
}

try {
    while ($Listener.IsListening) {
        $Context = $Listener.GetContext()
        $Request = $Context.Request
        $Response = $Context.Response
        $Path = $Request.Url.AbsolutePath

        try {
            # 1. Backend AI Status (never exposes API key!)
            if ($Path -eq "/api/ai-status" -and $Request.HttpMethod -eq "GET") {
                $statusJson = @{
                    configured = [bool]($BackendApiKey)
                    provider   = "Google Gemini"
                    model      = $BackendModel
                } | ConvertTo-Json -Compress
                Send-JsonResponse -Response $Response -StatusCode 200 -JsonString $statusJson
                continue
            }

            # 2. Secure Backend AI Chat / Derivation Endpoint
            if ($Path -eq "/api/ai-chat" -and $Request.HttpMethod -eq "POST") {
                if (-not $BackendApiKey) {
                    $errJson = @{ error = @{ message = "Backend AI key is not configured in .env." } } | ConvertTo-Json -Compress
                    Send-JsonResponse -Response $Response -StatusCode 500 -JsonString $errJson
                    continue
                }

                $Reader = New-Object System.IO.StreamReader($Request.InputStream, [System.Text.Encoding]::UTF8)
                $BodyText = $Reader.ReadToEnd()
                $ReqObj = $BodyText | ConvertFrom-Json

                $contents = @()
                foreach ($m in $ReqObj.messages) {
                    $role = if ($m.role -eq "assistant") { "model" } else { "user" }
                    $contents += @{
                        role  = $role
                        parts = @(@{ text = [string]$m.content })
                    }
                }

                $geminiBody = @{
                    systemInstruction = @{
                        parts = @(@{ text = [string]$ReqObj.systemPrompt })
                    }
                    contents = $contents
                    generationConfig = @{
                        temperature     = 0.2
                        maxOutputTokens = 4096
                    }
                }

                $payloadJson = $geminiBody | ConvertTo-Json -Depth 12 -Compress
                $payloadBytes = [System.Text.Encoding]::UTF8.GetBytes($payloadJson)
                $apiUrl = "https://generativelanguage.googleapis.com/v1beta/models/$BackendModel`:generateContent?key=$([System.Uri]::EscapeDataString($BackendApiKey))"

                try {
                    $apiResp = Invoke-WebRequest -Uri $apiUrl -Method Post -ContentType "application/json; charset=utf-8" -Body $payloadBytes -UseBasicParsing
                    $parsed = $apiResp.Content | ConvertFrom-Json
                    $parts = $parsed.candidates[0].content.parts
                    $replyText = ($parts | ForEach-Object { $_.text }) -join ""
                    $outJson = @{
                        text     = $replyText
                        provider = "Google Gemini"
                        model    = $BackendModel
                    } | ConvertTo-Json -Compress
                    Send-JsonResponse -Response $Response -StatusCode 200 -JsonString $outJson
                } catch {
                    $errMsg = $_.Exception.Message
                    if ($_.Exception.Response) {
                        try {
                            $esr = New-Object System.IO.StreamReader($_.Exception.Response.GetResponseStream(), [System.Text.Encoding]::UTF8)
                            $rawErr = $esr.ReadToEnd()
                            $parsedErr = $rawErr | ConvertFrom-Json
                            if ($parsedErr.error.message) { $errMsg = $parsedErr.error.message }
                        } catch {}
                    }
                    $errJson = @{ error = @{ message = $errMsg } } | ConvertTo-Json -Compress
                    Send-JsonResponse -Response $Response -StatusCode 502 -JsonString $errJson
                }
                continue
            }

            # 3. Static Website Files (block reading .env or hidden dotfiles!)
            if ($Path -eq "/") { $Path = "/index.html" }
            $SafeRel = $Path.TrimStart("/").Replace("/", "\")
            $LeafName = [System.IO.Path]::GetFileName($SafeRel)
            if ($LeafName.StartsWith(".") -or $SafeRel -match "(^|\\)\.git(\\|$)") {
                $Response.StatusCode = 403
                $Forbidden = [System.Text.Encoding]::UTF8.GetBytes("403 Forbidden")
                $Response.OutputStream.Write($Forbidden, 0, $Forbidden.Length)
                $Response.Close()
                continue
            }

            $FullPath = [System.IO.Path]::GetFullPath((Join-Path $Root $SafeRel))
            if (-not $FullPath.StartsWith($Root, [System.StringComparison]::OrdinalIgnoreCase) -or -not (Test-Path $FullPath -PathType Leaf)) {
                $Response.StatusCode = 404
                $NotFound = [System.Text.Encoding]::UTF8.GetBytes("404 Not Found")
                $Response.OutputStream.Write($NotFound, 0, $NotFound.Length)
                $Response.Close()
                continue
            }

            $Ext = [System.IO.Path]::GetExtension($FullPath).ToLowerInvariant()
            $Response.ContentType = if ($MimeTypes.ContainsKey($Ext)) { $MimeTypes[$Ext] } else { "application/octet-stream" }
            $FileBytes = [System.IO.File]::ReadAllBytes($FullPath)
            $Response.StatusCode = 200
            $Response.ContentLength64 = $FileBytes.Length
            $Response.OutputStream.Write($FileBytes, 0, $FileBytes.Length)
            $Response.Close()
        } catch {
            $ErrObj = @{ error = @{ message = $_.Exception.Message } } | ConvertTo-Json -Compress
            Send-JsonResponse -Response $Response -StatusCode 500 -JsonString $ErrObj
        }
    }
} finally {
    $Listener.Stop()
}
