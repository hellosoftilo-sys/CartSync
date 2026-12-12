"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Barcode,
  ImagePlus,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  createProductAction,
  updateProductAction,
  uploadMediaAction,
  type IProduct,
} from "../../../../services/custom/product.service";
import { BarcodeStickerModal } from "./BarcodeStickerModal";

export interface ProductFormProps {
  initialProduct?: IProduct | null;
}

interface VariantDraft {
  id?: string;
  sku: string;
  barcode: string;
  size: string;
  color: string;
  costPrice: string;
  sellingPrice: string;
  discountPrice: string;
  lowStockThreshold: string;
}

const generateBarcodeNumber = () => {
  const prefix = "890";
  const body = Array.from({ length: 9 }, () =>
    Math.floor(Math.random() * 10)
  ).join("");
  const digits = (prefix + body).split("").map(Number);
  const sum = digits.reduce(
    (acc, d, i) => acc + d * (i % 2 === 0 ? 1 : 3),
    0
  );
  const check = (10 - (sum % 10)) % 10;
  return `${prefix}${body}${check}`;
};

const createEmptyVariant = (): VariantDraft => ({
  sku: "",
  barcode: generateBarcodeNumber(),
  size: "",
  color: "",
  costPrice: "0",
  sellingPrice: "0",
  discountPrice: "",
  lowStockThreshold: "5",
});

export function ProductForm({ initialProduct }: ProductFormProps) {
  const router = useRouter();
  const isEditing = Boolean(initialProduct);

  const [name, setName] = useState(initialProduct?.name ?? "");
  const [category, setCategory] = useState(initialProduct?.category ?? "");
  const [brand, setBrand] = useState(initialProduct?.brand ?? "");
  const [description, setDescription] = useState(
    initialProduct?.description ?? ""
  );
  const [imageUrl, setImageUrl] = useState(initialProduct?.imageUrl ?? "");
  const [isOnlineVisible, setIsOnlineVisible] = useState(
    initialProduct?.isOnlineVisible ?? true
  );
  const [variants, setVariants] = useState<VariantDraft[]>(() => {
    if (initialProduct?.variants?.length) {
      return initialProduct.variants.map((v) => ({
        id: v.id,
        sku: v.sku,
        barcode: v.barcode,
        size: v.size ?? "",
        color: v.color ?? "",
        costPrice: String(v.costPrice ?? 0),
        sellingPrice: String(v.sellingPrice ?? 0),
        discountPrice:
          typeof v.discountPrice === "number" ? String(v.discountPrice) : "",
        lowStockThreshold: String(v.lowStockThreshold ?? 5),
      }));
    }
    return [createEmptyVariant()];
  });

  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewVariantIndex, setPreviewVariantIndex] = useState<number | null>(
    null
  );

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await uploadMediaAction(formData);
      if (res.success && res.data?.url) {
        setImageUrl(res.data.url);
      } else {
        setError(res.message || "Image upload failed.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const updateVariant = (
    index: number,
    field: keyof VariantDraft,
    value: string
  ) => {
    setVariants((prev) =>
      prev.map((v, i) => (i === index ? { ...v, [field]: value } : v))
    );
  };

  const addVariant = () => {
    setVariants((prev) => [...prev, createEmptyVariant()]);
  };

  const removeVariant = (index: number) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Product name is required.");
      return;
    }
    if (variants.some((v) => !v.sku.trim())) {
      setError("Every variant must have a SKU.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        category: category.trim() || undefined,
        brand: brand.trim() || undefined,
        description: description.trim() || undefined,
        imageUrl: imageUrl.trim() || undefined,
        isOnlineVisible,
        variants: variants.map((v) => ({
          id: v.id,
          sku: v.sku.trim(),
          barcode: v.barcode.trim() || generateBarcodeNumber(),
          size: v.size.trim() || undefined,
          color: v.color.trim() || undefined,
          costPrice: Number(v.costPrice) || 0,
          sellingPrice: Number(v.sellingPrice) || 0,
          discountPrice: v.discountPrice.trim()
            ? Number(v.discountPrice)
            : null,
          lowStockThreshold: Number(v.lowStockThreshold) || 5,
        })),
      };

      const res = isEditing
        ? await updateProductAction(initialProduct!.id, payload)
        : await createProductAction(payload);

      if (!res.success) {
        setError(res.message || "Failed to save product.");
        return;
      }

      router.push("/dashboard/products");
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  };

  const previewVariant =
    previewVariantIndex !== null ? variants[previewVariantIndex] : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/products"
            className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
              {isEditing ? "Edit Product" : "Create New Product"}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Configure catalog metadata, variants, pricing, and barcode labels.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Core Details */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Product Information
          </h3>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Product Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Classic Cotton Crewneck Tee"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Category
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Apparel"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Brand
              </label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="CartSync Essentials"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Description
              </label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Short product description shown on storefront..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            {/* Image Upload & URL */}
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Product Image
              </label>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                  {imageUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={imageUrl}
                      alt="Preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="h-6 w-6 text-slate-400" />
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="https://... or upload via /media/upload"
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                  <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <ImagePlus className="h-4 w-4" />
                    {isUploading ? "Uploading..." : "Upload File"}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isUploading}
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/60">
                <div>
                  <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                    Online Storefront Visibility
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Show this product on the public storefront when Storefront
                    channel is enabled.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={isOnlineVisible}
                  onChange={(e) => setIsOnlineVisible(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[var(--color-primary)] focus:ring-[var(--color-primary)]"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Variants */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Variants & Pricing
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Add size/color variants with individual SKUs, pricing, and
                barcodes.
              </p>
            </div>
            <button
              type="button"
              onClick={addVariant}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Plus className="h-3.5 w-3.5" />
              Add Variant
            </button>
          </div>

          <div className="mt-4 space-y-4">
            {variants.map((variant, index) => (
              <div
                key={index}
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Variant #{index + 1}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewVariantIndex(index)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Barcode className="h-3.5 w-3.5" />
                      Sticker Preview
                    </button>
                    {variants.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeVariant(index)}
                        className="rounded-md p-1 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/40"
                        title="Remove variant"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      SKU *
                    </label>
                    <input
                      type="text"
                      required
                      value={variant.sku}
                      onChange={(e) =>
                        updateVariant(index, "sku", e.target.value)
                      }
                      placeholder="TEE-BLK-M"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Barcode
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={variant.barcode}
                        onChange={(e) =>
                          updateVariant(index, "barcode", e.target.value)
                        }
                        placeholder="8901234567890"
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          updateVariant(
                            index,
                            "barcode",
                            generateBarcodeNumber()
                          )
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        title="Auto-generate EAN-13 barcode"
                      >
                        <Sparkles className="h-3 w-3" />
                        Auto
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Low Stock Alert
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={variant.lowStockThreshold}
                      onChange={(e) =>
                        updateVariant(
                          index,
                          "lowStockThreshold",
                          e.target.value
                        )
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Size
                    </label>
                    <input
                      type="text"
                      value={variant.size}
                      onChange={(e) =>
                        updateVariant(index, "size", e.target.value)
                      }
                      placeholder="M, L, XL"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Color
                    </label>
                    <input
                      type="text"
                      value={variant.color}
                      onChange={(e) =>
                        updateVariant(index, "color", e.target.value)
                      }
                      placeholder="Midnight Black"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Cost Price *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      required
                      value={variant.costPrice}
                      onChange={(e) =>
                        updateVariant(index, "costPrice", e.target.value)
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Selling Price *
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      required
                      value={variant.sellingPrice}
                      onChange={(e) =>
                        updateVariant(index, "sellingPrice", e.target.value)
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                      Discount Price
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={variant.discountPrice}
                      onChange={(e) =>
                        updateVariant(index, "discountPrice", e.target.value)
                      }
                      placeholder="Optional"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex justify-end gap-3">
          <Link
            href="/dashboard/products"
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-lg bg-[var(--color-primary)] px-5 py-2 text-sm font-semibold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
          >
            {isSubmitting
              ? "Saving..."
              : isEditing
                ? "Update Product"
                : "Create Product"}
          </button>
        </div>
      </form>

      {previewVariant && (
        <BarcodeStickerModal
          isOpen={previewVariantIndex !== null}
          onClose={() => setPreviewVariantIndex(null)}
          productName={name || "Product Preview"}
          variantLabel={[previewVariant.size, previewVariant.color]
            .filter(Boolean)
            .join(" / ")}
          sku={previewVariant.sku || "SKU-PREVIEW"}
          barcode={previewVariant.barcode || previewVariant.sku}
          price={
            previewVariant.discountPrice
              ? Number(previewVariant.discountPrice)
              : Number(previewVariant.sellingPrice)
          }
        />
      )}
    </div>
  );
}
