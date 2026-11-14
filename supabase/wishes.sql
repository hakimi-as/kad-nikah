-- ============================================================
-- Kad Nikah — wishes wall (guest wishes shown on the invitation
-- after an organizer approves them). Run once AFTER setup.sql:
-- Supabase Dashboard → SQL Editor → New query → paste all → Run
-- Safe to re-run.
-- ============================================================

create table if not exists public.wishes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  message text not null check (char_length(btrim(message)) between 1 and 1000),
  approved boolean not null default false
);
create index if not exists wishes_approved_idx on public.wishes (approved, created_at desc);
alter table public.wishes enable row level security;

-- Guests can send a wish, but can't approve it themselves
drop policy if exists "guests send wishes" on public.wishes;
create policy "guests send wishes" on public.wishes
  for insert to anon, authenticated
  with check (approved = false);

-- Everyone sees approved wishes; organizers see all
drop policy if exists "everyone sees approved wishes" on public.wishes;
create policy "everyone sees approved wishes" on public.wishes
  for select to anon, authenticated
  using (approved = true);

drop policy if exists "organizers see all wishes" on public.wishes;
create policy "organizers see all wishes" on public.wishes
  for select to authenticated
  using (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

drop policy if exists "organizers approve wishes" on public.wishes;
create policy "organizers approve wishes" on public.wishes
  for update to authenticated
  using (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())))
  with check (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

drop policy if exists "organizers delete wishes" on public.wishes;
create policy "organizers delete wishes" on public.wishes
  for delete to authenticated
  using (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

grant select, insert on public.wishes to anon, authenticated;
grant update, delete on public.wishes to authenticated;
