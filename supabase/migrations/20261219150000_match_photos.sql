-- =====================================================================
-- The Scout V2 · 0019 · Match photos
-- =====================================================================
-- A photo album on each match.
-- * Who adds: active squad members of either team, the match's scorers and
--   organisers, and admins of either team. Any time (before, during, after).
-- * Who deletes: the uploader, or a moderator (organisers/scorers of the
--   match, admins of either team).
-- * At most 30 photos per match, optional caption (≤ 140 chars).
-- * Bucket v2-match-photos: public read (matches are public), 2 MB, WebP
--   (JPEG where the browser can't encode WebP, e.g. older Safari).
--   Files live at "<match id>/<uploader id>/<timestamp>.webp", with a
--   small "<timestamp>-thumb.webp" beside each one for the grid.
-- Additive only.
-- =====================================================================

-- ---------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------
create or replace function private.can_add_match_photo(p_match uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null and exists (
    select 1 from v2.matches m
    where m.id = p_match
      and (
        private.can_score_match(m.id)
        or private.can_manage_match(m.id)
        or private.can_manage_team(m.home_team_id)
        or private.can_manage_team(m.away_team_id)
        or exists (
          select 1 from v2.team_memberships tm
          where tm.team_id in (m.home_team_id, m.away_team_id)
            and tm.profile_id = (select auth.uid())
            and tm.status = 'active'
        )
      )
  );
$$;

create or replace function private.can_moderate_match_photos(p_match uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from v2.matches m
    where m.id = p_match
      and (
        private.can_score_match(m.id)
        or private.can_manage_match(m.id)
        or private.can_manage_team(m.home_team_id)
        or private.can_manage_team(m.away_team_id)
      )
  );
$$;

-- Storage paths are "<match uuid>/<uploader uuid>/<file>". Parse defensively:
-- a malformed name must give false, never a cast error.
create or replace function private.match_photo_path_match(p_name text)
returns uuid
language sql
immutable
set search_path = ''
as $$
  select case when p_name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[^/]+$'
              then split_part(p_name, '/', 1)::uuid end;
$$;

revoke execute on function private.can_add_match_photo(uuid) from public, anon, authenticated;
revoke execute on function private.can_moderate_match_photos(uuid) from public, anon, authenticated;
revoke execute on function private.match_photo_path_match(text) from public, anon, authenticated;
grant execute on function private.can_add_match_photo(uuid) to authenticated;
grant execute on function private.can_moderate_match_photos(uuid) to authenticated;
grant execute on function private.match_photo_path_match(text) to authenticated;

/** What the signed-in viewer may do with this match's photos (for the UI; the DB enforces it). */
create or replace function v2.match_photo_rights(p_match uuid, out can_add boolean, out can_moderate boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select private.can_add_match_photo(p_match), private.can_moderate_match_photos(p_match);
$$;
revoke execute on function v2.match_photo_rights(uuid) from public;
grant execute on function v2.match_photo_rights(uuid) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------
create table v2.match_photos (
  id           uuid primary key default gen_random_uuid(),
  match_id     uuid not null references v2.matches (id) on delete cascade,
  uploaded_by  uuid references v2.profiles (id) on delete set null default auth.uid(),
  path         text not null unique,
  caption      text check (caption is null or char_length(btrim(caption)) between 1 and 140),
  width        int not null check (width between 1 and 4096),
  height       int not null check (height between 1 and 4096),
  created_at   timestamptz not null default now(),
  check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]{10,16}\.(webp|jpg)$'),
  check (split_part(path, '/', 1) = match_id::text)
);
create index match_photos_match_idx on v2.match_photos (match_id, created_at);

-- Uploads go into the uploader's own folder; at most 30 per match.
create or replace function private.match_photos_before_insert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if split_part(new.path, '/', 2) <> coalesce(new.uploaded_by::text, '') then
    raise exception 'You can only add a photo you uploaded' using errcode = '42501';
  end if;
  -- Serialise inserts per match so two uploads can't both take the 30th slot.
  perform pg_advisory_xact_lock(hashtextextended('v2.match_photos:' || new.match_id::text, 0));
  if (select count(*) from v2.match_photos where match_id = new.match_id) >= 30 then
    raise exception 'This match already has 30 photos' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke execute on function private.match_photos_before_insert() from public, anon, authenticated;
create trigger match_photos_before_insert before insert on v2.match_photos
  for each row execute function private.match_photos_before_insert();

alter table v2.match_photos enable row level security;
grant select on v2.match_photos to anon, authenticated;
grant insert (match_id, path, caption, width, height) on v2.match_photos to authenticated;
grant delete on v2.match_photos to authenticated;

create policy "match_photos: public read" on v2.match_photos for select using (true);
create policy "match_photos: squad and staff add" on v2.match_photos for insert to authenticated
  with check (uploaded_by = (select auth.uid()) and private.can_add_match_photo(match_id));
create policy "match_photos: uploader or moderator deletes" on v2.match_photos for delete to authenticated
  using (uploaded_by = (select auth.uid()) or private.can_moderate_match_photos(match_id));

-- ---------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('v2-match-photos', 'v2-match-photos', true, 2097152, array['image/webp', 'image/jpeg'])
on conflict (id) do nothing;

drop policy if exists "v2 match photos: uploader or moderator reads" on storage.objects;
drop policy if exists "v2 match photos: squad and staff upload" on storage.objects;
drop policy if exists "v2 match photos: uploader or moderator deletes" on storage.objects;
create policy "v2 match photos: uploader or moderator reads" on storage.objects for select to authenticated
  using (bucket_id = 'v2-match-photos' and (
    (storage.foldername(name))[2] = (select auth.uid())::text
    or private.can_moderate_match_photos(private.match_photo_path_match(name))));
create policy "v2 match photos: squad and staff upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'v2-match-photos'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and private.can_add_match_photo(private.match_photo_path_match(name)));
create policy "v2 match photos: uploader or moderator deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'v2-match-photos' and (
    (storage.foldername(name))[2] = (select auth.uid())::text
    or private.can_moderate_match_photos(private.match_photo_path_match(name))));
