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

## 2) Backend (Python host: Render/Fly/Railway/VPS)
The backend is FastAPI + SQLAlchemy + psycopg (long-running Python process). Deploy it to a Python-capable host (not Cloudflare Workers).

**Render (example)**
- Service type: Web Service
- Root directory: `backend`
- Build command: `pip install -r requirements.txt`
- Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
- Health check path: `/api/v1/health`

**Docker (any container host)**
- Dockerfile: `backend/Dockerfile`
- Container runs migrations then starts Uvicorn (`alembic upgrade head && uvicorn ...`)

**Procfile**
- `backend/Procfile` included for platforms that use it.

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

## 3) Frontend (Cloudflare Pages) — recommended
- Connect GitHub repo in Cloudflare Pages (or use Wrangler).
- Root directory: `frontend`
- Build command: `npm run build`
- Build output directory: `dist`
- SPA fallback: `frontend/public/_redirects` is included (`/* /index.html 200`).
- Optional Wrangler config: `frontend/wrangler.toml`.

Environment variables (set in Cloudflare Pages dashboard):
- `VITE_API_BASE_URL=https://your-backend.example.com/api/v1`
- `VITE_SUPABASE_URL=...`
- `VITE_SUPABASE_ANON_KEY=...`
- `VITE_MAP_TILE_URL=https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png`
- `VITE_MAP_ATTRIBUTION=&copy; OpenStreetMap contributors`
- `VITE_DEMO_MODE=false` (production)

Manual deploy (after `wrangler login` or with `CLOUDFLARE_API_TOKEN` set locally):
```bash
cd frontend
npm run build
npx wrangler pages deploy dist --project-name civicpulse
```

## 3b) Frontend (Vercel alternative)
- Root directory: `frontend`
- Build command: `npm run build`
- Output directory: `dist`
- `vercel.json` includes SPA rewrite.
- Use the same `VITE_*` env vars as above.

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
