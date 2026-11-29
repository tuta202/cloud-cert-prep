-- Exam logos: the image files live in a public Storage bucket, the link is kept on the exam row.
alter table public.exams add column if not exists logo_url text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('exam-logos', 'exam-logos', true, 262144, array['image/png', 'image/svg+xml', 'image/webp', 'image/jpeg'])
on conflict (id) do update
  set public = true, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- Reading goes through the public URL. There is no insert/update policy, so only the dashboard or the
-- service role can add files; the app itself never writes to this bucket.
