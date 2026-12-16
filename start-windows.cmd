@echo off
cd /d "%~dp0"
where node >nul 2>&1 || (echo Install Node.js 24 LTS and try again. & pause & exit /b 1)
if not exist .env copy .env.example .env >nul
echo Sentra Studio - open http://127.0.0.1:4781
node --env-file=.env server.mjs
pause
