"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  Printer,
  Receipt,
  Wallet,
  X,
} from "lucide-react";
import {
  PETTY_CASH_CATEGORIES,
  PETTY_CASH_SOURCES,
} from "../../../../lib/cash-shift-utils";
import { formatBdt } from "../../../../lib/formatters";
import {
  closeShift,
  openShift,
  recordPettyCashExpense,
  type ICashShift,
  type PettyCashCategory,
  type PettyCashPaymentSource,
} from "../../../../services/cash-shifts.service";

/* -------------------------------------------------------------------------- */
/* 1. Open Cash Drawer Modal                                                  */
/* -------------------------------------------------------------------------- */

export interface OpenRegisterModalProps {
  isOpen: boolean;
  branchId: string;
  branchName?: string;
  allowSkip?: boolean;
  onClose: () => void;
  onSuccess: (shift: ICashShift) => void;
}

function OpenRegisterModalContent({
  branchId,
  branchName,
  allowSkip = false,
  onClose,
  onSuccess,
}: Omit<OpenRegisterModalProps, "isOpen">) {
  const [openingCash, setOpeningCash] = useState("0");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchId) {
      setError("Please select a branch before opening the register.");
      return;
    }
    const parsed = Number(openingCash);
    if (Number.isNaN(parsed) || parsed < 0) {
      setError("Opening cash must be 0 or greater.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await openShift({ branchId, openingCash: parsed });
      if (!res.success || !res.data) {
        setError(res.message || "Failed to open register.");
        return;
      }
      onSuccess(res.data);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
              <Wallet className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Open Cash Drawer
              </h3>
              <p className="text-xs text-slate-500">
                {branchName ? `${branchName} — ` : ""}Start a new cash register
                shift
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Opening Cash (৳)
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              autoFocus
              value={openingCash}
              onChange={(e) => setOpeningCash(e.target.value)}
              placeholder="e.g. 5000"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Count the starting float currently in the cash drawer.
            </p>
          </div>

          <div className="flex items-center justify-between pt-2">
            {allowSkip ? (
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-medium text-slate-500 underline-offset-2 hover:text-slate-700 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
              >
                Skip for now
              </button>
            ) : (
              <span />
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {isSubmitting ? "Opening..." : "Open Register"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}

export function OpenRegisterModal(props: OpenRegisterModalProps) {
  if (!props.isOpen) return null;
  return (
    <OpenRegisterModalContent
      key={props.branchId}
      branchId={props.branchId}
      branchName={props.branchName}
      allowSkip={props.allowSkip}
      onClose={props.onClose}
      onSuccess={props.onSuccess}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Petty Cash Expense Modal                                                */
/* -------------------------------------------------------------------------- */

export interface PettyCashExpenseModalProps {
  isOpen: boolean;
  shiftId: string;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

function PettyCashExpenseModalContent({
  shiftId,
  onClose,
  onSuccess,
}: Omit<PettyCashExpenseModalProps, "isOpen">) {
  const [category, setCategory] = useState<PettyCashCategory>("TEA_SNACKS");
  const [amount, setAmount] = useState("");
  const [paymentSource, setPaymentSource] =
    useState<PettyCashPaymentSource>("CASH_DRAWER");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAmount = Number(amount);
    if (Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      setError("Amount must be greater than 0.");
      return;
    }
    if (!description.trim()) {
      setError("Please enter a short description for this expense.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await recordPettyCashExpense(shiftId, {
        category,
        amount: parsedAmount,
        paymentSource,
        description: description.trim(),
      });
      if (!res.success) {
        setError(res.message || "Failed to record petty cash expense.");
        return;
      }
      onSuccess(`Recorded ${formatBdt(parsedAmount)} petty cash expense.`);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Receipt className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Record Petty Cash Expense
              </h3>
              <p className="text-xs text-slate-500">
                Deduct operational expenses from the active shift
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Category
              </label>
              <select
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as PettyCashCategory)
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {PETTY_CASH_CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                Payment Source
              </label>
              <select
                value={paymentSource}
                onChange={(e) =>
                  setPaymentSource(e.target.value as PettyCashPaymentSource)
                }
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {PETTY_CASH_SOURCES.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Amount (৳)
            </label>
            <input
              type="number"
              min={0.01}
              step="0.01"
              required
              autoFocus
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Description
            </label>
            <textarea
              rows={2}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Tea & snacks for staff, Steadfast courier pickup..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
            >
              {isSubmitting ? "Saving..." : "Save Expense"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function PettyCashExpenseModal(props: PettyCashExpenseModalProps) {
  if (!props.isOpen) return null;
  return (
    <PettyCashExpenseModalContent
      key={props.shiftId}
      shiftId={props.shiftId}
      onClose={props.onClose}
      onSuccess={props.onSuccess}
    />
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Close Shift & Cash Reconciliation Modal                                 */
/* -------------------------------------------------------------------------- */

export interface CloseShiftModalProps {
  isOpen: boolean;
  shift: ICashShift | null;
  onClose: () => void;
  onSuccess: (closedShift: ICashShift) => void;
}

function CloseShiftModalContent({
  shift,
  onClose,
  onSuccess,
}: {
  shift: ICashShift;
  onClose: () => void;
  onSuccess: (closedShift: ICashShift) => void;
}) {
  const [countedCash, setCountedCash] = useState(
    String(shift.expectedCashInDrawer ?? 0)
  );
  const [closingNote, setClosingNote] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const expected = Number(shift.expectedCashInDrawer ?? 0);
  const parsedCounted = countedCash.trim() === "" ? NaN : Number(countedCash);
  const hasValidCounted = !Number.isNaN(parsedCounted) && parsedCounted >= 0;
  const difference = hasValidCounted ? parsedCounted - expected : null;

  const digitalTotal =
    Number(shift.bkashSales ?? 0) +
    Number(shift.nagadSales ?? 0) +
    Number(shift.cardSales ?? 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasValidCounted) {
      setError("Please enter a valid counted cash amount (0 or greater).");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const res = await closeShift(shift.id, {
        countedCash: parsedCounted,
        closingNote: closingNote.trim() || undefined,
      });
      if (!res.success || !res.data) {
        setError(res.message || "Failed to close shift.");
        return;
      }
      onSuccess(res.data);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92vh] w-full max-w-lg flex-col rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Banknote className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Day-End Cash Reconciliation
              </h3>
              <p className="text-xs text-slate-500">
                Verify physical drawer cash and print 80mm Z-Report
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-6 py-4"
        >
          {error && (
            <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Cash Drawer Breakdown */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs dark:border-slate-800 dark:bg-slate-950/50">
            <p className="mb-2 font-bold uppercase tracking-wider text-slate-500">
              Cash Drawer Breakdown
            </p>
            <div className="space-y-1.5">
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  Opening Cash
                </span>
                <span className="font-semibold">
                  {formatBdt(shift.openingCash)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  + Cash Sales
                </span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  +{formatBdt(shift.cashSales)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  + Cash Due Collections
                </span>
                <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                  +{formatBdt(shift.cashDueCollections)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  - Cash Refunds
                </span>
                <span className="font-semibold text-red-600 dark:text-red-400">
                  -{formatBdt(shift.cashRefunds)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600 dark:text-slate-400">
                  - Petty Cash Expenses (Drawer)
                </span>
                <span className="font-semibold text-red-600 dark:text-red-400">
                  -{formatBdt(shift.pettyCashTotal)}
                </span>
              </div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-sm font-bold text-slate-900 dark:border-slate-800 dark:text-slate-100">
                <span>= Expected Cash in Drawer</span>
                <span>{formatBdt(expected)}</span>
              </div>
            </div>
          </div>

          {/* Digital Collections Summary */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-2 flex items-center justify-between">
              <p className="font-bold uppercase tracking-wider text-slate-500">
                Digital Collections
              </p>
              <span className="font-bold text-slate-800 dark:text-slate-200">
                {formatBdt(digitalTotal)}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/70">
                <p className="text-[10px] text-slate-500">bKash</p>
                <p className="font-bold">{formatBdt(shift.bkashSales)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/70">
                <p className="text-[10px] text-slate-500">Nagad</p>
                <p className="font-bold">{formatBdt(shift.nagadSales)}</p>
              </div>
              <div className="rounded-lg bg-slate-50 p-2 dark:bg-slate-800/70">
                <p className="text-[10px] text-slate-500">Card</p>
                <p className="font-bold">{formatBdt(shift.cardSales)}</p>
              </div>
            </div>
          </div>

          {/* Actual Counted Cash + Real-time Discrepancy */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Actual Counted Cash (৳)
              </label>
              {difference !== null && (
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    Math.abs(difference) < 0.01
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                      : difference < 0
                        ? "bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                        : "bg-blue-100 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300"
                  }`}
                >
                  {Math.abs(difference) < 0.01
                    ? "৳0 Balanced"
                    : difference < 0
                      ? `-${formatBdt(Math.abs(difference))} Shortage`
                      : `+${formatBdt(difference)} Overage`}
                </span>
              )}
            </div>
            <input
              type="number"
              min={0}
              step="0.01"
              required
              autoFocus
              value={countedCash}
              onChange={(e) => setCountedCash(e.target.value)}
              placeholder="0.00"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base font-bold text-slate-900 focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Closing Note (Optional)
            </label>
            <textarea
              rows={2}
              value={closingNote}
              onChange={(e) => setClosingNote(e.target.value)}
              placeholder="Any notes on cash variance, handover, or drawer..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-900 focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
            >
              <Printer className="h-3.5 w-3.5" />
              {isSubmitting
                ? "Closing Shift..."
                : "Confirm Close & Print Z-Report"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function CloseShiftModal(props: CloseShiftModalProps) {
  if (!props.isOpen || !props.shift) return null;
  return (
    <CloseShiftModalContent
      key={props.shift.id}
      shift={props.shift}
      onClose={props.onClose}
      onSuccess={props.onSuccess}
    />
  );
}
