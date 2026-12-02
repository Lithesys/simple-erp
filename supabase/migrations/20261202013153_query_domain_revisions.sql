-- Durable, permission-filtered revisions for browser query caches. Payloads stay
-- behind the existing RLS policies; this table contains counters only.
create table public.query_domain_revisions (
  domain text primary key check (
    domain in ('access', 'customers', 'catalog', 'catalog_costs', 'orders', 'purchases')
  ),
  revision bigint not null default 1 check (revision > 0)
);

insert into public.query_domain_revisions(domain, revision) values
  ('access', 1),
  ('customers', 1),
  ('catalog', 1),
  ('catalog_costs', 1),
  ('orders', 1),
  ('purchases', 1);

alter table public.query_domain_revisions enable row level security;
revoke all on public.query_domain_revisions from public, anon, authenticated;
grant select on public.query_domain_revisions to authenticated;

create policy query_domain_revisions_read on public.query_domain_revisions
for select to authenticated using (
  (domain = 'access' and (select auth.uid()) is not null)
  or (domain = 'customers' and (
    public.user_has_permission('customers.read')
    or public.user_has_permission('customers.create')
    or public.user_has_permission('customers.update')
    or public.user_has_permission('customers.delete')
    or public.user_has_permission('sales.create')
    or public.user_has_permission('debts.read')
    or public.user_has_permission('debts.create')
    or public.user_has_permission('debts.update')
    or public.user_has_permission('debts.delete')
    or public.user_has_permission('debts.report')
  ))
  or (domain = 'catalog' and (
    public.user_has_permission('products.read')
    or public.user_has_permission('products.create')
    or public.user_has_permission('products.update')
    or public.user_has_permission('products.archive')
    or public.user_has_permission('price_lists.manage')
    or public.user_has_permission('sales.create')
    or public.user_has_permission('orders.edit')
    or public.user_has_permission('purchases.create')
    or public.user_has_permission('purchases.update')
    or public.user_has_permission('stock_checks.read')
    or public.user_has_permission('stock_checks.create')
    or public.user_has_permission('stock_checks.update')
    or public.user_has_permission('stock_checks.complete')
    or public.user_has_permission('stock_checks.delete')
  ))
  or (domain = 'catalog_costs' and public.user_has_permission('products.cost.read'))
  or (domain = 'orders' and (
    public.user_has_permission('orders.read_own')
    or public.user_has_permission('orders.read_all')
  ))
  or (domain = 'purchases' and (
    public.user_has_permission('purchases.read')
    or public.user_has_permission('purchases.create')
    or public.user_has_permission('purchases.update')
    or public.user_has_permission('purchases.delete')
    or public.user_has_permission('purchases.approve')
    or public.user_has_permission('products.cost.read')
  ))
);

create function public.get_query_domain_revisions()
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select coalesce(
    jsonb_object_agg(domain, revision::text order by domain),
    '{}'::jsonb
  )
  from public.query_domain_revisions;
$$;
revoke all on function public.get_query_domain_revisions() from public, anon;
grant execute on function public.get_query_domain_revisions() to authenticated;

-- This function is private and callable only by database triggers. SECURITY
-- DEFINER is needed because application roles cannot write revision rows.
create function private.bump_query_domain_revision()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_domain text;
begin
  foreach v_domain in array tg_argv loop
    update public.query_domain_revisions
       set revision = revision + 1
     where domain = v_domain;
  end loop;

  return null;
end;
$$;
revoke all on function private.bump_query_domain_revision() from public, anon, authenticated;

create trigger query_domain_revision_customers
after insert or update or delete on public.customers
for each statement execute function private.bump_query_domain_revision('customers');

create trigger query_domain_revision_catalog
after insert or update or delete on public.products
for each statement execute function private.bump_query_domain_revision('catalog');
create trigger query_domain_revision_product_prices
after insert or update or delete on public.product_prices
for each statement execute function private.bump_query_domain_revision('catalog');
create trigger query_domain_revision_product_costs
after insert or update or delete on public.product_costs
for each statement execute function private.bump_query_domain_revision('catalog_costs');
create trigger query_domain_revision_product_bundle_items
after insert or update or delete on public.product_bundle_items
for each statement execute function private.bump_query_domain_revision('catalog');
create trigger query_domain_revision_price_lists
after insert or update or delete on public.price_lists
for each statement execute function private.bump_query_domain_revision('catalog');
create trigger query_domain_revision_inventory_movements
after insert or update or delete on public.inventory_movements
for each statement execute function private.bump_query_domain_revision('catalog');

create trigger query_domain_revision_orders
after insert or update or delete on public.orders
for each statement execute function private.bump_query_domain_revision('orders');
create trigger query_domain_revision_order_items
after insert or update or delete on public.order_items
for each statement execute function private.bump_query_domain_revision('orders');
create trigger query_domain_revision_order_item_components
after insert or update or delete on public.order_item_components
for each statement execute function private.bump_query_domain_revision('orders');
create trigger query_domain_revision_order_item_cost_snapshots
after insert or update or delete on public.order_item_cost_snapshots
for each statement execute function private.bump_query_domain_revision('orders');
create trigger query_domain_revision_order_profit_snapshots
after insert or update or delete on public.order_profit_snapshots
for each statement execute function private.bump_query_domain_revision('orders');

create trigger query_domain_revision_purchase_orders
after insert or update or delete on public.purchase_orders
for each statement execute function private.bump_query_domain_revision('purchases');
create trigger query_domain_revision_purchase_order_items
after insert or update or delete on public.purchase_order_items
for each statement execute function private.bump_query_domain_revision('purchases');

create trigger query_domain_revision_profiles
after insert or update or delete on public.profiles
for each statement execute function private.bump_query_domain_revision('access');
create trigger query_domain_revision_roles
after insert or update or delete on public.roles
for each statement execute function private.bump_query_domain_revision('access');

-- Browser deployments stream only metadata. Desktop PGlite/Postgres runtimes may
-- not have this publication; their clients use bounded metadata polling.
do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_catalog.pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'query_domain_revisions'
     ) then
    execute 'alter publication supabase_realtime add table public.query_domain_revisions';
  end if;
end;
$$;
