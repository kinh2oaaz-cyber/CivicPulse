# CivicPulse

**SMARTER COMMUNITIES. BETTER CITIES.**

CivicPulse is an independent, non-government civic reporting and community intelligence platform. It helps citizens report local infrastructure problems, discover nearby issues, understand recurring community problems, and follow their progress through transparent, rule-based (non-AI) community intelligence.

> **Zero AI by design:** CivicPulse does not use LLMs, generative AI, ML models, embeddings, vector databases, or AI APIs. Category selection is manual, and insights are deterministic calculations based on real database records.

## Problem statement

Local civic issues (road damage, garbage, broken lights, waterlogging, damaged facilities) are often reported through fragmented channels. Citizens lack visibility into whether others reported the same issue, and communities lack transparent, location-aware trend information.

## Solution

CivicPulse provides:
- Citizen issue reporting with photo evidence and map-based location.
- Public issue exploration (list + interactive map).
- Deterministic community intelligence (nearby/related reports, recurring-area trends, SQL analytics).
- Follow/support and in-app notifications.
- Moderator/admin review workflow with audit logs and transparent status history.

## Core features

- **Public website:** landing page, explore issues, community map, issue detail, about/privacy/terms.
- **Auth (Supabase Auth):** register/login/logout/password reset, session restore, protected routes, role-aware access (`citizen`, `moderator`, `admin`).
- **Reporting:** title/description/category/image/location, validation, image preview/replace, manual location + optional browser geolocation, submission review, duplicate-submit protection.
- **Community map:** Leaflet + OpenStreetMap, real DB markers, category/status filters, bounds-based loading, clustering, popup → detail.
- **Community intelligence (rule-based):** related reports scored by distance (Haversine) + category match + keyword overlap; transparent score breakdown; moderator confirm/dismiss; never auto-merged.
- **Community engagement:** one-support-per-user toggle, follow/unfollow, in-app notifications.
- **Moderation/admin:** queue, filters/search, status transitions, notes, evidence, moderation logs, user role/status management.
- **Analytics:** SQL-backed public/admin charts (Recharts), date filters, honest empty states. Report volume is not a measure of verified incidents.

## Tech stack

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, React Router, TanStack Query, React Hook Form, Zod, Recharts, Leaflet/React Leaflet, Lucide React.
- **Backend:** Python, FastAPI, Pydantic, SQLAlchemy 2, Alembic, PostgreSQL.
- **Platform:** Supabase (PostgreSQL/Auth/Storage), OpenStreetMap tiles.
- **Deploy targets:** Vercel (frontend), Render (backend), Supabase (managed services).

## Architecture overview

Modular monolith with a React SPA frontend and a FastAPI REST API (`/api/v1`). Business logic lives in backend services; routes are thin. PostgreSQL is the source of truth. Supabase Auth issues JWTs; backend verifies JWTs and enforces role-based authorization server-side.

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Database overview

Core tables: `profiles`, `categories`, `reports`, `report_media`, `report_updates`, `report_supports`, `report_follows`, `report_relations`, `notifications`, `moderation_logs`. UUID PKs, FKs, unique constraints, timestamps, indexes, Alembic migrations.

See [`docs/DATABASE.md`](docs/DATABASE.md).

## Project structure

```text
civicpulse/
├── frontend/                 # React + TypeScript + Vite app
├── backend/                  # FastAPI app, Alembic migrations, tests
├── docs/                     # Architecture/API/DB/Security/Deployment docs
├── README.md
├── .gitignore
└── LICENSE
```

## Local setup

### Prerequisites
- Node.js 20+ and npm
- Python 3.11+
- A Supabase project (PostgreSQL + Auth + Storage) or a local PostgreSQL database

### 1) Clone and configure env

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

Fill in values (see Environment variables). Never commit real secrets.

### 2) Database setup

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate
# macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
alembic upgrade head
python -m app.db.seed
```

### 3) Run backend

```bash
cd backend
uvicorn app.main:app --reload --port 8000
```

API: `http://localhost:8000/api/v1` (docs at `/docs`).

### 4) Run frontend

```bash
cd frontend
npm install
npm run dev
```

App: `http://localhost:5173`.

## Environment variables

### Backend (`backend/.env`)
See [`backend/.env.example`](backend/.env.example). Key values:
- `APP_ENV`, `APP_NAME`, `API_V1_PREFIX`
- `DATABASE_URL` (PostgreSQL/ Supabase connection string)
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (server-only)
- `SUPABASE_JWT_SECRET` or JWKS config for JWT verification
- `SUPABASE_STORAGE_BUCKET` (default `report-media`)
- `CORS_ORIGINS` (frontend URL)
- `DEMO_SEED_ENABLED` (for local/demo seeding only)

### Frontend (`frontend/.env`)
See [`frontend/.env.example`](frontend/.env.example). Key values:
- `VITE_API_BASE_URL`
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`
- `VITE_MAP_TILE_URL` (OpenStreetMap default)
- `VITE_APP_NAME=CivicPulse`

## Testing

```bash
# Backend
cd backend
pytest

# Frontend
cd frontend
npm run test
npm run lint
npm run typecheck
npm run build
```

E2E (Playwright) tests are included for core flows when configured; see `docs/DEPLOYMENT.md` / test notes.

## Deployment

- **Frontend (Vercel):** set env vars, build command `npm run build`, output `dist`, SPA rewrite enabled (`frontend/vercel.json`).
- **Backend (Render):** Python web service, start command `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, set env vars, health check `/api/v1/health`.
- **Supabase:** run Alembic migrations against Supabase Postgres, configure Auth providers/redirect URLs, create storage bucket and policies.

See [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Community intelligence (non-AI)

CivicPulse uses transparent, deterministic logic:
- **Related reports:** score = distance (0–35) + category match (0–25) + keyword overlap (0–40). Score breakdown and matched reasons are stored and shown. Moderators confirm/dismiss suggestions; reports are never auto-merged.
- **Trends/insights:** SQL aggregations over real report data (time window, category, area). No fabricated numbers.
- **No AI:** no LLMs, no ML models, no AI APIs, no embeddings.

## Privacy and security

- Server-side JWT verification and role-based authorization (roles not trusted from client).
- RLS/database policies and service-side checks for ownership.
- No public exposure of emails, private notes, or service keys.
- Manual location selection supported; GPS optional; location precision handled responsibly.
- Upload validation (type/size) and safe storage paths.
- See [`docs/SECURITY.md`](docs/SECURITY.md).

## Known limitations

- Supabase credentials are required for real Auth/Storage/managed Postgres operation; local Postgres can be used for API development.
- Email/push delivery depends on provider configuration; in-app notifications are implemented first.
- Reverse geocoding is not required; location labels are user-provided/manual.
- PostGIS is optional; the default implementation uses lat/lng + Haversine/bounds queries.
- Demo data is clearly labeled and must not be presented as verified real incidents.

## Future improvements

- Bangla localization (i18n scaffold ready).
- Optional PostGIS spatial indexes.
- Public agency integration (only with real partnership).
- SMS/WhatsApp intake channels.
- Advanced duplicate-review workflow and evidence verification tooling.
- Accessibility audit and performance budgets.
