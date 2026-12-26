-- =====================================================================
-- The Scout V2 · Tournament logo and behind-the-scenes photos
-- =====================================================================
-- * competition_editions.logo_path: the tournament's picture in the public
--   bucket v2-avatars, inside the uploader's own folder
--   ("<auth uid>/tournament-<timestamp>.png"), set by the organisers.
-- * edition_photos: an album per tournament (behind the scenes).
--   Who adds: the tournament's organisers and helpers (scorekeepers).
--   Who deletes: the uploader, or any organiser.
--   At most 60 photos, optional caption (<= 140 chars).
--   Bucket v2-tournament-photos: public read, 2 MB, WebP (JPEG fallback).
--   Files: "<edition id>/<uploader id>/<timestamp>.webp" + "-thumb" beside it.
-- Additive only.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Logo
-- ---------------------------------------------------------------------
alter table v2.competition_editions add column if not exists logo_path text
  check (logo_path is null or logo_path ~ '^[0-9a-f-]{36}/tournament-[0-9]{10,16}\.(webp|jpg|png)$');
grant update (logo_path) on v2.competition_editions to authenticated;

create or replace function private.check_edition_logo_path()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.logo_path is distinct from old.logo_path and new.logo_path is not null
     and split_part(new.logo_path, '/', 1) <> coalesce((select auth.uid())::text, '') then
    raise exception 'You can only use a picture you uploaded' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke execute on function private.check_edition_logo_path() from public, anon, authenticated;
drop trigger if exists editions_check_logo_path on v2.competition_editions;
create trigger editions_check_logo_path before update of logo_path on v2.competition_editions
  for each row execute function private.check_edition_logo_path();

-- ---------------------------------------------------------------------
-- Photo permissions
-- ---------------------------------------------------------------------
create or replace function private.can_add_edition_photo(p_edition uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and private.is_edition_staff(p_edition, false);
$$;

create or replace function private.can_moderate_edition_photos(p_edition uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and private.is_edition_staff(p_edition, true);
$$;

-- Storage paths are "<edition uuid>/<uploader uuid>/<file>". A malformed name must give null.
create or replace function private.edition_photo_path_edition(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[^/]+$'
              then split_part(p_name, '/', 1)::uuid end;
$$;

revoke execute on function private.can_add_edition_photo(uuid) from public, anon, authenticated;
revoke execute on function private.can_moderate_edition_photos(uuid) from public, anon, authenticated;
revoke execute on function private.edition_photo_path_edition(text) from public, anon, authenticated;
grant execute on function private.can_add_edition_photo(uuid) to authenticated;
grant execute on function private.can_moderate_edition_photos(uuid) to authenticated;
grant execute on function private.edition_photo_path_edition(text) to authenticated;

/** What the signed-in viewer may do with the tournament's photos (for the UI; the DB enforces it). */
create or replace function v2.edition_photo_rights(p_edition uuid, out can_add boolean, out can_moderate boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_add_edition_photo(p_edition), private.can_moderate_edition_photos(p_edition);
$$;
revoke execute on function v2.edition_photo_rights(uuid) from public;
grant execute on function v2.edition_photo_rights(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------
create table v2.edition_photos (
  id           uuid primary key default gen_random_uuid(),
  edition_id   uuid not null references v2.competition_editions (id) on delete cascade,
  uploaded_by  uuid references v2.profiles (id) on delete set null default auth.uid(),
  path         text not null unique,
  caption      text check (caption is null or char_length(btrim(caption)) between 1 and 140),
  width        int not null check (width between 1 and 4096),
  height       int not null check (height between 1 and 4096),
  created_at   timestamptz not null default now(),
  check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]{10,16}\.(webp|jpg)$'),
  check (split_part(path, '/', 1) = edition_id::text)
);
create index edition_photos_edition_idx on v2.edition_photos (edition_id, created_at);

create or replace function private.edition_photos_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if split_part(new.path, '/', 2) <> coalesce(new.uploaded_by::text, '') then
    raise exception 'You can only add a photo you uploaded' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('v2.edition_photos:' || new.edition_id::text, 0));
  if (select count(*) from v2.edition_photos where edition_id = new.edition_id) >= 60 then
    raise exception 'This tournament already has 60 photos' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.edition_photos_before_insert() from public, anon, authenticated;
create trigger edition_photos_before_insert before insert on v2.edition_photos
  for each row execute function private.edition_photos_before_insert();

alter table v2.edition_photos enable row level security;
grant select on v2.edition_photos to anon, authenticated;
grant insert (edition_id, path, caption, width, height) on v2.edition_photos to authenticated;
grant delete on v2.edition_photos to authenticated;

create policy "edition_photos: public read" on v2.edition_photos for select using (true);
create policy "edition_photos: staff add" on v2.edition_photos for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and private.can_add_edition_photo(edition_id));
create policy "edition_photos: uploader or organiser deletes" on v2.edition_photos for delete to authenticated
  using (uploaded_by = (select auth.uid()) or private.can_moderate_edition_photos(edition_id));

-- ---------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('v2-tournament-photos', 'v2-tournament-photos', true, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "v2 tournament photos: uploader or organiser reads" on storage.objects;
drop policy if exists "v2 tournament photos: staff upload" on storage.objects;
drop policy if exists "v2 tournament photos: uploader or organiser deletes" on storage.objects;
create policy "v2 tournament photos: uploader or organiser reads" on storage.objects for select to authenticated
  using (bucket_id = 'v2-tournament-photos' and (
    (storage.foldername(name))[2] = (select auth.uid())::text
    or private.can_moderate_edition_photos(private.edition_photo_path_edition(name))));
create policy "v2 tournament photos: staff upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'v2-tournament-photos'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.can_add_edition_photo(private.edition_photo_path_edition(name)));
create policy "v2 tournament photos: uploader or organiser deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'v2-tournament-photos' and (
    (storage.foldername(name))[2] = (select auth.uid())::text
    or private.can_moderate_edition_photos(private.edition_photo_path_edition(name))));
