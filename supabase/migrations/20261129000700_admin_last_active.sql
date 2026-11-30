-- Admin users list: "Last active" instead of only the last password sign-in.
-- last_sign_in_at changes only on a password sign-in; a session that keeps refreshing its token (the app does this
-- about once an hour while it is open) never touches it. auth.sessions.refreshed_at does move on every refresh, so
-- the newest refresh of any of the person's sessions is a usable "last active" time, accurate to roughly an hour.
-- The return type changes (last_sign_in_at is replaced by last_active), so the function is dropped and recreated.
drop function public.admin_list_users();

create function public.admin_list_users()
returns table (id uuid, email text, created_at timestamptz, last_active timestamptz, is_admin boolean, exam_count int)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select u.id, u.email::text, u.created_at,
           greatest(
             u.last_sign_in_at,
             (select max(s.refreshed_at at time zone 'UTC') from auth.sessions s where s.user_id = u.id)
           ),
           exists (select 1 from public.admins a where a.user_id = u.id),
           (select count(*)::int from public.exam_access x where x.user_id = u.id)
      from auth.users u
     order by u.created_at desc;
end $$;

revoke all on function public.admin_list_users() from public, anon;
grant execute on function public.admin_list_users() to authenticated;
