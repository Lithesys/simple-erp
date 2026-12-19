import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

const parentId = "11111111-1111-4111-8111-111111111111";
const childId = "22222222-2222-4222-8222-222222222222";
const parentProductId = "33333333-3333-4333-8333-333333333333";
const childProductId = "44444444-4444-4444-8444-444444444444";
const uncategorizedProductId = "55555555-5555-4555-8555-555555555555";

describe("product category filter migration", () => {
  it("filters exact category matches and restores the previous RPCs on rollback", async () => {
    const database = new PGlite();
    try {
      await database.exec(`
        create role anon;
        create role authenticated;
        create table public.products (
          id uuid primary key,
          sku text not null,
          name text not null,
          unit text not null default 'Thùng',
          stock numeric not null default 0,
          is_active boolean not null default true,
          category_id uuid
        );
        create table public.product_costs (
          product_id uuid not null,
          cost numeric not null default 0
        );
        create function public.search_phrase_matches(text, text)
        returns boolean language sql immutable as $$ select false $$;
        create function public.search_matches(p_query text, p_text text)
        returns boolean language sql immutable as $$
          select coalesce(p_query, '') = '' or p_text ilike '%' || p_query || '%'
        $$;
        create function public.user_has_permission(text)
        returns boolean language sql stable as $$ select false $$;
        insert into public.products(id, sku, name, stock, category_id) values
          ('${parentProductId}', 'PARENT', 'Product parent', 3, '${parentId}'),
          ('${childProductId}', 'CHILD', 'Product child', 5, '${childId}'),
          ('${uncategorizedProductId}', 'NONE', 'Product uncategorized', 7, null);
      `);

      await database.exec(
        await readFile(
          "supabase/migrations/20261219020134_product_category_filter.sql",
          "utf8",
        ),
      );

      const parentPage = await database.query<{
        result: { ids: string[]; total: number };
      }>(`
        select public.get_products_page(p_category_id := '${parentId}') as result
      `);
      expect(parentPage.rows[0]?.result).toEqual({
        ids: [parentProductId],
        total: 1,
      });

      const childPage = await database.query<{
        result: { ids: string[]; total: number };
      }>(`
        select public.get_products_page(p_category_id := '${childId}') as result
      `);
      expect(childPage.rows[0]?.result).toEqual({
        ids: [childProductId],
        total: 1,
      });

      const summary = await database.query<{
        result: {
          count: number;
          stock_total: number;
          inventory_capital: number | null;
        };
      }>(`
        select public.get_products_page_summary(p_category_id := '${parentId}') as result
      `);
      expect(summary.rows[0]?.result).toEqual({
        count: 1,
        stock_total: 3,
        inventory_capital: null,
      });

      const grants = await database.query<{
        authenticated: boolean;
        anon: boolean;
        public: boolean;
      }>(`
        select
          exists (
            select 1 from pg_proc p
            cross join lateral aclexplode(p.proacl) acl
            where p.oid = 'public.get_products_page(text,text,integer,integer,text,text,text,uuid)'::regprocedure
              and acl.grantee = (select oid from pg_roles where rolname = 'authenticated')
              and acl.privilege_type = 'EXECUTE'
          ) as authenticated,
          exists (
            select 1 from pg_proc p
            cross join lateral aclexplode(p.proacl) acl
            where p.oid = 'public.get_products_page(text,text,integer,integer,text,text,text,uuid)'::regprocedure
              and acl.grantee = (select oid from pg_roles where rolname = 'anon')
              and acl.privilege_type = 'EXECUTE'
          ) as anon,
          exists (
            select 1 from pg_proc p
            cross join lateral aclexplode(p.proacl) acl
            where p.oid = 'public.get_products_page(text,text,integer,integer,text,text,text,uuid)'::regprocedure
              and acl.grantee = 0
              and acl.privilege_type = 'EXECUTE'
          ) as public
      `);
      expect(grants.rows[0]).toEqual({
        authenticated: true,
        anon: false,
        public: false,
      });

      await database.exec(
        await readFile(
          "supabase/rollbacks/20261219020134_product_category_filter.sql",
          "utf8",
        ),
      );
      const signatures = await database.query<{
        old_page: string | null;
        new_page: string | null;
        old_summary: string | null;
        new_summary: string | null;
      }>(`
        select
          to_regprocedure('public.get_products_page(text,text,integer,integer,text,text,text)')::text as old_page,
          to_regprocedure('public.get_products_page(text,text,integer,integer,text,text,text,uuid)')::text as new_page,
          to_regprocedure('public.get_products_page_summary(text,text,text)')::text as old_summary,
          to_regprocedure('public.get_products_page_summary(text,text,text,uuid)')::text as new_summary
      `);
      expect(signatures.rows[0]).toMatchObject({
        old_page: expect.any(String),
        new_page: null,
        old_summary: expect.any(String),
        new_summary: null,
      });
    } finally {
      await database.close();
    }
  }, 15_000);
});
