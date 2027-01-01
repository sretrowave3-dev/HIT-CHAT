@echo off
setlocal
cd /d "%~dp0\.."

echo Starting Meetiour from this PC...
if not exist ".next" (
  echo No production build found - building Meetiour first...
  call npm run build
)

echo.
echo Auth Mode: LOCAL DEV PASSWORD + PROFILE (Google OAuth disabled)
echo Tip: Make sure OWNER_ACCESS_PASSWORD and DATABASE_URL are set in .env.local
echo Tip: To let friends outside your Wi-Fi join for $0, run in another terminal:
echo   cloudflared tunnel --url http://localhost:3000
echo.

set NODE_ENV=production
set DISABLE_GOOGLE_AUTH=true
node server/laptop-server.mjs
