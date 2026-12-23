-- Restore the permission helper behavior from the previous migration.
create or replace function public.user_has_permission(p_permission text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.current_user_is_active() and coalesce((
    select p_permission = any(r.permissions)
    from public.profiles p
    join public.roles r on r.id = p.role_id
    where p.id = (select auth.uid())
  ), false)
$$;
revoke all on function public.user_has_permission(text) from public, anon;
grant execute on function public.user_has_permission(text) to authenticated;

notify pgrst, 'reload schema';
