-- "Open" on a note now shows the question without creating a practice session, so nothing is saved.
-- Showing its solution therefore cannot go through an attempt: this function reveals one question's
-- answer, but only for questions the signed-in user has written a note on (the only way to reach the page).
create or replace function public.reveal_question(p_question_id uuid)
returns table (correct_answers text[], explanation text)
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if not exists (select 1 from public.question_notes n where n.user_id = auth.uid() and n.question_id = p_question_id) then
    raise exception 'no note on this question' using errcode = '42501';
  end if;
  return query
    select q.correct_answers, q.explanation
      from public.questions q
     where q.id = p_question_id and q.is_active and not q.needs_review;
end $$;

revoke execute on function public.reveal_question from public, anon;
grant execute on function public.reveal_question to authenticated;

-- Earlier versions opened a note's question as a one-question practice session (config is exactly {"ids":[...]}).
-- They only clutter the history, so remove them. Per-question progress is not touched.
delete from public.attempts
 where mode = 'practice'
   and config ? 'ids'
   and not (config ? 'source')
   and jsonb_array_length(config -> 'ids') = 1;
