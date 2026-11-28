-- create_attempt: add config.ids (restrict to specific questions). close_attempt: end a practice session.
create or replace function public.create_attempt(p_exam_id uuid, p_mode text, p_config jsonb default '{}')
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  e public.exams;
  src text := coalesce(p_config ->> 'source', 'all');
  lo int := coalesce((p_config ->> 'from')::int, 1);
  hi int := coalesce((p_config ->> 'to')::int, 2147483647);
  cnt int := (p_config ->> 'count')::int;
  shuffle boolean := coalesce((p_config ->> 'shuffleQ')::boolean, false);
  only_ids uuid[];
  ids uuid[];
  dur int;
  new_id uuid;
begin
  if uid is null then raise exception 'not signed in' using errcode = '42501'; end if;
  if p_mode not in ('practice', 'timed', 'exam') then raise exception 'invalid mode'; end if;
  if src not in ('all', 'unanswered', 'wrong', 'bookmarked', 'noted') then raise exception 'invalid source'; end if;
  select * into e from public.exams where id = p_exam_id and is_published;
  if not found then raise exception 'exam not found' using errcode = 'P0002'; end if;

  if p_config ? 'ids' then
    if jsonb_typeof(p_config -> 'ids') <> 'array' then raise exception 'ids must be an array'; end if;
    only_ids := array(select jsonb_array_elements_text(p_config -> 'ids'))::uuid[];
  end if;

  select coalesce(array_agg(q.id order by case when shuffle then random() end, q.number), '{}')
    into ids
    from (
      select q.id, q.number
        from public.questions q
       where q.exam_id = p_exam_id and q.is_active and not q.needs_review
         and q.number between lo and hi
         and (only_ids is null or q.id = any (only_ids))
         and case src
               when 'all' then true
               when 'unanswered' then not exists (select 1 from public.user_question_progress p where p.user_id = uid and p.question_id = q.id)
               when 'wrong' then exists (select 1 from public.user_question_progress p where p.user_id = uid and p.question_id = q.id and not p.last_correct)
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

  insert into public.attempts (user_id, exam_id, mode, config, question_ids, duration_sec, deadline_at)
  values (uid, p_exam_id, p_mode, p_config, ids, dur,
          case when dur is not null then now() + make_interval(secs => dur) end)
  returning id into new_id;
  return new_id;
end $$;

-- End the user's open practice sessions for an exam (progress already stored per question).
create or replace function public.close_practice_attempts(p_exam_id uuid)
returns int
language sql security definer set search_path = public as $$
  with c as (
    update public.attempts
       set status = 'submitted', submitted_at = now()
     where user_id = auth.uid() and exam_id = p_exam_id and mode = 'practice' and status = 'in_progress'
    returning 1
  ) select count(*)::int from c;
$$;

revoke execute on function public.close_practice_attempts from public, anon;
grant execute on function public.close_practice_attempts to authenticated;
