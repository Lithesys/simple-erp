import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";

describe("debt balance migration", () => {
  const database = new PGlite();

  beforeAll(async () => {
    await database.exec(`
      create role anon;
      create role authenticated;
      create table public.customers (
        id uuid primary key,
        name text not null
      );
      create table public.debt_items (
        id uuid primary key,
        name text not null,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      );
      create table public.debts (
        id uuid primary key default gen_random_uuid(),
        customer_id uuid not null,
        debt_item text not null,
        debt_item_id uuid,
        quantity numeric(14, 3) not null,
        debt_date date not null,
        paid_date date,
        created_by uuid,
        created_at timestamptz not null default now(),
        updated_at timestamptz not null default now()
      );
      create function public.user_has_permission(text)
      returns boolean language sql stable as $$ select true $$;
      create function public.search_matches(text, text)
      returns boolean language sql immutable as $$ select true $$;
      create function public.search_debts(
        text, text, uuid, text, date, date, integer, integer, text, text
      ) returns table(id uuid)
      language sql as $$ select null::uuid where false $$;
      insert into public.customers values
        ('00000000-0000-0000-0000-000000000001', 'Khách A');
      insert into public.debt_items(id, name) values
        ('00000000-0000-0000-0000-000000000002', 'Hàng');
      insert into public.debts(
        id, customer_id, debt_item, debt_item_id, quantity, debt_date, paid_date
      ) values
        ('00000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', 'Hàng', '00000000-0000-0000-0000-000000000002', 100, '2026-12-01', '2026-12-05'),
        ('00000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000001', 'Hàng', '00000000-0000-0000-0000-000000000002', 50, '2026-12-06', null);
    `);

    const migration = readFileSync(
      resolve(
        process.cwd(),
        "supabase/migrations/20261212000000_debt_balances_and_transactions.sql",
      ),
      "utf8",
    );
    await database.exec(migration);
  }, 120_000);

  afterAll(async () => {
    await database.close();
  });

  it("converts old paid rows and groups matching customer/type balances", async () => {
    const result = await database.query<{
      quantity: string;
      total_debt: string;
      total_paid: string;
      total_rows: number;
    }>(`
      select quantity, total_debt, total_paid, total_rows
      from public.search_debts('', 'all', null, null, null, null, 20, 0, 'debt_date', 'desc')
    `);

    expect(result.rows).toEqual([
      {
        quantity: "50.000",
        total_debt: "150.000",
        total_paid: "100.000",
        total_rows: 1,
      },
    ]);
  });

  it("adds debt and subtracts partial repayments from the same balance", async () => {
    await database.exec(`
      insert into public.debts(
        customer_id, debt_item, debt_item_id, quantity, debt_date, transaction_type
      ) values
        ('00000000-0000-0000-0000-000000000001', 'Hàng', '00000000-0000-0000-0000-000000000002', 15, '2026-12-12', 'debt'),
        ('00000000-0000-0000-0000-000000000001', 'Hàng', '00000000-0000-0000-0000-000000000002', 30, '2026-12-12', 'repayment');
    `);
    const result = await database.query<{
      quantity: string;
      total_rows: number;
    }>(`
      select quantity, total_rows
      from public.search_debts('', 'all', null, null, null, null, 20, 0, 'debt_date', 'desc')
    `);

    expect(result.rows).toEqual([{ quantity: "35.000", total_rows: 1 }]);
  });

  it("blocks repayment transactions larger than the current balance", async () => {
    await expect(
      database.exec(`
        insert into public.debts(
          customer_id, debt_item, debt_item_id, quantity, debt_date, transaction_type
        ) values
          ('00000000-0000-0000-0000-000000000001', 'Hàng', '00000000-0000-0000-0000-000000000002', 36, '2026-12-12', 'repayment');
      `),
    ).rejects.toThrow("Repayment cannot exceed the outstanding debt balance.");
  });

  it("removes the generated legacy repayment with its original debt", async () => {
    await database.query(
      "delete from public.debts where id = '00000000-0000-0000-0000-000000000003'",
    );
    const result = await database.query<{
      quantity: string;
      total_rows: number;
    }>(`
      select quantity, total_rows
      from public.search_debts('', 'all', null, null, null, null, 20, 0, 'debt_date', 'desc')
    `);
    const legacyCount = await database.query<{ count: number }>(`
      select count(*)::int as count from public.debts where legacy_paid_debt_id is not null
    `);

    expect(result.rows).toEqual([{ quantity: "35.000", total_rows: 1 }]);
    expect(legacyCount.rows[0]?.count).toBe(0);
  });

  it("refuses rollback while user repayment history exists", async () => {
    const rollback = readFileSync(
      resolve(
        process.cwd(),
        "supabase/rollbacks/20261212000000_debt_balances_and_transactions.sql",
      ),
      "utf8",
    );
    await expect(database.exec(rollback)).rejects.toThrow(
      "Export and resolve repayment transactions before rolling back the debt ledger.",
    );
  });
});
