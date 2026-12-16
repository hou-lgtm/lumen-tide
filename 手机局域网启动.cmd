@echo off
cd /d "%~dp0"
echo Lumen Tide - Keep this window open while playing on Wi-Fi.
echo Close this window to stop the LAN server.
node serve.cjs
pause
