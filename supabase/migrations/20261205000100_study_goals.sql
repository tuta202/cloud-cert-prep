-- Study goals: for each exam a person may set an exam date and a number of questions to answer every day. The dashboard shows the
-- countdown, today's count and the current streak (days in a row on which the daily target was reached).
--
-- Additive, so it is safe to apply BEFORE deploying the code that uses it:
--   * a new table and two new functions;
--   * get_dashboard() gets a new key `goals`; every key the old code reads keeps its name and shape. One thing does change: `activity`
--     (the 14-day chart) now counts answers from attempt_answers instead of user_question_progress. user_question_progress keeps ONE row
--     per question with only the date of the last answer, so answering a question again today removed it from the day it was first
--     answered, and a timed exam only counted when it was submitted. attempt_answers keeps one row per answer given in every attempt, so
--     the history stays put and a streak computed from it is stable.
--
-- What counts as "a question answered today": a row of attempt_answers with a non-empty selection whose updated_at falls on today's date in
-- the goal's time zone, counted once per question. Practice answers are written by check_answer, timed-exam answers by save_answer, so both
-- modes count; "I don't know, show the answer" (reveal_answer) writes nothing and does not count. Streaks are computed when read, from the
-- last 400 days, never stored: changing a daily target therefore re-judges the past days too.

-- ─────────────────────────────────────────── table ───────────────────────────────────────────
create table public.exam_goals (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exam_id uuid not null references public.exams (id) on delete cascade,
  exam_date date,                                                    -- null = no date booked yet
  daily_target int not null check (daily_target between 1 and 500),
  timezone text not null,                                            -- an IANA name (Asia/Ho_Chi_Minh): where "today" starts and ends
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, exam_id)
);

alter table public.exam_goals enable row level security;
revoke all on public.exam_goals from anon, authenticated;
grant select on public.exam_goals to authenticated;                  -- writes only through set_exam_goal / delete_exam_goal
create policy "own goals" on public.exam_goals for select to authenticated using (user_id = (select auth.uid()));

-- ─────────────────────────────────────────── writes ───────────────────────────────────────────
create function public.set_exam_goal(p_exam_id uuid, p_exam_date date, p_daily_target int, p_timezone text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := (select auth.uid());
  local_today date;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if not exists (select 1 from public.my_exam_ids() x where x = p_exam_id) then
    raise exception 'no access to this exam' using errcode = '42501';
  end if;
  if p_daily_target is null or p_daily_target not between 1 and 500 then
    raise exception 'invalid daily target' using errcode = '22023';
  end if;
  if p_timezone is null or not exists (select 1 from pg_catalog.pg_timezone_names n where n.name = p_timezone) then
    raise exception 'invalid time zone' using errcode = '22023';
  end if;
  local_today := (now() at time zone p_timezone)::date;
  if p_exam_date is not null and (p_exam_date < local_today or p_exam_date > local_today + 1095) then
    raise exception 'invalid exam date' using errcode = '22023';
  end if;
  if not exists (select 1 from public.exam_goals g where g.user_id = uid and g.exam_id = p_exam_id)
     and (select count(*) from public.exam_goals g where g.user_id = uid) >= 5 then
    raise exception 'too many goals' using errcode = '22023';
  end if;

  insert into public.exam_goals (user_id, exam_id, exam_date, daily_target, timezone)
  values (uid, p_exam_id, p_exam_date, p_daily_target, p_timezone)
  on conflict (user_id, exam_id)
  do update set exam_date = excluded.exam_date, daily_target = excluded.daily_target,
                timezone = excluded.timezone, updated_at = now();
end $$;

create function public.delete_exam_goal(p_exam_id uuid)
returns void
language sql security definer set search_path = '' as $$
  delete from public.exam_goals where user_id = (select auth.uid()) and exam_id = p_exam_id;
$$;

revoke all on function public.set_exam_goal(uuid, date, int, text), public.delete_exam_goal(uuid) from public, anon;
grant execute on function public.set_exam_goal(uuid, date, int, text), public.delete_exam_goal(uuid) to authenticated;

-- ─────────────────────────────────────────── read ───────────────────────────────────────────
-- Same function as in 20261129000600_dashboard_open_answered.sql (security invoker, so row level security still decides what the
-- caller sees) with the new `goals` key and the `activity` source described above.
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
