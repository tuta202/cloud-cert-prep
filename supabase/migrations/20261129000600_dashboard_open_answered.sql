-- Dashboard "In progress": report how many questions of each open session are actually answered.
-- The page used to show the position of the current question (current_index + 1) as "% done", which says where you are,
-- not how much you have done. Additive: only a new key 'answered' in each 'open' entry; nothing else changes.
create or replace function public.get_dashboard()
 returns jsonb
 language plpgsql
 set search_path to ''
as $$
declare
  uid uuid := auth.uid();
  today date := (now() at time zone 'utc')::date;
begin
  perform public.settle_expired_attempts(); -- grade finished-but-unsubmitted timed exams so they show up
  return jsonb_build_object(
    'progress', coalesce((
      select jsonb_agg(jsonb_build_object('exam_id', x.exam_id, 'answered', x.answered))
      from (
        select q.exam_id, count(*)::int as answered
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
        'answered', t.answered, 'started_at', t.started_at, 'exam_title', t.title) order by t.started_at desc)
      from (
        select a.id, a.mode, a.current_index, a.question_ids, a.started_at, e.title,
               (select count(*)::int from public.attempt_answers x
                 where x.attempt_id = a.id and cardinality(x.selected) > 0) as answered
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
