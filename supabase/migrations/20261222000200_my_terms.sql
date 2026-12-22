-- My notes also lists the terms: the highlights that carry a note of the learner's own (see 20261222000100_question_highlights.sql).
-- Same shape as my_notes_summary / list_my_notes (20261206000100_notes_by_exam.sql), and for the same reason: PostgREST cannot unnest a
-- jsonb list or order by a column of a joined table, so both reads are functions.
--
-- Additive (two new functions): apply it BEFORE deploying the code that uses them.
-- Both are security INVOKER: row level security decides what the caller sees (their own rows, of questions they can still read), so a
-- term of an exam whose access was revoked drops out of the list and comes back if access is given again, like a note.

-- One row per exam that has at least one term of the caller's (with the exam's own columns, since it may be an exam with no note at all).
create function public.my_terms_summary()
returns table (exam_id uuid, code text, title text, provider text, logo_url text, term_count bigint, last_updated timestamptz)
language sql stable security invoker set search_path = '' as $$
  select e.id, e.code, e.title, e.provider, e.logo_url, count(*), max(h.updated_at)
    from public.question_highlights h
    join public.questions q on q.id = h.question_id
    join public.exams e on e.id = q.exam_id
    cross join lateral jsonb_array_elements(h.items) as t(e)
   where h.user_id = (select auth.uid()) and t.e ? 'note'
   group by e.id, e.code, e.title, e.provider, e.logo_url;
$$;

-- One page of the caller's terms of one exam, in question order and then in the order they were made. `total` is the number of terms of
-- that exam (the same on every row); a page past the end has no rows, so it has no total either.
create function public.list_my_terms(p_exam_code text, p_limit integer default 25, p_offset integer default 0)
returns table (question_id uuid, number integer, question_text text, region text, quote text, note text, total bigint)
language sql stable security invoker set search_path = '' as $$
  select h.question_id, q.number::integer, q.question_text, t.e ->> 'r', t.e ->> 'quote', t.e ->> 'note', count(*) over ()
    from public.question_highlights h
    join public.questions q on q.id = h.question_id
    join public.exams e on e.id = q.exam_id
    cross join lateral jsonb_array_elements(h.items) with ordinality as t(e, ord)
   where h.user_id = (select auth.uid()) and e.code = p_exam_code and t.e ? 'note'
   order by q.number, t.ord
   limit least(greatest(coalesce(p_limit, 25), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.my_terms_summary(), public.list_my_terms(text, integer, integer) from public, anon;
grant execute on function public.my_terms_summary(), public.list_my_terms(text, integer, integer) to authenticated;
