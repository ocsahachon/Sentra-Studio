@echo off
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LOCALAPPDATA%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" (echo Chrome not found & pause & exit /b 1)
start "" "%CHROME%" --remote-debugging-address=127.0.0.1 --remote-debugging-port=9223 --user-data-dir="%LOCALAPPDATA%\SentraFlowChrome" https://flow.google.com/
