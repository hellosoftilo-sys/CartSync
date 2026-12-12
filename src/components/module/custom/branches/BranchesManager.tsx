"use client";

import React, { useMemo, useState } from "react";
import {
  Building2,
  Globe,
  MapPin,
  Pencil,
  Plus,
  Store,
  Trash2,
  Warehouse,
  X,
} from "lucide-react";
import { useBranch } from "../../../../context/BranchContext";
import {
  createBranchAction,
  deleteBranchAction,
  updateBranchAction,
  type BranchType,
  type IBranch,
} from "../../../../services/commerce/branch.service";
import { ConfirmModal } from "../../../common/feedback/ConfirmModal";
import { DataTable, type IDataTableColumn } from "../../../common/table/DataTable";

export interface BranchesManagerProps {
  initialBranches: IBranch[];
}

interface BranchFormState {
  name: string;
  code: string;
  type: BranchType;
  address: string;
  phone: string;
  isOnlineFulfillment: boolean;
}

const EMPTY_FORM: BranchFormState = {
  name: "",
  code: "",
  type: "STORE",
  address: "",
  phone: "",
  isOnlineFulfillment: false,
};

export function BranchesManager({ initialBranches }: BranchesManagerProps) {
  const { refreshBranches } = useBranch();
  const [branches, setBranches] = useState<IBranch[]>(initialBranches);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | BranchType>("ALL");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<IBranch | null>(null);
  const [form, setForm] = useState<BranchFormState>(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<IBranch | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const filteredBranches = useMemo(() => {
    const q = search.trim().toLowerCase();
    return branches.filter((b) => {
      if (typeFilter !== "ALL" && b.type !== typeFilter) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        (b.address?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [branches, search, typeFilter]);

  const openCreateModal = () => {
    setEditingBranch(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (branch: IBranch) => {
    setEditingBranch(branch);
    setForm({
      name: branch.name,
      code: branch.code,
      type: branch.type,
      address: branch.address ?? "",
      phone: branch.phone ?? "",
      isOnlineFulfillment: Boolean(branch.isOnlineFulfillment),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.code.trim()) {
      setFormError("Branch name and code are required.");
      return;
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      if (editingBranch) {
        const res = await updateBranchAction(editingBranch.id, {
          name: form.name.trim(),
          code: form.code.trim().toUpperCase(),
          type: form.type,
          address: form.address.trim() || undefined,
          phone: form.phone.trim() || undefined,
          isOnlineFulfillment: form.isOnlineFulfillment,
        });
        if (!res.success || !res.data) {
          setFormError(res.message || "Failed to update branch.");
          return;
        }
        setBranches((prev) =>
          prev.map((b) => (b.id === editingBranch.id ? res.data! : b))
        );
      } else {
        const res = await createBranchAction({
          name: form.name.trim(),
          code: form.code.trim().toUpperCase(),
          type: form.type,
          address: form.address.trim() || undefined,
          phone: form.phone.trim() || undefined,
          isOnlineFulfillment: form.isOnlineFulfillment,
        });
        if (!res.success || !res.data) {
          setFormError(res.message || "Failed to create branch.");
          return;
        }
        setBranches((prev) => [res.data!, ...prev]);
      }

      setModalOpen(false);
      await refreshBranches();
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleFulfillment = async (branch: IBranch) => {
    setTogglingId(branch.id);
    const nextValue = !branch.isOnlineFulfillment;
    try {
      const res = await updateBranchAction(branch.id, {
        isOnlineFulfillment: nextValue,
      });
      if (res.success && res.data) {
        setBranches((prev) =>
          prev.map((b) => (b.id === branch.id ? res.data! : b))
        );
        await refreshBranches();
      }
    } finally {
      setTogglingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await deleteBranchAction(deleteTarget.id);
      if (res.success) {
        setBranches((prev) => prev.filter((b) => b.id !== deleteTarget.id));
        setDeleteTarget(null);
        await refreshBranches();
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const columns: IDataTableColumn<IBranch>[] = [
    {
      header: "Location",
      cell: (row) => (
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            {row.type === "WAREHOUSE" ? (
              <Warehouse className="h-4 w-4" />
            ) : (
              <Store className="h-4 w-4" />
            )}
          </div>
          <div>
            <p className="font-semibold text-slate-900 dark:text-slate-100">
              {row.name}
            </p>
            <p className="font-mono text-xs text-slate-500 dark:text-slate-400">
              {row.code}
            </p>
          </div>
        </div>
      ),
    },
    {
      header: "Type",
      cell: (row) => (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
            row.type === "WAREHOUSE"
              ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300"
              : "bg-blue-50 text-blue-700 dark:bg-blue-950/50 dark:text-blue-300"
          }`}
        >
          <Building2 className="h-3 w-3" />
          {row.type}
        </span>
      ),
    },
    {
      header: "Address",
      cell: (row) => (
        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          <span className="max-w-[240px] truncate">
            {row.address || "No address specified"}
          </span>
        </div>
      ),
    },
    {
      header: "Online Fulfillment",
      cell: (row) => (
        <button
          type="button"
          disabled={togglingId === row.id}
          onClick={() => handleToggleFulfillment(row)}
          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors disabled:opacity-50 ${
            row.isOnlineFulfillment
              ? "bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-400"
          }`}
          title="Click to toggle online order fulfillment"
        >
          <Globe className="h-3.5 w-3.5" />
          {row.isOnlineFulfillment ? "Fulfillment Active" : "Store Only"}
        </button>
      ),
    },
    {
      header: "Actions",
      headerClassName: "text-right",
      className: "text-right",
      cell: (row) => (
        <div className="inline-flex items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => openEditModal(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            title="Edit branch"
          >
            <Pencil className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setDeleteTarget(row)}
            className="rounded-lg p-1.5 text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-950/40 dark:hover:text-red-400"
            title="Delete branch"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            Branches & Warehouses
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Manage retail stores, distribution warehouses, and online
            fulfillment hubs.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
        >
          <Plus className="h-4 w-4" />
          Add Branch / Warehouse
        </button>
      </div>

      <DataTable
        data={filteredBranches}
        columns={columns}
        getRowKey={(row) => row.id}
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Search by name, code, or address..."
        filters={
          <div className="flex items-center gap-1.5">
            {(["ALL", "STORE", "WAREHOUSE"] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTypeFilter(t)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  typeFilter === t
                    ? "bg-[var(--color-primary)] text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {t === "ALL" ? "All" : t === "STORE" ? "Stores" : "Warehouses"}
              </button>
            ))}
          </div>
        }
        emptyTitle="No branches or warehouses found"
        emptyDescription="Add your first retail store or warehouse to begin tracking multi-branch inventory."
      />

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => !isSubmitting && setModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                {editingBranch ? "Edit Location" : "New Branch / Warehouse"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {formError}
                </div>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, name: e.target.value }))
                    }
                    placeholder="Downtown Flagship"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Code *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.code}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        code: e.target.value.toUpperCase(),
                      }))
                    }
                    placeholder="STR-001"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm uppercase focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Location Type
                  </label>
                  <select
                    value={form.type}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        type: e.target.value as BranchType,
                      }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  >
                    <option value="STORE">STORE (Retail / POS)</option>
                    <option value="WAREHOUSE">WAREHOUSE (Storage)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Phone
                  </label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    placeholder="+1 555-0100"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Address
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, address: e.target.value }))
                  }
                  placeholder="123 Commerce Ave, Suite 100"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-800/60">
                <div>
                  <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                    Online Order Fulfillment
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Include this location&apos;s stock in online storefront
                    availability.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={form.isOnlineFulfillment}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      isOnlineFulfillment: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 rounded border-slate-300 text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="rounded-lg bg-[var(--color-primary)] px-4 py-2 text-sm font-semibold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
                >
                  {isSubmitting
                    ? "Saving..."
                    : editingBranch
                      ? "Save Changes"
                      : "Create Location"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Location"
        description={`Are you sure you want to delete "${deleteTarget?.name ?? ""}" (${deleteTarget?.code ?? ""})? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  );
}
