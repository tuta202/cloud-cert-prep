-- Follow-up work on reports and question editing. Additive only (a nullable column and new functions), so it is safe to
-- apply BEFORE deploying the code that uses it.
--
--   1. "My reports": a learner sees what happened to the questions they reported, and a badge says how many answers are new.
--   2. A queue of the questions hidden from learners because the import found a problem (needs_review).
--   3. A page of an edit history at a time (instead of only the latest 50), and one revision by id (so restoring does
--      not depend on it being in the latest 50).
--
-- Nothing here widens access: the learner functions return only the caller's own reports and never a solution; the admin
-- functions check is_admin() first.

alter table public.question_reports add column reporter_seen_at timestamptz;

-- Answers that existed before this migration are not "new": without this every old closed report would light the badge.
update public.question_reports set reporter_seen_at = now() where status <> 'open' and reporter_seen_at is null;

-- ───────────── Learner: what happened to my reports ─────────────

-- The caller's own reports, newest first. The admin's note is shown only once the report is closed.
-- No question text, answers or explanation: only what the person already knows about their own report.
create or replace function public.my_reports(p_limit int default 50)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'exam_code', e.code, 'exam_title', e.title, 'number', q.number, 'category', r.category,
             'message', r.message, 'status', r.status, 'created_at', r.created_at, 'resolved_at', r.resolved_at,
             'admin_note', case when r.status = 'open' then '' else r.admin_note end,
             'is_new', r.status <> 'open' and r.reporter_seen_at is null)
           order by r.created_at desc)
      from (select * from public.question_reports
             where reporter_id = uid order by created_at desc limit least(greatest(coalesce(p_limit, 50), 1), 100)) r
      join public.questions q on q.id = r.question_id
      join public.exams e on e.id = q.exam_id
  ), '[]'::jsonb);
end $$;

-- How many closed reports the caller has not looked at yet (the badge).
create or replace function public.my_unseen_report_count()
returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.question_reports r
   where r.reporter_id = (select auth.uid()) and r.status <> 'open' and r.reporter_seen_at is null;
$$;

-- The caller has looked at their closed reports.
create or replace function public.mark_my_reports_seen()
returns void
language sql security definer set search_path = '' as $$
  update public.question_reports set reporter_seen_at = now()
   where reporter_id = (select auth.uid()) and status <> 'open' and reporter_seen_at is null;
$$;

-- ───────────── Admin: questions hidden because the source had a problem ─────────────

-- One page of the queue, optionally for one exam. Only active questions: one that is no longer in the question file
-- stays hidden whatever is done to it, so it is not work to do. Returns the options and answers of the page's rows so
-- the app can name what is wrong with each (it runs the same rules as the import).
create or replace function public.admin_list_needs_review(p_exam_code text default null, p_limit int default 25, p_offset int default 0)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit int := least(greatest(coalesce(p_limit, 25), 1), 100);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
  v_total int;
  v_items jsonb;
  v_exams jsonb;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;

  select count(*)::int into v_total
    from public.questions q join public.exams e on e.id = q.exam_id
   where q.needs_review and q.is_active and (p_exam_code is null or e.code = p_exam_code);

  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id, 'exam_code', x.code, 'number', x.number, 'source_id', x.source_id,
           'question_text', left(x.question_text, 300), 'options', x.options, 'correct_answers', to_jsonb(x.correct_answers))
         order by x.code, x.number), '[]'::jsonb)
    into v_items
    from (select q.id, e.code, q.number, q.source_id, q.question_text, q.options, q.correct_answers
            from public.questions q join public.exams e on e.id = q.exam_id
           where q.needs_review and q.is_active and (p_exam_code is null or e.code = p_exam_code)
           order by e.code, q.number
           limit v_limit offset v_offset) x;

  select coalesce(jsonb_agg(jsonb_build_object('code', t.code, 'title', t.title, 'count', t.n) order by t.code), '[]'::jsonb)
    into v_exams
    from (select e.code, e.title, count(*)::int n
            from public.questions q join public.exams e on e.id = q.exam_id
           where q.needs_review and q.is_active group by e.code, e.title) t;

  return jsonb_build_object('total', v_total, 'items', v_items, 'exams', v_exams);
end $$;

-- ───────────── Admin: edit history, one page at a time ─────────────

create or replace function public.admin_list_question_revisions_page(p_question_id uuid, p_limit int default 20, p_offset int default 0)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_limit int := least(greatest(coalesce(p_limit, 20), 1), 50);
  v_offset int := greatest(coalesce(p_offset, 0), 0);
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return jsonb_build_object(
    'total', (select count(*)::int from public.question_revisions where question_id = p_question_id),
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', r.id, 'edited_at', r.edited_at, 'editor_email', r.editor_email, 'before', r.before, 'after', r.after)
             order by r.edited_at desc, r.id desc)
        from (select * from public.question_revisions
               where question_id = p_question_id order by edited_at desc, id desc limit v_limit offset v_offset) r
    ), '[]'::jsonb));
end $$;

-- One revision of one question (the content before and after), whatever its age.
create or replace function public.admin_get_question_revision(p_question_id uuid, p_revision_id bigint)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return (select jsonb_build_object('id', r.id, 'edited_at', r.edited_at, 'editor_email', r.editor_email, 'before', r.before, 'after', r.after)
            from public.question_revisions r where r.question_id = p_question_id and r.id = p_revision_id);
end $$;

-- admin_list_question_revisions (latest 50, from the previous migration) is no longer used by the app. It is left in
-- place so the code deployed before this one keeps working; drop it in a later cleanup migration.

revoke all on function
  public.my_reports(int), public.my_unseen_report_count(), public.mark_my_reports_seen(),
  public.admin_list_needs_review(text, int, int),
  public.admin_list_question_revisions_page(uuid, int, int), public.admin_get_question_revision(uuid, bigint)
  from public, anon;
grant execute on function
  public.my_reports(int), public.my_unseen_report_count(), public.mark_my_reports_seen(),
  public.admin_list_needs_review(text, int, int),
  public.admin_list_question_revisions_page(uuid, int, int), public.admin_get_question_revision(uuid, bigint)
  to authenticated;
