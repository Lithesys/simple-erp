"use client";

import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Area, AreaChart, ResponsiveContainer } from "recharts";
import { AppButton } from "@/components/app-button";
import { AppInput } from "@/components/app-input";
import { AppPagination } from "@/components/app-pagination";
import {
  DataTable,
  type DataColumn,
  type DataTableSort,
} from "@/components/data-table";
import { DateRangeInput } from "@/components/date-range-input";
import { LoadingSkeleton } from "@/components/loading-skeleton";
import { MobileTableToolbarMetrics } from "@/components/mobile-table-toolbar-metrics";
import { canAccessPage } from "@/lib/access-control";
import { getUserPermissions } from "@/lib/auth";
import { formatQuantity, formatVnd } from "@/lib/format";
import {
  aggregateProductAnalysis,
  buildProductAnalysisTrend,
  buildProductComboSuggestions,
  type ProductAnalysisLine,
  type ProductAnalysisProduct,
  type ProductAnalysisTrendPoint,
  type ProductComboSuggestion,
} from "@/lib/product-analysis";
import {
  getReportingDate,
  getReportingRangeBounds,
} from "@/lib/dashboard-metrics";
import { createClient } from "@/lib/supabase/client";

type AnalysisRange = { from: string; to: string };
type AnalysisMetric = "quantity" | "revenue" | "gross_profit";
type AnalysisMode = "fast" | "slow";
type CostSnapshot =
  | { unit_cost: number | string | null }
  | { unit_cost: number | string | null }[]
  | null;
type JoinedOrder = {
  id: string;
  created_at: string;
  status: string;
  discount: number | string;
} | null;
type JoinedProduct = { name: string; stock: number | string | null } | null;
type RawSalesLine = {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number | string;
  line_total: number | string;
  products: JoinedProduct | JoinedProduct[];
  orders: JoinedOrder | JoinedOrder[];
  order_item_cost_snapshots?: CostSnapshot;
};

const PAGE_SIZE = 10;
const EMPTY_PRODUCTS: ProductAnalysisProduct[] = [];

async function readAllPages<T>(
  loadPage: (
    from: number,
    to: number,
  ) => Promise<{ data: T[] | null; error: { message: string } | null }>,
) {
  const pageSize = 1000;
  const rows: T[] = [];
  let offset = 0;
  while (true) {
    const result = await loadPage(offset, offset + pageSize - 1);
    if (result.error) throw result.error;
    const page = result.data ?? [];
    rows.push(...page);
    if (page.length < pageSize) return rows;
    offset += pageSize;
  }
}

function firstRelation<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

function normalizeSalesLine(row: RawSalesLine): ProductAnalysisLine | null {
  const order = firstRelation(row.orders);
  if (!order) return null;
  const product = firstRelation(row.products);
  const snapshot = firstRelation(row.order_item_cost_snapshots);
  return {
    id: row.id,
    order_id: row.order_id,
    product_id: row.product_id,
    product_name: row.product_name,
    current_product_name: product?.name ?? null,
    quantity: Number(row.quantity) || 0,
    line_total: Number(row.line_total) || 0,
    stock: product?.stock == null ? null : Number(product.stock),
    unit_cost: snapshot?.unit_cost == null ? null : Number(snapshot.unit_cost),
    created_at: order.created_at,
    order_discount: Number(order.discount) || 0,
  };
}

function formatProductMetric(
  product: ProductAnalysisProduct,
  metric: AnalysisMetric,
) {
  if (metric === "quantity") return formatQuantity(product.quantity);
  if (metric === "revenue") return formatVnd(product.revenue);
  return product.gross_profit === null ? "—" : formatVnd(product.gross_profit);
}

function metricValue(product: ProductAnalysisProduct, key: string) {
  if (key === "product_name") return product.product_name;
  if (key === "quantity") return product.quantity;
  if (key === "revenue") return product.revenue;
  if (key === "stock") return product.stock;
  return product.gross_profit;
}

function sortedProducts(
  products: ProductAnalysisProduct[],
  sort: DataTableSort,
): ProductAnalysisProduct[] {
  const factor = sort.direction === "asc" ? 1 : -1;
  return [...products].sort((left, right) => {
    const leftValue = metricValue(left, sort.key);
    const rightValue = metricValue(right, sort.key);
    let comparison = 0;
    if (typeof leftValue === "string" && typeof rightValue === "string")
      comparison = leftValue.localeCompare(rightValue, "vi");
    else if (leftValue == null && rightValue != null) comparison = -1;
    else if (leftValue != null && rightValue == null) comparison = 1;
    else comparison = Number(leftValue ?? 0) - Number(rightValue ?? 0);
    return (
      comparison * factor ||
      left.product_name.localeCompare(right.product_name, "vi") ||
      left.key.localeCompare(right.key)
    );
  });
}

function Sparkline({
  data,
  metric,
  color,
}: {
  data: ProductAnalysisTrendPoint[];
  metric: string;
  color: string;
}) {
  return (
    <div className="product-analysis-sparkline" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <Area
            type="monotone"
            dataKey={metric}
            stroke={color}
            strokeWidth={2}
            fill={color}
            fillOpacity={0.13}
            isAnimationActive={false}
            connectNulls={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export default function ProductAnalysisPage() {
  const today = getReportingDate();
  const [access, setAccess] =
    useState<Awaited<ReturnType<typeof getUserPermissions>>>(null);
  const [range, setRange] = useState<AnalysisRange>({
    from: `${today.slice(0, 7)}-01`,
    to: today,
  });
  const [mode, setMode] = useState<AnalysisMode>("fast");
  const [metric, setMetric] = useState<AnalysisMetric>("quantity");
  const [query, setQuery] = useState("");
  const [showAll, setShowAll] = useState(false);
  const [page, setPage] = useState(0);
  const [tableSort, setTableSort] = useState<DataTableSort>({
    key: "quantity",
    direction: "desc",
  });

  useEffect(() => {
    getUserPermissions().then(setAccess);
  }, []);

  const supabase = createClient();
  const hasPageAccess = Boolean(
    access && canAccessPage("productAnalysis", access.permissions),
  );
  const canViewProfit = Boolean(
    access?.permissions.includes("products.cost.read"),
  );
  const { start, endExclusive } = getReportingRangeBounds(range.from, range.to);
  const {
    data,
    isLoading,
    error: queryError,
  } = useQuery({
    queryKey: [
      "product-analysis",
      access?.user.id,
      range.from,
      range.to,
      canViewProfit,
    ],
    enabled: hasPageAccess,
    queryFn: async () => {
      const selection =
        "id,order_id,product_id,product_name,quantity,line_total,products(name,stock),orders!inner(id,created_at,status,discount)" +
        (canViewProfit ? ",order_item_cost_snapshots(unit_cost)" : "");
      const rawLines = await readAllPages<RawSalesLine>(async (from, to) => {
        let request = supabase
          .from("order_items")
          .select(selection)
          .eq("orders.status", "completed")
          .order("id", { ascending: true })
          .range(from, to);
        if (start) request = request.gte("orders.created_at", start);
        if (endExclusive)
          request = request.lt("orders.created_at", endExclusive);
        const result = await request;
        return {
          data: result.data as unknown as RawSalesLine[] | null,
          error: result.error,
        };
      });
      const lines = rawLines
        .map(normalizeSalesLine)
        .filter((line): line is ProductAnalysisLine => Boolean(line));
      return {
        lines,
        products: aggregateProductAnalysis(lines),
        combos: buildProductComboSuggestions(lines),
        trend: buildProductAnalysisTrend(lines, range),
      };
    },
  });

  const products = data?.products ?? EMPTY_PRODUCTS;
  const lines = data?.lines ?? [];
  const profitAvailable =
    canViewProfit &&
    Boolean(data) &&
    lines.every((line) => line.unit_cost !== null);
  const totals = useMemo(
    () => ({
      quantity: products.reduce((sum, product) => sum + product.quantity, 0),
      revenue: products.reduce((sum, product) => sum + product.revenue, 0),
      grossProfit: profitAvailable
        ? products.reduce(
            (sum, product) => sum + (product.gross_profit ?? 0),
            0,
          )
        : null,
      productCount: products.length,
    }),
    [products, profitAvailable],
  );
  const trend = data?.trend ?? [];
  const error = queryError instanceof Error ? queryError.message : "";

  const displayedMetric: AnalysisMetric =
    metric === "gross_profit" && !profitAvailable ? "quantity" : metric;
  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("vi");
    const matchingProducts = normalizedQuery
      ? products.filter((product) =>
          product.product_name
            .toLocaleLowerCase("vi")
            .includes(normalizedQuery),
        )
      : products;
    const direction =
      tableSort.key === displayedMetric
        ? tableSort.direction
        : mode === "fast"
          ? "desc"
          : "asc";
    return sortedProducts(matchingProducts, {
      key: displayedMetric,
      direction,
    });
  }, [displayedMetric, mode, products, query, tableSort]);
  const decileCount = Math.max(1, Math.ceil(filteredProducts.length * 0.1));
  const selectedProducts =
    query.trim() || showAll
      ? filteredProducts
      : filteredProducts.slice(0, decileCount);
  const visibleProductRows = selectedProducts.slice(
    page * PAGE_SIZE,
    (page + 1) * PAGE_SIZE,
  );

  const productColumns = useMemo<DataColumn<ProductAnalysisProduct>[]>(() => {
    const metricLabel =
      displayedMetric === "quantity"
        ? "Số lượng bán"
        : displayedMetric === "revenue"
          ? "Doanh thu thuần"
          : "Lợi nhuận gộp";
    return [
      {
        key: "product_name",
        label: "Hàng hóa",
        title: "Hàng hóa",
        sortable: false,
        value: (product) => product.product_name,
        render: (product) => (
          <div className="product-analysis-name-cell">
            <strong>{product.product_name}</strong>
            <span>
              Tồn hiện tại:{" "}
              {product.stock === null ? "—" : formatQuantity(product.stock)}
            </span>
          </div>
        ),
      },
      {
        key: displayedMetric,
        label: metricLabel,
        title: metricLabel,
        sortable: true,
        align: "right",
        value: (product) =>
          metricValue(product, displayedMetric) as number | null,
        render: (product) => formatProductMetric(product, displayedMetric),
      },
      {
        key: "stock",
        label: "Tồn hiện tại",
        title: "Tồn hiện tại",
        sortable: false,
        align: "right",
        value: (product) => product.stock,
        render: (product) =>
          product.stock === null ? "—" : formatQuantity(product.stock),
      },
    ];
  }, [displayedMetric]);

  const comboRows: ProductComboSuggestion[] = (data?.combos ?? []).slice(
    0,
    PAGE_SIZE,
  );
  const comboColumns = useMemo<DataColumn<ProductComboSuggestion>[]>(
    () => [
      {
        key: "pair",
        label: "Sản phẩm thường mua cùng",
        title: "Sản phẩm thường mua cùng",
        sortable: false,
        render: (combo) => (
          <div className="product-analysis-combo-pair">
            <span>{combo.first_product}</span>
            <span aria-hidden="true">+</span>
            <span>{combo.second_product}</span>
          </div>
        ),
      },
      {
        key: "co_order_count",
        label: "Đơn có cả hai",
        title: "Đơn có cả hai",
        sortable: false,
        align: "right",
        value: (combo) => combo.co_order_count,
        render: (combo) => formatQuantity(combo.co_order_count),
      },
    ],
    [],
  );

  function selectMetric(nextMetric: AnalysisMetric) {
    setMetric(nextMetric);
    setTableSort({
      key: nextMetric,
      direction: mode === "fast" ? "desc" : "asc",
    });
    setPage(0);
  }

  if (!access) return <LoadingSkeleton rows={6} />;
  if (!hasPageAccess)
    return (
      <div className="alert">
        Tài khoản không có quyền xem phân tích hàng hóa.
      </div>
    );

  return (
    <div className="product-analysis-page">
      <div className="page-heading product-analysis-heading">
        <div>
          <h1>Phân tích hàng hóa</h1>
          <p>Hiệu quả bán hàng và sản phẩm thường được mua cùng nhau.</p>
        </div>
        <DateRangeInput
          start={range.from}
          end={range.to}
          className="field date-range-field product-analysis-date-range"
          ariaLabel="Khoảng thời gian phân tích hàng hóa"
          onChange={(from, to) => {
            setRange({ from, to });
            setPage(0);
          }}
        />
      </div>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <div className="product-analysis-data-note" role="note">
        Số lượng bán và doanh thu thuần chưa trừ hàng trả vì hệ thống hiện chưa
        lưu dữ liệu trả hàng.
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={7} />
      ) : (
        <>
          <section
            className="product-analysis-kpis"
            aria-label="Chỉ số hàng hóa"
          >
            <article className="card product-analysis-kpi">
              <div>
                <span>Hàng hóa có bán</span>
                <strong>{formatQuantity(totals.productCount)}</strong>
              </div>
              <Sparkline
                data={trend}
                metric="product_count"
                color="var(--primary)"
              />
            </article>
            <article className="card product-analysis-kpi">
              <div>
                <span>Số lượng bán</span>
                <strong>{formatQuantity(totals.quantity)}</strong>
              </div>
              <Sparkline
                data={trend}
                metric="quantity"
                color="var(--chart-blue, var(--primary))"
              />
            </article>
            <article className="card product-analysis-kpi">
              <div>
                <span>Doanh thu thuần / hàng hóa</span>
                <strong>
                  {formatVnd(
                    totals.productCount
                      ? totals.revenue / totals.productCount
                      : 0,
                  )}
                </strong>
              </div>
              <Sparkline
                data={trend.map((point) => ({
                  ...point,
                  average_revenue: point.product_count
                    ? point.revenue / point.product_count
                    : 0,
                }))}
                metric="average_revenue"
                color="var(--success, #2f9e67)"
              />
            </article>
            {canViewProfit && (
              <article className="card product-analysis-kpi">
                <div>
                  <span>Lợi nhuận gộp / hàng hóa</span>
                  <strong>
                    {profitAvailable
                      ? formatVnd(
                          totals.productCount
                            ? (totals.grossProfit ?? 0) / totals.productCount
                            : 0,
                        )
                      : "Chưa đủ dữ liệu giá vốn"}
                  </strong>
                </div>
                <Sparkline
                  data={trend}
                  metric="gross_profit"
                  color="var(--warning, #d59c27)"
                />
              </article>
            )}
          </section>

          <div className="product-analysis-section-grid">
            <section className="card product-analysis-placeholder">
              <div className="product-analysis-section-heading">
                <div>
                  <h2>Nhóm hàng bán chạy</h2>
                  <p>Top 10% theo doanh thu thuần</p>
                </div>
                <span className="product-analysis-status">
                  Chưa có dữ liệu nhóm
                </span>
              </div>
              <div className="product-analysis-empty-state">
                <strong>Chưa thể phân tích theo nhóm hàng</strong>
                <span>
                  Danh mục sản phẩm hiện chưa có trường nhóm hàng để tổng hợp.
                </span>
              </div>
            </section>
            <section className="card product-analysis-placeholder">
              <div className="product-analysis-section-heading">
                <div>
                  <h2>Gợi ý theo khu vực</h2>
                  <p>Sản phẩm phù hợp với thị trường địa phương</p>
                </div>
                <span className="product-analysis-status">Chưa kết nối</span>
              </div>
              <div className="product-analysis-empty-state">
                <strong>Nguồn dữ liệu thị trường chưa được kết nối</strong>
                <span>
                  Trang không hiển thị gợi ý khu vực khi chưa có nguồn dữ liệu
                  đối chiếu.
                </span>
              </div>
            </section>
          </div>

          <section className="card product-analysis-card product-analysis-products">
            <div className="product-analysis-section-heading product-analysis-table-heading">
              <div>
                <h2>Hiệu quả theo hàng hóa</h2>
                <p>Top 10% sản phẩm theo chỉ số đang chọn</p>
              </div>
              <div
                className="product-analysis-controls"
                role="group"
                aria-label="Kiểu xếp hạng"
              >
                <AppButton
                  type="button"
                  variant={mode === "fast" ? "primary" : "secondary"}
                  aria-pressed={mode === "fast"}
                  onClick={() => {
                    setMode("fast");
                    setTableSort({ key: displayedMetric, direction: "desc" });
                    setPage(0);
                  }}
                >
                  Bán chạy
                </AppButton>
                <AppButton
                  type="button"
                  variant={mode === "slow" ? "primary" : "secondary"}
                  aria-pressed={mode === "slow"}
                  onClick={() => {
                    setMode("slow");
                    setTableSort({ key: displayedMetric, direction: "asc" });
                    setPage(0);
                  }}
                >
                  Bán chậm
                </AppButton>
              </div>
            </div>
            <div className="product-analysis-toolbar">
              <div
                className="product-analysis-metric-tabs"
                role="group"
                aria-label="Xếp hạng theo chỉ số"
              >
                <AppButton
                  type="button"
                  variant={metric === "quantity" ? "primary" : "secondary"}
                  aria-pressed={metric === "quantity"}
                  onClick={() => selectMetric("quantity")}
                >
                  Số lượng bán
                </AppButton>
                <AppButton
                  type="button"
                  variant={metric === "revenue" ? "primary" : "secondary"}
                  aria-pressed={metric === "revenue"}
                  onClick={() => selectMetric("revenue")}
                >
                  Doanh thu thuần
                </AppButton>
                {canViewProfit && (
                  <AppButton
                    type="button"
                    variant={
                      metric === "gross_profit" ? "primary" : "secondary"
                    }
                    aria-pressed={metric === "gross_profit"}
                    disabled={!profitAvailable}
                    onClick={() => selectMetric("gross_profit")}
                  >
                    Lợi nhuận gộp
                  </AppButton>
                )}
              </div>
              <label className="product-analysis-search">
                <span className="sr-only">Tìm hàng hóa</span>
                <AppInput
                  className="field"
                  type="search"
                  value={query}
                  placeholder="Tìm hàng hóa"
                  aria-label="Tìm hàng hóa"
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setPage(0);
                  }}
                />
              </label>
            </div>
            {canViewProfit && !profitAvailable && (
              <p className="product-analysis-inline-note">
                Một số dòng bán chưa có snapshot giá vốn; lợi nhuận gộp đang tạm
                ẩn để tránh hiển thị số thiếu.
              </p>
            )}
            <MobileTableToolbarMetrics
              className="product-analysis-mobile-metrics"
              metrics={[
                {
                  label: "Số lượng bán",
                  value: formatQuantity(totals.quantity),
                },
                { label: "Doanh thu thuần", value: formatVnd(totals.revenue) },
              ]}
            />
            <div className="product-analysis-data-table">
              <DataTable
                rows={visibleProductRows}
                columns={productColumns}
                rowKey={(product) => product.key}
                empty={
                  <span>
                    Không có hàng hóa phù hợp với khoảng thời gian và bộ lọc.
                  </span>
                }
                storageKey="analysis-products-sales"
                title={`Hàng hóa ${mode === "fast" ? "bán chạy" : "bán chậm"}`}
                toolbarSummary={`${formatQuantity(selectedProducts.length)} hàng hóa`}
                showSummaryRow={false}
                serverSort={{
                  value: tableSort,
                  onChange: (nextSort) => {
                    setTableSort(nextSort);
                    if (
                      nextSort.key === "quantity" ||
                      nextSort.key === "revenue" ||
                      nextSort.key === "gross_profit"
                    ) {
                      if (nextSort.key === "gross_profit" && !profitAvailable)
                        return;
                      setMetric(nextSort.key);
                    }
                  },
                }}
                totalRows={selectedProducts.length}
              />
            </div>
            <div className="product-analysis-table-footer">
              <span>
                {query.trim()
                  ? "Kết quả tìm kiếm"
                  : showAll
                    ? "Toàn bộ hàng hóa"
                    : `Top ${formatQuantity(decileCount)} hàng hóa`}
              </span>
              <div className="product-analysis-footer-actions">
                {!query.trim() && (
                  <AppButton
                    type="button"
                    variant="ghost"
                    onClick={() => {
                      setShowAll((current) => !current);
                      setPage(0);
                    }}
                  >
                    {showAll ? "Thu gọn top 10%" : "Xem chi tiết"}
                  </AppButton>
                )}
                <AppPagination
                  page={page}
                  pageSize={PAGE_SIZE}
                  totalRows={selectedProducts.length}
                  onPageChange={setPage}
                  disabled={isLoading}
                />
              </div>
            </div>
          </section>

          <section className="card product-analysis-card product-analysis-combos">
            <div className="product-analysis-section-heading">
              <div>
                <h2>Hàng thường được mua cùng</h2>
                <p>Cặp sản phẩm cùng xuất hiện trong đơn hoàn tất</p>
              </div>
            </div>
            <div className="product-analysis-data-table">
              <DataTable
                rows={comboRows}
                columns={comboColumns}
                rowKey={(combo) => combo.key}
                empty={
                  <span>Chưa có đủ dữ liệu đơn hàng để tìm cặp sản phẩm.</span>
                }
                storageKey="analysis-products-combos"
                title="Sản phẩm mua cùng"
                toolbarSummary={`${formatQuantity(comboRows.length)} cặp sản phẩm`}
                showSummaryRow={false}
                serverSort={{ value: null, onChange: () => undefined }}
                totalRows={comboRows.length}
              />
            </div>
            <div className="product-analysis-table-footer">
              <span>Tối đa 10 cặp có tần suất cao nhất</span>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
