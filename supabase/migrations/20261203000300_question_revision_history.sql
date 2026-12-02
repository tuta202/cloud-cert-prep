-- Read the edit history of a question (admin only), for the history page and its "restore" button.
-- Additive only (one new function). Restoring needs no new write path: the app calls admin_update_question with the old
-- content, which records a new revision, so history only ever grows and nothing is lost by restoring.

-- The latest 50 edits of one question, newest first. Includes the content before and after each edit.
create or replace function public.admin_list_question_revisions(p_question_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
             'id', r.id, 'edited_at', r.edited_at, 'editor_email', r.editor_email, 'before', r.before, 'after', r.after)
           order by r.edited_at desc, r.id desc)
      from (select * from public.question_revisions
             where question_id = p_question_id order by edited_at desc, id desc limit 50) r
  ), '[]'::jsonb);
end $$;

revoke all on function public.admin_list_question_revisions(uuid) from public, anon;
grant execute on function public.admin_list_question_revisions(uuid) to authenticated;
