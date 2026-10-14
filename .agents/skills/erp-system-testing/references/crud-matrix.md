# ERP Route and CRUD Matrix

Use this as a starting list, not a substitute for checking current navigation, route files, and `docs/permissions.md`. Add newly shipped management pages and remove retired routes when the app changes.

## Admin route smoke checks

Visit and wait for the page to finish loading:

- `/pos`
- `/dashboard`
- `/account`
- `/management/products`
- `/management/purchase`
- `/management/customers`
- `/debt`
- `/management/orders`
- `/management/price-lists`
- `/management/accounts`
- `/management/roles`

Also check navigation menus, search/filter controls, paging, table column controls, dialogs, empty states, and browser Back/Forward for URL-backed filters. For dashboard metrics and cost fields, verify visibility follows the current permission rules.

## Employee route and boundary checks

Check `/pos`, `/dashboard`, `/account`, `/management/products`, `/management/purchase`, `/management/customers`, `/debt`, and `/management/orders` according to the Employee test account's actual permissions. Check that Admin-only account and role navigation is absent and direct access to `/management/accounts` and `/management/roles` is denied or data-free. Check allowed actions at the server boundary, not only hidden buttons.

## CRUD workflows to exercise when supported

- **Products and Combos:** create a test product; verify it in search/list; edit a harmless field or price; verify; archive/deactivate and verify. For Combo, create a recipe from a disposable component, edit its quantity, verify POS display/stock calculation in the isolated environment, then clean up Combo and dependent records.
- **Customers:** create, search/read, update a contact field, verify, then delete the created customer if supported.
- **Debts and debt types:** create a disposable type and debt; read via filters/detail; update the debt and rename the type; verify linked labels; delete only test debt and type when permitted. Do not submit quick-add data against shared records.
- **Purchases:** create a pending test purchase, read it, update it, then delete/cancel it. If testing receive, verify stock and inventory history, then reverse/reset the isolated fixture; never receive a purchase against live inventory.
- **Orders:** inspect search/filter/detail read-only by default. Edit/delete tests must use test orders created in this run and verify inventory deltas, audit/history, and cleanup in the isolated target.
- **Price lists:** create, read, update, and delete/deactivate a disposable list. Remove its disposable product-price associations first when required.
- **Accounts:** create a disposable test account without triggering external email, read it, update its display/role fields, verify authorization, then deactivate/delete it. Never use or delete the real Admin/Employee test accounts.
- **Roles and permissions:** create a disposable role, assign a limited test permission, verify navigation and server authorization using a disposable account, then remove the account and role. Never modify the real Admin role or the active test roles.
- **Account profile:** inspect self-service fields and exercise only profile edits that are supported and reversible on the disposable test account.

For every workflow, verify the server response and persisted state as well as the UI. If hard delete is not supported, test the documented archive/deactivation behavior instead. Record a workflow as **SKIPPED** when its action is unsupported, its role lacks permission, or no isolated environment exists.
