import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const userId = "11111111-1111-4111-8111-111111111111";
const orderId = "22222222-2222-4222-8222-222222222222";
const deleteActionId = "33333333-3333-4333-8333-333333333333";
const productId = "44444444-4444-4444-8444-444444444444";
const updateActionId = "55555555-5555-4555-8555-555555555555";
const categoryId = "66666666-6666-4666-8666-666666666666";

describe("assistant extended action migration", () => {
  it("confirms order cancellation and product changes transactionally", async () => {
    const database = new PGlite();
    try {
      await database.exec(`
        create schema auth;
        create role anon;
        create role authenticated;
        create function auth.uid() returns uuid language sql stable as $$
          select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
        $$;
        create function public.user_has_permission(p_permission text) returns boolean
          language sql stable as $$ select auth.uid() is not null $$;
        create table public.assistant_actions (
          id uuid primary key,
          owner_id uuid not null,
          kind text not null constraint assistant_actions_kind_check
            check (kind in ('price_update', 'order_draft')),
          status text not null default 'pending'
            check (status in ('pending', 'applied', 'handed_off', 'cancelled')),
          payload jsonb not null,
          result jsonb not null default '{}'::jsonb
        );
        create table public.orders (
          id uuid primary key,
          order_no text not null,
          status text not null
        );
        create table public.products (
          id uuid primary key,
          sku text not null,
          name text not null,
          unit text not null,
          category_id uuid,
          is_active boolean not null
        );
        create function public.delete_order(p_order_id uuid) returns void
          language sql as $$ update public.orders set status = 'cancelled' where id = p_order_id $$;
      `);
      const migration = await readFile(
        "supabase/migrations/20261221000000_assistant_order_and_product_actions.sql",
        "utf8",
      );
      await database.exec(migration);
      await database.exec(`
        select set_config('request.jwt.claim.sub', '${userId}', false);
        insert into public.orders values ('${orderId}', 'DL-0001', 'completed');
        insert into public.products values ('${productId}', 'SKU-1', 'Nuti Dâu', 'Thùng', null, true);
        insert into public.assistant_actions(id, owner_id, kind, payload)
          values ('${deleteActionId}', '${userId}', 'order_delete', '{"order_id":"${orderId}"}');
        insert into public.assistant_actions(id, owner_id, kind, payload)
          values ('${updateActionId}', '${userId}', 'product_update',
            '{"product_id":"${productId}","expected":{"name":"Nuti Dâu","sku":"SKU-1","unit":"Thùng","category_id":null,"is_active":true},"changes":{"name":"Nuti Cam","category_id":"${categoryId}","is_active":false}}');
      `);

      const cancellation = await database.query(
        `select public.apply_assistant_order_cancellation($1) as result`,
        [deleteActionId],
      );
      const update = await database.query(
        `select public.apply_assistant_product_update($1) as result`,
        [updateActionId],
      );
      const cancellationResult = cancellation.rows[0] as unknown as {
        result: Record<string, unknown>;
      };
      const updateResult = update.rows[0] as unknown as {
        result: Record<string, unknown>;
      };
      expect(cancellationResult.result).toMatchObject({
        order_no: "DL-0001",
        status: "cancelled",
      });
      expect(updateResult.result).toMatchObject({
        name: "Nuti Cam",
        category_id: categoryId,
        is_active: false,
      });
      const statuses = await database.query(
        `select (select status from public.orders where id = $1) as order_status,
                (select status from public.assistant_actions where id = $2) as delete_status,
                (select status from public.assistant_actions where id = $3) as update_status`,
        [orderId, deleteActionId, updateActionId],
      );
      expect(statuses.rows[0]).toEqual({
        order_status: "cancelled",
        delete_status: "applied",
        update_status: "applied",
      });
    } finally {
      await database.close();
    }
  }, 20_000);
});
