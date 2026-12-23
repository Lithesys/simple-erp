-- Keep actor ids as immutable audit snapshots after an auth account is deleted.
create schema if not exists private;
alter table public.profiles
  add column if not exists must_change_password boolean not null default false;
update public.profiles p
set must_change_password = true
from auth.users u
where u.id = p.id and lower(u.email) = 'admin@desktop.local';
create table if not exists private.desktop_auth_sessions (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  refresh_token_hash text not null,
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
revoke all on private.desktop_auth_sessions from public, anon, authenticated;
create table if not exists private.auth_rate_limits (
  bucket_key text primary key,
  window_started_at timestamptz not null,
  request_count integer not null check (request_count >= 0)
);
revoke all on private.auth_rate_limits from public, anon, authenticated, service_role;

create or replace function public.consume_rate_limit(
  p_bucket_key text,
  p_limit integer,
  p_window_seconds integer
)
returns table(allowed boolean, retry_after_seconds integer)
language plpgsql security definer set search_path = '' as $$
declare
  v_started_at timestamptz;
  v_count integer;
begin
  if p_bucket_key is null or length(p_bucket_key) > 200
    or p_limit < 1 or p_limit > 1000
    or p_window_seconds < 1 or p_window_seconds > 86400
  then
    raise exception 'Rate limit configuration is invalid' using errcode = '22023';
  end if;
  insert into private.auth_rate_limits(bucket_key, window_started_at, request_count)
  values (p_bucket_key, now(), 1)
  on conflict (bucket_key) do update
  set window_started_at = case
        when private.auth_rate_limits.window_started_at + p_window_seconds * interval '1 second' <= now()
          then now()
        else private.auth_rate_limits.window_started_at
      end,
      request_count = case
        when private.auth_rate_limits.window_started_at + p_window_seconds * interval '1 second' <= now()
          then 1
        else least(private.auth_rate_limits.request_count + 1, p_limit + 1)
      end
  returning window_started_at, request_count into v_started_at, v_count;
  return query select
    v_count <= p_limit,
    case when v_count <= p_limit then 0 else greatest(1, ceil(extract(epoch from (
      v_started_at + p_window_seconds * interval '1 second' - now()
    )))::integer) end;
  if random() < 0.01 then
    delete from private.auth_rate_limits
    where window_started_at < now() - interval '1 day';
  end if;
end;
$$;
revoke all on function public.consume_rate_limit(text, integer, integer)
  from public, anon, authenticated, service_role;
grant execute on function public.consume_rate_limit(text, integer, integer)
  to service_role;

alter table public.activity_history
  drop constraint if exists activity_history_actor_id_fkey;

-- Restrict raw audit rows so permission-aware RPCs are the only browser read path.
revoke select on public.activity_history from public, anon, authenticated;

alter function public.get_activity_history(
  date, date, text, uuid, text, text, integer, integer, text, text
) rename to get_activity_history_unredacted;
revoke all on function public.get_activity_history_unredacted(
  date, date, text, uuid, text, text, integer, integer, text, text
) from public, anon, authenticated;

create function public.get_activity_history(
  p_from date default null,
  p_to date default null,
  p_query text default '',
  p_employee uuid default null,
  p_feature text default null,
  p_action text default null,
  p_limit integer default 20,
  p_offset integer default 0,
  p_sort text default 'occurred_at',
  p_direction text default 'desc'
)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_result jsonb;
begin
  if auth.uid() is null or not public.user_has_permission('activity_history.read') then
    raise exception 'Không có quyền xem lịch sử thao tác' using errcode = '42501';
  end if;
  v_result := public.get_activity_history_unredacted(
    p_from, p_to, p_query, p_employee, p_feature, p_action,
    p_limit, p_offset, p_sort, p_direction
  );
  if not public.user_has_permission('products.cost.read') then
    v_result := jsonb_set(
      v_result,
      '{rows}',
      coalesce((
        select jsonb_agg(
          case
            when jsonb_typeof(row_item->'details') = 'array' then
              jsonb_set(
                row_item,
                '{details}',
                (
                  select jsonb_agg(
                    case
                      when detail ? 'changed_fields' then
                        jsonb_set(
                          detail,
                          '{changed_fields}',
                          coalesce(detail->'changed_fields', '{}'::jsonb) - 'cost',
                          true
                        )
                      else detail
                    end
                    order by detail_order
                  )
                  from jsonb_array_elements(row_item->'details')
                    with ordinality as item(detail, detail_order)
                ),
                true
              )
            else row_item
          end
          order by row_order
        )
        from jsonb_array_elements(coalesce(v_result->'rows', '[]'::jsonb))
          with ordinality as rows(row_item, row_order)
      ), '[]'::jsonb),
      true
    );
  end if;
  return v_result;
end;
$$;
revoke all on function public.get_activity_history(
  date, date, text, uuid, text, text, integer, integer, text, text
) from public, anon;
grant execute on function public.get_activity_history(
  date, date, text, uuid, text, text, integer, integer, text, text
) to authenticated;

alter function public.get_activity_history_employees()
  rename to get_activity_history_employees_unfiltered;
revoke all on function public.get_activity_history_employees_unfiltered()
  from public, anon, authenticated;
create function public.get_activity_history_employees()
returns table(actor_id uuid, actor_name text)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.user_has_permission('activity_history.read') then
    raise exception 'Không có quyền xem lịch sử thao tác' using errcode = '42501';
  end if;
  return query select * from public.get_activity_history_employees_unfiltered();
end;
$$;
revoke all on function public.get_activity_history_employees() from public, anon;
grant execute on function public.get_activity_history_employees() to authenticated;

-- Stock may only be set during product creation through this atomic RPC.
drop policy if exists "insert products" on public.products;
create policy "insert products" on public.products
  for insert to authenticated
  with check (
    public.user_has_permission('products.create')
    and stock = 0
  );

create function public.create_product_with_initial_stock(
  p_name text,
  p_unit text,
  p_stock numeric default 0,
  p_category_id uuid default null
)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_product_id uuid;
begin
  if auth.uid() is null or not public.user_has_permission('products.create') then
    raise exception 'Không có quyền tạo hàng hóa' using errcode = '42501';
  end if;
  if p_stock is null or p_stock < 0 or p_stock > 99999999999.999
    or p_stock = 'NaN'::numeric or p_stock <> round(p_stock, 3)
    or nullif(btrim(p_name), '') is null or length(btrim(p_name)) > 300
    or length(coalesce(p_unit, '')) > 100 then
    raise exception 'Thông tin hàng hóa hoặc tồn ban đầu không hợp lệ';
  end if;
  if p_stock > 0 and not (
    public.user_has_permission('stock_checks.create')
    and public.user_has_permission('stock_checks.complete')
  ) then
    raise exception 'Cần quyền tạo và hoàn thành phiếu kiểm kho để nhập tồn ban đầu'
      using errcode = '42501';
  end if;

  insert into public.products(name, unit, stock, kind, category_id)
  values (btrim(p_name), coalesce(nullif(btrim(p_unit), ''), 'cái'), 0, 'product', p_category_id)
  returning id into v_product_id;

  if p_stock > 0 then
    update public.products set stock = p_stock where id = v_product_id;
  end if;
  return v_product_id;
end;
$$;
revoke all on function public.create_product_with_initial_stock(text, text, numeric, uuid)
  from public, anon;
grant execute on function public.create_product_with_initial_stock(text, text, numeric, uuid)
  to authenticated;

create or replace function public.save_product_with_details(
  p_product_id uuid,
  p_name text,
  p_unit text,
  p_kind text,
  p_category_id uuid,
  p_stock numeric,
  p_expected_stock numeric,
  p_prices jsonb,
  p_cost numeric,
  p_update_cost boolean,
  p_bundle_items jsonb default null
)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_product public.products;
  v_product_id uuid;
  v_line jsonb;
begin
  if auth.uid() is null then
    raise exception 'Phiên đăng nhập không hợp lệ' using errcode = '42501';
  end if;
  if nullif(btrim(p_name), '') is null or length(btrim(p_name)) > 300
    or length(coalesce(btrim(p_unit), '')) > 100
    or p_kind not in ('product', 'combo')
    or p_stock is null or p_stock < 0 or p_stock > 99999999999.999
    or p_stock = 'NaN'::numeric or p_stock <> round(p_stock, 3)
  then
    raise exception 'Thông tin hàng hóa không hợp lệ';
  end if;
  if p_prices is null or jsonb_typeof(p_prices) <> 'array' then
    raise exception 'Danh sách bảng giá không hợp lệ';
  end if;
  if jsonb_array_length(p_prices) <> (select count(*) from public.price_lists where is_active)
    or exists (
      select 1 from jsonb_array_elements(p_prices) as line(value)
      where jsonb_typeof(line.value) <> 'object'
        or coalesce(line.value->>'price_list_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or coalesce(line.value->>'price', '') !~ '^[0-9]+([.][0-9]{1,2})?$'
    )
    or (select count(*) from jsonb_array_elements(p_prices)) <>
       (select count(distinct (line.value->>'price_list_id')::uuid)
        from jsonb_array_elements(p_prices) as line(value))
    or exists (
      select 1 from jsonb_array_elements(p_prices) as line(value)
      left join public.price_lists pl
        on pl.id = (line.value->>'price_list_id')::uuid and pl.is_active
      where pl.id is null or (line.value->>'price')::numeric < 0
    )
  then
    raise exception 'Cần thiết lập giá hợp lệ cho tất cả bảng giá đang hoạt động';
  end if;
  if not (
    public.user_has_permission('products.create')
    or public.user_has_permission('products.update')
    or public.user_has_permission('price_lists.manage')
  ) then
    raise exception 'Không có quyền cập nhật bảng giá' using errcode = '42501';
  end if;

  if p_product_id is null then
    if not public.user_has_permission('products.create') then
      raise exception 'Không có quyền tạo hàng hóa' using errcode = '42501';
    end if;
    if p_kind = 'combo' and p_stock <> 0 then
      raise exception 'Tồn kho combo được tính từ hàng hóa thành phần';
    end if;
    if p_kind = 'combo' and (p_bundle_items is null or jsonb_typeof(p_bundle_items) <> 'array') then
      raise exception 'Danh sách hàng hóa trong combo không hợp lệ';
    end if;
    if p_kind = 'product' and p_stock > 0 and not (
      public.user_has_permission('stock_checks.create')
      and public.user_has_permission('stock_checks.complete')
    ) then
      raise exception 'Cần quyền tạo và hoàn thành phiếu kiểm kho để nhập tồn ban đầu'
        using errcode = '42501';
    end if;
    insert into public.products(name, unit, stock, kind, category_id)
    values (btrim(p_name), coalesce(nullif(btrim(p_unit), ''), 'cái'), 0, p_kind, p_category_id)
    returning id into v_product_id;
  else
    if not public.user_has_permission('products.update') then
      raise exception 'Không có quyền cập nhật hàng hóa' using errcode = '42501';
    end if;
    select * into v_product from public.products where id = p_product_id for update;
    if not found then raise exception 'Không tìm thấy hàng hóa'; end if;
    if v_product.kind <> p_kind then
      raise exception 'Không thể đổi loại hàng hóa sau khi tạo';
    end if;
    if p_kind = 'combo' and p_stock is distinct from v_product.stock then
      raise exception 'Tồn kho combo được tính từ hàng hóa thành phần';
    end if;
    if p_kind = 'product' and p_stock is distinct from v_product.stock then
      if p_expected_stock is null or p_expected_stock is distinct from v_product.stock then
        raise exception 'Tồn kho vừa thay đổi trong lúc bạn chỉnh sửa. Hãy tải lại hàng hóa rồi nhập số tồn thực tế lần nữa.';
      end if;
      if not (
        public.user_has_permission('stock_checks.create')
        and public.user_has_permission('stock_checks.complete')
      ) then
        raise exception 'Cần quyền tạo và hoàn thành phiếu kiểm kho để điều chỉnh tồn'
          using errcode = '42501';
      end if;
    end if;
    update public.products
    set name = btrim(p_name),
        unit = coalesce(nullif(btrim(p_unit), ''), 'cái'),
        category_id = p_category_id,
        stock = p_stock
    where id = p_product_id;
    v_product_id := p_product_id;
  end if;

  if p_kind = 'combo' and p_bundle_items is not null then
    if jsonb_typeof(p_bundle_items) <> 'array' or jsonb_array_length(p_bundle_items) = 0 then
      raise exception 'Combo cần ít nhất một hàng hóa thành phần';
    end if;
    if exists (
      select 1 from jsonb_array_elements(p_bundle_items) as line(value)
      where jsonb_typeof(line.value) <> 'object'
        or coalesce(line.value->>'product_id', '') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        or coalesce(line.value->>'quantity', '') !~ '^[0-9]+([.][0-9]{1,3})?$'
    ) or (select count(*) from jsonb_array_elements(p_bundle_items)) <>
         (select count(distinct (line.value->>'product_id')::uuid)
          from jsonb_array_elements(p_bundle_items) as line(value))
      or exists (
        select 1 from jsonb_array_elements(p_bundle_items) as line(value)
        left join public.products p on p.id = (line.value->>'product_id')::uuid
        where p.id is null or not p.is_active or p.kind <> 'product'
          or (line.value->>'quantity')::numeric <= 0
          or (line.value->>'quantity')::numeric > 100000000
      )
    then
      raise exception 'Chỉ được chọn hàng hóa đang kinh doanh với số lượng hợp lệ';
    end if;
    delete from public.product_bundle_items where bundle_product_id = v_product_id;
    for v_line in select value from jsonb_array_elements(p_bundle_items) order by value->>'product_id' loop
      insert into public.product_bundle_items(bundle_product_id, product_id, quantity_per_bundle)
      values (v_product_id, (v_line->>'product_id')::uuid, (v_line->>'quantity')::numeric);
    end loop;
  end if;

  if p_kind = 'product' and p_product_id is null and p_stock > 0 then
    update public.products set stock = p_stock where id = v_product_id;
  end if;
  for v_line in select value from jsonb_array_elements(p_prices) order by value->>'price_list_id' loop
    insert into public.product_prices(product_id, price_list_id, price)
    values (v_product_id, (v_line->>'price_list_id')::uuid, (v_line->>'price')::numeric)
    on conflict (product_id, price_list_id)
    do update set price = excluded.price
    where public.product_prices.price is distinct from excluded.price;
  end loop;
  if p_update_cost then
    if p_kind <> 'product' or not public.user_has_permission('products.update')
      or p_cost is null or p_cost < 0 or p_cost > 99999999999.99
    then
      raise exception 'Giá vốn hoặc quyền cập nhật không hợp lệ' using errcode = '42501';
    end if;
    insert into public.product_costs(product_id, cost)
    values (v_product_id, p_cost)
    on conflict (product_id)
    do update set cost = excluded.cost
    where public.product_costs.cost is distinct from excluded.cost;
  end if;
  return v_product_id;
end;
$$;
revoke all on function public.save_product_with_details(
  uuid, text, text, text, uuid, numeric, numeric, jsonb, numeric, boolean, jsonb
) from public, anon;
grant execute on function public.save_product_with_details(
  uuid, text, text, text, uuid, numeric, numeric, jsonb, numeric, boolean, jsonb
) to authenticated;

create or replace function public.current_user_is_active()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((
    select p.is_active and not p.must_change_password and not exists (
      select 1
      from private.desktop_auth_sessions s
      where s.user_id = p.id
        and s.session_id::text = (
          nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id'
        )
        and s.revoked_at is not null
    )
    from public.profiles p
    where p.id = (select auth.uid())
  ), false)
$$;
revoke all on function public.current_user_is_active() from public, anon;
grant execute on function public.current_user_is_active() to authenticated;

drop function public.current_user_access();
create function public.current_user_access()
returns table(
  display_name text,
  role_name text,
  permissions text[],
  is_active boolean,
  must_change_password boolean
)
language sql stable security definer set search_path = '' as $$
  select p.display_name, r.name, r.permissions, p.is_active, p.must_change_password
  from public.profiles p
  join public.roles r on r.id = p.role_id
  where p.id = (select auth.uid())
$$;
revoke all on function public.current_user_access() from public, anon;
grant execute on function public.current_user_access() to authenticated;

create or replace function public.user_has_permission(p_permission text)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.current_user_is_active() and coalesce((
    select p_permission = any(r.permissions)
    from public.profiles p
    join public.roles r on r.id = p.role_id
    where p.id = (select auth.uid())
  ), false)
$$;
revoke all on function public.user_has_permission(text) from public, anon;
grant execute on function public.user_has_permission(text) to authenticated;

create or replace function public.complete_initial_password_change()
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Phiên đăng nhập không hợp lệ' using errcode = '42501';
  end if;
  update public.profiles
  set must_change_password = false
  where id = auth.uid() and is_active = true and must_change_password = true;
  return found;
end;
$$;
revoke all on function public.complete_initial_password_change() from public, anon;
grant execute on function public.complete_initial_password_change() to authenticated;

drop policy if exists assistant_conversations_owner_select on public.assistant_conversations;
drop policy if exists assistant_conversations_owner_insert on public.assistant_conversations;
drop policy if exists assistant_conversations_owner_update on public.assistant_conversations;
drop policy if exists assistant_messages_owner_select on public.assistant_messages;
drop policy if exists assistant_messages_owner_insert on public.assistant_messages;
drop policy if exists assistant_actions_owner_select on public.assistant_actions;
drop policy if exists assistant_actions_owner_insert on public.assistant_actions;

create policy assistant_conversations_owner_select on public.assistant_conversations
  for select to authenticated
  using (owner_id = (select auth.uid()) and public.current_user_is_active());
create policy assistant_conversations_owner_insert on public.assistant_conversations
  for insert to authenticated
  with check (owner_id = (select auth.uid()) and public.current_user_is_active());
create policy assistant_conversations_owner_update on public.assistant_conversations
  for update to authenticated
  using (owner_id = (select auth.uid()) and public.current_user_is_active())
  with check (owner_id = (select auth.uid()) and public.current_user_is_active());
create policy assistant_messages_owner_select on public.assistant_messages
  for select to authenticated
  using (owner_id = (select auth.uid()) and public.current_user_is_active());
create policy assistant_messages_owner_insert on public.assistant_messages
  for insert to authenticated
  with check (
    owner_id = (select auth.uid()) and public.current_user_is_active()
    and exists (
      select 1 from public.assistant_conversations c
      where c.id = conversation_id
        and c.owner_id = (select auth.uid())
        and public.current_user_is_active()
    )
  );
create policy assistant_actions_owner_select on public.assistant_actions
  for select to authenticated
  using (owner_id = (select auth.uid()) and public.current_user_is_active());
create policy assistant_actions_owner_insert on public.assistant_actions
  for insert to authenticated
  with check (
    owner_id = (select auth.uid()) and public.current_user_is_active()
    and exists (
      select 1 from public.assistant_conversations c
      where c.id = conversation_id
        and c.owner_id = (select auth.uid())
        and public.current_user_is_active()
    )
  );
