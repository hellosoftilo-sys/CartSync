import type {
  IProduct,
  IProductVariant,
  IVariantBranchInventory,
  IVariantBranchStock,
} from "../services/commerce/catalog.service";

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return null;
}

function sumBranchStocks(
  entries: Array<IVariantBranchInventory | IVariantBranchStock> | undefined
): number | null {
  if (!Array.isArray(entries) || entries.length === 0) {
    return null;
  }
  return entries.reduce((sum, entry) => {
    const branchRecord = entry as IVariantBranchStock;
    const qty =
      toFiniteNumber(branchRecord.availableStock) ??
      toFiniteNumber(branchRecord.availableQty) ??
      toFiniteNumber(entry.stockQty) ??
      0;
    return sum + Math.max(0, qty);
  }, 0);
}

/**
 * Resolves the available stock quantity for a single product variant across
 * direct stock fields and branch inventory arrays.
 */
export function getVariantAvailableStock(
  variant: IProductVariant | undefined | null
): number {
  if (!variant) return 0;

  const direct =
    toFiniteNumber(variant.availableStock) ??
    toFiniteNumber(variant.onlineAvailableStock) ??
    toFiniteNumber(variant.stockQty) ??
    toFiniteNumber(variant.totalStock);

  if (direct !== null) {
    return Math.max(0, direct);
  }

  const branchSum =
    sumBranchStocks(variant.branchInventory) ??
    sumBranchStocks(variant.inventories) ??
    sumBranchStocks(variant.stocks);

  if (branchSum !== null) {
    return Math.max(0, branchSum);
  }

  return 0;
}

/**
 * Resolves the total available stock for a product by summing across all
 * variants, falling back to product-level stock fields when no variants exist.
 */
export function getProductTotalStock(
  product: IProduct | undefined | null
): number {
  if (!product) return 0;

  const variants = product.variants ?? [];
  if (variants.length > 0) {
    return variants.reduce(
      (sum, variant) => sum + getVariantAvailableStock(variant),
      0
    );
  }

  const fallback =
    toFiniteNumber(product.totalStock) ?? toFiniteNumber(product.stockQty) ?? 0;

  return Math.max(0, fallback);
}
