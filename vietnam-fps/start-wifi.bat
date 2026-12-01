@echo off
REM Windows: dvojklik spustí server pre hru cez domácu WiFi
cd /d %~dp0
if not exist node_modules call npm install
call npm start
pause
