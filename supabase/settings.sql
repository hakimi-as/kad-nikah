-- ============================================================
-- Kad Nikah — editable invitation details. Run once AFTER setup.sql:
-- Supabase Dashboard → SQL Editor → New query → paste all → Run
-- Safe to re-run.
-- ============================================================

-- One row holding everything shown on the invitation (names, date, venue, …)
create table if not exists public.settings (
  id smallint primary key default 1 check (id = 1),
  data jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
alter table public.settings enable row level security;

-- The invitation is public, so anyone may read its details
drop policy if exists "everyone reads settings" on public.settings;
create policy "everyone reads settings" on public.settings
  for select to anon, authenticated
  using (true);

drop policy if exists "organizers add settings" on public.settings;
create policy "organizers add settings" on public.settings
  for insert to authenticated
  with check (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

drop policy if exists "organizers edit settings" on public.settings;
create policy "organizers edit settings" on public.settings
  for update to authenticated
  using (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())))
  with check (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

grant select on public.settings to anon, authenticated;
grant insert, update on public.settings to authenticated;

-- ---------- Storage for the music and phone-calendar files ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', true, 15728640,
        array['text/calendar', 'audio/mpeg', 'audio/mp4', 'audio/aac', 'audio/x-m4a'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Organizers only (replacing a file = upsert, which needs insert + select + update)
drop policy if exists "organizers upload files" on storage.objects;
create policy "organizers upload files" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'files' and exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

drop policy if exists "organizers read files" on storage.objects;
create policy "organizers read files" on storage.objects
  for select to authenticated
  using (bucket_id = 'files' and exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

drop policy if exists "organizers replace files" on storage.objects;
create policy "organizers replace files" on storage.objects
  for update to authenticated
  using (bucket_id = 'files' and exists (select 1 from public.organizers o where o.user_id = (select auth.uid())))
  with check (bucket_id = 'files' and exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

drop policy if exists "organizers delete files" on storage.objects;
create policy "organizers delete files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'files' and exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));
