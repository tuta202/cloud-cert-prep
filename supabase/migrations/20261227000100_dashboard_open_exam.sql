-- get_dashboard: each open session also says which exam it belongs to (`open[].exam_id`), so that "In progress" can show the
-- total answered of that exam (`progress`) beside the count of the session. Only adds a key: safe to apply before or after the code.

create or replace function public.get_dashboard()
 returns jsonb
 language plpgsql
 set search_path to ''
as $$
declare
  uid uuid := auth.uid();
  activity_tz text;
  activity_today date;
  goals jsonb;
begin
  perform public.settle_expired_attempts(); -- grade finished-but-unsubmitted timed exams so they show up

  -- The chart uses the time zone of the person's oldest goal, or UTC when there is none.
  activity_tz := coalesce((select g.timezone from public.exam_goals g where g.user_id = uid order by g.created_at limit 1), 'UTC');
  activity_today := (now() at time zone activity_tz)::date;

  with mine as (
    select g.exam_id, g.exam_date, g.daily_target, g.timezone, e.title, e.question_count,
           (now() at time zone g.timezone)::date as today
      from public.exam_goals g
      join public.exams e on e.id = g.exam_id
     where g.user_id = uid
       and exists (select 1 from public.my_exam_ids() x where x = g.exam_id)   -- a revoked exam drops out
  ),
  daily as (   -- questions answered per exam per local day
    select m.exam_id, (aa.updated_at at time zone m.timezone)::date as day, count(distinct aa.question_id)::int as n
      from mine m
      join public.attempts a on a.user_id = uid and a.exam_id = m.exam_id
      join public.attempt_answers aa on aa.attempt_id = a.id
     where cardinality(aa.selected) > 0 and aa.updated_at >= now() - interval '400 days'
     group by m.exam_id, 2
  ),
  met as (     -- days that reached the target, newest first (rn = 1, 2, 3...)
    select d.exam_id, d.day, row_number() over (partition by d.exam_id order by d.day desc) as rn
      from daily d join mine m on m.exam_id = d.exam_id
     where d.n >= m.daily_target
  ),
  anchored as ( -- the streak counts back from today if today is done, else from yesterday (today is not over yet)
    select m.*, case when exists (select 1 from daily x where x.exam_id = m.exam_id and x.day = m.today and x.n >= m.daily_target)
                     then m.today else m.today - 1 end as anchor
      from mine m
  ),
  streak as (  -- consecutive days have day + rn constant; the run that ends at the anchor is the one where it equals anchor + 1
    select a.exam_id, count(t.day)::int as n
      from anchored a left join met t on t.exam_id = a.exam_id and t.day + t.rn::int = a.anchor + 1
     group by a.exam_id
  ),
  last7 as (
    select a.exam_id,
           jsonb_agg(jsonb_build_object('day', s.day, 'n', coalesce(d.n, 0), 'met', coalesce(d.n, 0) >= a.daily_target) order by s.day) as days
      from anchored a
      cross join lateral (select g.ts::date as day from generate_series((a.today - 6)::timestamp, a.today::timestamp, interval '1 day') as g(ts)) s
      left join daily d on d.exam_id = a.exam_id and d.day = s.day
     group by a.exam_id
  ),
  answered as ( -- usable questions already answered (row level security hides the inactive and the hidden ones)
    select q.exam_id, count(*)::int as n
      from public.user_question_progress u
      join public.questions q on q.id = u.question_id
     where u.user_id = uid and q.exam_id in (select exam_id from mine)
     group by q.exam_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'exam_id', a.exam_id, 'exam_title', a.title, 'exam_date', a.exam_date,
           'days_left', case when a.exam_date is null then null else a.exam_date - a.today end,
           'daily_target', a.daily_target, 'timezone', a.timezone,
           'today', coalesce((select x.n from daily x where x.exam_id = a.exam_id and x.day = a.today), 0),
           'streak', s.n, 'last7', l.days,
           'remaining', greatest(0, a.question_count - coalesce(an.n, 0)),
           'per_day_needed', case when a.exam_date is null or a.exam_date < a.today then null
                                  else ceil(greatest(0, a.question_count - coalesce(an.n, 0))::numeric / greatest(a.exam_date - a.today, 1))::int end
         ) order by a.exam_date nulls last, a.title), '[]'::jsonb)
    into goals
    from anchored a
    join streak s on s.exam_id = a.exam_id
    join last7 l on l.exam_id = a.exam_id
    left join answered an on an.exam_id = a.exam_id;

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
      from generate_series((activity_today - 13)::timestamp, activity_today::timestamp, interval '1 day') as g(ts)
      cross join lateral (select g.ts::date as day) d
      left join (
        select (aa.updated_at at time zone activity_tz)::date as day, count(distinct aa.question_id)::int as n
        from public.attempts a
        join public.attempt_answers aa on aa.attempt_id = a.id
        where a.user_id = uid and cardinality(aa.selected) > 0 and aa.updated_at >= now() - interval '15 days'
        group by 1
      ) c on c.day = d.day
    ), '[]'::jsonb),
    'goals', goals,
    'open', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', t.id, 'exam_id', t.exam_id, 'mode', t.mode, 'current_index', t.current_index, 'total', cardinality(t.question_ids),
        'answered', t.answered, 'started_at', t.started_at, 'exam_title', t.title) order by t.started_at desc)
      from (
        select a.id, a.exam_id, a.mode, a.current_index, a.question_ids, a.started_at, e.title,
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
