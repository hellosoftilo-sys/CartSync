"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowLeftRight,
  Barcode,
  Camera,
  Check,
  CheckCircle2,
  Loader2,
  Minus,
  PackageCheck,
  PackageX,
  Plus,
  Printer,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import type { CameraScanResult } from "../module/custom/pos/CameraBarcodeScannerModal";

const CameraBarcodeScannerModal = dynamic(
  () =>
    import("../module/custom/pos/CameraBarcodeScannerModal").then(
      (m) => m.CameraBarcodeScannerModal
    ),
  { ssr: false }
);
import { siteConfig } from "../../config/site.config";
import { useBranch } from "../../context/BranchContext";
import { formatBdt } from "../../lib/formatters";
import {
  getProductsAction,
  lookupProductByCodeAction,
  type IProduct,
  type IProductVariant,
} from "../../services/commerce/catalog.service";
import {
  exchangeOrderAction,
  getOrderByIdAction,
  getOrderByInvoiceAction,
  getOrdersAction,
  type IOrder,
  type IOrderExchangeResult,
  type IOrderItem,
  type PaymentMethod,
  type ReturnCondition,
} from "../../services/commerce/order.service";
import { PrintPortal } from "../shared/PrintPortal";

export interface ExchangeReturnModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialOrder?: IOrder | null;
  products?: IProduct[];
  onExchangeSuccess?: (result: {
    orderId: string;
    updatedOrder?: IOrder;
  }) => void;
}

interface SelectedReturnLine {
  key: string;
  orderItemId?: string;
  variantId: string;
  productName: string;
  sku: string;
  barcode: string;
  size: string | null;
  color: string | null;
  unitPrice: number;
  purchasedQty: number;
  alreadyReturnedQty: number;
  returnableQty: number;
  selected: boolean;
  quantity: number;
  condition: ReturnCondition;
  verifiedByScan?: boolean;
}

let sharedReturnAudioCtx: AudioContext | null = null;

function playReturnTone(kind: "success" | "warning" | "error") {
  try {
    if (typeof window === "undefined") return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    if (!sharedReturnAudioCtx) {
      sharedReturnAudioCtx = new AudioCtx();
    }
    if (sharedReturnAudioCtx.state === "suspended") {
      void sharedReturnAudioCtx.resume();
    }
    const ctx = sharedReturnAudioCtx;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    if (kind === "success") {
      osc.type = "sine";
      osc.frequency.setValueAtTime(1046.5, now);
      osc.frequency.setValueAtTime(1318.5, now + 0.05);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.14);
    } else if (kind === "warning") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.setValueAtTime(440, now + 0.08);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } else {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.setValueAtTime(170, now + 0.1);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);
    }
  } catch {
    // Ignore audio errors when blocked by browser policy
  }
}

interface ReplacementLine {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  size: string | null;
  color: string | null;
  unitPrice: number;
  quantity: number;
  maxStock: number;
}

type ModalStep = 1 | 2 | 3 | "DONE";

const SETTLEMENT_METHODS: Array<{ value: PaymentMethod; label: string }> = [
  { value: "CASH", label: "Cash" },
  { value: "BKASH", label: "bKash" },
  { value: "NAGAD", label: "Nagad" },
  { value: "CARD", label: "Card" },
];

function getItemKey(item: IOrderItem, idx: number): string {
  return item.id ?? `${item.variantId}_${idx}`;
}

function getVariantSize(variant: IProductVariant): string | null {
  return variant.size ?? variant.attributes?.size ?? null;
}

function getVariantColor(variant: IProductVariant): string | null {
  return variant.color ?? variant.attributes?.color ?? null;
}

function getEffectiveVariantPrice(variant: IProductVariant): number {
  const selling = Number(variant.sellingPrice || 0);
  const discount = Number(variant.discountPrice || 0);
  if (
    Number.isFinite(discount) &&
    discount > 0 &&
    discount < selling
  ) {
    return discount;
  }
  return Number.isFinite(selling) ? selling : 0;
}

function getVariantStockForBranch(
  variant: IProductVariant,
  branchId: string
): number {
  const stocks = variant.inventories ?? variant.stocks ?? [];
  if (!branchId || branchId === "ALL") {
    return stocks.reduce((sum, st) => {
      const avail =
        st.availableQty ??
        st.availableStock ??
        Number(st.stockQty ?? st.physicalStock ?? 0) -
          Number(st.reservedQty ?? st.reservedStock ?? 0);
      const num = Number(avail);
      return sum + (Number.isFinite(num) ? Math.max(0, num) : 0);
    }, 0);
  }
  const match = stocks.find((st) => st.branchId === branchId);
  if (!match) return 0;
  const avail =
    match.availableQty ??
    match.availableStock ??
    Number(match.stockQty ?? match.physicalStock ?? 0) -
      Number(match.reservedQty ?? match.reservedStock ?? 0);
  const num = Number(avail);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

function extractOrderItems(order: unknown): IOrderItem[] {
  if (!order || typeof order !== "object") return [];
  const obj = order as Record<string, unknown>;
  const rawList = Array.isArray(obj.items)
    ? obj.items
    : Array.isArray(obj.orderItems)
      ? obj.orderItems
      : Array.isArray(obj.lineItems)
        ? obj.lineItems
        : [];
  return rawList as IOrderItem[];
}

function normalizeOrderPayload(raw: unknown): IOrder | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const candidate =
    obj.order && typeof obj.order === "object"
      ? (obj.order as Record<string, unknown>)
      : obj;
  const items = extractOrderItems(candidate);
  const invoiceNumber =
    typeof candidate.invoiceNumber === "string"
      ? candidate.invoiceNumber
      : typeof candidate.invoiceNo === "string"
        ? candidate.invoiceNo
        : "";
  return {
    ...(candidate as unknown as IOrder),
    invoiceNumber,
    items,
  };
}

function mergeOrders(base: IOrder, hydrated: IOrder | null): IOrder {
  if (!hydrated) return base;
  const baseItems = extractOrderItems(base);
  const hydratedItems = extractOrderItems(hydrated);
  return {
    ...base,
    ...hydrated,
    invoiceNumber: hydrated.invoiceNumber || base.invoiceNumber || "",
    customerName: hydrated.customerName ?? base.customerName,
    customerPhone: hydrated.customerPhone ?? base.customerPhone,
    items: hydratedItems.length > 0 ? hydratedItems : baseItems,
  };
}

function buildReturnLines(order: IOrder | null): SelectedReturnLine[] {
  const items = extractOrderItems(order);
  if (items.length === 0) return [];
  return items.map((item, idx) => {
    const rawItem = item as IOrderItem & {
      name?: string;
      barcode?: string;
      variant?: {
        sku?: string;
        barcode?: string;
        size?: string | null;
        color?: string | null;
        attributes?: Record<string, string> | null;
        product?: { name?: string } | null;
      } | null;
    };
    const purchased = Number(item.quantity || 0);
    const returned = Number(item.returnedQuantity ?? item.returnedQty ?? 0);
    const returnable = Math.max(0, purchased - returned);
    const size =
      item.size ??
      rawItem.variant?.size ??
      rawItem.variant?.attributes?.size ??
      null;
    const color =
      item.color ??
      rawItem.variant?.color ??
      rawItem.variant?.attributes?.color ??
      null;
    const productName =
      item.productName ||
      rawItem.name ||
      rawItem.variant?.product?.name ||
      "Garment Item";
    const sku = item.sku || rawItem.variant?.sku || "";
    const barcode = rawItem.barcode || rawItem.variant?.barcode || "";
    return {
      key: getItemKey(item, idx),
      orderItemId: item.id,
      variantId: item.variantId,
      productName,
      sku,
      barcode,
      size,
      color,
      unitPrice: Number(item.unitPrice || 0),
      purchasedQty: purchased,
      alreadyReturnedQty: returned,
      returnableQty: returnable,
      selected: false,
      quantity: returnable > 0 ? 1 : 0,
      condition: "RESELLABLE",
      verifiedByScan: false,
    };
  });
}

export function ExchangeReturnModal(props: ExchangeReturnModalProps) {
  if (!props.isOpen) return null;

  const modalKey = `${props.initialOrder?.id ?? "search"}-${props.isOpen ? "open" : "closed"}`;
  return <ExchangeReturnModalContent key={modalKey} {...props} />;
}

function ExchangeReturnModalContent({
  onClose,
  initialOrder = null,
  products: preloadedProducts,
  onExchangeSuccess,
}: ExchangeReturnModalProps) {
  const { selectedBranchId, branches, selectedBranch } = useBranch();

  const [step, setStep] = useState<ModalStep>(initialOrder ? 2 : 1);

  // Step 1: Invoice / Order Search
  const [invoiceSearch, setInvoiceSearch] = useState("");
  const [searchingOrders, setSearchingOrders] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [matchingOrders, setMatchingOrders] = useState<IOrder[]>([]);
  const [hasSearchedOrders, setHasSearchedOrders] = useState(false);

  // Selected Order & Hydrated Items
  const [activeOrder, setActiveOrder] = useState<IOrder | null>(initialOrder);
  const [isHydratingOrder, setIsHydratingOrder] = useState(false);
  const [returnLines, setReturnLines] = useState<SelectedReturnLine[]>(() =>
    buildReturnLines(initialOrder)
  );

  // Step 2: Barcode Scan Verification for Returned Items
  const [returnBarcodeQuery, setReturnBarcodeQuery] = useState("");
  const [isVerifyingReturnBarcode, setIsVerifyingReturnBarcode] =
    useState(false);
  const [returnScanFeedback, setReturnScanFeedback] = useState<{
    type: "success" | "warning" | "error";
    message: string;
  } | null>(null);
  const [returnCameraOpen, setReturnCameraOpen] = useState(false);

  // Step 3: Replacement Garment Search & Live Branch Inventory
  const [catalogProducts, setCatalogProducts] = useState<IProduct[]>(
    preloadedProducts ?? []
  );
  const [isLoadingProducts, setIsLoadingProducts] = useState(false);
  const [replacementQuery, setReplacementQuery] = useState("");
  const [isLookingUpBarcode, setIsLookingUpBarcode] = useState(false);
  const [replacementScanError, setReplacementScanError] = useState<
    string | null
  >(null);
  const [replacements, setReplacements] = useState<ReplacementLine[]>([]);

  // Settlement & Submission
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("CASH");
  const [refundMethod, setRefundMethod] = useState<PaymentMethod>("CASH");
  const [note, setNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Completed State & Toast
  const [exchangeResult, setExchangeResult] =
    useState<IOrderExchangeResult | null>(null);
  const [successToast, setSuccessToast] = useState<string | null>(null);

  const invoiceInputRef = useRef<HTMLInputElement>(null);
  const returnBarcodeInputRef = useRef<HTMLInputElement>(null);
  const replacementInputRef = useRef<HTMLInputElement>(null);

  const effectiveBranchId = useMemo(() => {
    if (selectedBranchId !== "ALL") return selectedBranchId;
    if (activeOrder?.branchId) return activeOrder.branchId;
    return branches.find((b) => b.type === "STORE")?.id ?? branches[0]?.id ?? "";
  }, [selectedBranchId, activeOrder?.branchId, branches]);

  const effectiveBranch = useMemo(
    () =>
      selectedBranch ??
      branches.find((b) => b.id === effectiveBranchId) ??
      null,
    [selectedBranch, branches, effectiveBranchId]
  );

  const hydrateOrderDetails = useCallback(
    async (baseOrder: IOrder): Promise<IOrder> => {
      let merged = baseOrder;

      if (baseOrder.id) {
        const byIdRes = await getOrderByIdAction(baseOrder.id);
        if (byIdRes.success && byIdRes.data) {
          merged = mergeOrders(merged, normalizeOrderPayload(byIdRes.data));
          if (extractOrderItems(merged).length > 0) {
            return merged;
          }
        }
      }

      if (baseOrder.invoiceNumber?.trim()) {
        const byInvRes = await getOrderByInvoiceAction(baseOrder.invoiceNumber);
        if (byInvRes.success && byInvRes.data) {
          merged = mergeOrders(merged, normalizeOrderPayload(byInvRes.data));
        }
      }

      return merged;
    },
    []
  );

  // Hydrate initialOrder items if opened from OrdersTable where items might be omitted
  useEffect(() => {
    if (!initialOrder) return;
    if (extractOrderItems(initialOrder).length > 0) {
      return;
    }
    let cancelled = false;
    const hydrate = async () => {
      setIsHydratingOrder(true);
      try {
        const hydrated = await hydrateOrderDetails(initialOrder);
        if (!cancelled) {
          setActiveOrder(hydrated);
          setReturnLines(buildReturnLines(hydrated));
        }
      } finally {
        if (!cancelled) setIsHydratingOrder(false);
      }
    };
    void hydrate();
    return () => {
      cancelled = true;
    };
  }, [initialOrder, hydrateOrderDetails]);

  // Load branch products when entering Step 2 or Step 3 if not preloaded
  useEffect(() => {
    if (step !== 2 && step !== 3) return;
    if (catalogProducts.length > 0) return;
    let cancelled = false;
    const loadCatalog = async () => {
      setIsLoadingProducts(true);
      try {
        const res = await getProductsAction({
          branchId: effectiveBranchId || undefined,
        });
        if (!cancelled && res.success && Array.isArray(res.data)) {
          setCatalogProducts(res.data);
        }
      } finally {
        if (!cancelled) setIsLoadingProducts(false);
      }
    };
    void loadCatalog();
    return () => {
      cancelled = true;
    };
  }, [step, catalogProducts.length, effectiveBranchId]);

  // Autofocus search inputs when switching steps
  useEffect(() => {
    if (step === 1) {
      requestAnimationFrame(() => invoiceInputRef.current?.focus());
    } else if (step === 2 && !returnCameraOpen) {
      requestAnimationFrame(() => returnBarcodeInputRef.current?.focus());
    } else if (step === 3) {
      requestAnimationFrame(() => replacementInputRef.current?.focus());
    }
  }, [step, returnCameraOpen]);

  // O(1) barcode/SKU -> variant lookup for resolving hang-tag barcodes to invoice lines
  const catalogBarcodeMap = useMemo(() => {
    const map = new Map<string, { variantId: string; sku: string }>();
    for (const product of catalogProducts) {
      for (const variant of product.variants ?? []) {
        const entry = { variantId: variant.id ?? variant.sku, sku: variant.sku };
        if (variant.barcode) {
          map.set(variant.barcode.trim().toLowerCase(), entry);
        }
        if (variant.sku) {
          map.set(variant.sku.trim().toLowerCase(), entry);
        }
      }
    }
    return map;
  }, [catalogProducts]);

  const verifyAndIncrementReturnBarcode = useCallback(
    async (rawCode: string): Promise<CameraScanResult> => {
      const code = rawCode.trim();
      if (!code) {
        return { ok: false, message: "Empty barcode read." };
      }
      const lower = code.toLowerCase();

      // 1. Direct match against invoice line barcode or SKU
      let matchedLine = returnLines.find(
        (line) =>
          (line.barcode && line.barcode.trim().toLowerCase() === lower) ||
          (line.sku && line.sku.trim().toLowerCase() === lower)
      );

      // 2. Resolve via local catalog barcode map (e.g. hang-tag EAN-13 -> variantId)
      if (!matchedLine) {
        const catalogHit = catalogBarcodeMap.get(lower);
        if (catalogHit) {
          matchedLine = returnLines.find(
            (line) =>
              line.variantId === catalogHit.variantId ||
              (line.sku &&
                line.sku.trim().toLowerCase() ===
                  catalogHit.sku.trim().toLowerCase())
          );
        }
      }

      // 3. Fallback to backend barcode lookup if missing from local catalog
      if (!matchedLine && effectiveBranchId) {
        try {
          const res = await lookupProductByCodeAction(code, effectiveBranchId);
          if (res.success && res.data) {
            const scanned = res.data;
            const scannedVariantId = scanned.variantId ?? scanned.id;
            const scannedSku = scanned.sku?.trim().toLowerCase() ?? "";
            matchedLine = returnLines.find(
              (line) =>
                (scannedVariantId && line.variantId === scannedVariantId) ||
                (scannedSku && line.sku.trim().toLowerCase() === scannedSku)
            );
          }
        } catch {
          // Ignore network errors and fall through to mismatch alert
        }
      }

      if (!matchedLine) {
        playReturnTone("error");
        const invLabel = activeOrder?.invoiceNumber
          ? activeOrder.invoiceNumber.startsWith("#")
            ? activeOrder.invoiceNumber
            : `#${activeOrder.invoiceNumber}`
          : "#";
        setReturnScanFeedback({
          type: "error",
          message: `Item not found on Invoice ${invLabel} — Please verify the tag!`,
        });
        return {
          ok: false,
          message: `Not on Invoice ${invLabel}`,
        };
      }

      if (
        matchedLine.returnableQty <= 0 ||
        (matchedLine.selected &&
          matchedLine.quantity >= matchedLine.returnableQty)
      ) {
        playReturnTone("warning");
        const msg =
          "All purchased units of this item are already selected for return.";
        setReturnScanFeedback({
          type: "warning",
          message: msg,
        });
        return { ok: false, message: msg };
      }

      const nextQty = matchedLine.selected ? matchedLine.quantity + 1 : 1;
      const targetKey = matchedLine.key;
      setReturnLines((prev) =>
        prev.map((line) =>
          line.key === targetKey
            ? {
                ...line,
                selected: true,
                quantity: nextQty,
                verifiedByScan: true,
              }
            : line
        )
      );

      playReturnTone("success");
      if (typeof navigator !== "undefined" && "vibrate" in navigator) {
        try {
          navigator.vibrate(60);
        } catch {
          // Ignore vibration errors
        }
      }

      const itemLabel = matchedLine.size
        ? `${matchedLine.productName} (${matchedLine.size})`
        : matchedLine.productName;
      setReturnScanFeedback({
        type: "success",
        message: `Verified from Invoice • Returning ${nextQty} of ${matchedLine.returnableQty} — ${itemLabel}`,
      });

      return {
        ok: true,
        message: `+1 ${itemLabel} (${nextQty}/${matchedLine.returnableQty})`,
      };
    },
    [activeOrder, catalogBarcodeMap, effectiveBranchId, returnLines]
  );

  const handleReturnBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = returnBarcodeQuery.trim();
    if (!code || isVerifyingReturnBarcode) return;
    setIsVerifyingReturnBarcode(true);
    try {
      await verifyAndIncrementReturnBarcode(code);
      setReturnBarcodeQuery("");
      requestAnimationFrame(() => returnBarcodeInputRef.current?.focus());
    } finally {
      setIsVerifyingReturnBarcode(false);
    }
  };

  const handleSearchOrders = useCallback(
    async (e?: React.FormEvent) => {
      if (e) e.preventDefault();
      const q = invoiceSearch.trim();
      if (!q) {
        setSearchError("Enter an invoice number, receipt barcode, or phone.");
        return;
      }
      setSearchingOrders(true);
      setSearchError(null);
      setHasSearchedOrders(true);
      try {
        const res = await getOrdersAction({ search: q });
        if (res.success && Array.isArray(res.data) && res.data.length > 0) {
          setMatchingOrders(res.data);
        } else {
          // Fallback: if exact invoice number, try direct invoice lookup
          if (q.toUpperCase().startsWith("INV-")) {
            const invRes = await getOrderByInvoiceAction(q);
            if (invRes.success && invRes.data) {
              setMatchingOrders([invRes.data]);
              return;
            }
          }
          setMatchingOrders([]);
          if (!res.success && res.message) {
            setSearchError(res.message);
          }
        }
      } finally {
        setSearchingOrders(false);
      }
    },
    [invoiceSearch]
  );

  const handleSelectOrder = useCallback(
    async (order: IOrder) => {
      const normalized = normalizeOrderPayload(order) ?? order;
      setActiveOrder(normalized);
      setReturnLines(buildReturnLines(normalized));
      setReplacements([]);
      setSubmitError(null);
      setStep(2);

      if (extractOrderItems(normalized).length === 0) {
        setIsHydratingOrder(true);
        try {
          const hydrated = await hydrateOrderDetails(normalized);
          setActiveOrder(hydrated);
          setReturnLines(buildReturnLines(hydrated));
        } finally {
          setIsHydratingOrder(false);
        }
      }
    },
    [hydrateOrderDetails]
  );

  const toggleReturnItem = (key: string) => {
    setReturnLines((prev) =>
      prev.map((line) => {
        if (line.key !== key || line.returnableQty <= 0) return line;
        const nextSelected = !line.selected;
        return {
          ...line,
          selected: nextSelected,
          quantity: nextSelected ? Math.max(1, line.quantity) : 1,
        };
      })
    );
  };

  const updateReturnQty = (key: string, nextQty: number) => {
    setReturnLines((prev) =>
      prev.map((line) => {
        if (line.key !== key) return line;
        const safeMax =
          Number.isFinite(line.returnableQty) && line.returnableQty > 0
            ? line.returnableQty
            : 1;
        const safeNext = Number.isFinite(nextQty) ? nextQty : 1;
        const clamped = Math.max(1, Math.min(safeMax, safeNext));
        return { ...line, selected: true, quantity: clamped };
      })
    );
  };

  const updateReturnCondition = (key: string, condition: ReturnCondition) => {
    setReturnLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, condition } : line))
    );
  };

  const selectedReturnItems = useMemo(
    () => returnLines.filter((l) => l.selected && l.quantity > 0),
    [returnLines]
  );

  const returnedValue = useMemo(
    () =>
      selectedReturnItems.reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0
      ),
    [selectedReturnItems]
  );

  const replacementValue = useMemo(
    () =>
      replacements.reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0
      ),
    [replacements]
  );

  // Positive = customer pays extra; Negative = refund to customer; 0 = even exchange
  const netDifference = replacementValue - returnedValue;

  const addReplacementVariant = useCallback(
    (product: IProduct, variant: IProductVariant) => {
      const variantId = variant.id ?? variant.sku;
      const maxStock = getVariantStockForBranch(variant, effectiveBranchId);
      if (maxStock <= 0) {
        setReplacementScanError(
          `"${product.name}" (${getVariantSize(variant) ?? variant.sku}) is out of stock at this branch.`
        );
        return;
      }
      setReplacementScanError(null);
      setReplacements((prev) => {
        const existing = prev.find((r) => r.variantId === variantId);
        if (existing) {
          if (existing.quantity >= existing.maxStock) {
            setReplacementScanError(
              `Max available stock (${existing.maxStock}) reached for ${existing.sku}.`
            );
            return prev;
          }
          return prev.map((r) =>
            r.variantId === variantId ? { ...r, quantity: r.quantity + 1 } : r
          );
        }
        return [
          ...prev,
          {
            variantId,
            productId: product.id,
            productName: product.name,
            sku: variant.sku,
            size: getVariantSize(variant),
            color: getVariantColor(variant),
            unitPrice: getEffectiveVariantPrice(variant),
            quantity: 1,
            maxStock,
          },
        ];
      });
    },
    [effectiveBranchId]
  );

  const handleReplacementBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = replacementQuery.trim();
    if (!code) return;

    setReplacementScanError(null);
    setIsLookingUpBarcode(true);
    try {
      // 1. Try local catalog match by exact barcode or SKU first for instant response
      const qLower = code.toLowerCase();
      for (const product of catalogProducts) {
        for (const variant of product.variants ?? []) {
          if (
            variant.barcode?.toLowerCase() === qLower ||
            variant.sku.toLowerCase() === qLower
          ) {
            addReplacementVariant(product, variant);
            setReplacementQuery("");
            return;
          }
        }
      }

      // 2. Fallback to backend barcode/SKU lookup
      const res = await lookupProductByCodeAction(code, effectiveBranchId);
      if (res.success && res.data) {
        const scanned = res.data as typeof res.data & {
          availableQty?: number;
          stockQty?: number;
          stock?: number;
        };
        const rawAvail =
          scanned.availableStock ??
          scanned.availableQty ??
          scanned.stockQty ??
          scanned.stock;
        const parsedStock =
          rawAvail !== undefined && rawAvail !== null
            ? Number(rawAvail)
            : Number.NaN;
        if (Number.isFinite(parsedStock) && parsedStock <= 0) {
          setReplacementScanError(
            `"${scanned.productName ?? scanned.sku}" is out of stock at this branch.`
          );
          return;
        }
        const safeMaxStock =
          Number.isFinite(parsedStock) && parsedStock > 0
            ? Math.trunc(parsedStock)
            : 999;
        const selling = Number(scanned.sellingPrice || 0);
        const discount = Number(scanned.discountPrice || 0);
        const price =
          Number.isFinite(discount) && discount > 0 && discount < selling
            ? discount
            : Number.isFinite(selling)
              ? selling
              : 0;

        setReplacements((prev) => {
          const vId = scanned.variantId ?? scanned.id ?? scanned.sku;
          const existing = prev.find((r) => r.variantId === vId);
          if (existing) {
            const limit =
              Number.isFinite(existing.maxStock) && existing.maxStock > 0
                ? existing.maxStock
                : safeMaxStock;
            if (existing.quantity >= limit) return prev;
            return prev.map((r) =>
              r.variantId === vId
                ? { ...r, quantity: (Number(r.quantity) || 1) + 1 }
                : r
            );
          }
          return [
            ...prev,
            {
              variantId: vId,
              productId: scanned.productId,
              productName: scanned.productName ?? scanned.name ?? scanned.sku,
              sku: scanned.sku,
              size: scanned.attributes?.size ?? null,
              color: scanned.attributes?.color ?? null,
              unitPrice: price,
              quantity: 1,
              maxStock: safeMaxStock,
            },
          ];
        });
        setReplacementQuery("");
      } else {
        setReplacementScanError(`No garment found matching "${code}".`);
      }
    } finally {
      setIsLookingUpBarcode(false);
    }
  };

  // Same-garment size suggestions based on returned items
  const sameGarmentSuggestions = useMemo(() => {
    const returnedVariantIds = new Set(
      selectedReturnItems.map((item) => item.variantId)
    );
    const returnedSkus = new Set(
      selectedReturnItems.map((item) => item.sku.toLowerCase())
    );
    const suggestions: Array<{
      product: IProduct;
      variant: IProductVariant;
      stock: number;
    }> = [];

    for (const product of catalogProducts) {
      const matchesProduct = (product.variants ?? []).some(
        (v) =>
          (v.id && returnedVariantIds.has(v.id)) ||
          returnedSkus.has(v.sku.toLowerCase())
      );
      if (!matchesProduct) continue;

      for (const variant of product.variants ?? []) {
        const stock = getVariantStockForBranch(variant, effectiveBranchId);
        if (stock > 0) {
          suggestions.push({ product, variant, stock });
        }
      }
    }
    return suggestions.slice(0, 8);
  }, [catalogProducts, selectedReturnItems, effectiveBranchId]);

  // Filtered live inventory results for Step 3 search
  const filteredCatalogVariants = useMemo(() => {
    const q = replacementQuery.trim().toLowerCase();
    const list: Array<{
      product: IProduct;
      variant: IProductVariant;
      stock: number;
    }> = [];

    for (const product of catalogProducts) {
      for (const variant of product.variants ?? []) {
        const stock = getVariantStockForBranch(variant, effectiveBranchId);
        if (stock <= 0) continue;
        const size = getVariantSize(variant) ?? "";
        const color = getVariantColor(variant) ?? "";
        if (!q) {
          list.push({ product, variant, stock });
          continue;
        }
        const matches =
          product.name.toLowerCase().includes(q) ||
          variant.sku.toLowerCase().includes(q) ||
          (variant.barcode?.toLowerCase().includes(q) ?? false) ||
          size.toLowerCase().includes(q) ||
          color.toLowerCase().includes(q);
        if (matches) {
          list.push({ product, variant, stock });
        }
      }
    }
    return list.slice(0, 18);
  }, [catalogProducts, replacementQuery, effectiveBranchId]);

  const updateReplacementQty = (variantId: string, nextQty: number) => {
    setReplacements((prev) =>
      prev.map((item) => {
        if (item.variantId !== variantId) return item;
        const safeMax =
          Number.isFinite(item.maxStock) && item.maxStock > 0
            ? item.maxStock
            : 999;
        const safeNext = Number.isFinite(nextQty) ? nextQty : 1;
        return {
          ...item,
          quantity: Math.max(1, Math.min(safeMax, safeNext)),
        };
      })
    );
  };

  const removeReplacement = (variantId: string) => {
    setReplacements((prev) => prev.filter((r) => r.variantId !== variantId));
  };

  const handleSubmitExchange = async () => {
    if (!activeOrder || selectedReturnItems.length === 0) return;
    const missingOrderItemId = selectedReturnItems.some(
      (item) => !item.orderItemId
    );
    if (missingOrderItemId) {
      setSubmitError(
        "Missing order item ID for one or more selected items. Please reopen the invoice and try again."
      );
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await exchangeOrderAction(activeOrder.id, {
        branchId: effectiveBranchId || activeOrder.branchId,
        returnItems: selectedReturnItems.map((item) => ({
          orderItemId: item.orderItemId as string,
          variantId: item.variantId,
          quantity: Math.trunc(item.quantity),
          condition: item.condition,
        })),
        replacementItems:
          replacements.length > 0
            ? replacements.map((r) => ({
                variantId: r.variantId,
                quantity: Math.trunc(r.quantity),
              }))
            : undefined,
        paymentMethod:
          netDifference > 0
            ? paymentMethod
            : netDifference < 0
              ? refundMethod
              : undefined,
        note: note.trim() || undefined,
      });

      if (!res.success) {
        setSubmitError(res.message || "Failed to process exchange / return.");
        return;
      }

      setExchangeResult(res.data ?? {});
      const slipLabel =
        replacements.length > 0 ? "Exchange completed" : "Return completed";
      setSuccessToast(
        `${slipLabel} for ${activeOrder.invoiceNumber}. Stock and ledger updated.`
      );
      setStep("DONE");
      onExchangeSuccess?.({
        orderId: activeOrder.id,
        updatedOrder: res.data?.order,
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const slipReference =
    exchangeResult?.exchangeNumber ??
    exchangeResult?.exchangeInvoiceNumber ??
    exchangeResult?.invoiceNumber ??
    `EXC-${activeOrder?.invoiceNumber?.replace(/^INV-/, "") ?? "001"}`;

  const thermalExchangeSlip = activeOrder ? (
    <div className="mx-auto w-[300px] bg-white p-4 font-mono text-[11px] leading-relaxed text-slate-900 shadow-sm print:mx-auto print:w-[80mm] print:p-2 print:shadow-none">
      {/* Store Header */}
      <div className="border-b border-dashed border-slate-400 pb-2 text-center">
        <p className="text-sm font-bold uppercase tracking-wide">
          {siteConfig.appName}
        </p>
        <p className="font-semibold">
          {effectiveBranch?.name || activeOrder.branchName || "Main Branch"}
          {effectiveBranch?.code || activeOrder.branchCode
            ? ` (${effectiveBranch?.code || activeOrder.branchCode})`
            : ""}
        </p>
        {(effectiveBranch?.address || activeOrder.branchAddress) && (
          <p className="text-[10px] text-slate-600">
            {effectiveBranch?.address || activeOrder.branchAddress}
          </p>
        )}
        <p className="mt-1 text-[10px] font-bold uppercase tracking-wider">
          {replacements.length > 0
            ? "GARMENT EXCHANGE SLIP"
            : "GARMENT RETURN SLIP"}
        </p>
      </div>

      {/* Meta */}
      <div className="space-y-0.5 border-b border-dashed border-slate-400 py-2 text-[10px]">
        <div className="flex justify-between">
          <span>Slip Ref:</span>
          <span className="font-bold">{slipReference}</span>
        </div>
        <div className="flex justify-between">
          <span>Orig Invoice:</span>
          <span className="font-semibold">{activeOrder.invoiceNumber}</span>
        </div>
        <div className="flex justify-between">
          <span>Date:</span>
          <span>{new Date().toLocaleString()}</span>
        </div>
        {activeOrder.customerName && (
          <div className="flex justify-between">
            <span>Customer:</span>
            <span>
              {activeOrder.customerName}
              {activeOrder.customerPhone
                ? ` (${activeOrder.customerPhone})`
                : ""}
            </span>
          </div>
        )}
      </div>

      {/* Returned Items */}
      <div className="border-b border-dashed border-slate-400 py-2 text-[10px]">
        <p className="mb-1 font-bold uppercase">Returned Item(s):</p>
        <table className="w-full">
          <tbody>
            {selectedReturnItems.map((item) => (
              <tr key={item.key} className="align-top">
                <td className="py-0.5 pr-1">
                  <div className="font-semibold">
                    {item.productName}
                    {item.size ? ` [${item.size}]` : ""}
                  </div>
                  <div className="text-[9px] text-slate-600">
                    {item.sku} •{" "}
                    {item.condition === "RESELLABLE"
                      ? "Resellable"
                      : "Damaged"}
                  </div>
                </td>
                <td className="py-0.5 text-right">×{item.quantity}</td>
                <td className="py-0.5 text-right font-semibold">
                  -{formatBdt(item.unitPrice * item.quantity)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* New / Replacement Items */}
      {replacements.length > 0 && (
        <div className="border-b border-dashed border-slate-400 py-2 text-[10px]">
          <p className="mb-1 font-bold uppercase">New Item(s):</p>
          <table className="w-full">
            <tbody>
              {replacements.map((item) => (
                <tr key={item.variantId} className="align-top">
                  <td className="py-0.5 pr-1">
                    <div className="font-semibold">
                      {item.productName}
                      {item.size ? ` [${item.size}]` : ""}
                    </div>
                    <div className="text-[9px] text-slate-600">{item.sku}</div>
                  </td>
                  <td className="py-0.5 text-right">×{item.quantity}</td>
                  <td className="py-0.5 text-right font-semibold">
                    {formatBdt(item.unitPrice * item.quantity)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Settlement Summary */}
      <div className="space-y-1 border-b border-dashed border-slate-400 py-2 text-[10px]">
        <div className="flex justify-between">
          <span>Returned Value:</span>
          <span>{formatBdt(returnedValue)}</span>
        </div>
        <div className="flex justify-between">
          <span>Replacement Value:</span>
          <span>{formatBdt(replacementValue)}</span>
        </div>
        <div className="flex justify-between border-t border-slate-300 pt-1 text-xs font-bold">
          <span>
            {netDifference > 0
              ? `NET PAID (${paymentMethod}):`
              : netDifference < 0
                ? `NET REFUNDED (${refundMethod}):`
                : "NET SETTLEMENT:"}
          </span>
          <span>
            {netDifference === 0
              ? "৳0 (EVEN)"
              : formatBdt(Math.abs(netDifference))}
          </span>
        </div>
      </div>

      <div className="pt-2 text-center text-[9px] text-slate-600">
        <p>Thank you for shopping with {siteConfig.appName}!</p>
        <p className="text-slate-500">Keep this slip for your records.</p>
      </div>
    </div>
  ) : null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 backdrop-blur-xs sm:p-4"
        role="dialog"
        aria-modal="true"
        aria-label="Garment Exchange & Return"
        onClick={onClose}
      >
        <div
          className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Modal Header */}
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
                <ArrowLeftRight className="h-4 w-4" />
              </span>
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Garment Exchange &amp; Return
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {step === 1 && "Step 1 of 3 — Find original invoice"}
                  {step === 2 &&
                    "Step 2 of 3 — Select garment(s) to return & condition"}
                  {step === 3 &&
                    "Step 3 of 3 — Pick replacement size / garment & settle"}
                  {step === "DONE" && "Exchange / Return processed"}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close exchange modal"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Stepper Bar */}
          {step !== "DONE" && (
            <div className="grid grid-cols-3 border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold dark:border-slate-800 dark:bg-slate-950/40">
              {[
                { num: 1, label: "1. Find Invoice" },
                { num: 2, label: "2. Return Items" },
                { num: 3, label: "3. Replace & Settle" },
              ].map((s) => {
                const isActive = step === s.num;
                const isDone = typeof step === "number" && step > s.num;
                return (
                  <div
                    key={s.num}
                    className={`flex items-center justify-center gap-1.5 border-b-2 py-2.5 transition-colors ${
                      isActive
                        ? "border-[var(--color-primary)] text-[var(--color-primary)]"
                        : isDone
                          ? "border-emerald-500 text-emerald-600 dark:text-emerald-400"
                          : "border-transparent text-slate-400"
                    }`}
                  >
                    {isDone && <Check className="h-3.5 w-3.5" />}
                    <span>{s.label}</span>
                  </div>
                );
              })}
            </div>
          )}

          {/* Modal Body */}
          <div className="flex-1 overflow-y-auto p-5">
            {/* STEP 1: FIND INVOICE */}
            {step === 1 && (
              <div className="space-y-4">
                <form
                  onSubmit={handleSearchOrders}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <div className="relative flex-1">
                    <Barcode className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      ref={invoiceInputRef}
                      type="text"
                      value={invoiceSearch}
                      onChange={(e) => setInvoiceSearch(e.target.value)}
                      placeholder="Scan receipt barcode, enter INV-... or customer phone..."
                      className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={searchingOrders}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
                  >
                    {searchingOrders ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Search className="h-4 w-4" />
                    )}
                    Find Invoice
                  </button>
                </form>

                {searchError && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{searchError}</span>
                  </div>
                )}

                {hasSearchedOrders &&
                  !searchingOrders &&
                  matchingOrders.length === 0 &&
                  !searchError && (
                    <div className="rounded-xl border border-dashed border-slate-200 py-10 text-center dark:border-slate-700">
                      <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">
                        No matching invoices found
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Check the invoice number (INV-...) or customer phone and
                        try again.
                      </p>
                    </div>
                  )}

                {matchingOrders.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Matching Orders ({matchingOrders.length})
                    </p>
                    <div className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                      {matchingOrders.map((order) => {
                        const itemsCount = Array.isArray(order.items)
                          ? order.items.reduce(
                              (sum, i) => sum + Number(i.quantity || 0),
                              0
                            )
                          : 0;
                        const itemsSummary = Array.isArray(order.items)
                          ? order.items
                              .slice(0, 2)
                              .map(
                                (i) =>
                                  `${i.productName}${i.size ? ` (${i.size})` : ""} ×${i.quantity}`
                              )
                              .join(", ")
                          : "";

                        return (
                          <button
                            key={order.id}
                            type="button"
                            onClick={() => void handleSelectOrder(order)}
                            className="flex w-full items-center justify-between gap-3 bg-white px-4 py-3 text-left transition-colors hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/70"
                          >
                            <div className="min-w-0 flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono text-xs font-bold text-slate-900 dark:text-white">
                                  {order.invoiceNumber}
                                </span>
                                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                                  {order.status}
                                </span>
                                <span className="text-[11px] text-slate-500">
                                  {new Date(order.createdAt).toLocaleString()}
                                </span>
                              </div>
                              <p className="truncate text-xs text-slate-600 dark:text-slate-300">
                                {order.customerName || "Walk-in Customer"}
                                {order.customerPhone
                                  ? ` • ${order.customerPhone}`
                                  : ""}
                                {itemsSummary
                                  ? ` — ${itemsSummary}${
                                      (order.items?.length ?? 0) > 2
                                        ? ` +${(order.items?.length ?? 0) - 2} more`
                                        : ""
                                    }`
                                  : itemsCount > 0
                                    ? ` — ${itemsCount} item(s)`
                                    : ""}
                              </p>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-sm font-bold text-slate-900 dark:text-white">
                                {formatBdt(order.grandTotal)}
                              </span>
                              <ArrowRight className="h-4 w-4 text-slate-400" />
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* STEP 2: SELECT GARMENTS TO RETURN & CONDITION */}
            {step === 2 && activeOrder && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="text-xs">
                    <span className="font-mono font-bold text-slate-900 dark:text-white">
                      {activeOrder.invoiceNumber}
                    </span>
                    <span className="mx-2 text-slate-300 dark:text-slate-700">
                      |
                    </span>
                    <span className="text-slate-600 dark:text-slate-300">
                      {activeOrder.customerName || "Walk-in Customer"}
                    </span>
                    {activeOrder.customerPhone && (
                      <span className="ml-1 text-slate-500">
                        ({activeOrder.customerPhone})
                      </span>
                    )}
                  </div>
                  {!initialOrder && (
                    <button
                      type="button"
                      onClick={() => {
                        setReturnScanFeedback(null);
                        setReturnBarcodeQuery("");
                        setStep(1);
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-primary)] hover:underline"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Change Invoice
                    </button>
                  )}
                </div>

                {/* Barcode Scan Verification Bar (Hardware Scanner + Mobile Camera) */}
                {!isHydratingOrder && returnLines.length > 0 && (
                  <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                    <form
                      onSubmit={(e) => void handleReturnBarcodeSubmit(e)}
                      className="flex items-center gap-2"
                    >
                      <div className="relative flex-1">
                        <Barcode className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          ref={returnBarcodeInputRef}
                          type="text"
                          value={returnBarcodeQuery}
                          onChange={(e) => setReturnBarcodeQuery(e.target.value)}
                          placeholder="Scan Returned Item Barcode or SKU..."
                          className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={
                          isVerifyingReturnBarcode || !returnBarcodeQuery.trim()
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-700 dark:hover:bg-slate-600"
                      >
                        {isVerifyingReturnBarcode ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          "Verify"
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => setReturnCameraOpen(true)}
                        title="Scan returned item with camera"
                        aria-label="Scan returned item with camera"
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Camera className="h-4 w-4 text-[var(--color-primary)]" />
                        <span className="hidden sm:inline">Camera</span>
                      </button>
                    </form>

                    {returnScanFeedback && (
                      <div
                        role="alert"
                        className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold ${
                          returnScanFeedback.type === "success"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : returnScanFeedback.type === "warning"
                              ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800/70 dark:bg-amber-950/60 dark:text-amber-300"
                              : "border-red-200 bg-red-50 text-red-700 dark:border-red-800/70 dark:bg-red-950/60 dark:text-red-300"
                        }`}
                      >
                        {returnScanFeedback.type === "success" ? (
                          <CheckCircle2 className="h-4 w-4 shrink-0" />
                        ) : (
                          <AlertTriangle className="h-4 w-4 shrink-0" />
                        )}
                        <span className="flex-1">{returnScanFeedback.message}</span>
                      </div>
                    )}
                  </div>
                )}

                {isHydratingOrder ? (
                  <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading invoice items...
                  </div>
                ) : returnLines.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-slate-200 py-8 text-center text-xs text-slate-500 dark:border-slate-700">
                    No line items found on this invoice.
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {returnLines.map((line) => {
                      const disabled = line.returnableQty <= 0;
                      return (
                        <div
                          key={line.key}
                          className={`rounded-xl border p-3.5 transition-colors ${
                            line.verifiedByScan && line.selected
                              ? "border-emerald-400 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30"
                              : line.selected
                                ? "border-[var(--color-primary)] bg-[var(--color-primary)]/5"
                                : "border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900"
                          } ${disabled ? "opacity-55" : ""}`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <label className="flex cursor-pointer items-start gap-3">
                              <input
                                type="checkbox"
                                checked={line.selected}
                                disabled={disabled}
                                onChange={() => toggleReturnItem(line.key)}
                                className="mt-1 h-4 w-4 rounded border-slate-300 accent-[var(--color-primary)]"
                              />
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                    {line.productName}
                                  </span>
                                  {line.size && (
                                    <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                      {line.size}
                                    </span>
                                  )}
                                  {line.color && (
                                    <span className="text-[11px] text-slate-500">
                                      {line.color}
                                    </span>
                                  )}
                                  {line.verifiedByScan && line.selected && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800 dark:bg-emerald-900/70 dark:text-emerald-200">
                                      <CheckCircle2 className="h-3 w-3" />
                                      Verified from Invoice • Returning{" "}
                                      {line.quantity} of {line.returnableQty}
                                    </span>
                                  )}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                                  <span className="font-mono">{line.sku}</span>
                                  <span>•</span>
                                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                                    {formatBdt(line.unitPrice)}
                                  </span>
                                  <span>•</span>
                                  <span>
                                    Purchased: {line.purchasedQty} • Returned:{" "}
                                    {line.alreadyReturnedQty}
                                  </span>
                                </div>
                              </div>
                            </label>

                            {line.selected && (
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateReturnQty(line.key, line.quantity - 1)
                                  }
                                  disabled={line.quantity <= 1}
                                  aria-label="Decrease return quantity"
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                  <Minus className="h-3.5 w-3.5" />
                                </button>
                                <span className="w-8 text-center text-xs font-bold">
                                  {line.quantity}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateReturnQty(line.key, line.quantity + 1)
                                  }
                                  disabled={line.quantity >= line.returnableQty}
                                  aria-label="Increase return quantity"
                                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            )}
                          </div>

                          {line.selected && (
                            <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-2.5 pl-7 dark:border-slate-800">
                              <span className="text-[11px] font-semibold text-slate-500">
                                Condition:
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateReturnCondition(line.key, "RESELLABLE")
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  line.condition === "RESELLABLE"
                                    ? "border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                              >
                                <PackageCheck className="h-3.5 w-3.5" />
                                Resellable (Add back to stock)
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  updateReturnCondition(line.key, "DAMAGED")
                                }
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                                  line.condition === "DAMAGED"
                                    ? "border-red-300 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-300"
                                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                              >
                                <PackageX className="h-3.5 w-3.5" />
                                Damaged / Defective
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* STEP 3: PICK REPLACEMENT SIZE / GARMENT & SETTLEMENT */}
            {step === 3 && activeOrder && (
              <div className="space-y-4">
                {/* Barcode / Garment Search */}
                <form
                  onSubmit={handleReplacementBarcodeSubmit}
                  className="space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Scan Replacement Size / Garment{" "}
                      <span className="font-normal text-slate-400">
                        (Optional — leave empty for pure return)
                      </span>
                    </label>
                    {effectiveBranch && (
                      <span className="text-[11px] font-medium text-slate-500">
                        Branch: {effectiveBranch.name} ({effectiveBranch.code})
                      </span>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Barcode className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        ref={replacementInputRef}
                        type="text"
                        value={replacementQuery}
                        onChange={(e) => setReplacementQuery(e.target.value)}
                        placeholder="Scan replacement barcode (e.g. Size L) or search garment name / SKU..."
                        className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={isLookingUpBarcode}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      {isLookingUpBarcode ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Search className="h-3.5 w-3.5" />
                      )}
                      Scan / Add
                    </button>
                  </div>
                </form>

                {replacementScanError && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{replacementScanError}</span>
                  </div>
                )}

                {/* Quick Size-Swap Strip */}
                {sameGarmentSuggestions.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/40">
                    <div className="mb-2 flex items-center gap-1.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      <Sparkles className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                      Quick Size Exchange (In-Stock Variants)
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {sameGarmentSuggestions.map(({ product, variant, stock }) => {
                        const size = getVariantSize(variant);
                        const color = getVariantColor(variant);
                        return (
                          <button
                            key={variant.id ?? variant.sku}
                            type="button"
                            onClick={() => addReplacementVariant(product, variant)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <span>{product.name}</span>
                            {size && (
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 font-bold dark:bg-slate-700">
                                {size}
                              </span>
                            )}
                            {color && (
                              <span className="text-slate-400">{color}</span>
                            )}
                            <span className="text-emerald-600 dark:text-emerald-400">
                              ({stock})
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Live Branch Inventory Picker */}
                {isLoadingProducts ? (
                  <div className="flex items-center justify-center gap-2 py-4 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Loading branch inventory...
                  </div>
                ) : (
                  filteredCatalogVariants.length > 0 && (
                    <div className="max-h-44 overflow-y-auto rounded-xl border border-slate-200 dark:border-slate-800">
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {filteredCatalogVariants.map(
                          ({ product, variant, stock }) => {
                            const size = getVariantSize(variant);
                            const color = getVariantColor(variant);
                            const price = getEffectiveVariantPrice(variant);
                            return (
                              <button
                                key={variant.id ?? variant.sku}
                                type="button"
                                onClick={() =>
                                  addReplacementVariant(product, variant)
                                }
                                className="flex w-full items-center justify-between gap-2 bg-white px-3.5 py-2 text-left text-xs hover:bg-slate-50 dark:bg-slate-900 dark:hover:bg-slate-800/70"
                              >
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                      {product.name}
                                    </span>
                                    {size && (
                                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                                        {size}
                                      </span>
                                    )}
                                    {color && (
                                      <span className="text-[11px] text-slate-400">
                                        {color}
                                      </span>
                                    )}
                                  </div>
                                  <p className="font-mono text-[10px] text-slate-400">
                                    {variant.sku} • Stock: {stock}
                                  </p>
                                </div>
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-slate-900 dark:text-white">
                                    {formatBdt(price)}
                                  </span>
                                  <Plus className="h-3.5 w-3.5 text-[var(--color-primary)]" />
                                </div>
                              </button>
                            );
                          }
                        )}
                      </div>
                    </div>
                  )
                )}

                {/* Selected Replacement Items */}
                {replacements.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Replacement Garment(s) ({replacements.length})
                    </p>
                    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
                      {replacements.map((item) => (
                        <div
                          key={item.variantId}
                          className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                                {item.productName}
                              </span>
                              {item.size && (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold dark:bg-slate-800">
                                  {item.size}
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-500">
                              {item.sku} • {formatBdt(item.unitPrice)} each
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                updateReplacementQty(
                                  item.variantId,
                                  item.quantity - 1
                                )
                              }
                              disabled={item.quantity <= 1}
                              className="rounded border border-slate-200 p-1 disabled:opacity-40 dark:border-slate-700"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="w-6 text-center font-bold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                updateReplacementQty(
                                  item.variantId,
                                  item.quantity + 1
                                )
                              }
                              disabled={item.quantity >= item.maxStock}
                              className="rounded border border-slate-200 p-1 disabled:opacity-40 dark:border-slate-700"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                            <span className="w-16 text-right font-bold">
                              {formatBdt(item.unitPrice * item.quantity)}
                            </span>
                            <button
                              type="button"
                              onClick={() => removeReplacement(item.variantId)}
                              aria-label={`Remove ${item.productName}`}
                              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Settlement Summary Card */}
                <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950/50">
                  <div className="space-y-1.5 text-xs">
                    <div className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>Returned Value</span>
                      <span className="font-semibold">
                        {formatBdt(returnedValue)}
                      </span>
                    </div>
                    <div className="flex justify-between text-slate-600 dark:text-slate-300">
                      <span>Replacement Value</span>
                      <span className="font-semibold">
                        {formatBdt(replacementValue)}
                      </span>
                    </div>
                  </div>

                  {/* Highlighted Settlement Banner */}
                  {netDifference === 0 && (
                    <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                      ৳0 — Even Size Exchange (No payment needed)
                    </div>
                  )}

                  {netDifference > 0 && (
                    <div className="space-y-2.5 rounded-xl border border-blue-300 bg-blue-50 p-3.5 dark:border-blue-800 dark:bg-blue-950/50">
                      <div className="flex items-center justify-between text-xs font-bold text-blue-800 dark:text-blue-200">
                        <span>Customer Pays:</span>
                        <span className="text-sm">
                          {formatBdt(netDifference)}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300">
                          Payment Method:
                        </span>
                        {SETTLEMENT_METHODS.map((m) => (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => setPaymentMethod(m.value)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              paymentMethod === m.value
                                ? "bg-blue-600 text-white"
                                : "border border-blue-200 bg-white text-blue-700 hover:bg-blue-100 dark:border-blue-800 dark:bg-slate-900 dark:text-blue-300"
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {netDifference < 0 && (
                    <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50 p-3.5 dark:border-amber-800 dark:bg-amber-950/50">
                      <div className="flex items-center justify-between text-xs font-bold text-amber-900 dark:text-amber-200">
                        <span>Refund to Customer:</span>
                        <span className="text-sm">
                          {formatBdt(Math.abs(netDifference))}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="mr-1 text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                          Refund Method:
                        </span>
                        {SETTLEMENT_METHODS.map((m) => (
                          <button
                            key={m.value}
                            type="button"
                            onClick={() => setRefundMethod(m.value)}
                            className={`rounded-lg px-2.5 py-1 text-[11px] font-bold transition-colors ${
                              refundMethod === m.value
                                ? "bg-amber-600 text-white"
                                : "border border-amber-200 bg-white text-amber-800 hover:bg-amber-100 dark:border-amber-800 dark:bg-slate-900 dark:text-amber-300"
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Optional note (e.g., Size exchange M to L)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                {submitError && (
                  <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{submitError}</span>
                  </div>
                )}
              </div>
            )}

            {/* STEP DONE: SUCCESS + THERMAL EXCHANGE SLIP PREVIEW */}
            {step === "DONE" && activeOrder && (
              <div className="space-y-4">
                <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {successToast ||
                      "Exchange / Return processed successfully."}
                  </span>
                </div>

                <div className="rounded-xl bg-slate-100 p-4 dark:bg-slate-950">
                  {thermalExchangeSlip}
                </div>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="flex items-center justify-between gap-2 border-t border-slate-200 px-5 py-3.5 dark:border-slate-800">
            {step === 1 && (
              <>
                <span className="text-[11px] text-slate-400">
                  Supports Invoice #, Receipt Barcode, or Phone
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
              </>
            )}

            {step === 2 && (
              <>
                <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Selected: {selectedReturnItems.length} line(s) •{" "}
                  <span className="font-bold text-slate-900 dark:text-white">
                    {formatBdt(returnedValue)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={onClose}
                    className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={selectedReturnItems.length === 0}
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
                  >
                    Next: Replacement / Settle
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </>
            )}

            {step === 3 && (
              <>
                <button
                  type="button"
                  onClick={() => setStep(2)}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
                <button
                  type="button"
                  disabled={isSubmitting || selectedReturnItems.length === 0}
                  onClick={() => void handleSubmitExchange()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-5 py-2 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  {isSubmitting
                    ? "Processing..."
                    : replacements.length > 0
                      ? "Confirm Exchange"
                      : "Confirm Return"}
                </button>
              </>
            )}

            {step === "DONE" && (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  Done
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-primary)] px-5 py-2 text-xs font-bold text-white shadow-xs hover:opacity-90"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print Exchange Slip
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Success Floating Toast */}
      {successToast && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-[60] flex max-w-sm items-center gap-2.5 rounded-xl border border-emerald-300 bg-emerald-600 px-4 py-3 text-xs font-semibold text-white shadow-lg"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="flex-1">{successToast}</span>
          <button
            type="button"
            onClick={() => setSuccessToast(null)}
            aria-label="Dismiss success notification"
            className="rounded p-0.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* 80mm Thermal Exchange Slip Print Portal */}
      {step === "DONE" && thermalExchangeSlip && (
        <PrintPortal>{thermalExchangeSlip}</PrintPortal>
      )}

      {/* Mobile Camera Barcode Scanner for Return Verification */}
      {returnCameraOpen && (
        <CameraBarcodeScannerModal
          isOpen={returnCameraOpen}
          onClose={() => setReturnCameraOpen(false)}
          onScanCode={verifyAndIncrementReturnBarcode}
        />
      )}
    </>
  );
}
