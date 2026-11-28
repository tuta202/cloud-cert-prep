-- Fewer round trips: one RPC per screen instead of dozens of small queries, plus the index they need.
-- All functions are security invoker, so row level security still decides what each user can see.

create index if not exists uqp_user_updated_idx on public.user_question_progress (user_id, updated_at);

-- The exam catalog is not secret (titles and counts), so it may be read without a session.
-- That lets the app cache it once for every visitor instead of querying it on every page.
create policy "exams readable by anyone" on public.exams
  for select to anon using (is_published);
grant select on public.exams to anon;

-- ───────────── Dashboard: progress per exam, counters, 14-day activity, recent sessions ─────────────
create or replace function public.get_dashboard()
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
begin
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
        'total', cardinality(t.question_ids), 'exam_title', t.title, 'pass_percent', t.pass_percent) order by t.submitted_at desc)
      from (
        select a.id, a.submitted_at, a.score_percent, a.correct_count, a.question_ids, e.title, e.pass_percent
        from public.attempts a join public.exams e on e.id = a.exam_id
        where a.user_id = uid and a.mode = 'timed' and a.status <> 'in_progress'
        order by a.submitted_at desc limit 5
      ) t
    ), '[]'::jsonb)
  );
end $$;

-- ───────────── Exam page: counts, pools, open sessions and recent timed exams ─────────────
create or replace function public.get_exam_overview(p_exam_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  v_answered int;
  v_correct int;
begin
  select count(*)::int, (count(*) filter (where u.last_correct))::int into v_answered, v_correct
  from public.user_question_progress u
  join public.questions q on q.id = u.question_id
  where u.user_id = uid and q.exam_id = p_exam_id;

  return jsonb_build_object(
    'available', (select count(*)::int from public.questions where exam_id = p_exam_id),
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
                                'source', coalesce(a.config ->> 'source', 'all'))
      from public.attempts a
      where a.user_id = uid and a.exam_id = p_exam_id and a.mode = 'practice' and a.status = 'in_progress'
      order by a.started_at desc limit 1),
    'timed', (
      select jsonb_build_object('id', a.id)
      from public.attempts a
      where a.user_id = uid and a.exam_id = p_exam_id and a.mode = 'timed' and a.status = 'in_progress' and a.deadline_at > now()
      order by a.started_at desc limit 1),
    'history', coalesce((
      select jsonb_agg(t.h order by t.submitted_at desc)
      from (
        select a.submitted_at,
               jsonb_build_object('id', a.id, 'submitted_at', a.submitted_at, 'correct_count', a.correct_count,
                                  'score_percent', a.score_percent, 'total', cardinality(a.question_ids)) as h
        from public.attempts a
        where a.user_id = uid and a.exam_id = p_exam_id and a.mode = 'timed' and a.status <> 'in_progress'
        order by a.submitted_at desc limit 5
      ) t
    ), '[]'::jsonb)
  );
end $$;

-- ───────────── Runner: answers, bookmarks and notes for one attempt, in a single call ─────────────
create or replace function public.get_attempt_state(p_attempt_id uuid)
returns jsonb
language plpgsql
stable
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  a public.attempts;
begin
  select * into a from public.attempts where id = p_attempt_id and user_id = uid;
  if not found then
    return null;
  end if;

  return jsonb_build_object(
    'answers', coalesce((
      select jsonb_agg(jsonb_build_object('question_id', x.question_id, 'selected', x.selected,
                                          'is_correct', x.is_correct, 'flagged', x.flagged))
      from public.attempt_answers x where x.attempt_id = a.id
    ), '[]'::jsonb),
    'bookmarks', coalesce((
      select jsonb_agg(b.question_id) from public.question_bookmarks b
      where b.user_id = uid and b.question_id = any (a.question_ids)
    ), '[]'::jsonb),
    'notes', coalesce((
      select jsonb_agg(jsonb_build_object('question_id', n.question_id, 'content', n.content))
      from public.question_notes n
      where n.user_id = uid and n.question_id = any (a.question_ids)
    ), '[]'::jsonb)
  );
end $$;

revoke execute on function public.get_dashboard, public.get_exam_overview, public.get_attempt_state from public, anon;
grant execute on function public.get_dashboard, public.get_exam_overview, public.get_attempt_state to authenticated;
