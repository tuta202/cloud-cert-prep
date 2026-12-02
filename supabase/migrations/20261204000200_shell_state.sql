-- Fewer and cheaper database calls on every page. Additive/compatible only, so it is safe to apply BEFORE deploying the
-- code that uses it (code deployed earlier simply ignores the extra fields).
--
--   1. get_my_access also returns the two numbers the menu badges need, so the layout makes ONE call instead of two in a row:
--        unseen_answers  closed reports of the caller they have not read yet (badge on "My reports")
--        open_reports    questions with an open report; 0 unless the caller is an admin (badge on "Reports")
--   2. A partial index for the questions the import hid (needs_review). Counting and listing them was a scan of the whole
--      questions table (30 ms at 29,000 rows); with the index it is about 3 ms.
--   3. admin_needs_review_count: just the number for the "Needs review (n)" tab, instead of running the whole list query
--      (and its per-exam totals) to read one field.

create index questions_needs_review_idx on public.questions (exam_id, number) where needs_review and is_active;

create or replace function public.get_my_access()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'is_admin', public.is_admin(),
    'exam_ids', coalesce((select jsonb_agg(x) from public.my_exam_ids() x), '[]'::jsonb),
    'unseen_answers', (select count(*)::int from public.question_reports r
                        where r.reporter_id = (select auth.uid()) and r.status <> 'open' and r.reporter_seen_at is null),
    'open_reports', case when public.is_admin()
                      then (select count(distinct r.question_id)::int from public.question_reports r where r.status = 'open')
                      else 0 end
  );
$$;

create or replace function public.admin_needs_review_count()
returns int
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return (select count(*)::int from public.questions q where q.needs_review and q.is_active);
end $$;

revoke all on function public.admin_needs_review_count() from public, anon;
grant execute on function public.admin_needs_review_count() to authenticated;
