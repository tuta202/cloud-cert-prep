-- Live-exam answers are written through an RPC instead of direct table writes:
-- PostgREST upserts rewrite every column on conflict (including key columns that clients may not update),
-- and the RPC can also enforce ownership, deadline and question membership in one place.
create or replace function public.save_answer(p_attempt_id uuid, p_question_id uuid, p_selected text[], p_flagged boolean default false)
returns void
language plpgsql security definer set search_path = public as $$
declare a public.attempts;
begin
  select * into a from public.attempts where id = p_attempt_id and user_id = auth.uid();
  if not found then raise exception 'attempt not found' using errcode = 'P0002'; end if;
  if a.status <> 'in_progress' then raise exception 'attempt is closed' using errcode = '42501'; end if;
  if a.deadline_at is not null and now() > a.deadline_at + interval '5 seconds' then
    raise exception 'time is up' using errcode = '42501';
  end if;
  if not (p_question_id = any (a.question_ids)) then raise exception 'question not in attempt' using errcode = 'P0002'; end if;

  insert into public.attempt_answers (attempt_id, question_id, selected, flagged)
  values (p_attempt_id, p_question_id, coalesce(p_selected, '{}'), coalesce(p_flagged, false))
  on conflict (attempt_id, question_id)
  do update set selected = excluded.selected, flagged = excluded.flagged, updated_at = now();
end $$;

revoke execute on function public.save_answer from public, anon;
grant execute on function public.save_answer to authenticated;

-- Clients no longer write answers directly.
revoke insert, update on public.attempt_answers from authenticated;
drop policy if exists "own answers write" on public.attempt_answers;
drop policy if exists "own answers update" on public.attempt_answers;
