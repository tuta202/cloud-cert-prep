-- My notes by exam: /notes lists the exams the person has notes in, /notes/[code] lists the notes of one exam, a page at a time.
-- PostgREST cannot group rows or order a table by a column of a joined table, so both reads are functions.
--
-- Additive (two new functions), so it is safe to apply BEFORE deploying the code that uses them.
--
-- Both are security INVOKER: row level security decides what the caller sees, exactly as when the page read question_notes directly.
-- A note only counts while the person can still read its question, so notes of an exam whose access was revoked drop out of the
-- list (and come back if access is given again), the same as before.

-- One row per exam that has at least one note of the caller's, most recently edited first.
create function public.my_notes_summary()
returns table (exam_id uuid, code text, title text, provider text, logo_url text, note_count bigint, last_updated timestamptz)
language sql stable security invoker set search_path = '' as $$
  select e.id, e.code, e.title, e.provider, e.logo_url, count(*), max(n.updated_at)
    from public.question_notes n
    join public.questions q on q.id = n.question_id
    join public.exams e on e.id = q.exam_id
   where n.user_id = (select auth.uid())
   group by e.id, e.code, e.title, e.provider, e.logo_url
   order by max(n.updated_at) desc, e.code;
$$;

-- One page of the caller's notes of one exam, in question order. `total` is the number of notes of that exam (the same on every row);
-- a page past the end has no rows, so it has no total either (the page then asks for page 1).
create function public.list_my_notes(p_exam_code text, p_limit integer default 25, p_offset integer default 0)
returns table (question_id uuid, number integer, question_text text, content text, updated_at timestamptz, total bigint)
language sql stable security invoker set search_path = '' as $$
  select n.question_id, q.number::integer, q.question_text, n.content, n.updated_at, count(*) over ()
    from public.question_notes n
    join public.questions q on q.id = n.question_id
    join public.exams e on e.id = q.exam_id
   where n.user_id = (select auth.uid()) and e.code = p_exam_code
   order by q.number
   limit least(greatest(coalesce(p_limit, 25), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.my_notes_summary(), public.list_my_notes(text, integer, integer) from public, anon;
grant execute on function public.my_notes_summary(), public.list_my_notes(text, integer, integer) to authenticated;
