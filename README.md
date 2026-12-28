# FoodBite — Smart Canteen & Hostel Mess Management System

**Tagline:** *Smart Meals. Less Waste. Better Campus.*

FoodBite is a full-stack campus dining intelligence platform combining skip-the-queue digital food ordering, attendance-driven demand estimation, constraint-based weekly menu rotation, kitchen display workflow, inventory alerts, and food wastage analytics.

---

## Core Capabilities

- **Official Student Domain Enforcement**: Student registration, login, and profile email updates are strictly restricted to `@srishakthi.ac.in`. Administrator login remains unrestricted by student email domain, and public admin registration is disabled.
- **Secure Student Account Linking**: Pre-imported campus student records cannot be hijacked using only a register number—matching official emails require administrator approval before unlocking private student records.
- **Hostel & Day Scholar Food Management**: Separate tabs for Hostel Students and Day Scholars Requiring Food (with required meal sessions), CSV & Excel (`.xlsx`) templates, interactive import preview with row-level validation, error report downloads, and explicit skip/update conflict handling.
- **Simplified Attendance Management**: Present / Absent marking for Hostel Students and Day Scholars Requiring Food (unmarked students are tracked separately and never assumed absent), plus CSV/XLSX template downloads and validated attendance imports (`Present`/`P`, `Absent`/`A`, `DD-MM-YYYY` / `YYYY-MM-DD`).
- **Attendance-Based Smart Demand Estimation Engine**: Calculates `Expected meal demand = Present hostel students eligible for the meal + Present day scholars enrolled for that meal + Additional confirmed food orders not already counted`, separated by Vegetarian and Non-Vegetarian demand, with `ceil()` safety buffers, provisional flags when attendance is incomplete, What-If Simulator, and manager overrides.
- **Constraint-Based Weekly Menu Generator**: Rotates 7-day menus enforcing 3 distinct non-veg days (Chicken, Mutton, Fish), mandatory vegetarian alternatives, consecutive-day/week non-repetition, ingredient checks, and student poll integration.
- **Ordering, Tokens & Kitchen Display (KDS)**: Slot-based pre-ordering, Pay at Counter, QR code + single-use collection tokens, Kanban KDS, inventory alerts, food wastage tracking, menu voting, feedback, notifications, and CSV exports.

---

## Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS, React Router DOM, Axios, Lucide React, Recharts, Framer Motion, Sonner, `qrcode.react`
- **Backend**: Python 3.11+, FastAPI, SQLAlchemy 2.0, Pydantic v2, Uvicorn, `openpyxl`, `argon2-cffi`, `PyJWT`
- **Database**: SQLite (`backend/data/canteeniq.db`, portable to PostgreSQL via `DATABASE_URL`)

---

## Installation & Running (Windows 11)

1. Run setup (creates `.env`, `backend\.venv`, installs dependencies, and initializes the base catalog **without** creating fake students or operational data):
   ```bat
   setup.bat
   ```
2. Create your personal administrator account privately:
   ```powershell
   .\backend\.venv\Scripts\python.exe .\backend\create_admin.py
   ```
3. Start the application:
   ```bat
   start.bat
   ```
   - **Frontend**: `http://localhost:5173`
   - **Backend API**: `http://127.0.0.1:8000`
   - **Swagger API Docs**: `http://127.0.0.1:8000/docs`
   - **Health Check**: `http://127.0.0.1:8000/api/health`

---

## Testing

Run backend automated tests (each suite uses an isolated temporary SQLite database):
```bat
backend\.venv\Scripts\pytest.exe backend\tests\test_create_admin.py -v
backend\.venv\Scripts\pytest.exe backend\tests\test_canteeniq.py -v
```

Run frontend production build:
```bat
cd frontend && npm run build
```
