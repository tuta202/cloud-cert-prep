-- Cleanup of things nothing uses any more (the wrong-answer features, per-attempt flags, answer shuffling that
-- was never built, one-question sessions). Functions are rewritten first, then the columns they named are dropped.
-- Deploy the matching app code BEFORE applying this: the old save_answer signature (with p_flagged) goes away.

-- 1) functions without the removed columns
CREATE OR REPLACE FUNCTION public.check_answer(p_attempt_id uuid, p_question_id uuid, p_selected text[])
 RETURNS TABLE(is_correct boolean, correct_answers text[], explanation text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  a public.attempts;
  q public.questions;
  ok boolean;
begin
  select * into a from public.attempts where id = p_attempt_id and user_id = auth.uid();
  if not found then raise exception 'attempt not found' using errcode = 'P0002'; end if;
  if not private.can_reveal(a) then raise exception 'answers are hidden for this attempt' using errcode = '42501'; end if;
  if a.status = 'in_progress' and a.deadline_at is not null and now() > a.deadline_at + interval '5 seconds' then
    raise exception 'attempt expired' using errcode = '42501';
  end if;
  if not (p_question_id = any (a.question_ids)) then raise exception 'question not in attempt' using errcode = 'P0002'; end if;

  select * into q from public.questions where id = p_question_id;
  ok := (select coalesce(array_agg(x order by x), '{}') from unnest(p_selected) x)
      = (select coalesce(array_agg(x order by x), '{}') from unnest(q.correct_answers) x);

  if a.status = 'in_progress' then
    insert into public.attempt_answers (attempt_id, question_id, selected, is_correct)
    values (p_attempt_id, p_question_id, p_selected, ok)
    on conflict (attempt_id, question_id)
    do update set selected = excluded.selected, is_correct = excluded.is_correct, updated_at = now();

    -- Progress only remembers that the question was answered, and when.
    insert into public.user_question_progress (user_id, question_id)
    values (a.user_id, p_question_id)
    on conflict (user_id, question_id) do update set updated_at = now();
  end if;

  return query select ok, q.correct_answers, q.explanation;
end $$;

CREATE OR REPLACE FUNCTION public.submit_attempt(p_attempt_id uuid)
 RETURNS attempts
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  a public.attempts;
  total int;
  correct int;
begin
  select * into a from public.attempts where id = p_attempt_id and user_id = auth.uid() for update;
  if not found then raise exception 'attempt not found' using errcode = 'P0002'; end if;
  if a.status <> 'in_progress' then return a; end if;

  -- Grade every question of the attempt; unanswered counts as wrong.
  insert into public.attempt_answers (attempt_id, question_id, selected)
  select a.id, qid, '{}' from unnest(a.question_ids) qid
  on conflict (attempt_id, question_id) do nothing;

  update public.attempt_answers aa
     set is_correct = (select coalesce(array_agg(x order by x), '{}') from unnest(aa.selected) x)
                    = (select coalesce(array_agg(x order by x), '{}') from unnest(q.correct_answers) x)
                      and cardinality(aa.selected) > 0
    from public.questions q
   where aa.attempt_id = a.id and q.id = aa.question_id;

  select count(*), count(*) filter (where is_correct) into total, correct
    from public.attempt_answers where attempt_id = a.id;

  -- Fold results into per-question progress (timed exams record here).
  if a.mode <> 'practice' then
    insert into public.user_question_progress (user_id, question_id)
    select a.user_id, aa.question_id
      from public.attempt_answers aa where aa.attempt_id = a.id and cardinality(aa.selected) > 0
    on conflict (user_id, question_id) do update set updated_at = now();
  end if;

  update public.attempts
     set status = case when deadline_at is not null and now() > deadline_at + interval '5 seconds'
                       then 'expired' else 'submitted' end,
         submitted_at = now(),
         correct_count = correct,
         score_percent = case when total = 0 then 0 else round(100.0 * correct / total, 2) end
   where id = a.id
   returning * into a;
  return a;
end $$;

CREATE OR REPLACE FUNCTION public.create_attempt(p_exam_id uuid, p_mode text, p_config jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $$
declare
  uid uuid := auth.uid();
  e public.exams;
  src text := coalesce(p_config ->> 'source', 'all');
  lo int := coalesce((p_config ->> 'from')::int, 1);
  hi int := coalesce((p_config ->> 'to')::int, 2147483647);
  cnt int := (p_config ->> 'count')::int;
  shuffle boolean := coalesce((p_config ->> 'shuffleQ')::boolean, false);
  ids uuid[];
  dur int;
  new_id uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_mode not in ('practice', 'timed') then raise exception 'invalid mode'; end if;
  if src not in ('all', 'unanswered', 'bookmarked', 'noted') then raise exception 'invalid source'; end if;
  select * into e from public.exams where id = p_exam_id and is_published;
  if not found then raise exception 'exam not found' using errcode = 'P0002'; end if;

  select coalesce(array_agg(q.id order by case when shuffle then random() end, q.number), '{}')
    into ids
    from (
      select q.id, q.number
        from public.questions q
       where q.exam_id = p_exam_id and q.is_active and not q.needs_review
         and q.number between lo and hi
         and case src
               when 'all' then true
               when 'unanswered' then not exists (select 1 from public.user_question_progress p where p.user_id = uid and p.question_id = q.id)
               when 'bookmarked' then exists (select 1 from public.question_bookmarks b where b.user_id = uid and b.question_id = q.id)
               when 'noted' then exists (select 1 from public.question_notes n where n.user_id = uid and n.question_id = q.id)
             end
       order by case when shuffle then random() end, q.number
       limit coalesce(cnt, 2147483647)
    ) q;

  if cardinality(ids) = 0 then raise exception 'no questions match this selection' using errcode = 'P0002'; end if;

  if p_mode <> 'practice' then
    dur := coalesce((p_config ->> 'durationSec')::int, e.default_duration_min * 60);
  end if;

  insert into public.attempts (user_id, exam_id, mode, config, question_ids, deadline_at)
  values (uid, p_exam_id, p_mode, p_config, ids,
          case when dur is not null then now() + make_interval(secs => dur) end)
  returning id into new_id;
  return new_id;
end $$;

CREATE OR REPLACE FUNCTION public.get_attempt_state(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $$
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
                                          'is_correct', x.is_correct))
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

CREATE OR REPLACE FUNCTION public.get_dashboard()
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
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

CREATE OR REPLACE FUNCTION public.get_exam_overview(p_exam_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $$
declare
  uid uuid := auth.uid();
  v_answered int;
begin
  perform public.settle_expired_attempts();

  select count(*)::int into v_answered
  from public.user_question_progress u
  join public.questions q on q.id = u.question_id
  where u.user_id = uid and q.exam_id = p_exam_id;

  return jsonb_build_object(
    'available', (select count(*)::int from public.questions where exam_id = p_exam_id),
    'max_number', (select coalesce(max(number), 0) from public.questions where exam_id = p_exam_id),
    'answered', v_answered,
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

drop function if exists public.save_answer(uuid, uuid, text[], boolean);
create or replace function public.save_answer(p_attempt_id uuid, p_question_id uuid, p_selected text[])
returns void
language plpgsql
security definer
set search_path = public
as $$
declare a public.attempts;
begin
  select * into a from public.attempts where id = p_attempt_id and user_id = auth.uid();
  if not found then raise exception 'attempt not found' using errcode = 'P0002'; end if;
  if a.status <> 'in_progress' then raise exception 'attempt is closed' using errcode = '42501'; end if;
  if a.deadline_at is not null and now() > a.deadline_at + interval '5 seconds' then
    raise exception 'time is up' using errcode = '42501';
  end if;
  if not (p_question_id = any (a.question_ids)) then raise exception 'question not in attempt' using errcode = 'P0002'; end if;

  insert into public.attempt_answers (attempt_id, question_id, selected)
  values (p_attempt_id, p_question_id, coalesce(p_selected, '{}'))
  on conflict (attempt_id, question_id)
  do update set selected = excluded.selected, updated_at = now();
end $$;

revoke execute on function public.save_answer(uuid, uuid, text[]) from public, anon;
grant execute on function public.save_answer(uuid, uuid, text[]) to authenticated;


-- 2) things that are no longer used
drop function if exists public.close_practice_attempts(uuid);          -- replaced by start_practice

drop trigger if exists on_auth_user_created on auth.users;             -- the app never reads profiles
drop function if exists public.handle_new_user();
drop table if exists public.profiles;

drop index if exists public.uqp_user_correct_idx;
alter table public.user_question_progress
  drop column last_selected, drop column last_correct, drop column attempt_count, drop column wrong_count;

alter table public.attempt_answers drop column flagged, drop column time_spent_sec;
alter table public.attempts drop column option_orders, drop column duration_sec;

alter table public.attempts drop constraint attempts_mode_check;
alter table public.attempts add constraint attempts_mode_check check (mode in ('practice', 'timed'));
