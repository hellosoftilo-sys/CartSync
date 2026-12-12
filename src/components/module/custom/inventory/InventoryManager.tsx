"use client";

import React, { useMemo, useState } from "react";
import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  History,
  PackageCheck,
  Plus,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { useBranch } from "../../../../context/BranchContext";
import {
  adjustStockAction,
  createTransferAction,
  getInventoryAction,
  getStockLedgerAction,
  getTransfersAction,
  receiveTransferAction,
  type IInventoryItem,
  type IStockMovement,
  type IStockTransfer,
  type StockAdjustmentType,
} from "../../../../services/custom/inventory.service";
import { DataTable, type IDataTableColumn } from "../../../common/table/DataTable";

export interface InventoryManagerProps {
  initialInventory: IInventoryItem[];
  initialTransfers: IStockTransfer[];
}

export function InventoryManager({
  initialInventory,
  initialTransfers,
}: InventoryManagerProps) {
  const { selectedBranchId, branches, selectedBranch } = useBranch();

  const [activeTab, setActiveTab] = useState<"MATRIX" | "TRANSFERS">("MATRIX");
  const [inventory, setInventory] =
    useState<IInventoryItem[]>(initialInventory);
  const [transfers, setTransfers] =
    useState<IStockTransfer[]>(initialTransfers);
  const [search, setSearch] = useState("");
  const [lowStockOnly, setLowStockOnly] = useState(false);

  // Stock-In / Adjust Modal State
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustBranchId, setAdjustBranchId] = useState("");
  const [adjustVariantId, setAdjustVariantId] = useState("");
  const [adjustType, setAdjustType] =
    useState<StockAdjustmentType>("PURCHASE");
  const [adjustQty, setAdjustQty] = useState("1");
  const [adjustReason, setAdjustReason] = useState("");
  const [adjustError, setAdjustError] = useState<string | null>(null);
  const [isAdjusting, setIsAdjusting] = useState(false);

  // Inter-Branch Transfer Modal State
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [fromBranchId, setFromBranchId] = useState("");
  const [toBranchId, setToBranchId] = useState("");
  const [transferVariantId, setTransferVariantId] = useState("");
  const [transferQty, setTransferQty] = useState("1");
  const [transferNote, setTransferNote] = useState("");
  const [transferError, setTransferError] = useState<string | null>(null);
  const [isTransferring, setIsTransferring] = useState(false);
  const [receivingId, setReceivingId] = useState<string | null>(null);

  // Stock Movement Ledger Drawer State
  const [ledgerItem, setLedgerItem] = useState<IInventoryItem | null>(null);
  const [movements, setMovements] = useState<IStockMovement[]>([]);
  const [isLoadingLedger, setIsLoadingLedger] = useState(false);

  const refreshData = async () => {
    const [invRes, trRes] = await Promise.all([
      getInventoryAction(),
      getTransfersAction(),
    ]);
    if (invRes.success && Array.isArray(invRes.data)) {
      setInventory(invRes.data);
    }
    if (trRes.success && Array.isArray(trRes.data)) {
      setTransfers(trRes.data);
    }
  };

  const filteredInventory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inventory.filter((item) => {
      if (selectedBranchId !== "ALL" && item.branchId !== selectedBranchId) {
        return false;
      }
      const available =
        item.availableStock ?? item.physicalStock - item.reservedStock;
      const isLow = available <= (item.lowStockThreshold ?? 5);
      if (lowStockOnly && !isLow) return false;
      if (!q) return true;
      return (
        item.productName.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        (item.barcode?.toLowerCase().includes(q) ?? false) ||
        (item.branchName?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [inventory, selectedBranchId, lowStockOnly, search]);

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
        const available =
          item.availableStock ?? item.physicalStock - item.reservedStock;
        acc.totalPhysical += item.physicalStock;
        acc.totalReserved += item.reservedStock;
        acc.totalAvailable += available;
        if (available <= (item.lowStockThreshold ?? 5)) {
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
        const attrs = [item.size, item.color].filter(Boolean).join(" / ");
        map.set(item.variantId, {
          variantId: item.variantId,
          label: `${item.productName}${attrs ? ` (${attrs})` : ""}`,
          sku: item.sku,
        });
      }
    }
    return Array.from(map.values());
  }, [inventory]);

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
    setAdjustReason("");
    setAdjustError(null);
    setAdjustModalOpen(true);
  };

  const openTransferModal = (item?: IInventoryItem) => {
    const defaultFrom =
      item?.branchId ??
      (selectedBranchId !== "ALL" ? selectedBranchId : branches[0]?.id ?? "");
    const defaultTo =
      branches.find((b) => b.id !== defaultFrom)?.id ?? "";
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
      const res = await getStockLedgerAction(item.variantId, item.branchId);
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
    const qty = Number(adjustQty);
    if (!Number.isFinite(qty) || qty === 0) {
      setAdjustError("Quantity must be non-zero.");
      return;
    }

    setIsAdjusting(true);
    setAdjustError(null);
    try {
      const res = await adjustStockAction({
        branchId: adjustBranchId,
        variantId: adjustVariantId,
        type: adjustType,
        quantity: qty,
        reason: adjustReason.trim() || undefined,
      });
      if (!res.success) {
        setAdjustError(res.message || "Failed to adjust stock.");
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
    const qty = Number(transferQty);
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
        variantId: transferVariantId,
        quantity: qty,
        note: transferNote.trim() || undefined,
      });
      if (!res.success) {
        setTransferError(res.message || "Failed to initiate transfer.");
        return;
      }
      setTransferModalOpen(false);
      setActiveTab("TRANSFERS");
      await refreshData();
    } finally {
      setIsTransferring(false);
    }
  };

  const handleReceiveTransfer = async (transferId: string) => {
    setReceivingId(transferId);
    try {
      const res = await receiveTransferAction(transferId);
      if (res.success) {
        await refreshData();
      }
    } finally {
      setReceivingId(null);
    }
  };

  const matrixColumns: IDataTableColumn<IInventoryItem>[] = [
    {
      header: "Product & Variant",
      cell: (row) => (
        <div>
          <p className="font-semibold text-slate-900 dark:text-slate-100">
            {row.productName}
          </p>
          <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
            {row.sku}
            {row.size || row.color
              ? ` • ${[row.size, row.color].filter(Boolean).join(" / ")}`
              : ""}
          </p>
        </div>
      ),
    },
    {
      header: "Branch",
      cell: (row) => (
        <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
          {row.branchName || row.branchCode || row.branchId}
        </span>
      ),
    },
    {
      header: "Physical Stock",
      cell: (row) => (
        <span className="font-semibold text-slate-800 dark:text-slate-200">
          {row.physicalStock}
        </span>
      ),
    },
    {
      header: "Reserved (Online)",
      cell: (row) => (
        <span className="text-xs font-medium text-amber-600 dark:text-amber-400">
          {row.reservedStock}
        </span>
      ),
    },
    {
      header: "Available Stock",
      cell: (row) => {
        const available =
          row.availableStock ?? row.physicalStock - row.reservedStock;
        const isLow = available <= (row.lowStockThreshold ?? 5);
        return (
          <div className="flex items-center gap-2">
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
          </div>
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
      header: "Item",
      cell: (row) => (
        <div>
          <p className="font-medium text-slate-900 dark:text-slate-100">
            {row.productName || "Variant"}
          </p>
          {row.sku && (
            <p className="font-mono text-xs text-slate-500">{row.sku}</p>
          )}
        </div>
      ),
    },
    {
      header: "Qty",
      cell: (row) => <span className="font-semibold">{row.quantity}</span>,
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
      cell: (row) =>
        row.status === "PENDING" || row.status === "IN_TRANSIT" ? (
          <button
            type="button"
            disabled={receivingId === row.id}
            onClick={() => handleReceiveTransfer(row.id)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <PackageCheck className="h-3.5 w-3.5" />
            {receivingId === row.id ? "Receiving..." : "Receive Transfer"}
          </button>
        ) : (
          <span className="inline-flex items-center gap-1 text-xs text-slate-400">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Completed
          </span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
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
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Physical Stock
          </p>
          <p className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">
            {summary.totalPhysical}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Reserved (Online)
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-600 dark:text-amber-400">
            {summary.totalReserved}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Available Stock
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
            {summary.totalAvailable}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Low Stock Alerts
          </p>
          <p className="mt-1 text-2xl font-bold text-red-600 dark:text-red-400">
            {summary.lowStockCount}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800">
        <button
          type="button"
          onClick={() => setActiveTab("MATRIX")}
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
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
          className={`border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors ${
            activeTab === "TRANSFERS"
              ? "border-[var(--color-primary)] text-[var(--color-primary)]"
              : "border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400"
          }`}
        >
          Inter-Branch Transfers ({filteredTransfers.length})
        </button>
      </div>

      {activeTab === "MATRIX" ? (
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
      ) : (
        <DataTable
          data={filteredTransfers}
          columns={transferColumns}
          getRowKey={(row) => row.id}
          emptyTitle="No stock transfers yet"
          emptyDescription="Initiate an inter-branch transfer to move stock between stores and warehouses."
        />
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
                Stock-In / Adjustment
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
                      setAdjustType(e.target.value as StockAdjustmentType)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="PURCHASE">Purchase (Stock-In)</option>
                    <option value="DAMAGE">Damage (Deduct)</option>
                    <option value="CORRECTION">Correction (+/-)</option>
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
                <label className="mb-1 block text-xs font-medium">Reason</label>
                <input
                  type="text"
                  value={adjustReason}
                  onChange={(e) => setAdjustReason(e.target.value)}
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
                  {isAdjusting ? "Saving..." : "Apply Adjustment"}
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
                  {ledgerItem.productName} • {ledgerItem.sku}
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
                  {movements.map((mv) => (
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
                            mv.quantityDelta >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-red-600 dark:text-red-400"
                          }`}
                        >
                          {mv.quantityDelta >= 0
                            ? `+${mv.quantityDelta}`
                            : mv.quantityDelta}
                        </span>
                      </div>
                      {mv.reason && (
                        <p className="mt-1 text-slate-600 dark:text-slate-300">
                          {mv.reason}
                        </p>
                      )}
                      <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400">
                        <span>{mv.createdByName || "System"}</span>
                        <span>
                          {new Date(mv.createdAt).toLocaleString()}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
