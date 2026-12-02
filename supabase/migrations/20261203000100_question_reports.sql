-- Question reports: a learner says "this question has a mistake", an admin reviews them.
-- Additive only (new table + new functions), so it is safe to apply BEFORE deploying the code that uses it.
--
-- Same pattern as admin_audit: the table has RLS on and no grant and no policy, so nobody can read or write it through
-- the API. Everything goes through the security definer functions below, which check who is asking.
--
-- Reporting reveals nothing: a report stores what the person typed and what they chose, never the correct answer.
-- Only the admin functions return the solution of a question, and they check is_admin() first.

create table public.question_reports (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  -- Deleting an account keeps its reports (the mistake in the question is still real).
  reporter_id uuid references auth.users (id) on delete set null,
  -- Context, filled in by report_question from the attempt (never taken from the client).
  attempt_id uuid,
  mode text,
  selected text[] not null default '{}',
  -- The question's content_hash when it was reported: tells an admin whether the question was edited since.
  content_hash text not null,
  category text not null check (category in
    ('wrong_answer', 'wrong_explanation', 'wrong_question', 'wrong_option', 'typo', 'image', 'other')),
  message text not null default '' check (char_length(message) <= 1000),
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  admin_note text not null default '' check (char_length(admin_note) <= 1000),
  resolved_by uuid references auth.users (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One open report per person and question: reporting again edits it instead of piling up.
create unique index question_reports_one_open on public.question_reports (reporter_id, question_id) where status = 'open';
create index question_reports_status_idx on public.question_reports (status, created_at desc);
create index question_reports_question_idx on public.question_reports (question_id);
create index question_reports_reporter_idx on public.question_reports (reporter_id, created_at desc);

alter table public.question_reports enable row level security;
revoke all on public.question_reports from anon, authenticated;

-- ───────────── Learner: report a question ─────────────
-- The question must belong to an exam the caller may use. When an attempt is given it must be the caller's own and must
-- contain the question; the chosen answers and the mode are read from it here.
create or replace function public.report_question(
  p_question_id uuid, p_category text, p_message text default '', p_attempt_id uuid default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_exam uuid;
  v_hash text;
  v_msg text := btrim(coalesce(p_message, ''));
  v_mode text;
  v_selected text[] := '{}';
  a public.attempts;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_category is null or p_category not in
    ('wrong_answer', 'wrong_explanation', 'wrong_question', 'wrong_option', 'typo', 'image', 'other') then
    raise exception 'invalid category' using errcode = '22023';
  end if;
  if char_length(v_msg) > 1000 then raise exception 'message too long' using errcode = '22023'; end if;
  if p_category = 'other' and v_msg = '' then raise exception 'please describe the problem' using errcode = '22023'; end if;

  select q.exam_id, q.content_hash into v_exam, v_hash
    from public.questions q where q.id = p_question_id and q.is_active and not q.needs_review;
  if not found or not exists (select 1 from public.my_exam_ids() x where x = v_exam) then
    raise exception 'question not found' using errcode = 'P0002';
  end if;

  if p_attempt_id is not null then
    select * into a from public.attempts where id = p_attempt_id and user_id = uid;
    if not found or not (p_question_id = any (a.question_ids)) then
      raise exception 'attempt not found' using errcode = 'P0002';
    end if;
    v_mode := a.mode;
    v_selected := coalesce((select aa.selected from public.attempt_answers aa
                             where aa.attempt_id = p_attempt_id and aa.question_id = p_question_id), '{}');
    -- During a running timed exam the person has not seen the answer or the explanation, so they cannot judge them.
    if a.mode = 'timed' and a.status = 'in_progress' and p_category in ('wrong_answer', 'wrong_explanation') then
      raise exception 'the answer can be reported after the exam' using errcode = '42501';
    end if;
  end if;

  -- A day's limit, so one account cannot flood the queue. Editing a report that is still open does not count.
  if not exists (select 1 from public.question_reports r
                  where r.reporter_id = uid and r.question_id = p_question_id and r.status = 'open')
     and (select count(*) from public.question_reports r
           where r.reporter_id = uid and r.created_at > now() - interval '1 day') >= 30 then
    raise exception 'too many reports today' using errcode = '54000';
  end if;

  insert into public.question_reports (question_id, reporter_id, attempt_id, mode, selected, content_hash, category, message)
  values (p_question_id, uid, p_attempt_id, v_mode, v_selected, v_hash, p_category, v_msg)
  on conflict (reporter_id, question_id) where status = 'open'
  do update set attempt_id = excluded.attempt_id, mode = excluded.mode, selected = excluded.selected,
                content_hash = excluded.content_hash, category = excluded.category, message = excluded.message,
                updated_at = now();
end $$;

-- Questions the caller has an open report on (so the button can say "Reported").
create or replace function public.my_reported_question_ids()
returns setof uuid
language sql stable security definer set search_path = '' as $$
  select r.question_id from public.question_reports r
   where r.reporter_id = (select auth.uid()) and r.status = 'open';
$$;

-- ───────────── Admin ─────────────

-- One row per reported question. p_status: 'open' or 'closed' (resolved or dismissed).
create or replace function public.admin_list_reported_questions(p_status text default 'open')
returns table (
  question_id uuid, exam_code text, exam_title text, number int, report_count bigint,
  categories text[], last_reported_at timestamptz, changed boolean
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select r.question_id, e.code::text, e.title::text, q.number, count(*),
           array_agg(distinct r.category order by r.category), max(r.updated_at),
           coalesce(bool_or(r.content_hash <> q.content_hash), false)
      from public.question_reports r
      join public.questions q on q.id = r.question_id
      join public.exams e on e.id = q.exam_id
     where case when p_status = 'closed' then r.status <> 'open' else r.status = 'open' end
     group by r.question_id, e.code, e.title, q.number
     order by max(r.updated_at) desc
     limit 200;
end $$;

-- One reported question with its solution and every report on it (open and closed).
create or replace function public.admin_get_reported_question(p_question_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  select jsonb_build_object(
    'question', jsonb_build_object(
      'id', q.id, 'exam_code', e.code, 'exam_title', e.title, 'number', q.number, 'source_id', q.source_id,
      'question_text', q.question_text, 'options', q.options, 'correct_answers', q.correct_answers,
      'explanation', q.explanation, 'is_active', q.is_active, 'needs_review', q.needs_review),
    'reports', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', r.id, 'category', r.category, 'message', r.message, 'status', r.status, 'mode', r.mode,
        'selected', r.selected, 'created_at', r.created_at, 'updated_at', r.updated_at,
        'reporter_email', u.email, 'content_changed', r.content_hash <> q.content_hash,
        'admin_note', r.admin_note, 'resolved_at', r.resolved_at)
        order by r.created_at desc)
        from public.question_reports r
        left join auth.users u on u.id = r.reporter_id
       where r.question_id = q.id), '[]'::jsonb))
    into result
    from public.questions q join public.exams e on e.id = q.exam_id
   where q.id = p_question_id;
  return result;
end $$;

-- Close every open report on a question. Returns how many were closed.
create or replace function public.admin_resolve_reports(p_question_id uuid, p_status text, p_note text default '')
returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if p_status not in ('resolved', 'dismissed') then raise exception 'invalid status' using errcode = '22023'; end if;
  if char_length(coalesce(p_note, '')) > 1000 then raise exception 'note too long' using errcode = '22023'; end if;
  update public.question_reports
     set status = p_status, admin_note = btrim(coalesce(p_note, '')), resolved_by = auth.uid(),
         resolved_at = now(), updated_at = now()
   where question_id = p_question_id and status = 'open';
  get diagnostics n = row_count;
  return n;
end $$;

-- Number of questions with an open report (the badge in the admin menu).
create or replace function public.admin_open_report_count()
returns int
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return (select count(distinct r.question_id)::int from public.question_reports r where r.status = 'open');
end $$;

revoke all on function
  public.report_question(uuid, text, text, uuid), public.my_reported_question_ids(),
  public.admin_list_reported_questions(text), public.admin_get_reported_question(uuid),
  public.admin_resolve_reports(uuid, text, text), public.admin_open_report_count()
  from public, anon;
grant execute on function
  public.report_question(uuid, text, text, uuid), public.my_reported_question_ids(),
  public.admin_list_reported_questions(text), public.admin_get_reported_question(uuid),
  public.admin_resolve_reports(uuid, text, text), public.admin_open_report_count()
  to authenticated;
