-- Keep legacy internal purchase RPCs compatible with the granular permissions.
-- Public entry points still enforce the specific create, update, delete, or
-- approval permission before calling these internal implementations.
create or replace function public.user_has_permission(p_permission text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.current_user_is_active() and coalesce((
    select p_permission = any(r.permissions)
      or (
        p_permission = 'purchases.manage'
        and r.permissions && array[
          'purchases.read', 'purchases.create', 'purchases.update',
          'purchases.delete', 'purchases.approve'
        ]::text[]
      )
    from public.profiles p
    join public.roles r on r.id = p.role_id
    where p.id = (select auth.uid())
  ), false)
$$;
revoke all on function public.user_has_permission(text) from public, anon;
grant execute on function public.user_has_permission(text) to authenticated;

notify pgrst, 'reload schema';
