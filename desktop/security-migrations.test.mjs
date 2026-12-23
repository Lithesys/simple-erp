import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { pgcrypto } from "@electric-sql/pglite/contrib/pgcrypto";
import { unaccent } from "@electric-sql/pglite/contrib/unaccent";

const migrationsDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../supabase/migrations",
);
const adminId = "11111111-1111-4111-8111-111111111111";
const employeeId = "22222222-2222-4222-8222-222222222222";
const sessionId = "33333333-3333-4333-8333-333333333333";
const adminSessionId = "44444444-4444-4444-8444-444444444444";
let database;

async function bootstrapCompatibility() {
  await database.exec(`
    create schema auth;
    create schema private;
    create schema extensions;
    create role anon nologin;
    create role authenticated nologin;
    create role service_role nologin bypassrls;
    create table auth.users (
      instance_id uuid,
      id uuid primary key default gen_random_uuid(),
      aud varchar(255),
      role varchar(255),
      email varchar(255) unique,
      encrypted_password varchar(255),
      email_confirmed_at timestamptz,
      invited_at timestamptz,
      confirmation_token varchar(255),
      confirmation_sent_at timestamptz,
      recovery_token varchar(255),
      recovery_sent_at timestamptz,
      email_change_token_new varchar(255),
      email_change varchar(255),
      email_change_sent_at timestamptz,
      last_sign_in_at timestamptz,
      raw_app_meta_data jsonb not null default '{}'::jsonb,
      raw_user_meta_data jsonb not null default '{}'::jsonb,
      is_super_admin boolean,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      phone text unique,
      phone_confirmed_at timestamptz,
      phone_change text default '',
      phone_change_token varchar(255) default '',
      phone_change_sent_at timestamptz,
      confirmed_at timestamptz generated always as (least(email_confirmed_at, phone_confirmed_at)) stored,
      email_change_token_current varchar(255) default '',
      email_change_confirm_status smallint default 0,
      banned_until timestamptz,
      reauthentication_token varchar(255) default '',
      reauthentication_sent_at timestamptz,
      is_sso_user boolean not null default false,
      deleted_at timestamptz,
      is_anonymous boolean not null default false
    );
    create or replace function auth.uid() returns uuid language sql stable as $$
      select nullif(coalesce(
        current_setting('request.jwt.claim.sub', true),
        nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'sub'
      ), '')::uuid
    $$;
    create or replace function auth.role() returns text language sql stable as $$
      select coalesce(
        current_setting('request.jwt.claim.role', true),
        nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'role'
      )
    $$;
    create or replace function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
    $$;
  `);
}

async function setAuthenticatedUser(userId, currentSessionId = sessionId) {
  await database.exec("set role authenticated");
  await database.query("select set_config('request.jwt.claims', $1, false)", [
    JSON.stringify({
      sub: userId,
      role: "authenticated",
      session_id: currentSessionId,
    }),
  ]);
}

describe("security and product-save migrations", () => {
  beforeAll(async () => {
    database = await PGlite.create({ extensions: { pgcrypto, unaccent } });
    await bootstrapCompatibility();
    const migrations = (await readdir(migrationsDirectory))
      .filter((name) => name.endsWith(".sql"))
      .sort((left, right) => left.localeCompare(right));
    for (const name of migrations) {
      if (
        name === "20261223091548_access_audit_and_initial_stock_fixes.sql" ||
        name ===
          "20261223100008_restore_legacy_purchase_manage_compatibility.sql"
      )
        continue;
      await database.exec(
        await readFile(path.join(migrationsDirectory, name), "utf8"),
      );
    }
    await database.query(
      `insert into auth.users(id, aud, role, email, email_confirmed_at)
       values ($1, 'authenticated', 'authenticated', 'admin@desktop.local', now()),
              ($2, 'authenticated', 'authenticated', 'security-employee@test.local', now())`,
      [adminId, employeeId],
    );
    await database.query(
      `update public.roles
       set permissions = array[
         'products.create', 'products.update', 'products.cost.read',
         'stock_checks.create', 'stock_checks.complete', 'activity_history.read'
       ]
       where name = 'Admin'`,
    );
    await database.query(
      `update public.roles
       set permissions = array['products.create', 'activity_history.read']
       where name = 'Nhân viên'`,
    );
    await database.query(
      `insert into public.profiles(id, display_name, username, role_id)
       select $1, 'Security admin', 'security.admin', id from public.roles where name = 'Admin'`,
      [adminId],
    );
    await database.query(
      `insert into public.profiles(id, display_name, username, role_id)
       select $1, 'Security employee', 'security.employee', id from public.roles where name = 'Nhân viên'`,
      [employeeId],
    );
    await database.exec(
      await readFile(
        path.join(
          migrationsDirectory,
          "20261223091548_access_audit_and_initial_stock_fixes.sql",
        ),
        "utf8",
      ),
    );
    await database.exec(
      await readFile(
        path.join(
          migrationsDirectory,
          "20261223100008_restore_legacy_purchase_manage_compatibility.sql",
        ),
        "utf8",
      ),
    );
    await database.query(
      `insert into private.desktop_auth_sessions(session_id, user_id, refresh_token_hash, expires_at)
       values ($1, $2, 'employee-hash', now() + interval '30 days')`,
      [sessionId, employeeId],
    );
    await database.query(
      `insert into private.desktop_auth_sessions(session_id, user_id, refresh_token_hash, expires_at)
       values ($1, $2, 'admin-hash', now() + interval '30 days')`,
      [adminSessionId, adminId],
    );
  }, 120_000);

  afterAll(async () => {
    await database?.close();
  });

  it("blocks business permissions until the bootstrap administrator changes the default password", async () => {
    await setAuthenticatedUser(adminId, adminSessionId);
    const access = await database.query(
      `select is_active, must_change_password,
              public.user_has_permission('products.create') as allowed
       from public.current_user_access()`,
    );
    expect(access.rows[0]).toEqual({
      is_active: true,
      must_change_password: true,
      allowed: false,
    });
    await database.exec("reset role");
    await database.query(
      "update public.profiles set must_change_password = false where id = $1",
      [adminId],
    );
  });

  it("requires stock permissions and writes initial inventory through one RPC", async () => {
    const priceList = await database.query(
      "select id from public.price_lists where is_active order by is_default desc limit 1",
    );
    const prices = JSON.stringify([
      { price_list_id: priceList.rows[0].id, price: 125.5 },
    ]);

    await setAuthenticatedUser(employeeId);
    await expect(
      database.query(
        `select public.save_product_with_details(
          null, 'Denied opening stock', 'cái', 'product', null,
          5, null, $1::jsonb, 0, false, null
        )`,
        [prices],
      ),
    ).rejects.toThrow(/stock|tồn|permission|quyền/i);

    await database.exec("reset role");
    await setAuthenticatedUser(adminId);
    const saved = await database.query(
      `select public.save_product_with_details(
        null, 'Atomic opening stock', 'cái', 'product', null,
        7.125, null, $1::jsonb, 10.5, true, null
      ) as id`,
      [prices],
    );
    const productId = saved.rows[0].id;
    const product = await database.query(
      "select stock from public.products where id = $1",
      [productId],
    );
    const movement = await database.query(
      `select quantity_change, reason from public.inventory_movements
       where product_id = $1`,
      [productId],
    );
    expect(Number(product.rows[0].stock)).toBe(7.125);
    expect(movement.rows).toEqual([
      { quantity_change: "7.125", reason: "Kiểm kho" },
    ]);
  });

  it("rolls back every product write if a later permission check fails", async () => {
    const priceList = await database.query(
      "select id from public.price_lists where is_active order by is_default desc limit 1",
    );
    await database.exec("reset role");
    await setAuthenticatedUser(employeeId);
    await expect(
      database.query(
        `select public.save_product_with_details(
          null, 'Must roll back', 'cái', 'product', null,
          0, null, $1::jsonb, 4, true, null
        )`,
        [JSON.stringify([{ price_list_id: priceList.rows[0].id, price: 20 }])],
      ),
    ).rejects.toThrow();
    await database.exec("reset role");
    const result = await database.query(
      "select count(*)::int as count from public.products where name = 'Must roll back'",
    );
    expect(result.rows[0].count).toBe(0);
  });

  it("redacts cost details, blocks direct audit reads, and preserves history on user deletion", async () => {
    await database.exec("reset role");
    await database.query(
      `insert into public.activity_history(
        operation_id, actor_id, actor_name, feature, action,
        entity_type, entity_id, entity_label, changed_fields
      ) values (
        'cost-redaction-test', $1, 'Admin', 'Hàng hóa', 'Cập nhật',
        'product_costs', 'cost-product', 'Cost test',
        '{"cost":{"before":10,"after":99}}'::jsonb
      )`,
      [adminId],
    );

    await setAuthenticatedUser(employeeId);
    await expect(
      database.query("select * from public.activity_history"),
    ).rejects.toThrow();
    const history = await database.query(
      `select public.get_activity_history(
        null, null, '', null, null, null, 20, 0, 'occurred_at', 'desc'
      ) as result`,
    );
    const rows = history.rows[0].result.rows;
    const allDetails = rows.flatMap((row) => row.details ?? []);
    expect(allDetails.some((detail) => detail.changed_fields?.cost)).toBe(
      false,
    );

    await database.exec("reset role");
    await database.query("delete from auth.users where id = $1", [adminId]);
    const preserved = await database.query(
      `select actor_id from public.activity_history
       where operation_id = 'cost-redaction-test'`,
    );
    expect(preserved.rows[0].actor_id).toBe(adminId);
  });

  it("denies disabled or revoked users and limits service-only rate-limit calls", async () => {
    await database.exec("reset role");
    await database.query(
      "select set_config('request.jwt.claims', '{}', false)",
    );
    await database.query(
      "update public.profiles set is_active = false where id = $1",
      [employeeId],
    );
    await setAuthenticatedUser(employeeId);
    const inactive = await database.query(
      "select public.current_user_is_active() as active",
    );
    expect(inactive.rows[0].active).toBe(false);
    await expect(
      database.query(
        "insert into public.assistant_conversations(owner_id, title) values ($1, 'Blocked account')",
        [employeeId],
      ),
    ).rejects.toThrow();
    await database.exec("reset role");
    await database.query(
      "select set_config('request.jwt.claims', '{}', false)",
    );
    await database.query(
      "update public.profiles set is_active = true where id = $1",
      [employeeId],
    );
    await database.query(
      `update private.desktop_auth_sessions set revoked_at = now()
       where session_id = $1`,
      [sessionId],
    );
    await setAuthenticatedUser(employeeId);
    const revoked = await database.query(
      "select public.user_has_permission('products.create') as allowed",
    );
    expect(revoked.rows[0].allowed).toBe(false);

    await database.exec("reset role");
    await database.exec("set role service_role");
    const first = await database.query(
      "select * from public.consume_rate_limit('test-bucket', 2, 60)",
    );
    const second = await database.query(
      "select * from public.consume_rate_limit('test-bucket', 2, 60)",
    );
    const third = await database.query(
      "select * from public.consume_rate_limit('test-bucket', 2, 60)",
    );
    expect(first.rows[0].allowed).toBe(true);
    expect(second.rows[0].allowed).toBe(true);
    expect(third.rows[0].allowed).toBe(false);
    await database.exec("reset role");
    await database.exec("set role authenticated");
    await expect(
      database.query(
        "select * from public.consume_rate_limit('blocked', 2, 60)",
      ),
    ).rejects.toThrow();
  });

  it("keeps legacy purchase RPC checks compatible with granular permissions", async () => {
    await database.exec("reset role");
    await database.query(
      `update public.roles
       set permissions = array['products.create', 'activity_history.read', 'purchases.create']
       where name = 'Nhân viên'`,
    );
    await database.query(
      "update private.desktop_auth_sessions set revoked_at = null where session_id = $1",
      [sessionId],
    );
    await setAuthenticatedUser(employeeId);
    const permissions = await database.query(
      `select public.user_has_permission('purchases.create') as can_create,
              public.user_has_permission('purchases.manage') as legacy_manage,
              public.user_has_permission('purchases.approve') as can_approve,
              public.user_has_permission('products.cost.read') as can_read_cost`,
    );
    expect(permissions.rows[0]).toEqual({
      can_create: true,
      legacy_manage: true,
      can_approve: false,
      can_read_cost: false,
    });
    await expect(
      database.query(
        "select public.create_purchase_order($1, now(), '[]'::jsonb)",
        ["aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"],
      ),
    ).rejects.toThrow(/Đơn nhập hàng chưa có sản phẩm/);

    await database.exec("reset role");
    await database.query(
      `update public.roles
       set permissions = array['products.create', 'activity_history.read']
       where name = 'Nhân viên'`,
    );
    await setAuthenticatedUser(employeeId);
    await expect(
      database.query(
        "select public.create_purchase_order($1, now(), '[]'::jsonb)",
        ["bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"],
      ),
    ).rejects.toThrow(/Không có quyền tạo đơn nhập/);
  });

  it("applies the compatibility rollback and keeps raw audit rows protected", async () => {
    const rollback = await readFile(
      path.resolve(
        migrationsDirectory,
        "../rollbacks/20261223091548_access_audit_and_initial_stock_fixes.sql",
      ),
      "utf8",
    );
    await database.exec("reset role");
    await database.exec(rollback);
    const schema = await database.query(
      `select
        to_regclass('private.desktop_auth_sessions') is null as sessions_removed,
        exists (
          select 1 from information_schema.columns
          where table_schema = 'public' and table_name = 'profiles'
            and column_name = 'must_change_password'
        ) as password_flag_remains`,
    );
    expect(schema.rows[0]).toEqual({
      sessions_removed: true,
      password_flag_remains: false,
    });

    await setAuthenticatedUser(employeeId);
    const access = await database.query(
      "select * from public.current_user_access()",
    );
    expect(Object.keys(access.rows[0])).toEqual([
      "display_name",
      "role_name",
      "permissions",
      "is_active",
    ]);
    await expect(
      database.query("select * from public.activity_history"),
    ).rejects.toThrow();
  });
});
