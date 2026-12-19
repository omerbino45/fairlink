-- Lets a signed-in user see the files in their own photo folder. Storage needs this (select + delete)
-- before it will delete a file, so without it replaced or removed photos stayed in the bucket forever.
-- Photos stay publicly readable through their public URLs, as before. Run after schema.sql.
drop policy if exists "read own photos" on storage.objects;
create policy "read own photos" on storage.objects for select to authenticated
  using (bucket_id = 'stall-photos' and (storage.foldername(name))[1] = auth.uid()::text);
