# CivicPulse API

Base: `/api/v1` (configurable). JSON responses. Auth via `Authorization: Bearer <Supabase JWT>`.

## Health
- `GET /health` — service status.

## Auth/Profile
- `GET /auth/me` — current profile (creates profile on first authenticated call).
- `PATCH /auth/me` — update own profile (name/avatar).
- `GET /auth/me/reports?page=&page_size=` — current user's reports.

## Categories
- `GET /categories?active_only=true`
- `POST /categories` (admin)

## Reports
- `POST /reports` — create report (auth required).
- `GET /reports` — list/filter/paginate (`status, category_id, q, is_demo, min_lat,max_lat,min_lng,max_lng, sort, page, page_size`).
- `GET /reports/map` — bbox/lightweight map query (`min_lat,max_lat,min_lng,max_lng,status,category_id,limit`).
- `GET /reports/{id}` — detail incl. media + timeline.
- `POST /reports/{id}/media` — multipart image upload (owner/mod/admin).

## Interactions
- `POST /reports/{id}/support` — toggle support (auth).
- `GET /reports/{id}/support` — support status/count (auth).
- `POST /reports/{id}/follow` — follow (auth).
- `DELETE /reports/{id}/follow` — unfollow (auth).
- `GET /me/follows` — followed report IDs (auth).

## Notifications
- `GET /notifications?unread_only=`
- `POST /notifications/{id}/read`
- `POST /notifications/read-all`

## Analytics (rule-based / SQL)
- `GET /analytics/public`
- `GET /analytics/trends?days=`
- `GET /analytics/recurring-areas?days=&min_reports=`
- `GET /analytics/admin/overview` (mod/admin)

## Community Intelligence (deterministic, no AI)
- `GET /intelligence/reports/{id}/related?refresh=`
- `POST /intelligence/reports/{id}/related/refresh`

## Admin/Moderation
- `GET /admin/reports` (mod/admin)
- `PATCH /admin/reports/{id}/status` (mod/admin; validated transitions)
- `GET /admin/moderation-logs` (mod/admin)
- `GET /admin/users` (admin)
- `PATCH /admin/users/{id}` (admin)
- `GET /admin/relations` (mod/admin)
- `POST /admin/relations/{id}/review` (mod/admin)

## Errors
JSON error format (FastAPI default): `{"detail": "..."}` with appropriate HTTP status codes (400/401/403/404/409/503).
