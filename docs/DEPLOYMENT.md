# CivicPulse Deployment

## Prerequisites
- Supabase project (Postgres + Auth + Storage)
- Render account (backend)
- Vercel account (frontend)

## 1) Supabase
1. Create a Supabase project.
2. Get:
   - Project URL
   - Anon key
   - Service role key (server only)
   - JWT secret (Project Settings > API)
   - Postgres connection string
3. Create storage bucket: `report-media` (or your configured name).
4. Apply DB migrations:
   ```bash
   cd backend
   pip install -r requirements.txt
   # set DATABASE_URL to Supabase Postgres
   alembic upgrade head
   python -m app.db.seed  # optional demo data (labeled)
   ```
5. Auth settings:
   - Enable Email auth.
   - Configure site URL / redirect URLs for frontend domain.
   - For local dev, allow `http://localhost:5173`.
6. Storage bucket:
   - Create bucket `report-media` (or your configured name).
   - Configure bucket access policy appropriate to your deployment. The backend uploads using the service role key.
   - If making bucket public for image reads, restrict writes to server-side/service role only.
7. RLS:
   - Apply migrations (`alembic upgrade head`) which includes `0002_rls_policies.py`.
   - Review `backend/db/rls_policies.sql` in Supabase SQL editor if applying manually.
   - Test with anon/authenticated keys (not service role) before relying on direct Data API access.

## 2) Backend (Render)
- Service type: Web Service
- Root directory: `backend`
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health check path: `/api/v1/health`

Environment variables (set in Render dashboard):
- `APP_ENV=production`
- `DEBUG=false`
- `API_V1_PREFIX=/api/v1`
- `DATABASE_URL=...` (Supabase Postgres connection string)
- `SUPABASE_URL=...`
- `SUPABASE_ANON_KEY=...`
- `SUPABASE_SERVICE_ROLE_KEY=...` (server-only)
- `SUPABASE_JWT_JWKS_URL=...` (recommended) or `SUPABASE_JWT_SECRET=...` (legacy)
- `SUPABASE_JWT_ISSUER=https://<project-ref>.supabase.co/auth/v1` (recommended)
- `SUPABASE_JWT_AUDIENCE=authenticated`
- `SUPABASE_JWT_ALGORITHMS=ES256` (or `HS256` for legacy secret projects)
- `SUPABASE_STORAGE_BUCKET=report-media`
- `STORAGE_MAX_UPLOAD_BYTES=5242880`
- `CORS_ORIGINS=https://your-frontend.vercel.app`
- `AUTH_DEV_BYPASS=false` (required false in production)
- `RATE_LIMIT_ENABLED=true`
- `DEMO_SEED_ENABLED=false`

## 3) Frontend (Vercel)
- Root directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- `vercel.json` includes SPA rewrite.

Environment variables:
- `VITE_API_BASE_URL=https://your-backend.onrender.com/api/v1`
- `VITE_SUPABASE_URL=...`
- `VITE_SUPABASE_ANON_KEY=...`
- `VITE_MAP_TILE_URL=https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`
- `VITE_MAP_ATTRIBUTION=&copy; OpenStreetMap contributors`

## 4) Post-deploy verification
- `GET /api/v1/health` returns ok.
- Frontend loads and can fetch `/categories` and `/reports`.
- Register/login works (Supabase).
- Report creation works.
- Image upload works (bucket/policy configured).
- Map shows reports.
- Admin role can update status.

## Notes
- Do not deploy with `AUTH_DEV_BYPASS=true`.
- Do not seed demo data into production unless explicitly desired and clearly labeled.
- No AI keys are required or used.
