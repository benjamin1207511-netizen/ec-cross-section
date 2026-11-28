@echo off
cd /d "%~dp0"
if exist .env (
  node --env-file=.env server/index.js
) else (
  node server/index.js
)
pause
