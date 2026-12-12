"use client";

import React, { useMemo, useState } from "react";
import { Banknote, Phone, UserCheck, X } from "lucide-react";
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

      {/* Receive Due Payment Modal */}
      {paymentTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => !isSubmitting && setPaymentTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  Receive Due Payment
                </h3>
                <p className="text-xs text-slate-500">
                  {paymentTarget.name} ({paymentTarget.phone})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPaymentTarget(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handlePaymentSubmit} className="mt-4 space-y-4">
              <div className="rounded-lg bg-red-50 px-3.5 py-2.5 text-xs font-semibold text-red-700 dark:bg-red-950/40 dark:text-red-300">
                Current Due Balance: {formatBdt(paymentTarget.dueBalance)}
              </div>

              {paymentError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {paymentError}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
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
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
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
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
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
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentTarget(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {isSubmitting ? "Recording..." : "Record Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
