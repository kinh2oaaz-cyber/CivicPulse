# CivicPulse Architecture

## Overview
CivicPulse is a modular monolith:
- **Frontend:** React + TypeScript SPA (Vite) served as static assets (Vercel target).
- **Backend:** FastAPI REST API (`/api/v1`) (Render target).
- **Data/Auth/Storage:** Supabase PostgreSQL + Supabase Auth + Supabase Storage.
- **Maps:** Leaflet + OpenStreetMap tiles.

No AI/ML components are used.

## Design principles
- Real DB-backed behavior (no fake dashboards/actions).
- Server-side authorization (roles never trusted from client).
- Deterministic community intelligence (transparent scoring/SQL aggregations).
- Modular boundaries inside a monolith (no microservices).

## Backend modules
- `api/v1/endpoints/` — thin HTTP routers.
- `services/` — business logic:
  - `report_service` behavior in endpoints + model layer (create/list/detail)
  - `related_service.py` — deterministic related-report scoring
  - `analytics_service.py` — SQL aggregations
  - `moderation_service.py` — status transitions + audit/notifications
  - `notification_service.py` — in-app notifications
  - `storage_service.py` — Supabase Storage upload/validation
- `models/` — SQLAlchemy models.
- `schemas/` — Pydantic request/response schemas.
- `core/` — config/security.
- `db/` — session, seed, Alembic migrations.

## Frontend modules
- `app/` routing/providers (React Router + TanStack Query + Auth context).
- `features/` auth, reporting, exploration, civic-intelligence, notifications, analytics, administration.
- `components/` reusable UI/layout.
- `pages/` route pages.
- `lib/` API client + Supabase client.

## Key flows
### Report submission
1. Citizen signs in (Supabase Auth).
2. Frontend posts report to `POST /api/v1/reports`.
3. Backend validates, stores report + initial timeline entry.
4. Frontend uploads image to `POST /api/v1/reports/{id}/media` (server validates + uploads to Supabase Storage).
5. Backend computes deterministic related suggestions (best effort).

### Moderation
1. Moderator/admin updates status via `PATCH /api/v1/admin/reports/{id}/status`.
2. Backend validates role + transition, writes `report_updates` + `moderation_logs`, notifies owner/followers.

### Community intelligence (non-AI)
- Related score = geo proximity (0–35) + category match (0–25) + keyword overlap (0–40).
- Stored with breakdown/reason and `review_status` (pending/confirmed/dismissed).
- Analytics/trends/recurring areas use SQL aggregations on real report records.
