drop function if exists public.get_products_page(
  text,
  text,
  integer,
  integer,
  text,
  text,
  text
);

create function public.get_products_page(
  p_query text default '',
  p_stock_filter text default 'all',
  p_page integer default 1,
  p_page_size integer default 20,
  p_sort text default 'name',
  p_direction text default 'asc',
  p_status_filter text default 'active',
  p_category_id uuid default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with eligible as materialized (
    select p.id, p.sku, p.name, p.unit, p.stock
    from public.products p
    where (
        case p_status_filter
          when 'inactive' then not p.is_active
          when 'all' then true
          else p.is_active
        end
      )
      and (
        p_stock_filter not in ('in-stock', 'out-of-stock')
        or (p_stock_filter = 'in-stock' and p.stock > 0)
        or (p_stock_filter = 'out-of-stock' and p.stock <= 0)
      )
      and (p_category_id is null or p.category_id = p_category_id)
  ), phrase_matches as materialized (
    select eligible.*
    from eligible
    where public.search_phrase_matches(p_query, eligible.name)
       or public.search_phrase_matches(p_query, eligible.sku)
  ), matches as materialized (
    select phrase_matches.*
    from phrase_matches
    union all
    select eligible.*
    from eligible
    where not exists (select 1 from phrase_matches)
      and public.search_matches(
        p_query,
        coalesce(eligible.name, '') || ' ' || coalesce(eligible.sku, '')
      )
  ), ranked as (
    select matches.id,
      row_number() over (order by
        case when p_sort = 'sku' and lower(p_direction) <> 'desc' then sku end asc,
        case when p_sort = 'sku' and lower(p_direction) = 'desc' then sku end desc,
        case when p_sort = 'name' and lower(p_direction) <> 'desc' then name end asc,
        case when p_sort = 'name' and lower(p_direction) = 'desc' then name end desc,
        case when p_sort = 'unit' and lower(p_direction) <> 'desc' then unit end asc,
        case when p_sort = 'unit' and lower(p_direction) = 'desc' then unit end desc,
        case when p_sort = 'stock' and lower(p_direction) <> 'desc' then stock end asc,
        case when p_sort = 'stock' and lower(p_direction) = 'desc' then stock end desc,
        id asc) as sort_row
    from matches
  ), page as (
    select id, sort_row
    from ranked
    order by sort_row
    offset (greatest(1, p_page) - 1) * least(100, greatest(1, p_page_size))
    limit least(100, greatest(1, p_page_size))
  )
  select jsonb_build_object(
    'ids', coalesce((select jsonb_agg(page.id order by page.sort_row) from page), '[]'::jsonb),
    'total', (select count(*) from matches)
  );
$$;
revoke all on function public.get_products_page(text, text, integer, integer, text, text, text, uuid) from public, anon;
grant execute on function public.get_products_page(text, text, integer, integer, text, text, text, uuid) to authenticated;

drop function if exists public.get_products_page_summary(text, text, text);

create function public.get_products_page_summary(
  p_query text default '',
  p_stock_filter text default 'all',
  p_status_filter text default 'active',
  p_category_id uuid default null
)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  with eligible as materialized (
    select p.id, p.sku, p.name, p.stock, pc.cost
    from public.products p
    left join public.product_costs pc on pc.product_id = p.id
    where (
        case p_status_filter
          when 'inactive' then not p.is_active
          when 'all' then true
          else p.is_active
        end
      )
      and (
        p_stock_filter not in ('in-stock', 'out-of-stock')
        or (p_stock_filter = 'in-stock' and p.stock > 0)
        or (p_stock_filter = 'out-of-stock' and p.stock <= 0)
      )
      and (p_category_id is null or p.category_id = p_category_id)
  ), phrase_matches as materialized (
    select eligible.*
    from eligible
    where public.search_phrase_matches(p_query, eligible.name)
       or public.search_phrase_matches(p_query, eligible.sku)
  ), matches as materialized (
    select phrase_matches.*
    from phrase_matches
    union all
    select eligible.*
    from eligible
    where not exists (select 1 from phrase_matches)
      and public.search_matches(
        p_query,
        coalesce(eligible.name, '') || ' ' || coalesce(eligible.sku, '')
      )
  )
  select jsonb_build_object(
    'count', count(*),
    'stock_total', coalesce(sum(stock), 0),
    'inventory_capital', case
      when public.user_has_permission('products.cost.read') then coalesce(sum(stock * cost), 0)
      else null
    end
  ) from matches;
$$;
revoke all on function public.get_products_page_summary(text, text, text, uuid) from public, anon;
grant execute on function public.get_products_page_summary(text, text, text, uuid) to authenticated;
