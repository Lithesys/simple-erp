import { NextResponse, type NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createRequestClient } from "@/lib/data/server";
import { attachProductBundleItems } from "@/lib/product-bundles";
import type { Product, ProductCategory } from "@/lib/types";
import type { Customer } from "@/lib/customers";
import {
  ASSISTANT_CATEGORY_MAX_ROWS,
  ASSISTANT_CUSTOMER_SEARCH_MAX_ROWS,
  ASSISTANT_PRICE_LIST_MAX_ROWS,
  ASSISTANT_PRODUCT_SEARCH_MAX_ROWS,
  ASSISTANT_PRODUCT_SEARCH_QUERY_ROWS,
  ASSISTANT_QUERY_MAX_LENGTH,
} from "./limits";

type ProductRow = Pick<
  Product,
  | "id"
  | "sku"
  | "name"
  | "unit"
  | "stock"
  | "kind"
  | "is_active"
  | "category_id"
> & {
  product_prices: Array<{ price_list_id: string; price: number }>;
};

export async function getAssistantSession(request: NextRequest) {
  const client = await createRequestClient(request);
  const {
    data: { user },
    error,
  } = await client.auth.getUser();
  if (error || !user) {
    return {
      response: NextResponse.json(
        { error: "Vui lòng đăng nhập lại." },
        { status: 401 },
      ),
    } as const;
  }
  const { data: isActive, error: accessError } = await client.rpc(
    "current_user_is_active",
  );
  if (accessError || isActive !== true) {
    return {
      response: NextResponse.json(
        { error: "Tài khoản đã bị khóa hoặc không còn khả dụng." },
        { status: 403 },
      ),
    } as const;
  }
  return { client, user } as const;
}

export function sameOriginMutationGuard(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return null;
  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host =
    forwardedHost || request.headers.get("host") || new URL(request.url).host;
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const protocol =
    forwardedProtocol || new URL(request.url).protocol.replace(/:$/, "");
  try {
    if (new URL(origin).origin === new URL(`${protocol}://${host}`).origin)
      return null;
  } catch {
    // Fall through to the same-origin rejection below.
  }
  return NextResponse.json(
    { error: "Nguồn gửi yêu cầu không hợp lệ." },
    { status: 403 },
  );
}

export async function hasPermission(
  client: SupabaseClient,
  permission: string,
) {
  const { data, error } = await client.rpc("user_has_permission", {
    p_permission: permission,
  });
  return !error && data === true;
}

export function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

export function escapeIlikeTerm(value: string) {
  return value.replace(/[\\%_]/g, "\\$&").slice(0, ASSISTANT_QUERY_MAX_LENGTH);
}

export async function findProducts(
  client: SupabaseClient,
  query: string,
  limit = ASSISTANT_PRODUCT_SEARCH_MAX_ROWS,
  includeBundles = true,
  categoryId?: string | null,
  includeInactive = false,
): Promise<Product[]> {
  const normalized = query.trim().slice(0, ASSISTANT_QUERY_MAX_LENGTH);
  const max = Math.min(ASSISTANT_PRODUCT_SEARCH_QUERY_ROWS, Math.max(1, limit));
  const select =
    "id,sku,name,unit,stock,kind,is_active,category_id,product_prices(price,price_list_id)";
  const baseQuery = () => {
    const query = client.from("products").select(select);
    return (includeInactive ? query : query.eq("is_active", true)).limit(max);
  };
  const categoryQuery = (query: ReturnType<typeof baseQuery>) =>
    categoryId
      ? query.eq("category_id", categoryId).order("name", { ascending: true })
      : query.order("name", { ascending: true });
  const term = normalized ? `%${escapeIlikeTerm(normalized)}%` : "";
  const results = normalized
    ? await Promise.all([
        categoryQuery(baseQuery().ilike("name", term)),
        categoryQuery(baseQuery().ilike("sku", term)),
      ])
    : [await categoryQuery(baseQuery())];
  if (results.some((result) => result.error))
    throw new Error("Không tải được danh sách hàng hóa.");
  const rawProducts = new Map<string, ProductRow>();
  for (const result of results) {
    for (const product of result.data ?? [])
      rawProducts.set(product.id, product as unknown as ProductRow);
  }
  const products = Array.from(rawProducts.values()).map((product) => ({
    ...product,
    stock: Number(product.stock),
    product_prices: (product.product_prices ?? []).map((price) => ({
      price_list_id: price.price_list_id,
      price: Number(price.price),
    })),
  })) as unknown as Product[];
  const bundleProducts = includeBundles
    ? await attachProductBundleItems(client, products)
    : products;
  return bundleProducts
    .sort((left, right) => {
      const term = normalized.toLocaleLowerCase("vi");
      const rank = (product: Product) => {
        const name = product.name.toLocaleLowerCase("vi");
        const sku = product.sku.toLocaleLowerCase("vi");
        if (term && name === term) return 0;
        if (term && sku === term) return 1;
        if (term && name.startsWith(term)) return 2;
        return 3;
      };
      return (
        rank(left) - rank(right) || left.name.localeCompare(right.name, "vi")
      );
    })
    .slice(0, max);
}

export async function findCustomers(
  client: SupabaseClient,
  query: string,
): Promise<Customer[]> {
  const normalized = query.trim().slice(0, ASSISTANT_QUERY_MAX_LENGTH);
  if (!normalized) return [];
  const { data, error } = await client.rpc("search_customers", {
    p_query: normalized,
    p_offset: 0,
    p_limit: ASSISTANT_CUSTOMER_SEARCH_MAX_ROWS,
  });
  if (error) throw new Error("Không tải được danh sách khách hàng.");
  return ((data?.rows ?? []) as Customer[]).slice(
    0,
    ASSISTANT_CUSTOMER_SEARCH_MAX_ROWS,
  );
}

export async function findPriceLists(client: SupabaseClient) {
  const { data, error } = await client
    .from("price_lists")
    .select("id,name,is_default,is_active")
    .eq("is_active", true)
    .order("is_default", { ascending: false })
    .order("name", { ascending: true })
    .limit(ASSISTANT_PRICE_LIST_MAX_ROWS);
  if (error) throw new Error("Không tải được danh sách bảng giá.");
  return data ?? [];
}

export async function findProductCategories(
  client: SupabaseClient,
): Promise<ProductCategory[]> {
  const { data, error } = await client
    .from("product_categories")
    .select("id,name,parent_id")
    .order("name", { ascending: true })
    .limit(ASSISTANT_CATEGORY_MAX_ROWS);
  if (error) throw new Error("Không tải được danh mục hàng hóa.");
  return (data ?? []) as ProductCategory[];
}

export function normalizeCatalogName(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/gi, "d")
    .toLocaleLowerCase("vi")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function matchCategoryQuery(
  categories: ProductCategory[],
  query: string,
) {
  const normalized = normalizeCatalogName(query);
  if (!normalized) return [];
  return categories.filter(
    (category) => normalizeCatalogName(category.name) === normalized,
  );
}

export function categoryPath(
  category: ProductCategory,
  categories: ProductCategory[],
) {
  const parent = categories.find((item) => item.id === category.parent_id);
  return parent ? `${parent.name} › ${category.name}` : category.name;
}

export function safeErrorMessage(error: unknown) {
  return error instanceof Error
    ? error.message
    : "Không xử lý được yêu cầu trợ lý.";
}
