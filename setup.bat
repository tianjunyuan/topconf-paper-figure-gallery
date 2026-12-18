@echo off
setlocal
cd /d "%~dp0"
where git >nul 2>&1 || (echo Git required & pause & exit /b 1)
where node >nul 2>&1 || (echo Node.js 22+ required & pause & exit /b 1)
node custom/local-server/cli.mjs setup
if errorlevel 1 (pause & exit /b 1)
if not defined FIGUREFORGE_NO_OPEN pause

