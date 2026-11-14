-- ============================================================
-- Kad Nikah — Supabase setup. Run once:
-- Supabase Dashboard → SQL Editor → New query → paste all → Run
-- Safe to re-run.
-- ============================================================

-- ---------- Organizers: who may use /admin ----------
create table if not exists public.organizers (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.organizers enable row level security;

drop policy if exists "organizers can see themselves" on public.organizers;
create policy "organizers can see themselves" on public.organizers
  for select to authenticated
  using (user_id = (select auth.uid()));

grant select on public.organizers to authenticated;

-- ---------- RSVPs ----------
create table if not exists public.rsvps (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  attending boolean not null,
  pax smallint not null default 0 check (pax between 0 and 20),
  wishes text check (char_length(wishes) <= 1000),
  lang text check (lang in ('en', 'ms'))
);
alter table public.rsvps enable row level security;

-- Guests may only add RSVPs; they can't read anyone's
drop policy if exists "guests can rsvp" on public.rsvps;
create policy "guests can rsvp" on public.rsvps
  for insert to anon, authenticated
  with check (char_length(btrim(name)) > 0);

drop policy if exists "organizers read rsvps" on public.rsvps;
create policy "organizers read rsvps" on public.rsvps
  for select to authenticated
  using (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

drop policy if exists "organizers delete rsvps" on public.rsvps;
create policy "organizers delete rsvps" on public.rsvps
  for delete to authenticated
  using (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

grant insert on public.rsvps to anon, authenticated;
grant select, delete on public.rsvps to authenticated;

-- ---------- Photos (memories by organizers, guest photo wall) ----------
create table if not exists public.photos (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (kind in ('memory', 'guest')),
  path text not null check (path ~ '^(memory|guest)/[A-Za-z0-9._-]+$'),
  thumb_path text check (thumb_path ~ '^(memory|guest)/[A-Za-z0-9._-]+$'),
  caption text check (char_length(caption) <= 200),
  uploader text check (char_length(uploader) <= 80),
  sort integer not null default 0
);
create index if not exists photos_kind_sort_idx on public.photos (kind, sort, created_at);
alter table public.photos enable row level security;

drop policy if exists "everyone sees photos" on public.photos;
create policy "everyone sees photos" on public.photos
  for select to anon, authenticated
  using (true);

-- Guests may only add to the guest wall, inside the guest/ folder
drop policy if exists "guests add guest photos" on public.photos;
create policy "guests add guest photos" on public.photos
  for insert to anon, authenticated
  with check (
    kind = 'guest'
    and path like 'guest/%'
    and (thumb_path is null or thumb_path like 'guest/%')
    and sort = 0
  );

drop policy if exists "organizers add photos" on public.photos;
create policy "organizers add photos" on public.photos
  for insert to authenticated
  with check (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

drop policy if exists "organizers edit photos" on public.photos;
create policy "organizers edit photos" on public.photos
  for update to authenticated
  using (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())))
  with check (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

drop policy if exists "organizers delete photos" on public.photos;
create policy "organizers delete photos" on public.photos
  for delete to authenticated
  using (exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

grant select, insert on public.photos to anon, authenticated;
grant update, delete on public.photos to authenticated;

-- ---------- Storage bucket for the image files ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 6291456, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "guests upload to guest folder" on storage.objects;
create policy "guests upload to guest folder" on storage.objects
  for insert to anon, authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = 'guest');

drop policy if exists "organizers upload photos" on storage.objects;
create policy "organizers upload photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

-- Deleting a file needs SELECT as well as DELETE
drop policy if exists "organizers read photo files" on storage.objects;
create policy "organizers read photo files" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));

drop policy if exists "organizers delete photo files" on storage.objects;
create policy "organizers delete photo files" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and exists (select 1 from public.organizers o where o.user_id = (select auth.uid())));
