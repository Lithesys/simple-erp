-- Remove only the query-cache metadata added by the matching migration.
do $$
begin
  if exists (select 1 from pg_catalog.pg_publication where pubname = 'supabase_realtime')
     and exists (
       select 1 from pg_catalog.pg_publication_tables
        where pubname = 'supabase_realtime'
          and schemaname = 'public'
          and tablename = 'query_domain_revisions'
     ) then
    execute 'alter publication supabase_realtime drop table public.query_domain_revisions';
  end if;
end;
$$;

drop trigger if exists query_domain_revision_customers on public.customers;
drop trigger if exists query_domain_revision_catalog on public.products;
drop trigger if exists query_domain_revision_product_prices on public.product_prices;
drop trigger if exists query_domain_revision_product_costs on public.product_costs;
drop trigger if exists query_domain_revision_product_bundle_items on public.product_bundle_items;
drop trigger if exists query_domain_revision_price_lists on public.price_lists;
drop trigger if exists query_domain_revision_inventory_movements on public.inventory_movements;
drop trigger if exists query_domain_revision_orders on public.orders;
drop trigger if exists query_domain_revision_order_items on public.order_items;
drop trigger if exists query_domain_revision_order_item_components on public.order_item_components;
drop trigger if exists query_domain_revision_order_item_cost_snapshots on public.order_item_cost_snapshots;
drop trigger if exists query_domain_revision_order_profit_snapshots on public.order_profit_snapshots;
drop trigger if exists query_domain_revision_purchase_orders on public.purchase_orders;
drop trigger if exists query_domain_revision_purchase_order_items on public.purchase_order_items;
drop trigger if exists query_domain_revision_profiles on public.profiles;
drop trigger if exists query_domain_revision_roles on public.roles;

drop function if exists public.get_query_domain_revisions();
drop function if exists private.bump_query_domain_revision();
drop table if exists public.query_domain_revisions;
