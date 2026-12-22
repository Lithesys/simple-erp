alter table public.assistant_actions
  drop constraint if exists assistant_actions_kind_check;

alter table public.assistant_actions
  add constraint assistant_actions_kind_check
  check (kind in ('price_update', 'order_draft', 'order_delete', 'product_update'));

create or replace function public.apply_assistant_order_cancellation(p_action_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_action public.assistant_actions;
  v_order_id uuid;
  v_order_no text;
  v_result jsonb;
begin
  if v_user is null or not public.user_has_permission('orders.delete') then
    raise exception 'Không có quyền hủy đơn hàng' using errcode = '42501';
  end if;

  select * into v_action
  from public.assistant_actions
  where id = p_action_id and owner_id = v_user
  for update;
  if not found or v_action.kind <> 'order_delete' then
    raise exception 'Không tìm thấy đề xuất hủy đơn hàng';
  end if;
  if v_action.status = 'applied' then return v_action.result; end if;
  if v_action.status <> 'pending' then
    raise exception 'Đề xuất hủy đơn hàng không còn ở trạng thái chờ';
  end if;

  begin
    v_order_id := (v_action.payload->>'order_id')::uuid;
  exception when invalid_text_representation then
    raise exception 'Mã đơn hàng trong đề xuất không hợp lệ';
  end;
  select order_no into v_order_no
  from public.orders where id = v_order_id for update;
  if not found then raise exception 'Không tìm thấy đơn hàng'; end if;

  -- delete_order is the existing soft-cancel operation. It retains the audit
  -- record and restores inventory through cancel_order.
  perform public.delete_order(v_order_id);
  v_result := jsonb_build_object(
    'order_id', v_order_id,
    'order_no', v_order_no,
    'status', 'cancelled'
  );
  update public.assistant_actions
  set status = 'applied', result = v_result
  where id = v_action.id;
  return v_result;
end;
$$;
revoke all on function public.apply_assistant_order_cancellation(uuid) from public, anon;
grant execute on function public.apply_assistant_order_cancellation(uuid) to authenticated;

create or replace function public.apply_assistant_product_update(p_action_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_action public.assistant_actions;
  v_product public.products;
  v_product_id uuid;
  v_expected jsonb;
  v_changes jsonb;
  v_result jsonb;
begin
  if v_user is null or not public.user_has_permission('products.update') then
    raise exception 'Không có quyền cập nhật hàng hóa' using errcode = '42501';
  end if;

  select * into v_action
  from public.assistant_actions
  where id = p_action_id and owner_id = v_user
  for update;
  if not found or v_action.kind <> 'product_update' then
    raise exception 'Không tìm thấy đề xuất cập nhật hàng hóa';
  end if;
  if v_action.status = 'applied' then return v_action.result; end if;
  if v_action.status <> 'pending' then
    raise exception 'Đề xuất cập nhật hàng hóa không còn ở trạng thái chờ';
  end if;

  begin
    v_product_id := (v_action.payload->>'product_id')::uuid;
  exception when invalid_text_representation then
    raise exception 'Mã hàng hóa trong đề xuất không hợp lệ';
  end;
  v_expected := v_action.payload->'expected';
  v_changes := v_action.payload->'changes';
  select * into v_product from public.products where id = v_product_id for update;
  if not found then raise exception 'Không tìm thấy hàng hóa'; end if;

  if v_product.name is distinct from (v_expected->>'name')
    or v_product.sku is distinct from (v_expected->>'sku')
    or v_product.unit is distinct from (v_expected->>'unit')
    or v_product.category_id is distinct from nullif(v_expected->>'category_id', '')::uuid
    or v_product.is_active is distinct from (v_expected->>'is_active')::boolean then
    raise exception 'Thông tin hàng hóa đã thay đổi';
  end if;

  update public.products
  set name = coalesce(v_changes->>'name', name),
      sku = coalesce(v_changes->>'sku', sku),
      unit = coalesce(v_changes->>'unit', unit),
      category_id = case
        when v_changes ? 'category_id' then nullif(v_changes->>'category_id', '')::uuid
        else category_id
      end,
      is_active = coalesce((v_changes->>'is_active')::boolean, is_active)
  where id = v_product_id;

  select jsonb_build_object(
    'product_id', id,
    'sku', sku,
    'name', name,
    'unit', unit,
    'category_id', category_id,
    'is_active', is_active
  ) into v_result
  from public.products where id = v_product_id;
  update public.assistant_actions
  set status = 'applied', result = v_result
  where id = v_action.id;
  return v_result;
end;
$$;
revoke all on function public.apply_assistant_product_update(uuid) from public, anon;
grant execute on function public.apply_assistant_product_update(uuid) to authenticated;
