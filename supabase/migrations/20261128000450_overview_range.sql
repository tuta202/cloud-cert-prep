-- get_exam_overview: also return the range (from/to question numbers) of the open practice session,
-- so the Continue button can say which questions the session covers.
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
                                'source', coalesce(a.config ->> 'source', 'all'),
                                'from', a.config -> 'from', 'to', a.config -> 'to')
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

revoke execute on function public.get_exam_overview from public, anon;
grant execute on function public.get_exam_overview to authenticated;
