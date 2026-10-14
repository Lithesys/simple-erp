---
name: erp-system-testing
description: Plan and run broad ERP/POS system checks across Admin and Employee roles, covering route access, UI behavior, and management CRUD. Use when asked to smoke-test, regression-test, or verify the system end to end.
---

# ERP System Testing

Run a role-aware test pass across the ERP/POS, including visible UI behavior and supported create/read/update/delete flows. Use the [route and CRUD matrix](references/crud-matrix.md) as the starting inventory; refresh it from the live navigation and permissions docs when the application changes.

## Protect the target data

1. Read `AGENTS.md`, `docs/testing.md`, `docs/permissions.md`, and `docs/database-migrations.md` when schema changes are involved. Inspect `git status` first and preserve all unrelated work.
2. Identify the actual database behind the app without printing `.env.local` values, connection strings, account names, tokens, or cookies. Localhost does not guarantee local data: confirm the Supabase project/environment before any write.
3. Run page and role smoke checks read-only against the connected test accounts. For CRUD, ensure the Admin and Employee test accounts and the app both point to the same local database or dedicated test project with disposable data. Run CRUD only there. If the environment is shared with real business data and cannot be safely isolated, skip the CRUD mutations and report that limitation; do not ask to use live records as fixtures.
4. Use unique run-scoped test names. Before CRUD begins, plan cleanup in reverse dependency order. Avoid email/SMS, payment, printing, external integrations, and other irreversible side effects unless the test environment is explicitly sandboxed for them.

## Role and UI pass

Follow `docs/testing.md` for the current `@Chrome` profile and local auto-login routes `?local-test=admin` and `?local-test=employee`. Do not copy sessions across profiles or expose `.env.local` values. Wait for rendered content and initial queries to finish; HTTP 200 alone is not a pass.

For both roles:

- Visit every route in the matrix that the role should access. Check navigation, page title/content, loading and empty states, filters, forms, dialogs, tables, and primary actions.
- Check the layout at the available viewport: no clipped content, hidden actions, unintended horizontal overflow, overlapping menus, or unreadable fields. When the request includes screenshots, use them as acceptance criteria.
- Check the browser console and network for uncaught UI errors, failed required requests, or repeated requests. Give filtered pages time to settle; check URL/filter consistency after apply, clear, reload, and Back/Forward where supported.
- Compare visible, disabled, and hidden actions with the documented role permissions. For sensitive boundaries, verify direct-route and server-side/API/RPC authorization as well as the UI; never broaden a real role just to make the test pass.

The Employee pass must verify the allowed POS/work pages and direct access restrictions for Admin-only account and role management. Use the Admin pass to cover management workflows and permission-gated fields. Treat differences that are intended by the current permission matrix as expected results.

## CRUD pass

On the isolated test target, exercise each supported CRUD workflow from the matrix:

1. Create a uniquely named disposable record through the UI and verify it appears in the list and detail/search view.
2. Update one safe field and verify the new value after reload.
3. Delete or deactivate only the record created by this run and verify the expected removed/inactive state.
4. For relationships, verify references and cleanup dependents in reverse order. For inventory, order, purchase, debt, account, and permission flows, assert the related state changes and restore the initial state or reset the isolated database.
5. If a page supports only part of CRUD, test the supported actions and report unsupported actions accurately. Do not claim full CRUD from a form-open/read-only check.

Use database transactions or a rollback-safe SQL test where the workflow can be verified at the database layer. UI workflows with committed side effects belong only on disposable test data. Payment/checkout, purchase receipt, order editing/deletion, and role/permission changes can affect related records; never run them against production or shared business fixtures.

For database changes, follow `docs/database-migrations.md`: inspect remote history, create a forward migration and reviewed rollback, apply only the intended migration through the approved connected workflow, then verify remote history and catalog separately from app behavior. Do not edit an already applied migration.

## Verification and report

Run the repository-required lint, typecheck, unit tests, build, and two-role browser checks for application changes. Run focused SQL/database checks for data contracts, and verify all disposable data is removed. If Docker/local Supabase is unavailable, use a linked test project only when it is confirmed isolated and authorized; otherwise report the database/CRUD check as skipped.

Report results as **PASS**, **FAIL**, or **SKIPPED** by role, route, and CRUD workflow. State the target environment, cleanup result, commands/checks run, and any pre-existing warnings. Keep source, database migration, browser, and deployed-runtime evidence distinct. Follow `AGENTS.md` for commit and push requirements; do not commit credentials, test data, or unrelated user files.
