-- Starting a timed exam is now atomic: a person cannot have two running timed exams of the same exam title, even when two requests
-- arrive at the same moment. Until now only the app asked "is one running?" before calling create_attempt, so a double submit or two
-- tabs could both pass the question. The check moves into create_attempt, behind a per-person-and-exam lock.
--
-- Same function as before (20261129000200_exam_access) plus that block. Safe to apply BEFORE deploying the app change that stops asking.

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
  if src not in ('all', 'unanswered', 'bookmarked', 'noted') then raise exception 'invalid source'; end if;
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
