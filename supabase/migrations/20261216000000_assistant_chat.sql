create table public.assistant_conversations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Cuộc hội thoại mới' check (length(title) <= 120),
  context jsonb not null default '{"version":1}'::jsonb check (jsonb_typeof(context) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index assistant_conversations_owner_updated_idx
  on public.assistant_conversations(owner_id, updated_at desc);
create trigger assistant_conversations_touch
  before update on public.assistant_conversations
  for each row execute function public.touch_updated_at();

create table public.assistant_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.assistant_conversations(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (length(content) between 1 and 16000),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  request_id uuid,
  created_at timestamptz not null default now(),
  unique (owner_id, request_id, role)
);
create index assistant_messages_conversation_created_idx
  on public.assistant_messages(owner_id, conversation_id, created_at);

create table public.assistant_actions (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.assistant_conversations(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  request_id uuid not null,
  kind text not null check (kind in ('price_update', 'order_draft')),
  status text not null default 'pending' check (status in ('pending', 'applied', 'handed_off', 'cancelled')),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  result jsonb not null default '{}'::jsonb check (jsonb_typeof(result) = 'object'),
  created_at timestamptz not null default now(),
  unique (owner_id, request_id)
);
create index assistant_actions_conversation_created_idx
  on public.assistant_actions(owner_id, conversation_id, created_at desc);

alter table public.assistant_conversations enable row level security;
alter table public.assistant_messages enable row level security;
alter table public.assistant_actions enable row level security;

revoke all on public.assistant_conversations, public.assistant_messages, public.assistant_actions from public, anon;
grant select, insert, update on public.assistant_conversations to authenticated;
grant select, insert on public.assistant_messages, public.assistant_actions to authenticated;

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

drop policy if exists "read active price lists" on public.price_lists;
create policy "read active price lists" on public.price_lists for select to authenticated
using (
  (is_active and (
    public.user_has_permission('sales.create') or
    public.user_has_permission('products.read') or
    public.user_has_permission('products.update')
  )) or public.user_has_permission('price_lists.manage')
);

create function public.apply_assistant_price_update(
  p_action_id uuid,
  p_operation text,
  p_value numeric,
  p_changes jsonb
)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_action public.assistant_actions;
  v_line jsonb;
  v_product_id uuid;
  v_price_list_id uuid;
  v_expected numeric(14,2);
  v_new_price numeric;
  v_current numeric(14,2);
  v_row_found boolean;
  v_result jsonb := '[]'::jsonb;
  v_count integer;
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
  if p_operation not in ('increase_amount', 'decrease_amount', 'increase_percent', 'decrease_percent', 'set_price')
    or p_value is null or p_value < 0 or p_value > 999999999999.99 or p_value = 'NaN'::numeric
    or (p_operation <> 'set_price' and p_value <= 0)
    or (p_operation in ('increase_percent', 'decrease_percent') and p_value > 1000) then
    raise exception 'Chức năng hoặc mức giá cập nhật không hợp lệ';
  end if;
  v_count := jsonb_array_length(p_changes);
  if v_count < 1 or v_count > 100 then
    raise exception 'Mỗi lần cập nhật cần từ 1 đến 100 giá';
  end if;
  if (select count(distinct (value->>'product_id') || ':' || (value->>'price_list_id')) from jsonb_array_elements(p_changes)) <> v_count then
    raise exception 'Danh sách có sản phẩm hoặc bảng giá bị lặp';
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
      select 1 from jsonb_array_elements(coalesce(v_action.payload->'products', '[]'::jsonb)) product
      where product->>'id' = v_product_id::text
    ) or not exists (
      select 1 from jsonb_array_elements(coalesce(v_action.payload->'price_lists', '[]'::jsonb)) price_list
      where price_list->>'id' = v_price_list_id::text
    ) then
      raise exception 'Sản phẩm hoặc bảng giá không thuộc đề xuất này';
    end if;

    select id into v_product_id from public.products
    where id = (v_line->>'product_id')::uuid and is_active
    for update;
    if not found then raise exception 'Sản phẩm không còn hoạt động'; end if;
    select id into v_price_list_id from public.price_lists
    where id = (v_line->>'price_list_id')::uuid and is_active
    for update;
    if not found then raise exception 'Bảng giá không còn hoạt động'; end if;

    select price into v_current from public.product_prices
    where product_id = v_product_id and price_list_id = v_price_list_id
    for update;
    v_row_found := found;
    if v_line->>'expected_price' is null then
      if v_row_found then raise exception 'Giá sản phẩm đã thay đổi. Hãy tạo lại bản xem trước'; end if;
    else
      v_expected := (v_line->>'expected_price')::numeric;
      if not v_row_found or v_current is distinct from v_expected then
        raise exception 'Giá sản phẩm đã thay đổi. Hãy tạo lại bản xem trước';
      end if;
    end if;
    case p_operation
      when 'increase_amount' then v_new_price := coalesce(v_current, 0) + p_value;
      when 'decrease_amount' then v_new_price := coalesce(v_current, 0) - p_value;
      when 'increase_percent' then v_new_price := coalesce(v_current, 0) * (1 + p_value / 100);
      when 'decrease_percent' then v_new_price := coalesce(v_current, 0) * (1 - p_value / 100);
      when 'set_price' then v_new_price := p_value;
    end case;
    v_new_price := round(v_new_price, 2);
    if v_new_price < 0 or v_new_price > 999999999999.99 or v_new_price = 'NaN'::numeric then
      raise exception 'Giá mới không hợp lệ';
    end if;

    insert into public.product_prices(product_id, price_list_id, price, updated_at)
    values ((v_line->>'product_id')::uuid, (v_line->>'price_list_id')::uuid, v_new_price::numeric(14,2), now())
    on conflict (product_id, price_list_id)
    do update set price = excluded.price, updated_at = now();
    v_result := v_result || jsonb_build_array(jsonb_build_object(
      'product_id', v_product_id,
      'price_list_id', v_price_list_id,
      'old_price', case when v_row_found then v_current else null end,
      'new_price', v_new_price
    ));
  end loop;

  update public.assistant_actions
  set status = 'applied',
      payload = jsonb_set(jsonb_set(payload, '{operation}', to_jsonb(p_operation), true), '{value}', to_jsonb(p_value), true),
      result = jsonb_build_object('changes', v_result)
  where id = v_action.id;
  return jsonb_build_object('changes', v_result);
end $$;
revoke all on function public.apply_assistant_price_update(uuid, text, numeric, jsonb) from public, anon;
grant execute on function public.apply_assistant_price_update(uuid, text, numeric, jsonb) to authenticated;

create function public.set_assistant_action_status(p_action_id uuid, p_status text)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  v_action public.assistant_actions;
begin
  if auth.uid() is null or p_status not in ('handed_off', 'cancelled') then
    raise exception 'Trạng thái đề xuất không hợp lệ';
  end if;
  select * into v_action from public.assistant_actions
  where id = p_action_id and owner_id = auth.uid()
  for update;
  if not found then raise exception 'Không tìm thấy đề xuất'; end if;
  if v_action.status = p_status then return true; end if;
  if v_action.status <> 'pending' then
    raise exception 'Đề xuất không còn ở trạng thái chờ';
  end if;
  if p_status = 'handed_off' and (
    v_action.kind <> 'order_draft' or not public.user_has_permission('sales.create')
  ) then
    raise exception 'Không có quyền mở đơn nháp';
  end if;
  update public.assistant_actions set status = p_status where id = v_action.id;
  return true;
end $$;
revoke all on function public.set_assistant_action_status(uuid, text) from public, anon;
grant execute on function public.set_assistant_action_status(uuid, text) to authenticated;
