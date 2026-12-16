"use client";

import React, { useMemo, useState } from "react";
import { Banknote, MessageCircle, Phone, Search, UserCheck } from "lucide-react";
import { BottomSheet } from "../../../shared/BottomSheet";
import { formatBdt } from "../../../../lib/formatters";
import {
  payCustomerDueAction,
  type ICustomer,
} from "../../../../services/commerce/customer.service";
import { DataTable, type IDataTableColumn } from "../../../common/table/DataTable";

export interface CustomersManagerProps {
  initialCustomers: ICustomer[];
}

export function CustomersManager({ initialCustomers }: CustomersManagerProps) {
  const [customers, setCustomers] = useState<ICustomer[]>(initialCustomers);
  const [search, setSearch] = useState("");
  const [dueOnly, setDueOnly] = useState(false);

  // Receive Due Payment Modal
  const [paymentTarget, setPaymentTarget] = useState<ICustomer | null>(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"CASH" | "BKASH" | "NAGAD" | "CARD">(
    "CASH"
  );
  const [note, setNote] = useState("");
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (dueOnly && (c.dueBalance ?? 0) <= 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        (c.email?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [customers, search, dueOnly]);

  const openPaymentModal = (customer: ICustomer) => {
    setPaymentTarget(customer);
    setAmount(String(customer.dueBalance ?? 0));
    setMethod("CASH");
    setNote("");
    setPaymentError(null);
  };

  const handlePaymentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentTarget) return;
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setPaymentError("Payment amount must be greater than 0.");
      return;
    }

    setIsSubmitting(true);
    setPaymentError(null);
    try {
      const res = await payCustomerDueAction(paymentTarget.id, {
        amount: numericAmount,
        paymentMethod: method,
        note: note.trim() || undefined,
      });
      if (!res.success) {
        setPaymentError(res.message || "Failed to record due payment.");
        return;
      }

      setCustomers((prev) =>
        prev.map((c) => {
          if (c.id !== paymentTarget.id) return c;
          if (res.data) return res.data;
          return {
            ...c,
            dueBalance: Math.max(0, (c.dueBalance ?? 0) - numericAmount),
          };
        })
      );
      setPaymentTarget(null);
    } finally {
      setIsSubmitting(false);
    }
  };

  const columns: IDataTableColumn<ICustomer>[] = [
    {
      header: "Customer",
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <UserCheck className="h-4 w-4" />
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {row.name}
            </p>
            {row.email && (
              <p className="text-xs text-slate-500">{row.email}</p>
            )}
          </div>
        </div>
      ),
    },
    {
      header: "Phone",
      cell: (row) => (
        <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slate-700 dark:text-slate-300">
          <Phone className="h-3.5 w-3.5 text-slate-400" />
          {row.phone}
        </span>
      ),
    },
    {
      header: "Total Orders",
      cell: (row) => (
        <span className="font-semibold text-slate-800 dark:text-slate-200">
          {row.totalOrders ?? 0}
        </span>
      ),
    },
    {
      header: "Due Balance",
      cell: (row) => {
        const due = Number(row.dueBalance ?? 0);
        return (
          <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
              due > 0
                ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
            }`}
          >
            {formatBdt(due)}
          </span>
        );
      },
    },
    {
      header: "Actions",
      headerClassName: "text-right",
      className: "text-right",
      cell: (row) =>
        (row.dueBalance ?? 0) > 0 ? (
          <button
            type="button"
            onClick={() => openPaymentModal(row)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white shadow-xs hover:opacity-90"
          >
            <Banknote className="h-3.5 w-3.5" />
            Receive Due Payment
          </button>
        ) : (
          <span className="text-xs text-slate-400">Settled</span>
        ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
          Customers & Due Ledger
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Customer directory, order counts, and credit/due balance collection.
        </p>
      </div>

      {/* Mobile-First Customer Cards (< md) */}
      <div className="space-y-3 md:hidden">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, phone, email..."
              className="h-11 w-full rounded-xl border border-slate-200 bg-white pr-3 pl-9 text-base text-slate-900 placeholder:text-slate-400 focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
          <button
            type="button"
            onClick={() => setDueOnly((prev) => !prev)}
            className={`h-11 shrink-0 rounded-xl px-3 text-xs font-semibold active:scale-95 transition-transform ${
              dueOnly
                ? "bg-red-600 text-white"
                : "border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            Due Only
          </button>
        </div>

        {filteredCustomers.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              No customers found
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredCustomers.map((c) => {
              const phoneDigits = c.phone?.replace(/[^0-9+]/g, "") || "";
              const waDigits = phoneDigits.replace(/[^0-9]/g, "");
              const hasDue = c.dueBalance > 0;

              return (
                <div
                  key={c.id}
                  className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                        {c.name}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {c.phone} {c.ordersCount ? `• ${c.ordersCount} orders` : ""}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                          hasDue
                            ? "bg-red-50 text-red-700 dark:bg-red-950/50 dark:text-red-300"
                            : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                        }`}
                      >
                        {hasDue ? `Due: ${formatBdt(c.dueBalance)}` : "Settled"}
                      </span>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-slate-100 pt-2.5 dark:border-slate-800">
                    <div className="flex items-center gap-1.5">
                      {phoneDigits && (
                        <>
                          <a
                            href={`tel:${phoneDigits}`}
                            aria-label="Call customer"
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 active:scale-95 dark:bg-slate-800 dark:text-slate-300"
                          >
                            <Phone className="h-3.5 w-3.5" />
                          </a>
                          <a
                            href={`https://wa.me/${waDigits}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="WhatsApp customer"
                            className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 active:scale-95 dark:bg-emerald-950/50 dark:text-emerald-400"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </a>
                        </>
                      )}
                    </div>

                    {hasDue && (
                      <button
                        type="button"
                        onClick={() => openPaymentModal(c)}
                        className="inline-flex items-center gap-1 rounded-xl bg-[var(--color-primary)] px-3 py-1.5 text-xs font-semibold text-white active:scale-95"
                      >
                        <Banknote className="h-3.5 w-3.5" />
                        Collect Due
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Desktop DataTable (md+) */}
      <div className="hidden md:block">
        <DataTable
          data={filteredCustomers}
          columns={columns}
          getRowKey={(row) => row.id}
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Search by customer name, phone, or email..."
          filters={
            <button
              type="button"
              onClick={() => setDueOnly((prev) => !prev)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                dueOnly
                  ? "bg-red-600 text-white"
                  : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              With Due Balance Only
            </button>
          }
          emptyTitle="No customers found"
          emptyDescription="Customers added from the POS counter or storefront will appear here."
        />
      </div>

      {/* Receive Due Payment Bottom Sheet / Modal */}
      <BottomSheet
        open={Boolean(paymentTarget)}
        onClose={() => !isSubmitting && setPaymentTarget(null)}
        title="Receive Due Payment"
        subtitle={
          paymentTarget ? `${paymentTarget.name} (${paymentTarget.phone})` : ""
        }
        maxWidthClass="max-w-md"
      >
        {paymentTarget && (
          <form onSubmit={handlePaymentSubmit} className="space-y-4">
            <div className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
              Current Due Balance: {formatBdt(paymentTarget.dueBalance)}
            </div>

            {paymentError && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {paymentError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Payment Amount *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base dark:border-slate-700 dark:bg-slate-800 sm:h-10 sm:text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Method
                </label>
                <select
                  value={method}
                  onChange={(e) =>
                    setMethod(
                      e.target.value as "CASH" | "BKASH" | "NAGAD" | "CARD"
                    )
                  }
                  className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base dark:border-slate-700 dark:bg-slate-800 sm:h-10 sm:text-sm"
                >
                  <option value="CASH">Cash</option>
                  <option value="BKASH">bKash</option>
                  <option value="NAGAD">Nagad</option>
                  <option value="CARD">Card</option>
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Note</label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional reference or receipt note"
                className="h-11 w-full rounded-xl border border-slate-200 bg-white px-3 text-base dark:border-slate-700 dark:bg-slate-800 sm:h-10 sm:text-sm"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPaymentTarget(null)}
                className="flex-1 rounded-xl border border-slate-200 py-2.5 text-xs font-semibold dark:border-slate-700 sm:flex-none sm:px-4"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="flex-1 rounded-xl bg-[var(--color-primary)] py-2.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50 sm:flex-none sm:px-4"
              >
                {isSubmitting ? "Recording..." : "Record Payment"}
              </button>
            </div>
          </form>
        )}
      </BottomSheet>
    </div>
  );
}
