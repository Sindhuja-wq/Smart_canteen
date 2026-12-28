@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo   FoodBite - Smart Canteen ^& Hostel Mess Setup (Windows)
echo ============================================================
echo.

where python >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python is not installed or not in PATH. Install Python 3.11+ and retry.
    exit /b 1
)

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not in PATH. Install Node.js 18+ and retry.
    exit /b 1
)

echo [1/5] Generating local .env configuration if missing...
if not exist ".env" (
    python -c "import secrets; s = secrets.token_hex(32); tpl = open('.env.example', 'r', encoding='utf-8').read().replace('change-this-to-a-secure-random-hex-string', s); open('.env', 'w', encoding='utf-8').write(tpl); open('backend/.env', 'w', encoding='utf-8').write(tpl)"
    echo       Created .env and backend\.env with secure JWT secret.
) else (
    if not exist "backend\.env" copy /Y ".env" "backend\.env" >nul
    echo       Using existing .env configuration.
)

echo [2/5] Setting up Python virtual environment...
if not exist "backend\.venv\Scripts\python.exe" (
    python -m venv backend\.venv
)

echo [3/5] Installing backend Python dependencies...
backend\.venv\Scripts\python.exe -m pip install --upgrade pip
backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
if errorlevel 1 (
    echo [ERROR] Failed to install backend dependencies.
    exit /b 1
)

echo [4/5] Installing frontend Node.js dependencies...
pushd frontend
call npm install
if errorlevel 1 (
    popd
    echo [ERROR] Failed to install frontend dependencies.
    exit /b 1
)
popd

echo [5/5] Initializing SQLite database and base food catalog...
backend\.venv\Scripts\python.exe backend\app\utils\init_db.py
if errorlevel 1 (
    echo [ERROR] Database initialization failed.
    exit /b 1
)

echo.
echo ============================================================
echo   FoodBite Setup Complete! Run start.bat to launch.
echo ============================================================
endlocal
