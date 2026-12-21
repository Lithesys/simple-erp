create or replace function public.apply_assistant_price_update_v2(
  p_action_id uuid,
  p_operation text,
  p_value numeric,
  p_source_price_list_id uuid,
  p_changes jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_action public.assistant_actions;
  v_line jsonb;
  v_product_id uuid;
  v_price_list_id uuid;
  v_expected numeric(14,2);
  v_expected_source numeric(14,2);
  v_new_price numeric;
  v_current numeric(14,2);
  v_source numeric(14,2);
  v_row_found boolean;
  v_source_found boolean;
  v_result jsonb := '[]'::jsonb;
  v_count integer;
  v_category_id uuid;
begin
  if v_user is null or not public.user_has_permission('products.update') then
    raise exception 'Không có quyền cập nhật giá hàng hóa' using errcode = '42501';
  end if;

  select * into v_action
  from public.assistant_actions
  where id = p_action_id and owner_id = v_user
  for update;
  if not found or v_action.kind <> 'price_update' then
    raise exception 'Không tìm thấy đề xuất cập nhật giá';
  end if;
  if v_action.status = 'applied' then return v_action.result; end if;
  if v_action.status <> 'pending' then
    raise exception 'Đề xuất cập nhật giá không còn ở trạng thái chờ';
  end if;
  if jsonb_typeof(p_changes) <> 'array' then
    raise exception 'Danh sách thay đổi giá không hợp lệ';
  end if;
  if p_operation not in ('increase_amount', 'decrease_amount', 'increase_percent', 'decrease_percent', 'set_price', 'source_plus_amount', 'source_minus_amount')
    or p_value is null or p_value < 0 or p_value > 999999999999.99 or p_value = 'NaN'::numeric
    or (p_operation not in ('set_price', 'source_plus_amount', 'source_minus_amount') and p_value <= 0)
    or (p_operation in ('increase_percent', 'decrease_percent') and p_value > 1000)
    or (p_operation in ('source_plus_amount', 'source_minus_amount') and p_source_price_list_id is null)
    or (p_operation not in ('source_plus_amount', 'source_minus_amount') and p_source_price_list_id is not null) then
    raise exception 'Chức năng hoặc mức giá cập nhật không hợp lệ';
  end if;
  v_count := jsonb_array_length(p_changes);
  if v_count < 1 or v_count > 100 then
    raise exception 'Mỗi lần cập nhật cần từ 1 đến 100 giá';
  end if;
  if (select count(distinct (value->>'product_id') || ':' || (value->>'price_list_id')) from jsonb_array_elements(p_changes)) <> v_count then
    raise exception 'Danh sách có sản phẩm hoặc bảng giá bị lặp';
  end if;

  if p_source_price_list_id is not null and not exists (
    select 1 from jsonb_array_elements(coalesce(v_action.payload->'price_lists', '[]'::jsonb)) item
    where item->>'id' = p_source_price_list_id::text
  ) then
    raise exception 'Bảng giá nguồn không thuộc đề xuất này';
  end if;
  for v_line in
    select value from jsonb_array_elements(p_changes)
    order by value->>'product_id', value->>'price_list_id'
  loop
    if not (v_line ? 'product_id') or not (v_line ? 'price_list_id') or not (v_line ? 'expected_price') then
      raise exception 'Thiếu thông tin giá cần cập nhật';
    end if;
    v_product_id := (v_line->>'product_id')::uuid;
    v_price_list_id := (v_line->>'price_list_id')::uuid;
    if not exists (
      select 1 from jsonb_array_elements(coalesce(v_action.payload->'products', '[]'::jsonb)) item
      where item->>'id' = v_product_id::text
    ) or not exists (
      select 1 from jsonb_array_elements(coalesce(v_action.payload->'price_lists', '[]'::jsonb)) item
      where item->>'id' = v_price_list_id::text
    ) then
      raise exception 'Sản phẩm hoặc bảng giá không thuộc đề xuất này';
    end if;

    select category_id into v_category_id
    from public.products
    where id = v_product_id and is_active
    for update;
    if not found then raise exception 'Sản phẩm không còn hoạt động'; end if;
    if nullif(v_action.payload->>'category_id', '') is not null
       and v_category_id is distinct from nullif(v_action.payload->>'category_id', '')::uuid then
      raise exception 'Danh mục sản phẩm đã thay đổi. Hãy tạo lại bản xem trước';
    end if;

    perform id from public.price_lists
    where id = v_price_list_id or id = p_source_price_list_id
    order by id
    for update;
    if not exists (select 1 from public.price_lists where id = v_price_list_id and is_active) then
      raise exception 'Bảng giá không còn hoạt động';
    end if;
    if p_source_price_list_id is not null and not exists (
      select 1 from public.price_lists where id = p_source_price_list_id and is_active
    ) then
      raise exception 'Bảng giá nguồn không còn hoạt động';
    end if;

    select price into v_current from public.product_prices
    where product_id = v_product_id and price_list_id = v_price_list_id
    for update;
    v_row_found := found;
    if v_line->>'expected_price' is null then
      if v_row_found then raise exception 'Giá sản phẩm đã thay đổi. Hãy tạo lại bản xem trước'; end if;
      v_expected := null;
    else
      v_expected := (v_line->>'expected_price')::numeric;
      if not v_row_found or v_current is distinct from v_expected then
        raise exception 'Giá sản phẩm đã thay đổi. Hãy tạo lại bản xem trước';
      end if;
    end if;

    if p_operation in ('source_plus_amount', 'source_minus_amount') then
      if v_line->>'expected_source_price' is null then
        raise exception 'Thiếu giá nguồn trong bản xem trước';
      end if;
      v_expected_source := (v_line->>'expected_source_price')::numeric;
      select price into v_source from public.product_prices
      where product_id = v_product_id and price_list_id = p_source_price_list_id
      for update;
      v_source_found := found;
      if not v_source_found or v_source is distinct from v_expected_source then
        raise exception 'Giá nguồn đã thay đổi. Hãy tạo lại bản xem trước';
      end if;
      v_new_price := case when p_operation = 'source_plus_amount' then v_source + p_value else v_source - p_value end;
    else
      case p_operation
        when 'increase_amount' then v_new_price := coalesce(v_current, 0) + p_value;
        when 'decrease_amount' then v_new_price := coalesce(v_current, 0) - p_value;
        when 'increase_percent' then v_new_price := coalesce(v_current, 0) * (1 + p_value / 100);
        when 'decrease_percent' then v_new_price := coalesce(v_current, 0) * (1 - p_value / 100);
        when 'set_price' then v_new_price := p_value;
      end case;
    end if;
    v_new_price := round(v_new_price, 2);
    if v_new_price < 0 or v_new_price > 999999999999.99 or v_new_price = 'NaN'::numeric then
      raise exception 'Giá mới không hợp lệ';
    end if;

    insert into public.product_prices(product_id, price_list_id, price, updated_at)
    values (v_product_id, v_price_list_id, v_new_price::numeric(14,2), now())
    on conflict (product_id, price_list_id)
    do update set price = excluded.price, updated_at = now();
    v_result := v_result || jsonb_build_array(jsonb_build_object(
      'product_id', v_product_id,
      'price_list_id', v_price_list_id,
      'old_price', case when v_row_found then v_current else null end,
      'source_price', case when p_operation in ('source_plus_amount', 'source_minus_amount') then v_source else null end,
      'new_price', v_new_price
    ));
  end loop;

  update public.assistant_actions
  set status = 'applied',
      payload = jsonb_set(
        jsonb_set(
          jsonb_set(payload, '{operation}', to_jsonb(p_operation), true),
          '{value}', to_jsonb(p_value), true
        ),
        '{source_price_list_id}', coalesce(to_jsonb(p_source_price_list_id), 'null'::jsonb), true
      ),
      result = jsonb_build_object('changes', v_result)
  where id = v_action.id;
  return jsonb_build_object('changes', v_result);
end;
$$;

notify pgrst, 'reload schema';
