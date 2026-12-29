-- 0003_report_provenance.sql
alter table public.reports
  add column if not exists provenance_type text not null default 'citizen',
  add column if not exists source_name text,
  add column if not exists source_url text,
  add column if not exists source_published_at timestamptz,
  add column if not exists source_title text;

do $$ begin
  alter table public.reports add constraint reports_provenance_type_check check (provenance_type in ('citizen','public_documented'));
exception when duplicate_object then null; end $$;
