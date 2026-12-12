import type {
  ICashShift,
  IPettyCashExpense,
  PettyCashCategory,
  PettyCashPaymentSource,
} from "../services/cash-shifts.service";

export const PETTY_CASH_CATEGORIES: Array<{
  value: PettyCashCategory;
  label: string;
}> = [
  { value: "TEA_SNACKS", label: "Tea & Snacks" },
  { value: "COURIER_DELIVERY", label: "Courier & Delivery" },
  { value: "UTILITY_BILL", label: "Utility Bill" },
  { value: "SHOP_SUPPLIES", label: "Shop Supplies" },
  { value: "TRANSPORT", label: "Transport" },
  { value: "OTHER", label: "Other" },
];

export const PETTY_CASH_SOURCES: Array<{
  value: PettyCashPaymentSource;
  label: string;
}> = [
  { value: "CASH_DRAWER", label: "Cash Drawer" },
  { value: "BKASH_MERCHANT", label: "bKash Merchant" },
  { value: "OTHER", label: "Other" },
];

export function toNumeric(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  if (typeof value === "number") return Number.isNaN(value) ? null : value;
  if (typeof value === "string") {
    const parsed = Number(value);
    return Number.isNaN(parsed) ? null : parsed;
  }
  return null;
}

export function formatCategoryLabel(category: string): string {
  const match = PETTY_CASH_CATEGORIES.find((c) => c.value === category);
  if (match) return match.label;
  return category
    .toLowerCase()
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export function getShiftBranchName(shift: ICashShift): string {
  return shift.branchName || shift.branch?.name || "Main Branch";
}

export function getShiftBranchCode(shift: ICashShift): string | undefined {
  return shift.branchCode || shift.branch?.code || undefined;
}

export function getShiftOpenedByName(shift: ICashShift): string {
  return (
    shift.openedByName ||
    shift.openedBy?.name ||
    shift.openedBy?.email ||
    "Cashier"
  );
}

export function getShiftClosedByName(shift: ICashShift): string | null {
  return (
    shift.closedByName ||
    shift.closedBy?.name ||
    shift.closedBy?.email ||
    null
  );
}

export function getShiftExpenses(shift: ICashShift): IPettyCashExpense[] {
  if (Array.isArray(shift.expenses)) return shift.expenses;
  if (Array.isArray(shift.pettyCashExpenses)) return shift.pettyCashExpenses;
  return [];
}

export function getShiftPettyCashTotal(shift: ICashShift): number {
  const direct = toNumeric(shift.pettyCashTotal);
  if (direct !== null) return direct;
  return getShiftExpenses(shift).reduce((sum, exp) => {
    if (exp.paymentSource && exp.paymentSource !== "CASH_DRAWER") return sum;
    return sum + (toNumeric(exp.amount) ?? 0);
  }, 0);
}

export function getShiftExpectedCash(shift: ICashShift): number {
  const direct =
    toNumeric(shift.expectedCashInDrawer) ?? toNumeric(shift.expectedCash);
  if (direct !== null) return direct;

  const opening = toNumeric(shift.openingCash) ?? 0;
  const sales = toNumeric(shift.cashSales) ?? 0;
  const due = toNumeric(shift.cashDueCollections) ?? 0;
  const refunds = toNumeric(shift.cashRefunds) ?? 0;
  const petty = getShiftPettyCashTotal(shift);
  return opening + sales + due - refunds - petty;
}

export function getShiftCountedCash(shift: ICashShift): number | null {
  return (
    toNumeric(shift.countedCash) ??
    toNumeric(shift.actualCash) ??
    toNumeric(shift.closingCash)
  );
}

export function getShiftDiscrepancy(
  shift: ICashShift,
  countedOverride?: number | null
): number | null {
  const expected = getShiftExpectedCash(shift);
  if (typeof countedOverride === "number" && !Number.isNaN(countedOverride)) {
    return countedOverride - expected;
  }

  const direct =
    toNumeric(shift.discrepancy) ??
    toNumeric(shift.difference) ??
    toNumeric(shift.cashDifference) ??
    toNumeric(shift.variance);
  if (direct !== null) return direct;

  const counted = getShiftCountedCash(shift);
  if (counted !== null) {
    return counted - expected;
  }
  return null;
}
