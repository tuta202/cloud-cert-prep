-- Exam page fixes: consistent question counts, atomic practice start, abandon, expired exams get graded.

-- 1) exams.question_count = questions a learner can actually see (the import counted hidden ones too).
update public.exams e
   set question_count = (select count(*) from public.questions q where q.exam_id = e.id and q.is_active and not q.needs_review);

-- 2) Grade timed exams whose time ran out without anyone submitting them (none of this needs a scheduler).
create or replace function public.settle_expired_attempts()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  r record;
  n int := 0;
begin
  for r in
    select id from public.attempts
     where user_id = auth.uid() and status = 'in_progress' and deadline_at is not null
       and now() > deadline_at + interval '5 seconds'
  loop
    perform public.submit_attempt(r.id);
    n := n + 1;
  end loop;
  return n;
end $$;

-- 3) Start a practice session and retire the previous one in a single transaction:
--    if the new selection is empty, create_attempt raises and the open session is left untouched.
create or replace function public.start_practice(p_exam_id uuid, p_config jsonb default '{}')
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  new_id uuid;
begin
  new_id := public.create_attempt(p_exam_id, 'practice', p_config);

  update public.attempts a
     set status = 'submitted', submitted_at = now(),
         correct_count = (select count(*)::int from public.attempt_answers x where x.attempt_id = a.id and x.is_correct),
         score_percent = case when cardinality(a.question_ids) = 0 then 0
                              else round(100.0 * (select count(*) from public.attempt_answers x where x.attempt_id = a.id and x.is_correct)
                                         / cardinality(a.question_ids), 2) end
   where a.user_id = uid and a.exam_id = p_exam_id and a.mode = 'practice' and a.status = 'in_progress' and a.id <> new_id;

  return new_id;
end $$;

-- 4) Abandon a timed exam that is still running: it is deleted, never graded and never touches progress.
create or replace function public.discard_attempt(p_attempt_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  n int;
begin
  delete from public.attempts
   where id = p_attempt_id and user_id = auth.uid() and mode <> 'practice' and status = 'in_progress';
  get diagnostics n = row_count;
  return n > 0;
end $$;

-- 5) Dashboard and exam overview: settle expired exams first (so they appear), richer history, max question number.
create or replace function public.get_dashboard()
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
begin
  perform public.settle_expired_attempts(); -- grade finished-but-unsubmitted timed exams so they show up
  return jsonb_build_object(
    'progress', coalesce((
      select jsonb_agg(jsonb_build_object('exam_id', x.exam_id, 'answered', x.answered, 'correct', x.correct))
      from (
        select q.exam_id, count(*)::int as answered, (count(*) filter (where u.last_correct))::int as correct
        from public.user_question_progress u
        join public.questions q on q.id = u.question_id
        where u.user_id = uid
        group by q.exam_id
      ) x
    ), '[]'::jsonb),
    'notes', (select count(*)::int from public.question_notes where user_id = uid),
    'mocks', (select count(*)::int from public.attempts where user_id = uid and mode = 'timed' and status <> 'in_progress'),
    'activity', coalesce((
      select jsonb_agg(jsonb_build_object('day', d.day, 'n', coalesce(c.n, 0)) order by d.day)
      from generate_series((today - 13)::timestamp, today::timestamp, interval '1 day') as g(ts)
      cross join lateral (select g.ts::date as day) d
      left join (
        select (updated_at at time zone 'utc')::date as day, count(*)::int as n
        from public.user_question_progress
        where user_id = uid and updated_at >= ((today - 13)::timestamp at time zone 'utc')
        group by 1
      ) c on c.day = d.day
    ), '[]'::jsonb),
    'open', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'mode', t.mode, 'current_index', t.current_index, 'total', cardinality(t.question_ids),
        'started_at', t.started_at, 'exam_title', t.title) order by t.started_at desc)
      from (
        select a.id, a.mode, a.current_index, a.question_ids, a.started_at, e.title
        from public.attempts a join public.exams e on e.id = a.exam_id
        where a.user_id = uid and a.status = 'in_progress' and (a.deadline_at is null or a.deadline_at > now())
        order by a.started_at desc limit 5
      ) t
    ), '[]'::jsonb),
    'done', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'submitted_at', t.submitted_at, 'score_percent', t.score_percent, 'correct_count', t.correct_count,
        'total', cardinality(t.question_ids), 'exam_title', t.title, 'pass_percent', t.pass_percent, 'status', t.status) order by t.submitted_at desc)
      from (
        select a.id, a.submitted_at, a.score_percent, a.correct_count, a.question_ids, a.status, e.title, e.pass_percent
        from public.attempts a join public.exams e on e.id = a.exam_id
        where a.user_id = uid and a.mode = 'timed' and a.status <> 'in_progress'
        order by a.submitted_at desc limit 5
      ) t
    ), '[]'::jsonb)
  );
end $$;

create or replace function public.get_exam_overview(p_exam_id uuid)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v_answered int;
  v_correct int;
begin
  perform public.settle_expired_attempts();

  select count(*)::int, (count(*) filter (where u.last_correct))::int into v_answered, v_correct
  from public.user_question_progress u
  join public.questions q on q.id = u.question_id
  where u.user_id = uid and q.exam_id = p_exam_id;

  return jsonb_build_object(
    'available', (select count(*)::int from public.questions where exam_id = p_exam_id),
    'max_number', (select coalesce(max(number), 0) from public.questions where exam_id = p_exam_id),
    'answered', v_answered,
    'correct', v_correct,
    'bookmarked', (
      select count(*)::int from public.question_bookmarks b
      join public.questions q on q.id = b.question_id
      where b.user_id = uid and q.exam_id = p_exam_id),
    'noted', (
      select count(*)::int from public.question_notes n
      join public.questions q on q.id = n.question_id
      where n.user_id = uid and q.exam_id = p_exam_id),
    'practice', (
      select jsonb_build_object('id', a.id, 'current_index', a.current_index, 'total', cardinality(a.question_ids),
                                'source', coalesce(a.config ->> 'source', 'all'),
                                'from', a.config -> 'from', 'to', a.config -> 'to')
      from public.attempts a
      where a.user_id = uid and a.exam_id = p_exam_id and a.mode = 'practice' and a.status = 'in_progress'
      order by a.started_at desc limit 1),
    'timed', (
      select jsonb_build_object('id', a.id, 'total', cardinality(a.question_ids))
      from public.attempts a
      where a.user_id = uid and a.exam_id = p_exam_id and a.mode = 'timed' and a.status = 'in_progress' and a.deadline_at > now()
      order by a.started_at desc limit 1),
    'history', coalesce((
      select jsonb_agg(t.h order by t.submitted_at desc nulls last)
      from (
        select a.submitted_at,
               jsonb_build_object('id', a.id, 'mode', a.mode, 'status', a.status, 'submitted_at', a.submitted_at,
                                  'correct_count', a.correct_count, 'score_percent', a.score_percent,
                                  'total', cardinality(a.question_ids),
                                  'answered', (select count(*)::int from public.attempt_answers x
                                                where x.attempt_id = a.id and cardinality(x.selected) > 0)) as h
        from public.attempts a
        where a.user_id = uid and a.exam_id = p_exam_id and a.status <> 'in_progress'
        order by a.submitted_at desc nulls last limit 8
      ) t
    ), '[]'::jsonb)
  );
end $$;


revoke execute on function public.settle_expired_attempts, public.start_practice, public.discard_attempt,
                           public.get_dashboard, public.get_exam_overview from public, anon;
grant execute on function public.settle_expired_attempts, public.start_practice, public.discard_attempt,
                          public.get_dashboard, public.get_exam_overview to authenticated;
