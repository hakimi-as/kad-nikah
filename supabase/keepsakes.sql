-- Guestbook signatures and voice wishes (design v3).
-- Run once in the Supabase SQL Editor (Dashboard → SQL Editor → New query → paste → Run).
--
-- Guests can add a signature (PNG) or a voice wish (short audio); everyone can see the
-- signatures in the garden; only organizers can list the voice wishes and delete anything.

create table if not exists public.keepsakes (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('signature', 'voice')),
  name text check (char_length(name) <= 80),
  path text not null check (char_length(path) <= 200),
  created_at timestamptz not null default now()
);
alter table public.keepsakes enable row level security;
grant select, insert on public.keepsakes to anon, authenticated;
grant delete on public.keepsakes to authenticated;

drop policy if exists "guests add keepsakes" on public.keepsakes;
create policy "guests add keepsakes" on public.keepsakes
  for insert to anon, authenticated
  with check (path like kind || '/%');

drop policy if exists "everyone sees signatures" on public.keepsakes;
create policy "everyone sees signatures" on public.keepsakes
  for select to anon, authenticated
  using (kind = 'signature');

drop policy if exists "organizers see keepsakes" on public.keepsakes;
create policy "organizers see keepsakes" on public.keepsakes
  for select to authenticated
  using (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

drop policy if exists "organizers delete keepsakes" on public.keepsakes;
create policy "organizers delete keepsakes" on public.keepsakes
  for delete to authenticated
  using (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

-- Files: signatures (PNG) and voice wishes (audio), at most 2 MB each.
-- The file names are random, so voice wishes can't be found by guessing.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('keepsakes', 'keepsakes', true, 2097152,
        array['image/png', 'audio/webm', 'audio/mp4', 'audio/mpeg', 'audio/ogg', 'audio/aac', 'audio/x-m4a'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "guests upload keepsakes" on storage.objects;
create policy "guests upload keepsakes" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'keepsakes' and (storage.foldername(name))[1] in ('signature', 'voice'));

drop policy if exists "organizers delete keepsake files" on storage.objects;
create policy "organizers delete keepsake files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'keepsakes' and exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));
