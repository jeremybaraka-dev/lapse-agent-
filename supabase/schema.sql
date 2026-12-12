-- Lapse · the database. Run this once in your Supabase project:
-- Dashboard → SQL Editor → New query → paste all of it → Run. Running it again is safe.

-- ─────────────── each agent's book: one private row per agent ───────────────
create table if not exists public.desks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

-- a book is a few hundred kilobytes; this stops anyone filling the database with one giant row
do $$ begin
  alter table public.desks add constraint desks_data_size check (pg_column_size(data) < 6000000);
exception when duplicate_object then null; end $$;

-- Row-level security: an agent can only ever read or change their own book.
alter table public.desks enable row level security;

drop policy if exists "desks: read own" on public.desks;
drop policy if exists "desks: add own" on public.desks;
drop policy if exists "desks: change own" on public.desks;
drop policy if exists "desks: remove own" on public.desks;

create policy "desks: read own" on public.desks for select to authenticated using ((select auth.uid()) = user_id);
create policy "desks: add own" on public.desks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "desks: change own" on public.desks for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "desks: remove own" on public.desks for delete to authenticated using ((select auth.uid()) = user_id);

-- signed-out visitors get nothing at all
revoke all on public.desks from anon;

-- ─────────────── demo requests from the site ───────────────
-- Written only by the book-demo function (supabase/functions/book-demo), never by the browser.
create table if not exists public.demo_requests (
  id bigint generated always as identity primary key,
  email text not null check (char_length(email) <= 254),
  page text check (char_length(page) <= 40),
  ip_hash text,
  created_at timestamptz not null default now()
);
create index if not exists demo_requests_by_email on public.demo_requests (email, created_at desc);
create index if not exists demo_requests_by_time on public.demo_requests (created_at desc);

-- row-level security on, and no policies: the site can neither read nor write this table.
-- You read it in the dashboard (Table Editor); the function writes with its own service key.
alter table public.demo_requests enable row level security;
revoke all on public.demo_requests from anon, authenticated;
