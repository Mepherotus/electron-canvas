@echo off
setlocal
set "CHROME_PATH=C:\Program Files\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME_PATH%" (
    set "CHROME_PATH=C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
)
if not exist "%CHROME_PATH%" (
    set "CHROME_PATH=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
)

if not exist "%CHROME_PATH%" (
    echo Error: Could not locate Google Chrome executable in standard install paths.
    pause
    exit /b 1
)

echo Launching Google Chrome with remote debugging on port 9222...
echo User data directory: %TEMP%\chrome_debug

start "" "%CHROME_PATH%" --remote-debugging-port=9222 --enable-unsafe-webgpu --user-data-dir="%TEMP%\chrome_debug" http://localhost:5173
