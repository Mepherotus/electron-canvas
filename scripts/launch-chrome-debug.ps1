# Launches Google Chrome with remote debugging and hardware WebGPU flags enabled
$chromePaths = @(
    "C:\Program Files\Google\Chrome\Application\chrome.exe",
    "C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    "$env:LOCALAPPDATA\Google\Chrome\Application\chrome.exe"
)

$chromeExe = $chromePaths | Where-Object { Test-Path $_ } | Select-Object -First 1

if (-not $chromeExe) {
    Write-Error "Google Chrome executable not found in standard paths."
    exit 1
}

$userDataDir = Join-Path $env:TEMP "chrome_debug"

Write-Host "Launching Google Chrome with Remote Debugging..." -ForegroundColor Cyan
Write-Host "Executable: $chromeExe" -ForegroundColor Gray
Write-Host "Port: 9222" -ForegroundColor Gray
Write-Host "User Data Directory: $userDataDir" -ForegroundColor Gray

Start-Process -FilePath $chromeExe -ArgumentList @(
    "--remote-debugging-port=9222",
    "--enable-unsafe-webgpu",
    "--user-data-dir=$userDataDir",
    "http://localhost:5173"
)
