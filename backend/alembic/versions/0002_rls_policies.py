"""add RLS policies for Supabase

Revision ID: 0002_rls_policies
Revises: 0001_initial
Create Date: 2026-12-29 00:30:00
"""
from typing import Sequence, Union

from alembic import op

# revision identifiers, used by Alembic.
revision: str = "0002_rls_policies"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        -- Local PostgreSQL compatibility: Supabase provides auth.uid(). For non-Supabase local dev,
        -- create a minimal stub so RLS policies can be applied for schema verification.
        -- In Supabase, auth.uid() already exists and this block does nothing.
        DO $$
        BEGIN
          IF NOT EXISTS (
            SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
            WHERE n.nspname = 'auth' AND p.proname = 'uid'
          ) THEN
            CREATE SCHEMA IF NOT EXISTS auth;
            CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS 'SELECT NULL::uuid';
          END IF;
        END
        $$;

        -- Helper functions (SECURITY DEFINER to avoid RLS recursion). Review before use.
        create or replace function public.is_admin()
        returns boolean
        language sql
        stable
        security definer
        set search_path = public
        as $$
          select exists (
            select 1 from public.profiles p
            where p.id = auth.uid() and p.role = 'admin' and p.is_active = true
          );
        $$;

        create or replace function public.is_moderator_or_admin()
        returns boolean
        language sql
        stable
        security definer
        set search_path = public
        as $$
          select exists (
            select 1 from public.profiles p
            where p.id = auth.uid() and p.role in ('moderator','admin') and p.is_active = true
          );
        $$;

        revoke all on function public.is_admin() from public;
        revoke all on function public.is_moderator_or_admin() from public;
        grant execute on function public.is_admin() to authenticated;
        grant execute on function public.is_moderator_or_admin() to authenticated;

        -- Prevent role/self-privilege escalation via direct table updates.
        create or replace function public.prevent_profile_privilege_escalation()
        returns trigger
        language plpgsql
        security definer
        set search_path = public
        as $$
        begin
          if tg_op = 'UPDATE' then
            if new.role is distinct from old.role or new.is_active is distinct from old.is_active then
              -- Allow trusted backend/service connections (no Supabase end-user JWT context).
              -- Direct Supabase user access is still protected by RLS + this check.
              if auth.uid() is not null and not public.is_admin() then
                raise exception 'Only admins can change role or active status';
              end if;
            end if;
            if new.id is distinct from old.id then
              raise exception 'Profile id cannot be changed';
            end if;
          end if;
          return new;
        end;
        $$;

        drop trigger if exists trg_prevent_profile_privilege_escalation on public.profiles;
        create trigger trg_prevent_profile_privilege_escalation
        before update on public.profiles
        for each row execute function public.prevent_profile_privilege_escalation();

        -- Enable RLS
        alter table public.profiles enable row level security;
        alter table public.categories enable row level security;
        alter table public.reports enable row level security;
        alter table public.report_media enable row level security;
        alter table public.report_updates enable row level security;
        alter table public.report_supports enable row level security;
        alter table public.report_follows enable row level security;
        alter table public.report_relations enable row level security;
        alter table public.notifications enable row level security;
        alter table public.moderation_logs enable row level security;

        -- PROFILES
        drop policy if exists profiles_select_public on public.profiles;
        create policy profiles_select_public on public.profiles
          for select using (true);
        drop policy if exists profiles_insert_own on public.profiles;
        create policy profiles_insert_own on public.profiles
          for insert to authenticated
          with check (id = auth.uid());
        drop policy if exists profiles_update_own on public.profiles;
        create policy profiles_update_own on public.profiles
          for update to authenticated
          using (id = auth.uid() or public.is_admin())
          with check (id = auth.uid() or public.is_admin());

        -- CATEGORIES
        drop policy if exists categories_select_public on public.categories;
        create policy categories_select_public on public.categories
          for select using (is_active = true or public.is_moderator_or_admin());
        drop policy if exists categories_admin_insert on public.categories;
        create policy categories_admin_insert on public.categories
          for insert to authenticated
          with check (public.is_admin());
        drop policy if exists categories_admin_update on public.categories;
        create policy categories_admin_update on public.categories
          for update to authenticated
          using (public.is_admin())
          with check (public.is_admin());

        -- REPORTS
        drop policy if exists reports_select_public on public.reports;
        create policy reports_select_public on public.reports
          for select using (true);
        drop policy if exists reports_insert_own on public.reports;
        create policy reports_insert_own on public.reports
          for insert to authenticated
          with check (user_id = auth.uid());
        drop policy if exists reports_update_own_pending on public.reports;
        create policy reports_update_own_pending on public.reports
          for update to authenticated
          using (user_id = auth.uid() and status = 'submitted')
          with check (user_id = auth.uid() and status = 'submitted');
        drop policy if exists reports_update_moderator on public.reports;
        create policy reports_update_moderator on public.reports
          for update to authenticated
          using (public.is_moderator_or_admin())
          with check (public.is_moderator_or_admin());
        drop policy if exists reports_delete_own_pending on public.reports;
        create policy reports_delete_own_pending on public.reports
          for delete to authenticated
          using (user_id = auth.uid() and status = 'submitted');

        -- REPORT MEDIA
        drop policy if exists report_media_select_public on public.report_media;
        create policy report_media_select_public on public.report_media
          for select using (true);
        drop policy if exists report_media_insert_owner_or_mod on public.report_media;
        create policy report_media_insert_owner_or_mod on public.report_media
          for insert to authenticated
          with check (
            public.is_moderator_or_admin() or
            exists (
              select 1 from public.reports r
              where r.id = report_id and r.user_id = auth.uid()
            )
          );
        drop policy if exists report_media_delete_owner_or_mod on public.report_media;
        create policy report_media_delete_owner_or_mod on public.report_media
          for delete to authenticated
          using (
            public.is_moderator_or_admin() or
            exists (
              select 1 from public.reports r
              where r.id = report_id and r.user_id = auth.uid()
            )
          );

        -- REPORT UPDATES (public timeline is readable; writes by moderators/admins only via direct DB access)
        drop policy if exists report_updates_select_public on public.report_updates;
        create policy report_updates_select_public on public.report_updates
          for select using (true);
        drop policy if exists report_updates_insert_mod on public.report_updates;
        create policy report_updates_insert_mod on public.report_updates
          for insert to authenticated
          with check (public.is_moderator_or_admin());

        -- SUPPORTS
        drop policy if exists report_supports_select_public on public.report_supports;
        create policy report_supports_select_public on public.report_supports
          for select using (true);
        drop policy if exists report_supports_insert_own on public.report_supports;
        create policy report_supports_insert_own on public.report_supports
          for insert to authenticated
          with check (user_id = auth.uid());
        drop policy if exists report_supports_delete_own on public.report_supports;
        create policy report_supports_delete_own on public.report_supports
          for delete to authenticated
          using (user_id = auth.uid());

        -- FOLLOWS
        drop policy if exists report_follows_select_own on public.report_follows;
        create policy report_follows_select_own on public.report_follows
          for select to authenticated
          using (user_id = auth.uid() or public.is_moderator_or_admin());
        drop policy if exists report_follows_insert_own on public.report_follows;
        create policy report_follows_insert_own on public.report_follows
          for insert to authenticated
          with check (user_id = auth.uid());
        drop policy if exists report_follows_delete_own on public.report_follows;
        create policy report_follows_delete_own on public.report_follows
          for delete to authenticated
          using (user_id = auth.uid());

        -- REPORT RELATIONS (public can read confirmed/pending suggestions; only mods manage)
        drop policy if exists report_relations_select_public on public.report_relations;
        create policy report_relations_select_public on public.report_relations
          for select using (review_status in ('pending','confirmed') or public.is_moderator_or_admin());
        drop policy if exists report_relations_mod_insert on public.report_relations;
        create policy report_relations_mod_insert on public.report_relations
          for insert to authenticated
          with check (public.is_moderator_or_admin());
        drop policy if exists report_relations_mod_update on public.report_relations;
        create policy report_relations_mod_update on public.report_relations
          for update to authenticated
          using (public.is_moderator_or_admin())
          with check (public.is_moderator_or_admin());

        -- NOTIFICATIONS (private)
        drop policy if exists notifications_select_own on public.notifications;
        create policy notifications_select_own on public.notifications
          for select to authenticated
          using (user_id = auth.uid());
        drop policy if exists notifications_update_own on public.notifications;
        create policy notifications_update_own on public.notifications
          for update to authenticated
          using (user_id = auth.uid())
          with check (user_id = auth.uid());
        -- No client insert policy: notifications are created by backend/service role.

        -- MODERATION LOGS (restricted)
        drop policy if exists moderation_logs_select_mod on public.moderation_logs;
        create policy moderation_logs_select_mod on public.moderation_logs
          for select to authenticated
          using (public.is_moderator_or_admin());
        -- No client insert/update/delete policies: backend/service role only.
        """
    )


def downgrade() -> None:
    op.execute(
        """
        drop trigger if exists trg_prevent_profile_privilege_escalation on public.profiles;
        drop function if exists public.prevent_profile_privilege_escalation();
        drop function if exists public.is_moderator_or_admin();
        drop function if exists public.is_admin();

        drop policy if exists moderation_logs_select_mod on public.moderation_logs;
        drop policy if exists notifications_update_own on public.notifications;
        drop policy if exists notifications_select_own on public.notifications;
        drop policy if exists report_relations_mod_update on public.report_relations;
        drop policy if exists report_relations_mod_insert on public.report_relations;
        drop policy if exists report_relations_select_public on public.report_relations;
        drop policy if exists report_follows_delete_own on public.report_follows;
        drop policy if exists report_follows_insert_own on public.report_follows;
        drop policy if exists report_follows_select_own on public.report_follows;
        drop policy if exists report_supports_delete_own on public.report_supports;
        drop policy if exists report_supports_insert_own on public.report_supports;
        drop policy if exists report_supports_select_public on public.report_supports;
        drop policy if exists report_updates_insert_mod on public.report_updates;
        drop policy if exists report_updates_select_public on public.report_updates;
        drop policy if exists report_media_delete_owner_or_mod on public.report_media;
        drop policy if exists report_media_insert_owner_or_mod on public.report_media;
        drop policy if exists report_media_select_public on public.report_media;
        drop policy if exists reports_delete_own_pending on public.reports;
        drop policy if exists reports_update_moderator on public.reports;
        drop policy if exists reports_update_own_pending on public.reports;
        drop policy if exists reports_insert_own on public.reports;
        drop policy if exists reports_select_public on public.reports;
        drop policy if exists categories_admin_update on public.categories;
        drop policy if exists categories_admin_insert on public.categories;
        drop policy if exists categories_select_public on public.categories;
        drop policy if exists profiles_update_own on public.profiles;
        drop policy if exists profiles_insert_own on public.profiles;
        drop policy if exists profiles_select_public on public.profiles;

        alter table public.profiles disable row level security;
        alter table public.categories disable row level security;
        alter table public.reports disable row level security;
        alter table public.report_media disable row level security;
        alter table public.report_updates disable row level security;
        alter table public.report_supports disable row level security;
        alter table public.report_follows disable row level security;
        alter table public.report_relations disable row level security;
        alter table public.notifications disable row level security;
        alter table public.moderation_logs disable row level security;
        """
    )
