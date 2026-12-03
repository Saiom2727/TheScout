-- =====================================================================
-- The Scout V2 · 0010 · Profile photos
-- =====================================================================
-- * actors.avatar_path: object path inside the public bucket v2-avatars,
--   always "<auth uid>/avatar-<timestamp>.webp" (new name per upload, so
--   CDN caches never show an old photo).
-- * Bucket v2-avatars: public read, 1 MB, WebP/JPEG/PNG. Each person can
--   only write inside the folder named after their own user id.
-- Additive only.
-- =====================================================================

alter table v2.actors add column if not exists avatar_path text
  check (avatar_path is null or avatar_path ~ '^[0-9a-f-]{36}/avatar-[0-9]{10,16}\.(webp|jpg|png)$');
grant update (avatar_path) on v2.actors to authenticated;

-- A person's photo must live in their own folder.
create or replace function private.check_avatar_path()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.avatar_path is distinct from old.avatar_path and new.avatar_path is not null then
    if new.kind <> 'person' or split_part(new.avatar_path, '/', 1) <> coalesce((select auth.uid())::text, '') then
      raise exception 'You can only use a photo you uploaded' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;
revoke execute on function private.check_avatar_path() from public, anon, authenticated;
drop trigger if exists actors_check_avatar_path on v2.actors;
create trigger actors_check_avatar_path before update of avatar_path on v2.actors
  for each row execute function private.check_avatar_path();

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('v2-avatars', 'v2-avatars', true, 1048576, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

drop policy if exists "v2 avatars: owner reads own folder" on storage.objects;
drop policy if exists "v2 avatars: owner uploads to own folder" on storage.objects;
drop policy if exists "v2 avatars: owner updates own folder" on storage.objects;
drop policy if exists "v2 avatars: owner deletes own folder" on storage.objects;
create policy "v2 avatars: owner reads own folder" on storage.objects for select to authenticated
  using (bucket_id = 'v2-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "v2 avatars: owner uploads to own folder" on storage.objects for insert to authenticated
  with check (bucket_id = 'v2-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "v2 avatars: owner updates own folder" on storage.objects for update to authenticated
  using (bucket_id = 'v2-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "v2 avatars: owner deletes own folder" on storage.objects for delete to authenticated
  using (bucket_id = 'v2-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
