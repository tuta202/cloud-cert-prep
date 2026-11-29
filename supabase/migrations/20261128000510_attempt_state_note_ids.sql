-- get_attempt_state: send only WHICH questions have a note, not the note texts. A learner with hundreds of
-- notes was downloading hundreds of KB every time a session opened; the app now fetches the text of the
-- notes next to the questions on screen. (The app accepts both the old and the new shape, so deploy first.)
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
      select jsonb_agg(n.question_id)
      from public.question_notes n
      where n.user_id = uid and n.question_id = any (a.question_ids)
    ), '[]'::jsonb)
  );
end $$;
