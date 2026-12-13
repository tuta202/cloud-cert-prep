-- "Wrong last time": practice (or a timed exam) on the questions whose latest graded answer was wrong.
--
-- ADDITIVE: one nullable column, and the same functions with the same signatures. The old code keeps working, so apply this BEFORE
-- deploying the code that offers the new pool. By hand, like the others (SQL Editor on the cloud).
--
-- What counts as wrong:
--   * practice: a checked answer that was wrong, including "I don't know";
--   * timed exam: a question that was answered and graded wrong. A question left blank is not counted, as it is not "answered" either;
--   * answering it correctly later takes it off the list.
--
-- Check afterwards: select last_correct, count(*) from public.user_question_progress group by 1;

alter table public.user_question_progress add column last_correct boolean; -- null: not known

-- History: the latest graded answer of each person and question. Finishing a session also writes an empty, wrong row for every question
-- that was never touched, in the same transaction, so its updated_at equals the attempt's submitted_at. Those are not answers.
update public.user_question_progress p set last_correct = x.is_correct
  from (
    select distinct on (a.user_id, aa.question_id) a.user_id, aa.question_id, aa.is_correct
      from public.attempt_answers aa
      join public.attempts a on a.id = aa.attempt_id
     where aa.is_correct is not null
       and (cardinality(aa.selected) > 0 or (a.mode = 'practice' and aa.updated_at is distinct from a.submitted_at))
     order by a.user_id, aa.question_id, aa.updated_at desc
  ) x
 where p.user_id = x.user_id and p.question_id = x.question_id;

-- The four functions below are the current ones, changed only where last_correct / 'wrong' come in. Grants are kept by "or replace".

CREATE OR REPLACE FUNCTION public.check_answer(p_attempt_id uuid, p_question_id uuid, p_selected text[])
 RETURNS TABLE(is_correct boolean, correct_answers text[], explanation text)
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  a public.attempts;
  q public.questions;
  ok boolean;
begin
  select * into a from public.attempts where id = p_attempt_id and user_id = auth.uid();
  if not found then raise exception 'attempt not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.my_exam_ids() x where x = a.exam_id) then
    raise exception 'no access to this exam' using errcode = '42501';
  end if;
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

    -- Progress remembers that the question was answered, when, and whether that answer was right.
    insert into public.user_question_progress (user_id, question_id, last_correct)
    values (a.user_id, p_question_id, ok)
    on conflict (user_id, question_id) do update set updated_at = now(), last_correct = excluded.last_correct;
  end if;

  return query select ok, q.correct_answers, q.explanation;
end $function$;

CREATE OR REPLACE FUNCTION public.submit_attempt(p_attempt_id uuid)
 RETURNS attempts
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
    insert into public.user_question_progress (user_id, question_id, last_correct)
    select a.user_id, aa.question_id, aa.is_correct
      from public.attempt_answers aa where aa.attempt_id = a.id and cardinality(aa.selected) > 0
    on conflict (user_id, question_id) do update set updated_at = now(), last_correct = excluded.last_correct;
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
end $function$;

CREATE OR REPLACE FUNCTION public.create_attempt(p_exam_id uuid, p_mode text, p_config jsonb DEFAULT '{}'::jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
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
  if src not in ('all', 'unanswered', 'wrong', 'bookmarked', 'noted') then raise exception 'invalid source'; end if;
  select * into e from public.exams where id = p_exam_id and is_published;
  if not found then raise exception 'exam not found' using errcode = 'P0002'; end if;
  if not exists (select 1 from public.my_exam_ids() x where x = p_exam_id) then
    raise exception 'no access to this exam' using errcode = '42501';
  end if;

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
               when 'wrong' then exists (select 1 from public.user_question_progress p where p.user_id = uid and p.question_id = q.id and p.last_correct is false)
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

  -- One running timed exam per person and exam: a second clock would silently keep ticking in the background. The check lives HERE, not
  -- in the app, because two clicks (two tabs, a double submit) both ask before either has inserted. The lock makes the second call wait
  -- until the first is committed, so it sees the exam that is already running. It is held to the end of this call and only blocks the
  -- same person starting the same exam twice.
  if p_mode = 'timed' then
    perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || p_exam_id::text, 0));
    if exists (
      select 1 from public.attempts a
       where a.user_id = uid and a.exam_id = p_exam_id and a.mode = 'timed' and a.status = 'in_progress' and a.deadline_at > now()
    ) then
      raise exception 'a timed exam is already running for this exam' using errcode = 'P0001';
    end if;
  end if;

  insert into public.attempts (user_id, exam_id, mode, config, question_ids, deadline_at)
  values (uid, p_exam_id, p_mode, p_config, ids,
          case when dur is not null then now() + make_interval(secs => dur) end)
  returning id into new_id;
  return new_id;
end $function$;

CREATE OR REPLACE FUNCTION public.get_exam_overview(p_exam_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
    'wrong', (
      select count(*)::int from public.user_question_progress u
      join public.questions q on q.id = u.question_id
      where u.user_id = uid and q.exam_id = p_exam_id and u.last_correct is false),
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
end $function$;
