# CivicPulse Security

## Authentication & authorization
- Supabase Auth handles user registration/login/password reset on the frontend.
- Backend verifies Supabase JWTs (`Authorization: Bearer ...`) server-side.
- Supported verification modes (configure one):
  - **JWKS (recommended for modern Supabase signing keys):** `SUPABASE_JWT_JWKS_URL` + `SUPABASE_JWT_ALGORITHMS` (e.g. `ES256`/`RS256`) and optional `SUPABASE_JWT_ISSUER`.
  - **Shared secret (legacy HS256 projects):** `SUPABASE_JWT_SECRET` + `SUPABASE_JWT_ALGORITHMS=HS256`.
- Token checks: signature, expiry (`exp`), audience (`SUPABASE_JWT_AUDIENCE`, default `authenticated`), and issuer when configured.
- Profile/role is loaded from DB (`profiles`). **Roles are never trusted from client input.**
- Role-based access is enforced server-side (`citizen`, `moderator`, `admin`).
- Dev bypass (`AUTH_DEV_BYPASS`) is for local development only, blocked by config in production, and also blocked by runtime defense-in-depth.

## Data access controls (application layer)
- Users can create reports and manage their own follow/support interactions.
- Users cannot set report status to verified/resolved (moderation endpoints only).
- Moderation actions are logged in `moderation_logs`.
- Private moderation notes (`note_private`) are stored server-side and not exposed by public endpoints.
- Notification endpoints only return/update the authenticated user's notifications.

## Row Level Security (Supabase/Postgres)
RLS policies are provided for direct Supabase Data API/Postgres access (defense-in-depth). The FastAPI backend uses a server-side DB connection and enforces authorization in services/endpoints.

- Migration: `backend/alembic/versions/0002_rls_policies.py`
- Reference SQL: `backend/db/rls_policies.sql`
- Covers all 10 tables: `profiles`, `categories`, `reports`, `report_media`, `report_updates`, `report_supports`, `report_follows`, `report_relations`, `notifications`, `moderation_logs`.
- Key protections:
  - profiles: users can insert/update own profile; trigger prevents non-admin role/is_active escalation.
  - reports: public read; authenticated insert own; owner limited update/delete only while `submitted`; moderator/admin moderation updates.
  - report_media: public read; owner/mod/admin insert/delete.
  - report_updates: public read; moderator/admin insert.
  - supports/follows: owner-only write; uniqueness constraints prevent duplicates.
  - notifications: owner-only select/update; no client insert policy.
  - moderation_logs: moderator/admin select only; no client write policies.
- Helper functions (`is_admin`, `is_moderator_or_admin`) are `SECURITY DEFINER` with fixed `search_path` to avoid RLS recursion.
- **Important:** test RLS in a real Supabase project (with `anon`/`authenticated` roles) before relying on it.

## Storage security
- Server-mediated upload endpoint validates ownership/role before upload.
- Validation: max size (`STORAGE_MAX_UPLOAD_BYTES`), allowed MIME/signature (JPEG/PNG/WEBP), declared content-type/signature mismatch rejection.
- JPEG EXIF APP1 metadata is stripped before upload (lightweight built-in stripper).
- Storage paths are generated server-side (`reports/{report_id}/{uuid}.{ext}`).
- Supabase service role key is server-only; never exposed to frontend.
- Bucket policy must be configured in Supabase (see DEPLOYMENT).

## Rate limiting
- In-memory fixed-window rate limiting (single-process modular monolith, no external service).
- Configurable via env (`RATE_LIMIT_*`).
- Applied to auth, report creation, media upload, interactions (support/follow), and admin endpoints.
- Returns HTTP `429` with `Retry-After` header.
- For multi-instance production, use a shared store (Redis) or edge rate limiting; current implementation is per-process.

## Secrets & config
- No secrets in frontend. Only public Supabase URL/anon key in frontend env.
- Backend secrets (DB URL, service role key, JWT secret/JWKS config) are server-only.
- Production config validation fails fast for unsafe settings (dev bypass/debug/local DB/localhost CORS/missing auth verification).
- `.env.example` files provided; real `.env` files are gitignored.

## Privacy protections
- No public email exposure.
- Manual location selection supported; GPS optional.
- UI warns against private personal data in reports.
- Demo data clearly labeled.

## Known security follow-ups
- Add distributed rate limiting (Redis/edge) for multi-instance deployments.
- Extend metadata stripping for PNG/WebP where needed.
- Add CSP/security headers at edge/reverse proxy.
- Add full Supabase Storage bucket RLS/policies SQL for your exact project setup.
- Add automated integration tests against a real Supabase test project (Auth + Postgres + Storage + RLS).
