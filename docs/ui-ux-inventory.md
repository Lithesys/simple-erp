# UI/UX inventory

This inventory maps routes to the shared UI that should own their visual patterns. Protected routes have desktop and mobile variants unless noted. Keep route-specific business logic in its feature module and make shared visual changes in `src/components/` or `src/app/styles/`.

## Pages

| Area                  | Routes                                                                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry                 | `/`, `/login`, `/desktop/setup`                                                                                                              |
| Overview              | `/dashboard`, `/mobile/dashboard`                                                                                                            |
| Profile and audit     | `/account`, `/mobile/account`, `/activity-history`, `/mobile/activity-history`                                                               |
| Analytics             | `/analysis/products`, `/mobile/analysis/products`, `/analysis/sales`, `/mobile/analysis/sales`                                               |
| Debt                  | `/debt`, `/debt/[id]`, `/mobile/debt`, `/mobile/debt/[id]`                                                                                   |
| Sales                 | `/pos`, `/mobile/pos`, `/management/orders`, `/management/orders/[id]`, `/mobile/management/orders`, `/mobile/order/[id]`                    |
| Inventory and buying  | `/purchases`, `/mobile/purchases`, `/stock-check`, `/mobile/stock-check`, `/management/purchase`, `/mobile/management/purchase`              |
| Catalog               | `/management/products`, `/management/products/[id]`, `/mobile/management/products`, `/mobile/product/[id]`                                   |
| Customers and pricing | `/management/customers`, `/mobile/management/customers`, `/management/price-lists`, `/mobile/management/price-lists`                         |
| Access management     | `/management/accounts`, `/mobile/management/accounts`, `/management/roles`, `/mobile/management/roles`                                       |
| System                | `/system/settings`, `/system/setting` (legacy alias), `/mobile/system/settings`, `/system/print-templates`, `/mobile/system/print-templates` |

The implementations live under `src/app/`. Protected pages use `src/app/(protected)/layout.tsx` and the shared `AppFrame` shell.

## Shared components

| Concern                   | Components                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| App shell and navigation  | `AppFrame`, `AppProviders`, `app-frame/hooks/*`, `app-frame/navigation-config.ts`, skip-to-content link, keyboard-operated navigation menus                                                                                                                                                                                                                                                |
| Controls and feedback     | `AppButton`, `AppInput`, `AppSelect`, `AppTextarea`, `AppBadge`, `SearchInputField`, `NumberInputField`, `InlineEditField`, `LoadingSkeleton`, shared compact/touch sizing and validation states                                                                                                                                                                                           |
| Tables and filters        | `DataTable`, `AppTable`, `AppPagination`, `FilterPanel`, `MobileTableToolbarMetrics`, `MobileSortControl`, `DataExportControls`, result-count and keyboard-accessible sort controls                                                                                                                                                                                                        |
| Date and entity selection | `DateRangeInput`, `CustomerPicker`, `CustomerEditorDialog`, `EntityDetailModal`                                                                                                                                                                                                                                                                                                            |
| Dialogs and overlays      | `ConfirmDialog`, `ModalLayer`, `MobileOverlaySheet`                                                                                                                                                                                                                                                                                                                                        |
| POS                       | `PointOfSale`, `PosCartLine`, `PosOrderTabs`, `PosOrderTabsContext`, `ReceiptPrint`                                                                                                                                                                                                                                                                                                        |
| Feature screens           | `AccountManagement`, `AccountSettings`, `ActivityHistoryManagement`, `CustomerManagement`, `DebtManagement`, `OrdersManagement`, `PriceListManagement`, `ProductManagement`, `PurchaseManagement`, `RoleManagement`, `StockCheckManagement`, `ProductAnalysisPage`, `SalesAnalysisPage`, `SystemSettingsPage`, `PrintTemplateManagement`, `PrintTemplateMarkdownEditor`, `DesktopSettings` |
| Brand                     | `AppBadge`, `StoreBrandProvider`                                                                                                                                                                                                                                                                                                                                                           |

Component source is in `src/components/`; feature styles are in `src/app/styles/`. `docs/components/README.md` documents shared contracts. Table changes must also follow `docs/table-guidelines.md`.

## Shared design contract

- `src/app/tokens.css` owns the semantic palette, typography, spacing, radii, elevations, and layout dimensions.
- `src/app/styles/ui-foundation.css` contains product-wide refinements; page-specific styles stay in `src/app/styles/pages/`.
- Keep the compact information hierarchy expected by POS and inventory workflows while maintaining readable body text and touch-friendly mobile controls.
- Reuse shared buttons, fields, tables, pagination, filters, modal layers, and mobile sheets. Do not add a parallel visual component system.
- Preserve keyboard focus, dialog focus trapping and restoration, accessible labels, loading/empty/error feedback, reduced-motion support, and safe-area spacing.
- Shared styling enters through `src/app/globals.css`; keep the established CSS import order there so the global foundations take effect after feature and responsive styles.
