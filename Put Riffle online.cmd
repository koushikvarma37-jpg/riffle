@echo off
cd /d "%~dp0"
where npx >nul 2>nul
if errorlevel 1 (
  echo Node.js is needed first. Get it from https://nodejs.org then run this again.
  pause
  exit /b 1
)
echo Sign in to Vercel in the browser window that opens. Then press Enter for each question to accept the default.
call npx --yes vercel login
if errorlevel 1 goto bad
call npx --yes vercel --prod
if errorlevel 1 goto bad
echo.
echo Done. Open the address above in Safari on your iPhone, tap Share, then Add to Home Screen.
pause
exit /b 0
:bad
echo.
echo That did not finish. Copy the message above and send it to Claude.
pause
exit /b 1
