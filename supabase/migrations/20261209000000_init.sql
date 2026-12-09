-- Mera Hisaab cloud copy. Run with `supabase db push` (or paste into the SQL editor).
-- One table holds every diary record as JSON; Row Level Security limits each person to her own rows.
-- The phone stays the main copy (see src/lib/sync.ts): this is the backup and the bridge to a new phone.

-- ------------------------------------------------------------------ records

create table if not exists public.records (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('worker', 'household', 'entry', 'payment', 'service', 'ledger')),
  id         text        not null check (char_length(id) between 1 and 200),
  data       jsonb       check (data is null or pg_column_size(data) <= 65536),
  deleted    boolean     not null default false,
  client_at  timestamptz,
  rev        bigint      not null default 0,
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, id)
);

create index if not exists records_user_rev on public.records (user_id, rev);

-- Each person's rows get revisions 1, 2, 3… in the order they are written, so "everything after revision N"
-- never skips a row that was still being written (the advisory lock orders writes per person).
-- Runs as the person writing (not security definer): under Row Level Security it only ever sees her own rows.
create or replace function public.records_bump_rev() returns trigger
language plpgsql set search_path = public as $$
begin
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  select coalesce(max(rev), 0) + 1 into new.rev from public.records where user_id = new.user_id;
  new.updated_at := now();
  if new.deleted then new.data := null; end if;
  return new;
end $$;

drop trigger if exists records_bump_rev on public.records;
create trigger records_bump_rev before insert or update on public.records
  for each row execute function public.records_bump_rev();

alter table public.records enable row level security;
alter table public.records force row level security;

drop policy if exists "read own records" on public.records;
drop policy if exists "add own records" on public.records;
drop policy if exists "change own records" on public.records;
drop policy if exists "remove own records" on public.records;
create policy "read own records"   on public.records for select to authenticated using (user_id = (select auth.uid()));
create policy "add own records"    on public.records for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change own records" on public.records for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "remove own records" on public.records for delete to authenticated using (user_id = (select auth.uid()));

revoke all on public.records from anon;
grant select, insert, update, delete on public.records to authenticated;

-- ------------------------------------------------------------------ PIN log-in guard (server functions only)

-- Wrong-PIN counting and lock-outs, per phone number. No policies: only the service role (server functions) reads it.
create table if not exists public.pin_guard (
  phone        text        primary key check (phone ~ '^\+91[6-9][0-9]{9}$'),
  fails        integer     not null default 0,
  locked_until timestamptz,
  updated_at   timestamptz not null default now()
);
alter table public.pin_guard enable row level security;
alter table public.pin_guard force row level security;
revoke all on public.pin_guard from anon, authenticated;
grant select, insert, update, delete on public.pin_guard to service_role; -- explicit: new projects may not grant API access automatically

-- ------------------------------------------------------------------ Sarvam use per person per day (server functions only)

create table if not exists public.sarvam_usage (
  user_id uuid    not null references auth.users (id) on delete cascade,
  day     date    not null default (now() at time zone 'Asia/Kolkata')::date,
  calls   integer not null default 0,
  primary key (user_id, day)
);
alter table public.sarvam_usage enable row level security;
alter table public.sarvam_usage force row level security;
revoke all on public.sarvam_usage from anon, authenticated;
grant select, insert, update on public.sarvam_usage to service_role;

-- Counts one call and says whether it is within today's limit (atomic, so two calls at once cannot both slip past).
-- Called only by the sarvam server function with the service role (which bypasses Row Level Security).
create or replace function public.sarvam_take(p_user uuid, p_limit integer) returns boolean
language plpgsql set search_path = public as $$
declare n integer;
begin
  insert into public.sarvam_usage (user_id, day, calls) values (p_user, (now() at time zone 'Asia/Kolkata')::date, 1)
  on conflict (user_id, day) do update set calls = public.sarvam_usage.calls + 1
  returning calls into n;
  return n <= p_limit;
end $$;
revoke all on function public.sarvam_take(uuid, integer) from public, anon, authenticated;
grant execute on function public.sarvam_take(uuid, integer) to service_role;

-- ------------------------------------------------------------------ PIN reset helper (server functions only)

-- Finds the account for a phone's internal e-mail, so a helper can set a new PIN (pin-auth "reset").
-- Security definer because auth.users is not readable otherwise; only the service role may call it.
create or replace function public.pin_user_id(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where email = lower(p_email) limit 1
$$;
revoke all on function public.pin_user_id(text) from public, anon, authenticated;
grant execute on function public.pin_user_id(text) to service_role;
