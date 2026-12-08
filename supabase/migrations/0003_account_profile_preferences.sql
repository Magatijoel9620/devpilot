-- DevPilot Phase 1: profile avatars and persistent interface preferences.
-- Safe to apply after 0001_devpilot_core.sql and 0002_workspace_snapshot_concurrency.sql.

alter table public.profiles
  add column if not exists avatar_url text;

alter table public.user_settings
  add column if not exists compact_mode boolean not null default false,
  add column if not exists reduce_motion boolean not null default false;

-- Public read is intentional for profile photos; writes are restricted to the
-- authenticated user's own folder: avatars/<auth.uid()>/...
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']::text[]
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "DevPilot avatar images are publicly readable" on storage.objects;
create policy "DevPilot avatar images are publicly readable"
on storage.objects for select to public
using (bucket_id = 'avatars');

drop policy if exists "Users upload their own DevPilot avatar" on storage.objects;
create policy "Users upload their own DevPilot avatar"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users update their own DevPilot avatar" on storage.objects;
create policy "Users update their own DevPilot avatar"
on storage.objects for update to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

drop policy if exists "Users delete their own DevPilot avatar" on storage.objects;
create policy "Users delete their own DevPilot avatar"
on storage.objects for delete to authenticated
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
