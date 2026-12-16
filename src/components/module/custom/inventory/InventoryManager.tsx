"use client";

import React, { useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  History,
  Layers,
  PackageCheck,
  Plus,
  Printer,
  Send,
  SlidersHorizontal,
  X,
  XCircle,
} from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import { useBranch } from "../../../../context/BranchContext";
import type {
  IProduct,
  IProductVariant,
} from "../../../../services/commerce/catalog.service";
import {
  createInventoryMovementAction,
  getInventoryAction,
  getInventoryLedgerAction,
  type IInventoryItem,
  type IStockMovement,
  type StockMovementType,
} from "../../../../services/commerce/inventory.service";
import {
  cancelTransferAction,
  createTransferAction,
  dispatchTransferAction,
  getTransfersAction,
  receiveTransferAction,
  type IStockTransfer,
} from "../../../../services/commerce/transfer.service";
import { useCachedData } from "../../../../hooks/useCachedData";
import {
  CACHE_KEYS,
  DEFAULT_STALE_TIMES,
  invalidateCache,
} from "../../../../lib/client-cache";
import { DataTable, type IDataTableColumn } from "../../../common/table/DataTable";

const BarcodeStickerModal = dynamic(
  () =>
    import("../products/BarcodeStickerModal").then(
      (m) => m.BarcodeStickerModal
    ),
  { ssr: false }
);

export interface InventoryManagerProps {
  initialInventory: IInventoryItem[];
  initialTransfers: IStockTransfer[];
  initialProducts?: IProduct[];
}

export function InventoryManager({
  initialInventory,
  initialTransfers,
  initialProducts = [],
}: InventoryManagerProps) {
  const { selectedBranchId, branches, selectedBranch } = useBranch();

  const getPhysicalStock = (item: IInventoryItem): number =>
    Number(item.stockQty ?? item.physicalStock ?? 0);

  const getReservedStock = (item: IInventoryItem): number =>
    Number(item.reservedQty ?? item.reservedStock ?? 0);

  const getAvailableStock = (item: IInventoryItem): number => {
    const raw =
      item.availableQty ??
      item.availableStock ??
      getPhysicalStock(item) - getReservedStock(item);
    return Number(raw || 0);
  };

  const getProductName = (item: IInventoryItem): string =>
    item.variant?.product?.name || item.productName || "Unnamed Product";

  const getVariantLabel = (item: IInventoryItem): string =>
    item.variant?.name ||
    item.variant?.attributes?.size ||
    item.attributes?.size ||
    item.size ||
    "";

  const getSku = (item: IInventoryItem): string =>
    item.variant?.sku || item.sku || "—";

  const getBarcode = (item: IInventoryItem): string =>
    item.variant?.barcode || item.barcode || "";

  const getBranchLabel = (item: IInventoryItem): { name: string; code?: string } => {
    if (item.branch?.name) {
      return { name: item.branch.name, code: item.branch.code };
    }
    const matched = branches.find((b) => b.id === item.branchId);
    if (matched) {
      return { name: matched.name, code: matched.code };
    }
    if (item.branchName) {
      return { name: item.branchName, code: item.branchCode };
    }
    return { name: "Branch", code: item.branchCode };
  };

  const [activeTab, setActiveTab] = useState<"MATRIX" | "TRANSFERS">("MATRIX");
  const { data: inventory, mutate: mutateInventory } = useCachedData<
    IInventoryItem[]
  >({
    cacheKey: CACHE_KEYS.inventory("ALL"),
    initialData: initialInventory,
    staleTime: DEFAULT_STALE_TIMES.operational,
    fetcher: async () => {
      const res = await getInventoryAction();
      return res.success && Array.isArray(res.data) ? res.data : null;
    },
  });
  const { data: transfers, mutate: mutateTransfers } = useCachedData<
    IStockTransfer[]
  >({
    cacheKey: CACHE_KEYS.transfers,
    initialData: initialTransfers,
    staleTime: DEFAULT_STALE_TIMES.operational,
    fetcher: async () => {
      const res = await getTransfersAction();
      return res.success && Array.isArray(res.data) ? res.data : null;
    },
  });
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Stock-In / Adjust Modal State
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustBranchId, setAdjustBranchId] = useState("");
  const [adjustVariantId, setAdjustVariantId] = useState("");
  const [adjustType, setAdjustType] = useState<StockMovementType>("PURCHASE");
  const [adjustQty, setAdjustQty] = useState("1");
  const [adjustNote, setAdjustNote] = useState("");
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [isAdjusting, setIsAdjusting] = useState(false);

  // Quick Size-Wise Stock-In Modal State
  const [sizeStockModalOpen, setSizeStockModalOpen] = useState(false);
  const [sizeStockBranchId, setSizeStockBranchId] = useState("");
  const [sizeStockProductId, setSizeStockProductId] = useState("");
  const [sizeQuantities, setSizeQuantities] = useState<Record<string, string>>(
    {}
  );
  const [sizeStockNote, setSizeStockNote] = useState("");
  const [sizeStockError, setSizeStockError] = useState<string | null>(null);
  const [isSavingSizeStock, setIsSavingSizeStock] = useState(false);

  // Inter-Branch Transfer Modal State
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [fromBranchId, setFromBranchId] = useState("");
  const [toBranchId, setToBranchId] = useState("");
  const [transferVariantId, setTransferVariantId] = useState("");
  const [transferQty, setTransferQty] = useState("1");
  const [transferNote, setTransferNote] = useState("");
  const [transferError, setTransferError] = useState<string | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const [actionTransferId, setActionTransferId] = useState<string | null>(null);

  // Stock Movement Ledger Drawer State
  const [ledgerItem, setLedgerItem] = useState<IInventoryItem | null>(null);
  const [movements, setMovements] = useState<IStockMovement[]>([]);
  const [isLoadingLedger, setIsLoadingLedger] = useState(false);

  // Print Barcode Stickers Modal State
  const [printTarget, setPrintTarget] = useState<{
    productName: string;
    variantLabel: string;
    sku: string;
    barcode: string;
    price: number;
    defaultQty: number;
    defaultStoreName: string;
  } | null>(null);

  const variantLookup = useMemo(() => {
    const byId = new Map<
      string,
      { product: IProduct; variant: IProductVariant }
    >();
    const bySku = new Map<
      string,
      { product: IProduct; variant: IProductVariant }
    >();
    for (const product of initialProducts) {
      for (const variant of product.variants ?? []) {
        if (variant.id) byId.set(variant.id, { product, variant });
        if (variant.sku) bySku.set(variant.sku, { product, variant });
      }
    }
    return { byId, bySku };
  }, [initialProducts]);

  const openPrintBarcodeModal = (item: IInventoryItem) => {
    const sku = getSku(item);
    const match =
      variantLookup.byId.get(item.variantId) ?? variantLookup.bySku.get(sku);
    const productName = getProductName(item);
    const rawVariantLabel = getVariantLabel(item);
    const color =
      item.color || match?.variant.color || match?.variant.attributes?.color;
    const size =
      item.size || match?.variant.size || match?.variant.attributes?.size;
    const variantLabel =
      color && size && !rawVariantLabel.includes("/")
        ? `${color} / ${size}`
        : rawVariantLabel || [color, size].filter(Boolean).join(" / ");
    const barcode = getBarcode(item) || match?.variant.barcode || sku;
    const sellingPrice = Number(match?.variant.sellingPrice ?? 0);
    const discountPrice = Number(match?.variant.discountPrice ?? 0);
    const price =
      discountPrice > 0 && discountPrice < sellingPrice
        ? discountPrice
        : sellingPrice;
    const branchLabel = getBranchLabel(item);
    const defaultStoreName =
      branchLabel.name && branchLabel.name !== "Branch"
        ? branchLabel.name
        : selectedBranch?.name || siteConfig.appName;

    setPrintTarget({
      productName,
      variantLabel,
      sku,
      barcode,
      price,
      defaultQty: Math.max(1, getPhysicalStock(item)),
      defaultStoreName,
    });
  };

  const refreshData = async () => {
    const [invRes, trRes] = await Promise.all([
      getInventoryAction(),
      getTransfersAction(),
    ]);
    if (invRes.success && Array.isArray(invRes.data)) {
      mutateInventory(invRes.data);
    }
    if (trRes.success && Array.isArray(trRes.data)) {
      mutateTransfers(trRes.data);
    }
    invalidateCache("pos:products:");
    invalidateCache(CACHE_KEYS.products);
    invalidateCache("dead-stock:");
  };

  const filteredInventory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (selectedBranchId !== "ALL" && item.branchId !== selectedBranchId) {
        return false;
      }
      const available = getAvailableStock(item);
      const threshold = Number(item.lowStockAlert ?? item.lowStockThreshold ?? 5);
      const isLow = available <= threshold;
      if (lowStockOnly && !isLow) return false;
      if (!q) return true;
      const b = getBranchLabel(item);
      return (
        getProductName(item).toLowerCase().includes(q) ||
        getVariantLabel(item).toLowerCase().includes(q) ||
        getSku(item).toLowerCase().includes(q) ||
        getBarcode(item).toLowerCase().includes(q) ||
        b.name.toLowerCase().includes(q) ||
        (b.code?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [inventory, selectedBranchId, lowStockOnly, search, branches]);

  const filteredTransfers = useMemo(() => {
    return transfers.filter((tr) => {
      if (selectedBranchId === "ALL") return true;
      return (
        tr.fromBranchId === selectedBranchId ||
        tr.toBranchId === selectedBranchId
      );
    });
  }, [transfers, selectedBranchId]);

  const summary = useMemo(() => {
    return filteredInventory.reduce(
      (acc, item) => {
        const physical = getPhysicalStock(item);
        const reserved = getReservedStock(item);
        const available = getAvailableStock(item);
        const threshold = Number(item.lowStockAlert ?? item.lowStockThreshold ?? 5);
        acc.totalPhysical += physical;
        acc.totalReserved += reserved;
        acc.totalAvailable += available;
        if (available <= threshold) {
          acc.lowStockCount += 1;
        }
        return acc;
      },
      {
        totalPhysical: 0,
        totalReserved: 0,
        totalAvailable: 0,
        lowStockCount: 0,
      }
    );
  }, [filteredInventory]);

  const uniqueVariants = useMemo(() => {
    const map = new Map<
      string,
      { variantId: string; label: string; sku: string }
    >();
    for (const item of inventory) {
      if (!map.has(item.variantId)) {
        const pName = getProductName(item);
        const vLabel = getVariantLabel(item);
        map.set(item.variantId, {
          variantId: item.variantId,
          label: `${pName}${vLabel ? ` (${vLabel})` : ""}`,
          sku: getSku(item),
        });
      }
    }
    for (const prod of initialProducts) {
      for (const v of prod.variants ?? []) {
        const vId = v.id ?? "";
        if (vId && !map.has(vId)) {
          const vLabel = v.attributes?.size ?? v.size ?? v.name ?? "";
          map.set(vId, {
            variantId: vId,
            label: `${prod.name}${vLabel ? ` (${vLabel})` : ""}`,
            sku: v.sku,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [inventory, initialProducts]);

  const selectedSizeProduct = useMemo(
    () =>
      initialProducts.find((p) => p.id === sizeStockProductId) ??
      initialProducts[0] ??
      null,
    [initialProducts, sizeStockProductId]
  );

  const openSizeStockModal = () => {
    setSizeStockBranchId(
      selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id ?? ""
    );
    const firstProd = initialProducts[0];
    setSizeStockProductId(firstProd?.id ?? "");
    setSizeQuantities({});
    setSizeStockNote("");
    setSizeStockError(null);
    setSizeStockModalOpen(true);
  };

  const handleSizeStockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sizeStockBranchId || !selectedSizeProduct) {
      setSizeStockError("Select a branch and garment.");
      return;
    }

    const entries = (selectedSizeProduct.variants ?? [])
      .map((v) => ({
        variantId: v.id ?? "",
        qty: Math.trunc(Number(sizeQuantities[v.id ?? v.sku] || 0)),
      }))
      .filter((entry) => entry.variantId && entry.qty > 0);

    if (entries.length === 0) {
      setSizeStockError("Enter a quantity greater than 0 for at least one size.");
      return;
    }

    setIsSavingSizeStock(true);
    setSizeStockError(null);
    try {
      for (const entry of entries) {
        const res = await createInventoryMovementAction({
          branchId: sizeStockBranchId,
          variantId: entry.variantId,
          type: "PURCHASE",
          quantity: entry.qty,
          note: sizeStockNote.trim() || "Size-wise stock-in",
        });
        if (!res.success) {
          setSizeStockError(
            res.message || "Failed to record stock movement for a size."
          );
          return;
        }
      }
      setSizeStockModalOpen(false);
      await refreshData();
    } finally {
      setIsSavingSizeStock(false);
    }
  };

  const openAdjustModal = (item?: IInventoryItem) => {
    setAdjustBranchId(
      item?.branchId ??
        (selectedBranchId !== "ALL"
          ? selectedBranchId
          : branches[0]?.id ?? "")
    );
    setAdjustVariantId(
      item?.variantId ?? uniqueVariants[0]?.variantId ?? ""
    );
    setAdjustType("PURCHASE");
    setAdjustQty("1");
    setAdjustNote("");
    setAdjustError(null);
    setAdjustModalOpen(true);
  };

  const openTransferModal = (item?: IInventoryItem) => {
    const defaultFrom =
      item?.branchId ??
      (selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id ?? "");
    const defaultTo = branches.find((b) => b.id !== defaultFrom)?.id ?? "";
    setFromBranchId(defaultFrom);
    setToBranchId(defaultTo);
    setTransferVariantId(
      item?.variantId ?? uniqueVariants[0]?.variantId ?? ""
    );
    setTransferQty("1");
    setTransferNote("");
    setTransferError(null);
    setTransferModalOpen(true);
  };

  const openLedgerDrawer = async (item: IInventoryItem) => {
    setLedgerItem(item);
    setMovements([]);
    setIsLoadingLedger(true);
    try {
      const res = await getInventoryLedgerAction(item.variantId, item.branchId);
      if (res.success && Array.isArray(res.data)) {
        setMovements(res.data);
      }
    } finally {
      setIsLoadingLedger(false);
    }
  };

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustBranchId || !adjustVariantId) {
      setAdjustError("Branch and variant are required.");
      return;
    }
    let qty = Math.trunc(Number(adjustQty));
    if (!Number.isFinite(qty) || qty === 0) {
      setAdjustError("Quantity must be a non-zero integer.");
      return;
    }
    // Deductions like DAMAGE should be negative integer
    if (adjustType === "DAMAGE" && qty > 0) {
      qty = -qty;
    }

    setIsAdjusting(true);
    setAdjustError(null);
    try {
      const res = await createInventoryMovementAction({
        branchId: adjustBranchId,
        variantId: adjustVariantId,
        type: adjustType,
        quantity: qty,
        note: adjustNote.trim() || undefined,
      });
      if (!res.success) {
        setAdjustError(res.message || "Failed to record inventory movement.");
        return;
      }
      setAdjustModalOpen(false);
      await refreshData();
    } finally {
      setIsAdjusting(false);
    }
  };

  const handleTransferSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromBranchId || !toBranchId || !transferVariantId) {
      setTransferError("Source, destination, and variant are required.");
      return;
    }
    if (fromBranchId === toBranchId) {
      setTransferError("Source and destination branches must be different.");
      return;
    }
    const qty = Math.trunc(Number(transferQty));
    if (!Number.isFinite(qty) || qty <= 0) {
      setTransferError("Transfer quantity must be greater than 0.");
      return;
    }

    setIsTransferring(true);
    setTransferError(null);
    try {
      const res = await createTransferAction({
        fromBranchId,
        toBranchId,
        note: transferNote.trim() || undefined,
        items: [{ variantId: transferVariantId, quantity: qty }],
      });
      if (!res.success) {
        setTransferError(res.message || "Failed to create transfer.");
        return;
      }
      setTransferModalOpen(false);
      setActiveTab("TRANSFERS");
      await refreshData();
    } finally {
      setIsTransferring(false);
    }
  };

  const handleTransferAction = async (
    transferId: string,
    action: "dispatch" | "receive" | "cancel"
  ) => {
    setActionTransferId(transferId);
    try {
      const res =
        action === "dispatch"
          ? await dispatchTransferAction(transferId)
          : action === "receive"
            ? await receiveTransferAction(transferId)
            : await cancelTransferAction(transferId);
      if (res.success) {
        await refreshData();
      }
    } finally {
      setActionTransferId(null);
    }
  };

  const matrixColumns: IDataTableColumn<IInventoryItem>[] = [
    {
      header: "Product & Variant",
      cell: (row) => {
        const pName = getProductName(row);
        const vLabel = getVariantLabel(row);
        const sku = getSku(row);
        return (
          <div>
            <div className="flex items-center gap-2">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                {pName}
              </p>
              {vLabel && (
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {vLabel}
                </span>
              )}
            </div>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {sku}
            </p>
          </div>
        );
      },
    },
    {
      header: "Branch",
      cell: (row) => {
        const b = getBranchLabel(row);
        return (
          <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
            <span>{b.name}</span>
            {b.code && (
              <span className="font-mono text-[10px] text-slate-500">
                ({b.code})
              </span>
            )}
          </span>
        );
      },
    },
    {
      header: "Physical Stock",
      cell: (row) => (
        <span className="font-semibold text-slate-800 dark:text-slate-200">
          {getPhysicalStock(row)}
        </span>
      ),
    },
    {
      header: "Reserved (Online)",
      cell: (row) => (
        <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
          {getReservedStock(row)}
        </span>
      ),
    },
    {
      header: "Available Stock",
      cell: (row) => {
        const available = getAvailableStock(row);
        const threshold = Number(row.lowStockAlert ?? row.lowStockThreshold ?? 5);
        const isLow = available <= threshold;
        return (
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              available <= 0
                ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                : isLow
                  ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                  : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
            }`}
          >
            {isLow && <AlertTriangle className="h-3 w-3" />}
            {available}
          </span>
        );
      },
    },
    {
      header: "Actions",
      headerClassName: "text-right",
      className: "text-right",
      cell: (row) => (
        <div className="inline-flex items-center justify-end gap-1">
          <button
            type="button"
            onClick={() => openPrintBarcodeModal(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Print Barcodes"
            aria-label="Print Barcodes"
          >
            <Printer className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => openAdjustModal(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Stock-In / Adjust"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => openTransferModal(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Transfer stock"
          >
            <ArrowLeftRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => openLedgerDrawer(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Stock movement ledger"
          >
            <History className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  const transferColumns: IDataTableColumn<IStockTransfer>[] = [
    {
      header: "Route",
      cell: (row) => (
        <div className="flex items-center gap-2 text-xs font-medium">
          <span className="rounded bg-slate-100 px-2 py-0.5 dark:bg-slate-800">
            {row.fromBranchName || row.fromBranchCode || row.fromBranchId}
          </span>
          <ArrowLeftRight className="h-3.5 w-3.5 text-slate-400" />
          <span className="rounded bg-blue-50 px-2 py-0.5 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
            {row.toBranchName || row.toBranchCode || row.toBranchId}
          </span>
        </div>
      ),
    },
    {
      header: "Items",
      cell: (row) => {
        const firstItem = row.items?.[0];
        const count = row.items?.length ?? 1;
        return (
          <div>
            <p className="font-medium text-slate-900 dark:text-slate-100">
              {firstItem?.productName || row.productName || "Transfer Item"}
              {count > 1 ? ` (+${count - 1} more)` : ""}
            </p>
            {(firstItem?.sku || row.sku) && (
              <p className="font-mono text-xs text-slate-500">
                {firstItem?.sku || row.sku}
              </p>
            )}
          </div>
        );
      },
    },
    {
      header: "Qty",
      cell: (row) => {
        const totalQty =
          row.items?.reduce((s, it) => s + it.quantity, 0) ?? row.quantity ?? 0;
        return <span className="font-semibold">{totalQty}</span>;
      },
    },
    {
      header: "Status",
      cell: (row) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            row.status === "RECEIVED"
              ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
              : row.status === "CANCELLED"
                ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                : row.status === "DISPATCHED" || row.status === "IN_TRANSIT"
                  ? "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
                  : "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
          }`}
        >
          {row.status}
        </span>
      ),
    },
    {
      header: "Actions",
      headerClassName: "text-right",
      className: "text-right",
      cell: (row) => {
        const busy = actionTransferId === row.id;
        if (row.status === "PENDING") {
          return (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTransferAction(row.id, "dispatch")}
                className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-primary)] px-2.5 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                Dispatch
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTransferAction(row.id, "cancel")}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel
              </button>
            </div>
          );
        }
        if (row.status === "DISPATCHED" || row.status === "IN_TRANSIT") {
          return (
            <div className="inline-flex items-center gap-1.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTransferAction(row.id, "receive")}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <PackageCheck className="h-3.5 w-3.5" />
                Receive Transfer
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleTransferAction(row.id, "cancel")}
                className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                Cancel
              </button>
            </div>
          );
        }
        return (
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {row.status === "RECEIVED" ? "Completed" : "Closed"}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Inventory & Transfers
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {selectedBranch
              ? `Viewing stock for ${selectedBranch.name} (${selectedBranch.code})`
              : "Unified real-time stock matrix across all stores and warehouses."}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {initialProducts.length > 0 && (
            <button
              type="button"
              onClick={openSizeStockModal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <Layers className="h-4 w-4 text-[var(--color-primary)]" />
              Size-Wise Stock-In
            </button>
          )}
          <button
            type="button"
            onClick={() => openAdjustModal()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Plus className="h-4 w-4" />
            Stock-In / Adjust
          </button>
          <button
            type="button"
            onClick={() => openTransferModal()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:opacity-90"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Transfer Stock
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:rounded-xl sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Physical Stock
          </p>
          <p className="mt-1 text-xl font-bold sm:text-2xl text-slate-900 dark:text-white">
            {summary.totalPhysical}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:rounded-xl sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Reserved (Online)
          </p>
          <p className="mt-1 text-xl font-bold sm:text-2xl text-amber-600 dark:text-amber-400">
            {summary.totalReserved}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:rounded-xl sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Available Stock
          </p>
          <p className="mt-1 text-xl font-bold sm:text-2xl text-emerald-600 dark:text-emerald-400">
            {summary.totalAvailable}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs sm:rounded-xl sm:p-4 dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Low Stock Alerts
          </p>
          <p className="mt-1 text-xl font-bold sm:text-2xl text-red-600 dark:text-red-400">
            {summary.lowStockCount}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="no-scrollbar flex items-center gap-2 overflow-x-auto border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab("MATRIX")}
          className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === "MATRIX"
              ? "border-[var(--color-primary)] text-[var(--color-primary)]"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          Stock Matrix ({filteredInventory.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("TRANSFERS")}
          className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === "TRANSFERS"
              ? "border-[var(--color-primary)] text-[var(--color-primary)]"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          Inter-Branch Transfers ({filteredTransfers.length})
        </button>
      </div>

      {activeTab === "MATRIX" ? (
        <>
          {/* Mobile Stock Matrix Cards */}
          <div className="space-y-3 md:hidden">
            <div className="flex items-center gap-2">
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search product, SKU, branch..."
                className="h-11 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 text-base text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
              />
              <button
                type="button"
                onClick={() => setLowStockOnly((prev) => !prev)}
                className={`flex h-11 shrink-0 items-center gap-1 rounded-xl px-3 text-xs font-semibold active:scale-95 transition-transform ${
                  lowStockOnly
                    ? "bg-amber-600 text-white"
                    : "border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Low
              </button>
            </div>

            {filteredInventory.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No inventory records found
                </p>
              </div>
            ) : (
              <div className="space-y-2.5">
                {filteredInventory.map((item) => {
                  const available = getAvailableStock(item);
                  const physical = getPhysicalStock(item);
                  const threshold = Number(
                    item.lowStockAlert ?? item.lowStockThreshold ?? 5
                  );
                  const isLow = available <= threshold;
                  const branch = getBranchLabel(item);

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                            {getProductName(item)}
                          </p>
                          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                            {getVariantLabel(item) || "Standard"} •{" "}
                            <span className="font-mono">{getSku(item)}</span>
                          </p>
                          <p className="mt-1 text-[11px] font-medium text-slate-500">
                            {branch.name} {branch.code ? `(${branch.code})` : ""}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ${
                              available <= 0
                                ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                                : isLow
                                  ? "bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300"
                                  : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                            }`}
                          >
                            Avail: {available}
                          </span>
                          <p className="mt-1 text-[11px] text-slate-400">
                            Physical: {physical}
                          </p>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                        <button
                          type="button"
                          onClick={() => openAdjustModal(item)}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Adjust Stock
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={filteredInventory}
              columns={matrixColumns}
              getRowKey={(row) => row.id}
              searchValue={search}
              onSearchChange={setSearch}
              searchPlaceholder="Search by product, SKU, barcode, or branch..."
              filters={
                <button
                  type="button"
                  onClick={() => setLowStockOnly((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    lowStockOnly
                      ? "bg-amber-600 text-white"
                      : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  <AlertTriangle className="h-3.5 w-3.5" />
                  Low Stock Only
                </button>
              }
              emptyTitle="No inventory records found"
              emptyDescription="Use Stock-In / Adjust to receive initial inventory into a branch."
            />
          </div>
        </>
      ) : (
        <>
          {/* Mobile Transfers Cards */}
          <div className="space-y-2.5 md:hidden">
            {filteredTransfers.length === 0 ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  No stock transfers yet
                </p>
              </div>
            ) : (
              filteredTransfers.map((tr) => {
                const busy = actionTransferId === tr.id;
                return (
                  <div
                    key={tr.id}
                    className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                          {tr.fromBranchName || tr.fromBranchId} →{" "}
                          {tr.toBranchName || tr.toBranchId}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {tr.items?.length ?? tr.quantity ?? 0} item(s) •{" "}
                          {new Date(tr.createdAt).toLocaleDateString()}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {tr.status}
                      </span>
                    </div>

                    {tr.status === "PENDING" && (
                      <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleTransferAction(tr.id, "dispatch")}
                          className="flex-1 rounded-xl bg-[var(--color-primary)] py-2 text-xs font-semibold text-white active:scale-95 disabled:opacity-50"
                        >
                          Dispatch
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleTransferAction(tr.id, "cancel")}
                          className="flex-1 rounded-xl border border-red-200 py-2 text-xs font-semibold text-red-600 active:scale-95 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                    {(tr.status === "DISPATCHED" || tr.status === "IN_TRANSIT") && (
                      <div className="mt-3 flex items-center gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleTransferAction(tr.id, "receive")}
                          className="flex-1 rounded-xl bg-emerald-600 py-2 text-xs font-semibold text-white active:scale-95 disabled:opacity-50"
                        >
                          Receive Transfer
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleTransferAction(tr.id, "cancel")}
                          className="flex-1 rounded-xl border border-red-200 py-2 text-xs font-semibold text-red-600 active:scale-95 disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="hidden md:block">
            <DataTable
              data={filteredTransfers}
              columns={transferColumns}
              getRowKey={(row) => row.id}
              emptyTitle="No stock transfers yet"
              emptyDescription="Initiate an inter-branch transfer to move stock between stores and warehouses."
            />
          </div>
        </>
      )}

      {/* Quick Size-Wise Stock-In Modal */}
      {sizeStockModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => !isSavingSizeStock && setSizeStockModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Quick Size-Wise Stock-In
                </h3>
                <p className="text-xs text-slate-500">
                  Receive stock across all sizes of a garment in one step.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSizeStockModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSizeStockSubmit} className="mt-4 space-y-4">
              {sizeStockError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {sizeStockError}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Branch *
                  </label>
                  <select
                    required
                    value={sizeStockBranchId}
                    onChange={(e) => setSizeStockBranchId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Select branch</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Garment *
                  </label>
                  <select
                    required
                    value={selectedSizeProduct?.id ?? ""}
                    onChange={(e) => {
                      setSizeStockProductId(e.target.value);
                      setSizeQuantities({});
                    }}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    {initialProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {selectedSizeProduct && (
                <div className="overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-[11px] uppercase text-slate-500 dark:bg-slate-800/70">
                      <tr>
                        <th className="px-3 py-2">Size</th>
                        <th className="px-3 py-2">SKU</th>
                        <th className="px-3 py-2 text-right">Add Qty</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {(selectedSizeProduct.variants ?? []).map((v) => {
                        const key = v.id ?? v.sku;
                        const sizeLabel =
                          v.attributes?.size ?? v.size ?? v.name ?? "STD";
                        return (
                          <tr key={key}>
                            <td className="px-3 py-2 font-bold">{sizeLabel}</td>
                            <td className="px-3 py-2 font-mono text-slate-500">
                              {v.sku}
                            </td>
                            <td className="px-3 py-2 text-right">
                              <input
                                type="number"
                                min={0}
                                value={sizeQuantities[key] ?? ""}
                                onChange={(e) =>
                                  setSizeQuantities((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                placeholder="0"
                                className="w-20 rounded-lg border border-slate-200 bg-white px-2 py-1 text-right text-xs font-semibold dark:border-slate-700 dark:bg-slate-800"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Purchase / Batch Note
                </label>
                <input
                  type="text"
                  value={sizeStockNote}
                  onChange={(e) => setSizeStockNote(e.target.value)}
                  placeholder="e.g. Winter Batch #12"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSizeStockModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingSizeStock}
                  className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {isSavingSizeStock ? "Receiving..." : "Receive Size Stock"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock-In / Adjust Modal */}
      {adjustModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => !isAdjusting && setAdjustModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Stock-In / Movement
              </h3>
              <button
                type="button"
                onClick={() => setAdjustModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleAdjustSubmit} className="mt-4 space-y-4">
              {adjustError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {adjustError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-medium">Branch *</label>
                <select
                  required
                  value={adjustBranchId}
                  onChange={(e) => setAdjustBranchId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">Select branch</option>
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.code})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Product Variant *
                </label>
                <select
                  required
                  value={adjustVariantId}
                  onChange={(e) => setAdjustVariantId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">Select variant</option>
                  {uniqueVariants.map((v) => (
                    <option key={v.variantId} value={v.variantId}>
                      {v.label} ({v.sku})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Movement Type
                  </label>
                  <select
                    value={adjustType}
                    onChange={(e) =>
                      setAdjustType(e.target.value as StockMovementType)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="PURCHASE">Purchase (Stock-In)</option>
                    <option value="DAMAGE">Damage (Deduct)</option>
                    <option value="ADJUSTMENT">Adjustment (+/-)</option>
                    <option value="ONLINE_RETURN">Online Return (+)</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    Quantity *
                  </label>
                  <input
                    type="number"
                    required
                    value={adjustQty}
                    onChange={(e) => setAdjustQty(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Note</label>
                <input
                  type="text"
                  value={adjustNote}
                  onChange={(e) => setAdjustNote(e.target.value)}
                  placeholder="Supplier PO #1042, cycle count, etc."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAdjustModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isAdjusting}
                  className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {isAdjusting ? "Saving..." : "Apply Movement"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inter-Branch Transfer Modal */}
      {transferModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => !isTransferring && setTransferModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Inter-Branch Stock Transfer
              </h3>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleTransferSubmit} className="mt-4 space-y-4">
              {transferError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {transferError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium">
                    From Branch *
                  </label>
                  <select
                    required
                    value={fromBranchId}
                    onChange={(e) => setFromBranchId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Source</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium">
                    To Branch *
                  </label>
                  <select
                    required
                    value={toBranchId}
                    onChange={(e) => setToBranchId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="">Destination</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Product Variant *
                </label>
                <select
                  required
                  value={transferVariantId}
                  onChange={(e) => setTransferVariantId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="">Select variant</option>
                  {uniqueVariants.map((v) => (
                    <option key={v.variantId} value={v.variantId}>
                      {v.label} ({v.sku})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">
                  Quantity *
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={transferQty}
                  onChange={(e) => setTransferQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium">Note</label>
                <input
                  type="text"
                  value={transferNote}
                  onChange={(e) => setTransferNote(e.target.value)}
                  placeholder="Weekly store replenishment"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTransferModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isTransferring}
                  className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {isTransferring ? "Submitting..." : "Create Transfer"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Stock Movement Ledger Drawer */}
      {ledgerItem && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-xs"
          onClick={() => setLedgerItem(null)}
        >
          <div
            className="flex h-full w-full max-w-md flex-col border-l border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Stock Movement Ledger
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {getProductName(ledgerItem)} • {getSku(ledgerItem)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLedgerItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {isLoadingLedger ? (
                <div className="space-y-3">
                  {Array.from({ length: 4 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-16 animate-pulse rounded-lg bg-slate-100 dark:bg-slate-800"
                    />
                  ))}
                </div>
              ) : movements.length === 0 ? (
                <div className="py-12 text-center text-sm text-slate-500">
                  No movement history recorded for this variant yet.
                </div>
              ) : (
                <ul className="space-y-3">
                  {movements.map((mv) => {
                    const delta = mv.quantity ?? mv.quantityDelta ?? 0;
                    return (
                      <li
                        key={mv.id}
                        className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-800/50"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900 dark:text-slate-100">
                            {mv.type}
                          </span>
                          <span
                            className={`font-mono font-bold ${
                              delta >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-red-600 dark:text-red-400"
                            }`}
                          >
                            {delta >= 0 ? `+${delta}` : delta}
                          </span>
                        </div>
                        {(mv.note || mv.reason) && (
                          <p className="mt-1 text-slate-600 dark:text-slate-300">
                            {mv.note || mv.reason}
                          </p>
                        )}
                        <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                          <span>{mv.createdByName || "System"}</span>
                          <span>
                            {new Date(mv.createdAt).toLocaleString()}
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
      {printTarget && (
        <BarcodeStickerModal
          isOpen={Boolean(printTarget)}
          onClose={() => setPrintTarget(null)}
          productName={printTarget.productName}
          variantLabel={printTarget.variantLabel}
          sku={printTarget.sku}
          barcode={printTarget.barcode}
          price={printTarget.price}
          defaultQty={printTarget.defaultQty}
          defaultStoreName={printTarget.defaultStoreName}
        />
      )}
    </div>
  );
}
