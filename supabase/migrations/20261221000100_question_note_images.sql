-- Pictures pasted into a question note. The note keeps only the URL in its Markdown.
-- The bucket is public (a picture is read by its address, which holds a random name), but only the owner can add, list or delete the
-- files in their folder `<user id>/`. SVG is left out on purpose: opened directly, an SVG file can run scripts.
-- The project is shared with Daybook, hence the specific bucket name. Only adds things: apply it to the cloud BEFORE deploying.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('question-note-images', 'question-note-images', true, 5242880, array['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create policy "owner reads question note images" on storage.objects for select to authenticated
  using (bucket_id = 'question-note-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "owner uploads question note images" on storage.objects for insert to authenticated
  with check (bucket_id = 'question-note-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "owner deletes question note images" on storage.objects for delete to authenticated
  using (bucket_id = 'question-note-images' and (storage.foldername(name))[1] = (select auth.uid())::text);
