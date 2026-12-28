@echo off
setlocal enabledelayedexpansion

echo ============================================================
echo   Starting FoodBite - Smart Canteen ^& Hostel Mess System
echo ============================================================

if not exist "backend\.venv\Scripts\python.exe" (
    echo [INFO] Virtual environment not found. Running setup.bat first...
    call setup.bat
    if errorlevel 1 exit /b 1
)

REM Find free backend port starting from 8000 (do not terminate unrelated processes)
for /f %%p in ('python -c "import socket; p=8000; s=socket.socket(); print(next(port for port in range(8000,8020) if socket.socket().connect_ex(('127.0.0.1', port)) != 0))"') do set BACKEND_PORT=%%p

REM Find free frontend port starting from 5173
for /f %%p in ('python -c "import socket; print(next(port for port in range(5173,5193) if socket.socket().connect_ex(('127.0.0.1', port)) != 0))"') do set FRONTEND_PORT=%%p

echo.
echo Starting FastAPI Backend on http://127.0.0.1:%BACKEND_PORT% ...
start "FoodBite Backend" cmd /k "cd /d %~dp0backend && .venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port %BACKEND_PORT% --reload"

echo Starting React Frontend on http://localhost:%FRONTEND_PORT% ...
start "FoodBite Frontend" cmd /k "cd /d %~dp0frontend && set VITE_API_BASE_URL=http://127.0.0.1:%BACKEND_PORT%/api && npm run dev -- --port %FRONTEND_PORT% --host 127.0.0.1"

echo.
echo ============================================================
echo   FoodBite is launching in separate terminal windows!
echo   Frontend URL     : http://localhost:%FRONTEND_PORT%
echo   Backend API URL  : http://127.0.0.1:%BACKEND_PORT%
echo   Swagger API Docs : http://127.0.0.1:%BACKEND_PORT%/docs
echo   Health Check     : http://127.0.0.1:%BACKEND_PORT%/api/health
echo ============================================================
echo   Create personal admin: backend\.venv\Scripts\python.exe backend\create_admin.py
echo ============================================================
endlocal
