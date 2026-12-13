-- The backup she asks for ("Back up now"): one row per account, holding every profile's diary as JSON.
-- Row Level Security limits each person to her own row. Run once, in the SQL editor or with `supabase db push`.
-- The earlier public.records table is left as it is.

create table if not exists public.backups (
  user_id    uuid        primary key default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb       not null check (pg_column_size(data) <= 10485760), -- 10 MB
  updated_at timestamptz not null default now()
);

create or replace function public.backups_touch() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists backups_touch on public.backups;
create trigger backups_touch before insert or update on public.backups
  for each row execute function public.backups_touch();

alter table public.backups enable row level security;
alter table public.backups force row level security;

drop policy if exists "read own backup" on public.backups;
drop policy if exists "add own backup" on public.backups;
drop policy if exists "change own backup" on public.backups;
drop policy if exists "remove own backup" on public.backups;
create policy "read own backup"   on public.backups for select to authenticated using (user_id = (select auth.uid()));
create policy "add own backup"    on public.backups for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change own backup" on public.backups for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "remove own backup" on public.backups for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.backups from anon;
grant select, insert, update, delete on public.backups to authenticated;
