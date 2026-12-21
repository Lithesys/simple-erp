import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const userId = "11111111-1111-4111-8111-111111111111";
const parentId = "22222222-2222-4222-8222-222222222222";
const childId = "33333333-3333-4333-8333-333333333333";
const productId = "44444444-4444-4444-8444-444444444444";
const targetListId = "55555555-5555-4555-8555-555555555555";
const sourceListId = "66666666-6666-4666-8666-666666666666";
const actionId = "77777777-7777-4777-8777-777777777777";
const secondActionId = "88888888-8888-4888-8888-888888888888";
const thirdActionId = "99999999-9999-4999-8999-999999999999";

describe("assistant category and price migration contract", () => {
  it("enforces two category levels and applies source-based prices with stale checks", async () => {
    const database = new PGlite();
    try {
      await database.exec(`
        create schema auth;
        create role anon;
        create role authenticated;
        create function auth.uid() returns uuid language sql stable as $$
          select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
        $$;
        create table public.products (
          id uuid primary key default gen_random_uuid(),
          name text not null,
          is_active boolean not null default true
        );
        create table public.price_lists (
          id uuid primary key,
          name text not null,
          is_default boolean not null default false,
          is_active boolean not null default true
        );
        create table public.product_prices (
          product_id uuid not null references public.products(id),
          price_list_id uuid not null references public.price_lists(id),
          price numeric(14,2) not null,
          updated_at timestamptz not null default now(),
          unique(product_id, price_list_id)
        );
        create table public.inventory_movements (id uuid primary key default gen_random_uuid());
        create table public.assistant_actions (
          id uuid primary key,
          owner_id uuid not null,
          kind text not null,
          status text not null,
          payload jsonb not null,
          result jsonb not null default '{}'::jsonb
        );
        create function public.user_has_permission(p_permission text) returns boolean
          language sql stable as $$ select auth.uid() is not null $$;
      `);

      const migration = await readFile(
        "supabase/migrations/20261217091421_assistant_categories_inventory.sql",
        "utf8",
      );
      await database.exec(migration);
      const lockOrderMigration = await readFile(
        "supabase/migrations/20261217091803_assistant_price_list_lock_order.sql",
        "utf8",
      );
      await database.exec(lockOrderMigration);
      const sourceMinusMigration = await readFile(
        "supabase/migrations/20261219000000_assistant_source_minus_price.sql",
        "utf8",
      );
      await database.exec(sourceMinusMigration);

      await database.exec(`
        insert into public.product_categories(id, name) values ('${parentId}', 'Thuốc');
        insert into public.product_categories(id, name, parent_id) values ('${childId}', 'Thuốc lá', '${parentId}');
        insert into public.products(id, name, category_id) values ('${productId}', 'Thuốc lá mẫu', '${childId}');
        insert into public.price_lists(id, name) values
          ('${targetListId}', 'Giá chung'),
          ('${sourceListId}', 'Giá sĩ');
        insert into public.product_prices(product_id, price_list_id, price) values
          ('${productId}', '${targetListId}', 1000),
          ('${productId}', '${sourceListId}', 1500);
        select set_config('request.jwt.claim.sub', '${userId}', false);
      `);

      await expect(database.exec(`
        insert into public.product_categories(name, parent_id) values ('Thuốc lá điện tử', '${childId}');
      `)).rejects.toThrow("Danh mục chỉ hỗ trợ tối đa hai cấp");

      const payload = JSON.stringify({
        category_id: childId,
        products: [{ id: productId }],
        price_lists: [{ id: targetListId }, { id: sourceListId }],
      }).replaceAll("'", "''");
      await database.exec(`
        insert into public.assistant_actions(id, owner_id, kind, status, payload)
        values ('${actionId}', '${userId}', 'price_update', 'pending', '${payload}'::jsonb);
      `);
      const result = await database.query(`
        select public.apply_assistant_price_update_v2(
          '${actionId}', 'source_plus_amount', 500, '${sourceListId}',
          '[{"product_id":"${productId}","price_list_id":"${targetListId}","expected_price":1000,"expected_source_price":1500}]'::jsonb
        ) as result
      `);
      const firstResult = result.rows[0] as { result: unknown };
      expect(firstResult.result).toMatchObject({
        changes: [{ old_price: 1000, source_price: 1500, new_price: 2000 }],
      });

      const secondPayload = JSON.stringify({
        category_id: childId,
        products: [{ id: productId }],
        price_lists: [{ id: targetListId }, { id: sourceListId }],
      }).replaceAll("'", "''");
      await database.exec(`
        update public.product_prices set price = 1600
        where product_id = '${productId}' and price_list_id = '${sourceListId}';
        insert into public.assistant_actions(id, owner_id, kind, status, payload)
        values ('${secondActionId}', '${userId}', 'price_update', 'pending', '${secondPayload}'::jsonb);
      `);
      await expect(database.query(`
        select public.apply_assistant_price_update_v2(
          '${secondActionId}', 'source_plus_amount', 500, '${sourceListId}',
          '[{"product_id":"${productId}","price_list_id":"${targetListId}","expected_price":2000,"expected_source_price":1500}]'::jsonb
        )
      `)).rejects.toThrow("Giá nguồn đã thay đổi. Hãy tạo lại bản xem trước");

      const thirdPayload = JSON.stringify({
        category_id: childId,
        products: [{ id: productId }],
        price_lists: [{ id: targetListId }, { id: sourceListId }],
      }).replaceAll("'", "''");
      await database.exec(`
        insert into public.assistant_actions(id, owner_id, kind, status, payload)
        values ('${thirdActionId}', '${userId}', 'price_update', 'pending', '${thirdPayload}'::jsonb);
      `);
      const sourceMinusResult = await database.query(`
        select public.apply_assistant_price_update_v2(
          '${thirdActionId}', 'source_minus_amount', 500, '${sourceListId}',
          '[{"product_id":"${productId}","price_list_id":"${targetListId}","expected_price":2000,"expected_source_price":1600}]'::jsonb
        ) as result
      `);
      expect((sourceMinusResult.rows[0] as { result: unknown }).result).toMatchObject({
        changes: [{ old_price: 2000, source_price: 1600, new_price: 1100 }],
      });

      const tooMany = (await database.query(`
        select jsonb_agg(jsonb_build_object(
          'product_id', '${productId}', 'price_list_id', '${targetListId}', 'expected_price', 2000
        )) as changes from generate_series(1, 101)
      `)) as { rows: Array<{ changes: unknown }> };
      await expect(database.query(`
        select public.apply_assistant_price_update_v2(
          '${secondActionId}', 'increase_amount', 500, null, '${JSON.stringify(tooMany.rows[0].changes)}'::jsonb
        )
      `)).rejects.toThrow("Mỗi lần cập nhật cần từ 1 đến 100 giá");
    } finally {
      await database.close();
    }
  }, 15_000);
});
