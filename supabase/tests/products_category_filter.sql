-- Run against a migrated disposable database with an active profile that can read products.
-- Fixture rows are rolled back after verifying exact parent/child category filtering.
do $$
declare
  v_user uuid;
  v_parent_category uuid;
  v_child_category uuid;
  v_parent_product uuid;
  v_child_product uuid;
  v_prefix text := '__products_category_filter_' || gen_random_uuid()::text;
  v_page jsonb;
  v_summary jsonb;
begin
  select p.id into v_user
  from public.profiles p
  join public.roles r on r.id = p.role_id
  where p.is_active and 'products.read' = any(r.permissions)
  limit 1;
  if v_user is null then
    raise exception 'An active profile with products.read is required';
  end if;

  begin
    insert into public.product_categories(name)
    values (v_prefix || ' parent')
    returning id into v_parent_category;

    insert into public.product_categories(name, parent_id)
    values (v_prefix || ' child', v_parent_category)
    returning id into v_child_category;

    insert into public.products(sku, name, stock, category_id)
    values (v_prefix || '-parent', v_prefix || ' parent product', 3, v_parent_category)
    returning id into v_parent_product;

    insert into public.products(sku, name, stock, category_id)
    values (v_prefix || '-child', v_prefix || ' child product', 5, v_child_category)
    returning id into v_child_product;

    insert into public.products(sku, name, stock)
    values (v_prefix || '-uncategorized', v_prefix || ' uncategorized product', 7);

    perform set_config('request.jwt.claim.sub', v_user::text, true);
    execute 'set local role authenticated';

    v_page := public.get_products_page(
      p_query := v_prefix,
      p_category_id := v_parent_category
    );
    if (v_page ->> 'total')::integer <> 1 or not exists (
      select 1
      from jsonb_array_elements_text(v_page -> 'ids') as item(product_id)
      where item.product_id = v_parent_product::text
    ) then
      raise exception 'The parent category filter must include only products assigned directly to it';
    end if;

    v_page := public.get_products_page(
      p_query := v_prefix,
      p_category_id := v_child_category
    );
    if (v_page ->> 'total')::integer <> 1 or not exists (
      select 1
      from jsonb_array_elements_text(v_page -> 'ids') as item(product_id)
      where item.product_id = v_child_product::text
    ) then
      raise exception 'The child category filter must include only products assigned directly to it';
    end if;

    v_page := public.get_products_page(p_query := v_prefix);
    if (v_page ->> 'total')::integer <> 3 then
      raise exception 'An empty category filter must leave all matching products visible';
    end if;

    v_summary := public.get_products_page_summary(
      p_query := v_prefix,
      p_category_id := v_parent_category
    );
    if (v_summary ->> 'count')::integer <> 1
       or (v_summary ->> 'stock_total')::numeric <> 3 then
      raise exception 'The category-filtered summary must match the product list';
    end if;

    execute 'reset role';
    raise exception '__rollback_products_category_filter_fixture__';
  exception when others then
    if sqlerrm <> '__rollback_products_category_filter_fixture__' then
      raise;
    end if;
  end;
end;
$$;
