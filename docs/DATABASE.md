# CivicPulse Database

PostgreSQL (Supabase) with Alembic migrations.

## Tables

### profiles
- `id` UUID PK (matches Supabase Auth user id)
- `full_name`, `avatar_url`
- `role` (`citizen|moderator|admin`) — server-controlled
- `is_active`, `last_sign_in_at`, timestamps

### categories
- `id` UUID PK, `name`, `slug` unique, `description`, `icon_key`, `sort_order`, `is_active`

### reports
- `id` UUID PK
- `user_id` FK profiles, `category_id` FK categories
- `title`, `description`, `status`
- `latitude`, `longitude`, `location_label`
- `is_demo`, `support_count`
- `created_at`, `updated_at`, `verified_at`, `resolved_at`
- Indexes: status, category, created_at, lat/lng, composite status/category+created

### report_media
- `id`, `report_id` FK reports
- `storage_path`, `public_url`, `mime_type`, `size_bytes`, `is_primary`, `created_at`

### report_updates
- Public timeline entries for status changes/notes.
- `report_id`, `actor_id`, `status`, `note_public`, `created_at`

### report_supports / report_follows
- Unique `(report_id, user_id)` to prevent duplicates.

### report_relations
- Deterministic related-report suggestions.
- `report_a_id`, `report_b_id` unique pair
- `similarity_score`, `reason` (JSON breakdown), `review_status`, reviewer/timestamps

### notifications
- In-app notifications for owners/followers.
- `user_id`, `type`, `title`, `body`, `report_id`, `is_read`, `created_at`

### moderation_logs
- Audit trail for moderation/admin actions.
- `actor_id`, `report_id`, `target_user_id`, `action`, `previous_value`, `new_value`, `note_private`, `created_at`

## Migration
- Alembic config: `backend/alembic.ini`
- Migrations:
  - `backend/alembic/versions/0001_initial.py` (base schema)
  - `backend/alembic/versions/0002_rls_policies.py` (Supabase RLS policies, helper functions, profile privilege-escalation trigger)
- Reference RLS SQL: `backend/db/rls_policies.sql`
- Run: `cd backend && alembic upgrade head`

## Seed
- `python -m app.db.seed` creates categories and clearly labeled demo reports (`is_demo=true`).
- Demo data must not be presented as verified real incidents.
