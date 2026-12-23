-- Emergency compatibility rollback only. Revert the application first and
-- back up affected profiles. This intentionally keeps the audit-history
-- protections from H01 and the audit actor snapshot fix from M02.
-- Reverting the stock and assistant policies reopens H02 and M01.
begin;

drop policy if exists assistant_conversations_owner_select on public.assistant_conversations;
drop policy if exists assistant_conversations_owner_insert on public.assistant_conversations;
drop policy if exists assistant_conversations_owner_update on public.assistant_conversations;
drop policy if exists assistant_messages_owner_select on public.assistant_messages;
drop policy if exists assistant_messages_owner_insert on public.assistant_messages;
drop policy if exists assistant_actions_owner_select on public.assistant_actions;
drop policy if exists assistant_actions_owner_insert on public.assistant_actions;

create policy assistant_conversations_owner_select on public.assistant_conversations
  for select to authenticated using (owner_id = (select auth.uid()));
create policy assistant_conversations_owner_insert on public.assistant_conversations
  for insert to authenticated with check (owner_id = (select auth.uid()));
create policy assistant_conversations_owner_update on public.assistant_conversations
  for update to authenticated using (owner_id = (select auth.uid()))
  with check (owner_id = (select auth.uid()));
create policy assistant_messages_owner_select on public.assistant_messages
  for select to authenticated using (owner_id = (select auth.uid()));
create policy assistant_messages_owner_insert on public.assistant_messages
  for insert to authenticated with check (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.assistant_conversations c
      where c.id = conversation_id and c.owner_id = (select auth.uid())
    )
  );
create policy assistant_actions_owner_select on public.assistant_actions
  for select to authenticated using (owner_id = (select auth.uid()));
create policy assistant_actions_owner_insert on public.assistant_actions
  for insert to authenticated with check (
    owner_id = (select auth.uid()) and exists (
      select 1 from public.assistant_conversations c
      where c.id = conversation_id and c.owner_id = (select auth.uid())
    )
  );

create or replace function public.user_has_permission(p_permission text)
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select p.is_active and (
      p_permission = any(r.permissions)
      or (p_permission = 'purchases.manage' and r.permissions && array[
        'purchases.read', 'purchases.create', 'purchases.update',
        'purchases.delete', 'purchases.approve'
      ]::text[])
    )
    from public.profiles p join public.roles r on r.id = p.role_id
    where p.id = (select auth.uid())), false)
$$;
revoke all on function public.user_has_permission(text) from public, anon;
grant execute on function public.user_has_permission(text) to authenticated;
drop function if exists public.current_user_is_active();
drop function if exists public.complete_initial_password_change();

drop function public.current_user_access();
create function public.current_user_access()
returns table(display_name text, role_name text, permissions text[], is_active boolean)
language sql stable security definer set search_path = '' as $$
  select p.display_name, r.name, r.permissions, p.is_active
  from public.profiles p join public.roles r on r.id = p.role_id
  where p.id = (select auth.uid())
$$;
revoke all on function public.current_user_access() from public, anon;
grant execute on function public.current_user_access() to authenticated;

drop function if exists public.save_product_with_details(
  uuid, text, text, text, uuid, numeric, numeric, jsonb, numeric, boolean, jsonb
);
drop function if exists public.create_product_with_initial_stock(text, text, numeric, uuid);
drop policy if exists "insert products" on public.products;
create policy "insert products" on public.products
  for insert to authenticated with check (public.user_has_permission('products.create'));

drop function if exists public.consume_rate_limit(text, integer, integer);
drop table if exists private.auth_rate_limits;
drop table if exists private.desktop_auth_sessions;
alter table public.profiles drop column if exists must_change_password;

notify pgrst, 'reload schema';
commit;
