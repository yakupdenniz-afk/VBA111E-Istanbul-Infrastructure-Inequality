@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Istanbul Altyapi Kesintileri ^& SES-2023 Analiz Portali

echo ====================================================================
echo   Istanbul Altyapi Kesintileri ^& SES-2023 Analiz Portali (VBA111E)
echo ====================================================================
echo.

:: 1) Python yorumlayicisini sirayla bul (Windows Store sahte kisayoluna takilmadan)
set "PY_EXE="

if exist "%USERPROFILE%\anaconda3\python.exe" (
    set "PATH=%USERPROFILE%\anaconda3;%USERPROFILE%\anaconda3\Library\bin;%USERPROFILE%\anaconda3\Scripts;%PATH%"
    "%USERPROFILE%\anaconda3\python.exe" -c "import sys" >nul 2>&1
    if not errorlevel 1 set "PY_EXE=%USERPROFILE%\anaconda3\python.exe"
)

if not defined PY_EXE (
    if exist "%USERPROFILE%\miniconda3\python.exe" (
        set "PATH=%USERPROFILE%\miniconda3;%USERPROFILE%\miniconda3\Library\bin;%USERPROFILE%\miniconda3\Scripts;%PATH%"
        "%USERPROFILE%\miniconda3\python.exe" -c "import sys" >nul 2>&1
        if not errorlevel 1 set "PY_EXE=%USERPROFILE%\miniconda3\python.exe"
    )
)

if not defined PY_EXE (
    python -c "import sys" >nul 2>&1
    if not errorlevel 1 set "PY_EXE=python"
)

if not defined PY_EXE (
    py -c "import sys" >nul 2>&1
    if not errorlevel 1 set "PY_EXE=py"
)

if not defined PY_EXE (
    echo [HATA] Calisan bir Python 3 veya Anaconda kurulumu bulunamadi!
    echo Lutfen Anaconda veya https://www.python.org/ adresinden Python 3 kurun.
    echo.
    pause
    exit /b 1
)

echo [OK] Python bulundu: %PY_EXE%

:: 2) "requests" paketi eksikse otomatik kur
"%PY_EXE%" -c "import requests" >nul 2>&1
if errorlevel 1 (
    echo [BILGI] "requests" paketi eksik, otomatik kuruluyor...
    "%PY_EXE%" -m pip install requests
    if errorlevel 1 (
        echo [HATA] "requests" paketi kurulamadi. Internet baglantinizi kontrol edin.
        pause
        exit /b 1
    )
)

:: 3) 8050 portunda eski acik surec kontrolu
set "OLD_PID="
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":8050 .*LISTENING"') do (
    set "OLD_PID=%%P"
)

if defined OLD_PID (
    echo [UYARI] 8050 portunda eski acik bir surec tespit edildi ^(PID: %OLD_PID%^).
    echo         Port cakismasini onlemek icin eski surec kapatiliyor...
    taskkill /PID %OLD_PID% /F >nul 2>&1
    timeout /t 1 /nobreak >nul
)

:: 4) Sunucuyu baslat ve tarayicida http://127.0.0.1:8050/ adresini ac
echo [OK] Sunucu baslatiliyor: http://127.0.0.1:8050/
echo      ^(Kapatmak icin bu pencereyi kapatabilir veya Ctrl+C basabilirsiniz^)
echo.
start /b cmd /c "timeout /t 2 /nobreak >nul & start http://127.0.0.1:8050/"
"%PY_EXE%" "server.py"

echo.
pause
