@echo off
chcp 65001 >nul
title Prenos suborov iPhone - PC
cd /d "%~dp0"

set PY=py -3
%PY% --version >nul 2>&1 || set PY=python
%PY% --version >nul 2>&1 || (
  echo Python nie je nainstalovany.
  echo Nainstaluj ho z Microsoft Store ^(hladaj "Python 3"^) alebo z python.org a spusti znova.
  pause
  exit /b 1
)

rem Kniznica pre QR kod - nainstaluje sa len pri prvom spusteni
%PY% -c "import qrcode" >nul 2>&1 || %PY% -m pip install --quiet --user qrcode

%PY% prenos.py
pause
