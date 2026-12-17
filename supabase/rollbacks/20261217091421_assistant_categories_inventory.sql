-- Rollback deletes product categories and their product assignments. Export both before applying this script.
drop function if exists public.apply_assistant_price_update_v2(uuid, text, numeric, uuid, jsonb);

drop policy if exists product_categories_delete on public.product_categories;
drop policy if exists product_categories_update on public.product_categories;
drop policy if exists product_categories_create on public.product_categories;
drop policy if exists product_categories_read on public.product_categories;
revoke all on public.product_categories from authenticated;

alter table public.products drop constraint if exists products_category_id_fkey;
drop index if exists public.products_category_id_active_idx;
alter table public.products drop column if exists category_id;

drop trigger if exists product_categories_validate_depth on public.product_categories;
drop function if exists public.validate_product_category_depth();
drop table if exists public.product_categories;

drop policy if exists "view inventory history" on public.inventory_movements;
create policy "view inventory history" on public.inventory_movements
  for select to authenticated using (public.user_has_permission('products.update'));

notify pgrst, 'reload schema';
