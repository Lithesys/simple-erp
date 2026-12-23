export type PriceTableRow = {
  productId?: string | null;
  productName: string;
  prices: Record<string, number | null | undefined>;
};

export type PriceDifference = {
  productName: string;
  productId?: string;
  priceKey: string;
  leftPrice: number | null;
  rightPrice: number | null;
};

export type PriceTableComparison = {
  differences: PriceDifference[];
  onlyInLeft: PriceTableRow[];
  onlyInRight: PriceTableRow[];
};

function normalizeProductName(name: string) {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

function rowKey(row: PriceTableRow) {
  const productId = row.productId?.trim();
  return productId ? `id:${productId}` : `name:${normalizeProductName(row.productName)}`;
}

function normalizePrice(price: number | null | undefined) {
  return price == null ? null : price;
}

function matchScore(left: PriceTableRow, right: PriceTableRow) {
  const keys = new Set([...Object.keys(left.prices), ...Object.keys(right.prices)]);
  let score = 0;
  for (const key of keys) {
    const leftPrice = normalizePrice(left.prices[key]);
    const rightPrice = normalizePrice(right.prices[key]);
    if (leftPrice === rightPrice) continue;
    score +=
      leftPrice === null || rightPrice === null
        ? 1
        : Math.abs(leftPrice - rightPrice) + 1;
  }
  return score;
}

/**
 * Compares two price-table exports. Missing prices are kept distinct from zero,
 * since an empty cell and an explicit zero can mean different things in ERP data.
 * Rows are matched by product ID when present, otherwise by normalized name.
 */
export function comparePriceTables(
  leftRows: PriceTableRow[],
  rightRows: PriceTableRow[],
): PriceTableComparison {
  const rightByKey = new Map<string, PriceTableRow[]>();
  for (const row of rightRows) {
    const key = rowKey(row);
    rightByKey.set(key, [...(rightByKey.get(key) ?? []), row]);
  }

  const unmatchedRightRows = new Set(rightRows);
  const differences: PriceDifference[] = [];
  const onlyInLeft: PriceTableRow[] = [];

  for (const left of leftRows) {
    const key = rowKey(left);
    const candidates = rightByKey.get(key)?.filter((row) =>
      unmatchedRightRows.has(row),
    );
    if (!candidates?.length) {
      onlyInLeft.push(left);
      continue;
    }

    const right = candidates.reduce((best, candidate) =>
      matchScore(left, candidate) < matchScore(left, best) ? candidate : best,
    );
    unmatchedRightRows.delete(right);
    const priceKeys = new Set([
      ...Object.keys(left.prices),
      ...Object.keys(right.prices),
    ]);
    for (const priceKey of priceKeys) {
      const leftPrice = normalizePrice(left.prices[priceKey]);
      const rightPrice = normalizePrice(right.prices[priceKey]);
      if (leftPrice !== rightPrice) {
        differences.push({
          productName: left.productName.trim(),
          ...(left.productId ? { productId: left.productId } : {}),
          priceKey,
          leftPrice,
          rightPrice,
        });
      }
    }
  }

  return {
    differences,
    onlyInLeft,
    onlyInRight: [...unmatchedRightRows],
  };
}
