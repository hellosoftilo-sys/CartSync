"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  Banknote,
  CheckCircle2,
  CreditCard,
  Plus,
  Printer,
  Receipt,
  RefreshCw,
  Store,
  Wallet,
  X,
} from "lucide-react";
import { useBranch } from "../../../../context/BranchContext";
import {
  getShiftBranchCode,
  getShiftBranchName,
  getShiftClosedByName,
  getShiftCountedCash,
  getShiftDiscrepancy,
  getShiftExpectedCash,
  getShiftOpenedByName,
  getShiftPettyCashTotal,
} from "../../../../lib/cash-shift-utils";
import { formatBdt, formatDateTime } from "../../../../lib/formatters";
import {
  getActiveShift,
  getShiftHistory,
  type CashShiftStatus,
  type ICashShift,
} from "../../../../services/cash-shifts.service";
const ShiftZReportPrint = dynamic(
  () =>
    import("../../../print/ShiftZReportPrint").then((m) => m.ShiftZReportPrint),
  { ssr: false }
);

const OpenRegisterModal = dynamic(
  () => import("./CashShiftModals").then((m) => m.OpenRegisterModal),
  { ssr: false }
);

const CloseShiftModal = dynamic(
  () => import("./CashShiftModals").then((m) => m.CloseShiftModal),
  { ssr: false }
);

const PettyCashExpenseModal = dynamic(
  () => import("./CashShiftModals").then((m) => m.PettyCashExpenseModal),
  { ssr: false }
);

export interface CashRegisterManagerProps {
  initialHistory?: ICashShift[];
}

export function CashRegisterManager({
  initialHistory = [],
}: CashRegisterManagerProps) {
  const { selectedBranchId, branches, selectedBranch } = useBranch();

  const effectiveBranchId = useMemo(() => {
    if (selectedBranchId !== "ALL") return selectedBranchId;
    if (branches.length === 1) return branches[0].id;
    return "";
  }, [selectedBranchId, branches]);

  const effectiveBranch = useMemo(
    () =>
      selectedBranch ??
      branches.find((b) => b.id === effectiveBranchId) ??
      null,
    [selectedBranch, branches, effectiveBranchId]
  );

  const [activeShift, setActiveShift] = useState<ICashShift | null>(null);
  const [isLoadingActive, setIsLoadingActive] = useState(false);

  const [history, setHistory] = useState<ICashShift[]>(initialHistory);
  const [statusFilter, setStatusFilter] = useState<"ALL" | CashShiftStatus>(
    "ALL"
  );
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);

  const [openModalOpen, setOpenModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [zReportShift, setZReportShift] = useState<ICashShift | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const loadActiveShift = useCallback(async () => {
    if (!effectiveBranchId) {
      setActiveShift(null);
      return;
    }
    setIsLoadingActive(true);
    try {
      const res = await getActiveShift(effectiveBranchId);
      setActiveShift(res.success ? (res.data ?? null) : null);
    } finally {
      setIsLoadingActive(false);
    }
  }, [effectiveBranchId]);

  const loadHistory = useCallback(async () => {
    setIsLoadingHistory(true);
    try {
      const res = await getShiftHistory({
        branchId: selectedBranchId !== "ALL" ? selectedBranchId : undefined,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        page,
        limit: 15,
      });
      if (res.success && Array.isArray(res.data)) {
        setHistory(res.data);
        setTotalPages(Math.max(1, res.meta?.totalPages ?? 1));
      }
    } finally {
      setIsLoadingHistory(false);
    }
  }, [selectedBranchId, statusFilter, page]);

  useEffect(() => {
    if (!effectiveBranchId) return;
    let cancelled = false;
    void getActiveShift(effectiveBranchId).then((res) => {
      if (cancelled) return;
      setActiveShift(res.success ? (res.data ?? null) : null);
    });
    return () => {
      cancelled = true;
    };
  }, [effectiveBranchId]);

  useEffect(() => {
    let cancelled = false;
    void getShiftHistory({
      branchId: selectedBranchId !== "ALL" ? selectedBranchId : undefined,
      status: statusFilter === "ALL" ? undefined : statusFilter,
      page,
      limit: 15,
    }).then((res) => {
      if (cancelled) return;
      if (res.success && Array.isArray(res.data)) {
        setHistory(res.data);
        setTotalPages(Math.max(1, res.meta?.totalPages ?? 1));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [selectedBranchId, statusFilter, page]);

  useEffect(() => {
    if (!zReportShift) return;
    const timer = setTimeout(() => {
      window.print();
    }, 120);
    const handleAfterPrint = () => setZReportShift(null);
    window.addEventListener("afterprint", handleAfterPrint);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, [zReportShift]);

  const digitalSalesTotal = activeShift
    ? Number(activeShift.bkashSales ?? 0) +
      Number(activeShift.nagadSales ?? 0) +
      Number(activeShift.cardSales ?? 0)
    : 0;

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Cash Register & Petty Cash
          </h1>
          <p className="text-xs text-slate-500">
            Monitor live drawer balances, record petty cash expenses, and audit
            closed shift Z-Reports.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void loadActiveShift();
            void loadHistory();
          }}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Refresh
        </button>
      </div>

      {/* Top Active Shift Summary Card */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              <Wallet className="h-5 w-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  Active Shift Summary
                </h2>
                {effectiveBranch && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Store className="h-3 w-3" />
                    {effectiveBranch.name}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                {activeShift
                  ? `Opened ${formatDateTime(activeShift.openedAt)} by ${getShiftOpenedByName(activeShift)}`
                  : effectiveBranchId
                    ? "No active cash shift is currently open for this branch."
                    : "Select a specific branch from the header branch switcher to manage its active drawer."}
              </p>
            </div>
          </div>

          {effectiveBranchId && (
            <div className="flex items-center gap-2">
              {activeShift ? (
                <>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    Register Open
                  </span>
                  <button
                    type="button"
                    onClick={() => setExpenseModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Record Expense
                  </button>
                  <button
                    type="button"
                    onClick={() => setCloseModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-2 text-xs font-bold text-white hover:bg-red-700"
                  >
                    <Banknote className="h-3.5 w-3.5" />
                    Close Shift
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={isLoadingActive}
                  onClick={() => setOpenModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
                >
                  <Wallet className="h-3.5 w-3.5" />
                  Open Shift
                </button>
              )}
            </div>
          )}
        </div>

        {isLoadingActive ? (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-20 animate-pulse rounded-xl bg-slate-100 dark:bg-slate-800"
              />
            ))}
          </div>
        ) : activeShift ? (
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/30">
              <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                Expected in Drawer
              </p>
              <p className="mt-1 text-lg font-extrabold text-emerald-900 dark:text-emerald-100">
                {formatBdt(getShiftExpectedCash(activeShift))}
              </p>
              <p className="mt-0.5 text-[10px] text-emerald-700/80 dark:text-emerald-400">
                Opening: {formatBdt(activeShift.openingCash)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
              <p className="text-[11px] font-semibold text-slate-500">
                Cash Sales
              </p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                {formatBdt(activeShift.cashSales)}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">
                Due Collected: {formatBdt(activeShift.cashDueCollections)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <CreditCard className="h-3 w-3" />
                <span>Digital Sales</span>
              </div>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                {formatBdt(digitalSalesTotal)}
              </p>
              <p className="mt-0.5 truncate text-[10px] text-slate-500">
                bKash {formatBdt(activeShift.bkashSales)} • Nagad{" "}
                {formatBdt(activeShift.nagadSales)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
              <div className="flex items-center gap-1 text-[11px] font-semibold text-slate-500">
                <Receipt className="h-3 w-3" />
                <span>Petty Cash</span>
              </div>
              <p className="mt-1 text-lg font-bold text-red-600 dark:text-red-400">
                -{formatBdt(getShiftPettyCashTotal(activeShift))}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">
                Deducted from drawer
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
              <p className="text-[11px] font-semibold text-slate-500">
                Cash Refunds
              </p>
              <p className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                -{formatBdt(activeShift.cashRefunds)}
              </p>
              <p className="mt-0.5 text-[10px] text-slate-500">
                Card: {formatBdt(activeShift.cardSales)}
              </p>
            </div>
          </div>
        ) : null}
      </section>

      {/* Shift History & Audit Table */}
      <section className="rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            Shift History & Audit Log
          </h2>

          <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs dark:border-slate-700 dark:bg-slate-800">
            {(["ALL", "OPEN", "CLOSED"] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={`rounded-md px-3 py-1 font-semibold transition-colors ${
                  statusFilter === status
                    ? "bg-white text-[var(--color-primary)] shadow-xs dark:bg-slate-900"
                    : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {status === "ALL"
                  ? "All"
                  : status === "OPEN"
                    ? "Open"
                    : "Closed"}
              </button>
            ))}
          </div>
        </div>

        {/* Mobile Shift History Cards (< md) */}
        <div className="divide-y divide-slate-100 md:hidden dark:divide-slate-800">
          {isLoadingHistory && history.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-400">
              Loading shift history...
            </div>
          ) : history.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-400">
              No cash register shifts found.
            </div>
          ) : (
            history.map((shift) => {
              const branchName = getShiftBranchName(shift);
              const expectedCash = getShiftExpectedCash(shift);
              const countedCash = getShiftCountedCash(shift);
              const discrepancy = getShiftDiscrepancy(shift);
              const isOpenShift = shift.status === "OPEN" && !shift.closedAt;

              return (
                <div key={shift.id} className="space-y-2.5 p-3.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                        {branchName}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Opened {formatDateTime(shift.openedAt)}
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        isOpenShift
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {isOpenShift ? "OPEN" : "CLOSED"}
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-2.5 text-center dark:bg-slate-800/50">
                    <div>
                      <p className="text-[10px] text-slate-500">Expected</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {formatBdt(expectedCash)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">Counted</p>
                      <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                        {isOpenShift ? "—" : formatBdt(countedCash)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px] text-slate-500">Diff</p>
                      <p
                        className={`text-xs font-bold ${
                          discrepancy === 0
                            ? "text-emerald-600"
                            : "text-rose-600"
                        }`}
                      >
                        {isOpenShift ? "—" : formatBdt(discrepancy)}
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={() => handlePrintZReport(shift)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 active:scale-95 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Z-Report
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/40">
              <tr>
                <th className="px-5 py-3">Date / Time</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Opened / Closed By</th>
                <th className="px-4 py-3 text-right">Expected Cash</th>
                <th className="px-4 py-3 text-right">Counted Cash</th>
                <th className="px-4 py-3 text-center">Discrepancy</th>
                <th className="px-5 py-3 text-right">Z-Report</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {isLoadingHistory && history.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-slate-400"
                  >
                    Loading shift history...
                  </td>
                </tr>
              ) : history.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="px-5 py-10 text-center text-slate-400"
                  >
                    No cash register shifts found for the selected filter.
                  </td>
                </tr>
              ) : (
                history.map((shift) => {
                  const branchName = getShiftBranchName(shift);
                  const branchCode = getShiftBranchCode(shift);
                  const openedBy = getShiftOpenedByName(shift);
                  const closedBy = getShiftClosedByName(shift);
                  const expectedCash = getShiftExpectedCash(shift);
                  const countedCash = getShiftCountedCash(shift);
                  const discrepancy = getShiftDiscrepancy(shift);
                  const isOpenShift =
                    shift.status === "OPEN" && !shift.closedAt;

                  return (
                    <tr
                      key={shift.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40"
                    >
                      <td className="px-5 py-3">
                        <div className="font-semibold text-slate-900 dark:text-slate-100">
                          {formatDateTime(shift.openedAt)}
                        </div>
                        {shift.closedAt && (
                          <div className="text-[11px] text-slate-500">
                            Closed: {formatDateTime(shift.closedAt)}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-700 dark:text-slate-300">
                        {branchName}
                        {branchCode ? ` (${branchCode})` : ""}
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-slate-800 dark:text-slate-200">
                          {openedBy}
                        </div>
                        {closedBy && (
                          <div className="text-[11px] text-slate-500">
                            Closed by: {closedBy}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                        {formatBdt(expectedCash)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-900 dark:text-slate-100">
                        {countedCash !== null ? formatBdt(countedCash) : "—"}
                      </td>
                      <td className="px-4 py-3 text-center">
                        {isOpenShift ? (
                          <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
                            Open
                          </span>
                        ) : discrepancy === null ? (
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                            Closed
                          </span>
                        ) : Math.abs(discrepancy) < 0.01 ? (
                          <span className="inline-flex rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                            ৳0 Balanced
                          </span>
                        ) : discrepancy < 0 ? (
                          <span className="inline-flex rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-red-700 dark:bg-red-950/60 dark:text-red-300">
                            -{formatBdt(Math.abs(discrepancy))} Shortage
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-bold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                            +{formatBdt(discrepancy)} Overage
                          </span>
                        )}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => setZReportShift(shift)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Print Z-Report
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-5 py-3 text-xs text-slate-500 dark:border-slate-800">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-3 py-1 font-medium disabled:opacity-40 dark:border-slate-700"
              >
                Previous
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="rounded-lg border border-slate-200 px-3 py-1 font-medium disabled:opacity-40 dark:border-slate-700"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Modals */}
      <OpenRegisterModal
        isOpen={openModalOpen}
        branchId={effectiveBranchId}
        branchName={effectiveBranch?.name}
        onClose={() => setOpenModalOpen(false)}
        onSuccess={(shift) => {
          setOpenModalOpen(false);
          setActiveShift(shift);
          showToast(
            `Shift opened with ${formatBdt(shift.openingCash)} starting float.`
          );
          void loadHistory();
        }}
      />

      {activeShift && (
        <PettyCashExpenseModal
          isOpen={expenseModalOpen}
          shiftId={activeShift.id}
          onClose={() => setExpenseModalOpen(false)}
          onSuccess={(message) => {
            setExpenseModalOpen(false);
            showToast(message);
            void loadActiveShift();
            void loadHistory();
          }}
        />
      )}

      <CloseShiftModal
        isOpen={closeModalOpen}
        shift={activeShift}
        onClose={() => setCloseModalOpen(false)}
        onSuccess={(closedShift) => {
          setCloseModalOpen(false);
          setActiveShift(null);
          setZReportShift(closedShift);
          showToast("Shift closed. Printing 80mm Z-Report...");
          void loadHistory();
        }}
      />

      <ShiftZReportPrint shift={zReportShift} />

      {toast && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-600 px-4 py-3 text-xs font-semibold text-white shadow-lg dark:border-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="flex-1">{toast}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
