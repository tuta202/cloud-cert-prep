-- Admin account management: an append-only activity log and a way to end a user's sessions.
-- Additive only (new table + new functions), so it is safe to apply BEFORE deploying the code that uses it.
--
-- Deleting an account needs no SQL here: every table that holds a user's data references auth.users with
-- ON DELETE CASCADE (attempts and their answers, notes, bookmarks, progress, exam access, admin flag), and
-- exam_access.granted_by is SET NULL. The app deletes through the Auth Admin API, which removes the user row.

-- ───────────── Activity log (who did what to whom) ─────────────
create table public.admin_audit (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,                 -- no foreign key on purpose: the record must outlive the accounts it mentions
  actor_email text,
  action text not null check (action in ('user_created', 'password_reset', 'email_changed', 'user_deleted', 'access_changed')),
  target_id uuid,
  target_email text,
  details jsonb not null default '{}'
);
create index admin_audit_at_idx on public.admin_audit (at desc);

alter table public.admin_audit enable row level security;
revoke all on public.admin_audit from anon, authenticated;  -- no policy and no grant: only the functions below touch it

-- Append one entry. Only an admin may call it; the actor is always the caller, never a parameter.
create or replace function public.admin_log(p_action text, p_target_id uuid, p_target_email text, p_details jsonb default '{}')
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  insert into public.admin_audit (actor_id, actor_email, action, target_id, target_email, details)
  values (auth.uid(), (select u.email::text from auth.users u where u.id = auth.uid()), p_action, p_target_id,
          left(p_target_email, 254), coalesce(p_details, '{}'));
end $$;

create or replace function public.admin_list_audit(p_limit int default 50)
returns table (at timestamptz, actor_email text, action text, target_email text, details jsonb)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  return query
    select a.at, a.actor_email, a.action, a.target_email, a.details
      from public.admin_audit a
     order by a.at desc, a.id desc
     limit least(greatest(coalesce(p_limit, 50), 1), 200);
end $$;

-- ───────────── End every session of a user (after a password reset or an email change) ─────────────
-- Deleting the sessions also deletes their refresh tokens, so no device can renew its access: the sign-in screen
-- comes back within the access token's remaining life (at most an hour). Admins cannot be targeted.
create or replace function public.admin_revoke_sessions(p_user_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'admin only' using errcode = '42501'; end if;
  if exists (select 1 from public.admins where user_id = p_user_id) then
    raise exception 'cannot manage an administrator here' using errcode = '22023';
  end if;
  delete from auth.sessions where user_id = p_user_id;
end $$;

revoke all on function public.admin_log(text, uuid, text, jsonb), public.admin_list_audit(int), public.admin_revoke_sessions(uuid) from public, anon;
grant execute on function public.admin_log(text, uuid, text, jsonb), public.admin_list_audit(int), public.admin_revoke_sessions(uuid) to authenticated;
