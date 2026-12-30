@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title Istanbul Analiz Portali - Anlik HTTPS Paylasim (Cloudflare Tunnel)

echo ====================================================================
echo   Istanbul Altyapi Kesintileri ^& SES-2023 Analiz Portali
echo   Anlik Herkese Acik HTTPS Link Olusturucu
echo ====================================================================
echo.

:: 1) Python yorumlayicisini bul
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
    pause
    exit /b 1
)

:: 2) "requests" paketi eksikse otomatik kur
"%PY_EXE%" -c "import requests" >nul 2>&1
if errorlevel 1 (
    echo [BILGI] "requests" paketi kuruluyor...
    "%PY_EXE%" -m pip install requests
)

:: 3) Cloudflare Tunnel (cloudflared) kontrolu ve gerekirse winget ile kurulum
set "CF_EXE="
where cloudflared >nul 2>&1
if not errorlevel 1 set "CF_EXE=cloudflared"

if not defined CF_EXE if exist "%ProgramFiles(x86)%\cloudflared\cloudflared.exe" set "CF_EXE=%ProgramFiles(x86)%\cloudflared\cloudflared.exe"
if not defined CF_EXE if exist "%ProgramFiles%\cloudflared\cloudflared.exe" set "CF_EXE=%ProgramFiles%\cloudflared\cloudflared.exe"
if not defined CF_EXE if exist "%LOCALAPPDATA%\Microsoft\WinGet\Links\cloudflared.exe" set "CF_EXE=%LOCALAPPDATA%\Microsoft\WinGet\Links\cloudflared.exe"

if not defined CF_EXE (
    echo [BILGI] Cloudflare Tunnel ^(cloudflared^) yuklu degil.
    echo [KOMUT] winget install --id Cloudflare.cloudflared --accept-package-agreements --accept-source-agreements
    echo.
    winget install --id Cloudflare.cloudflared --accept-package-agreements --accept-source-agreements
    where cloudflared >nul 2>&1
    if not errorlevel 1 set "CF_EXE=cloudflared"
    if not defined CF_EXE if exist "%ProgramFiles(x86)%\cloudflared\cloudflared.exe" set "CF_EXE=%ProgramFiles(x86)%\cloudflared\cloudflared.exe"
    if not defined CF_EXE if exist "%ProgramFiles%\cloudflared\cloudflared.exe" set "CF_EXE=%ProgramFiles%\cloudflared\cloudflared.exe"
    if not defined CF_EXE if exist "%LOCALAPPDATA%\Microsoft\WinGet\Links\cloudflared.exe" set "CF_EXE=%LOCALAPPDATA%\Microsoft\WinGet\Links\cloudflared.exe"
)

if not defined CF_EXE (
    echo.
    echo [HATA] cloudflared kurulamadi veya bulunamadi.
    echo Manuel kurulum icin PowerShell/CMD ekraninda su komutu calistirin:
    echo   winget install --id Cloudflare.cloudflared
    echo Ardindan bu pencereyi kapatip paylas.bat dosyasini tekrar acin.
    pause
    exit /b 1
)

:: 4) 8050 portunda sunucu acik degilse arka planda server.py baslat
set "SRV_PID="
for /f "tokens=5" %%P in ('netstat -ano ^| findstr /R /C:":8050 .*LISTENING"') do (
    set "SRV_PID=%%P"
)

if not defined SRV_PID (
    echo [OK] Yerel sunucu ^(server.py^) arka planda baslatiliyor...
    set "QUIET_LOGS=1"
    start /b "" "%PY_EXE%" "server.py"
    timeout /t 2 /nobreak >nul
) else (
    echo [OK] Yerel sunucu 8050 portunda zaten calisiyor ^(PID: %SRV_PID%^).
)

echo.
echo ====================================================================
echo   HERKESE ACIK HTTPS LINKI OLUSTURULUYOR...
echo   Asagida kutu icinde cikacak olan:
echo      https://....trycloudflare.com
echo   adresini kopyalayip arkadaslariniza gonderebilirsiniz!
echo   ^(Paylasimi durdurmak icin bu pencereyi kapatmaniz yeterlidir^)
echo ====================================================================
echo.

"%CF_EXE%" tunnel --url http://127.0.0.1:8050

echo.
pause
