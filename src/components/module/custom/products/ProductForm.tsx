"use client";

import React, { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Barcode,
  ImagePlus,
  Plus,
  Settings,
  Sparkles,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  DEFAULT_AI_STUDIO_SETTINGS,
  fileToResizedDataUrl,
  hasConfiguredAiKey,
  loadAiStudioSettings,
  type AiStudioSettings,
} from "../../../../lib/ai-studio-settings";
import {
  addProductVariantAction,
  createBrandAction,
  createCategoryAction,
  createProductAction,
  updateProductAction,
  updateProductVariantAction,
  uploadMediaAction,
  type IBrand,
  type ICategory,
  type ICreateProductVariantDto,
  type IProduct,
} from "../../../../services/commerce/catalog.service";
import { CACHE_KEYS, invalidateCache } from "../../../../lib/client-cache";
import { usePermission } from "../../../shared/PermissionProvider";

const AiStudioEnhanceModal = dynamic(
  () => import("./AiStudioEnhanceModal").then((m) => m.AiStudioEnhanceModal),
  { ssr: false }
);

const BarcodeStickerModal = dynamic(
  () => import("./BarcodeStickerModal").then((m) => m.BarcodeStickerModal),
  { ssr: false }
);

const HangTagSheetModal = dynamic(
  () => import("./HangTagSheetModal").then((m) => m.HangTagSheetModal),
  { ssr: false }
);

export interface ProductFormProps {
  initialProduct?: IProduct | null;
  initialCategories: ICategory[];
  initialBrands: IBrand[];
}

interface SizeVariantDraft {
  id?: string;
  size: string;
  sku: string;
  barcode: string;
}

const STANDARD_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "3XL"];

const COLOR_SWATCHES = [
  { name: "Black", hex: "#0f172a" },
  { name: "Navy", hex: "#1e3a8a" },
  { name: "White", hex: "#f8fafc" },
  { name: "Olive", hex: "#4d7c0f" },
  { name: "Maroon", hex: "#881337" },
  { name: "Beige", hex: "#d6d3d1" },
  { name: "Grey", hex: "#64748b" },
];

const generateBarcodeNumber = (existingBarcodes: string[] = []): string => {
  const existing = new Set(existingBarcodes);
  for (let attempt = 0; attempt < 20; attempt++) {
    const prefix = "890";
    const body = Array.from({ length: 8 }, () =>
      Math.floor(Math.random() * 10)
    ).join("");
    const digits = (prefix + body).split("").map(Number);
    const sum = digits.reduce(
      (acc, d, i) => acc + d * (i % 2 === 0 ? 1 : 3),
      0
    );
    const check = (10 - (sum % 10)) % 10;
    const candidate = `${prefix}${body}${check}`;
    if (!existing.has(candidate)) return candidate;
  }
  return String(Date.now()).slice(-12);
};

const buildAutoSku = (
  productName: string,
  color: string,
  size: string
): string => {
  const namePart = productName
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 4);
  const colorPart = color
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "")
    .slice(0, 3);
  const sizePart = size
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, "");
  return [namePart || "ITEM", colorPart || "STD", sizePart]
    .filter(Boolean)
    .join("-");
};

export function ProductForm({
  initialProduct,
  initialCategories,
  initialBrands,
}: ProductFormProps) {
  const router = useRouter();
  const { hasPermission } = usePermission();
  const canViewCost = hasPermission("products.view_cost");
  const isEditing = Boolean(initialProduct);

  const [categories, setCategories] = useState<ICategory[]>(initialCategories);
  const [brands, setBrands] = useState<IBrand[]>(initialBrands);

  // Card 1: Garment Details & Unified Pricing
  const [name, setName] = useState(initialProduct?.name ?? "");
  const [categoryId, setCategoryId] = useState(
    initialProduct?.categoryId ??
      (typeof initialProduct?.category === "object" && initialProduct?.category
        ? initialProduct.category.id
        : "")
  );
  const [brandId, setBrandId] = useState(
    initialProduct?.brandId ??
      (typeof initialProduct?.brand === "object" && initialProduct?.brand
        ? initialProduct.brand.id
        : "")
  );
  const [color, setColor] = useState(() => {
    const first = initialProduct?.variants?.[0];
    return first?.attributes?.color ?? first?.color ?? "Black";
  });
  const [description, setDescription] = useState(
    initialProduct?.description ?? ""
  );
  const [thumbnailUrl, setThumbnailUrl] = useState(
    initialProduct?.thumbnailUrl ?? initialProduct?.imageUrl ?? ""
  );
  const [costPrice, setCostPrice] = useState(() => {
    const first = initialProduct?.variants?.[0];
    return first ? String(first.costPrice ?? 0) : "";
  });
  const [sellingPrice, setSellingPrice] = useState(() => {
    const first = initialProduct?.variants?.[0];
    return first ? String(first.sellingPrice ?? 0) : "";
  });
  const [discountPrice, setDiscountPrice] = useState(() => {
    const first = initialProduct?.variants?.[0];
    return typeof first?.discountPrice === "number"
      ? String(first.discountPrice)
      : "";
  });
  const [isOnlineVisible, setIsOnlineVisible] = useState(
    initialProduct?.isOnlineVisible ?? true
  );

  // Card 2: Available Sizes
  const [sizeVariants, setSizeVariants] = useState<SizeVariantDraft[]>(() => {
    if (initialProduct?.variants?.length) {
      return initialProduct.variants.map((v) => ({
        id: v.id,
        size: v.attributes?.size ?? v.size ?? v.name ?? "STD",
        sku: v.sku,
        barcode: v.barcode ?? generateBarcodeNumber(),
      }));
    }
    return [
      {
        size: "M",
        sku: "ITEM-BLK-M",
        barcode: generateBarcodeNumber(),
      },
    ];
  });
  const [customSize, setCustomSize] = useState("");

  // Inline Quick Add Category / Brand Modal
  const [quickAddType, setQuickAddType] = useState<"CATEGORY" | "BRAND" | null>(
    null
  );
  const [quickAddName, setQuickAddName] = useState("");
  const [quickAddError, setQuickAddError] = useState<string | null>(null);
  const [isQuickAdding, setIsQuickAdding] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewVariantIndex, setPreviewVariantIndex] = useState<number | null>(
    null
  );
  const [sheetModalOpen, setSheetModalOpen] = useState(false);

  // AI Studio Enhance state
  const [aiSettings, setAiSettings] = useState<AiStudioSettings>(
    DEFAULT_AI_STUDIO_SETTINGS
  );
  const [rawPhotoDataUrl, setRawPhotoDataUrl] = useState<string | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [showMissingKeyPrompt, setShowMissingKeyPrompt] = useState(false);

  useEffect(() => {
    const syncSettings = () => setAiSettings(loadAiStudioSettings());
    syncSettings();
    window.addEventListener("focus", syncSettings);
    window.addEventListener("storage", syncSettings);
    return () => {
      window.removeEventListener("focus", syncSettings);
      window.removeEventListener("storage", syncSettings);
    };
  }, []);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsUploading(true);
    setError(null);
    setShowMissingKeyPrompt(false);
    try {
      const localPreview = await fileToResizedDataUrl(file, 1024).catch(
        () => null
      );
      if (localPreview) {
        setRawPhotoDataUrl(localPreview);
      }

      const formData = new FormData();
      formData.append("file", file);
      const res = await uploadMediaAction(formData);
      if (res.success && res.data?.url) {
        setThumbnailUrl(res.data.url);
      } else if (localPreview) {
        setThumbnailUrl(localPreview);
      } else {
        setError(res.message || "Image upload failed.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleOpenAiStudio = () => {
    const latest = loadAiStudioSettings();
    setAiSettings(latest);
    if (!hasConfiguredAiKey(latest)) {
      setShowMissingKeyPrompt(true);
      return;
    }
    setShowMissingKeyPrompt(false);
    setAiModalOpen(true);
  };

  const handleQuickAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickAddName.trim() || !quickAddType) return;
    setIsQuickAdding(true);
    setQuickAddError(null);
    try {
      if (quickAddType === "CATEGORY") {
        const res = await createCategoryAction({ name: quickAddName.trim() });
        if (!res.success || !res.data) {
          setQuickAddError(res.message || "Failed to create category.");
          return;
        }
        setCategories((prev) => [...prev, res.data!]);
        setCategoryId(res.data.id);
        invalidateCache(CACHE_KEYS.categories);
      } else {
        const res = await createBrandAction({ name: quickAddName.trim() });
        if (!res.success || !res.data) {
          setQuickAddError(res.message || "Failed to create brand.");
          return;
        }
        setBrands((prev) => [...prev, res.data!]);
        setBrandId(res.data.id);
        invalidateCache(CACHE_KEYS.brands);
      }
      setQuickAddType(null);
      setQuickAddName("");
    } finally {
      setIsQuickAdding(false);
    }
  };

  const toggleSize = (sizeLabel: string) => {
    const normalized = sizeLabel.trim().toUpperCase();
    if (!normalized) return;

    setSizeVariants((prev) => {
      const exists = prev.find((v) => v.size.toUpperCase() === normalized);
      if (exists) {
        if (exists.id || prev.length <= 1) return prev;
        return prev.filter((v) => v.size.toUpperCase() !== normalized);
      }
      const existingBarcodes = prev.map((v) => v.barcode).filter(Boolean);
      return [
        ...prev,
        {
          size: normalized,
          sku: buildAutoSku(name, color, normalized),
          barcode: generateBarcodeNumber(existingBarcodes),
        },
      ];
    });
  };

  const handleAddCustomSize = () => {
    if (!customSize.trim()) return;
    toggleSize(customSize);
    setCustomSize("");
  };

  const updateSizeVariant = (
    index: number,
    field: keyof SizeVariantDraft,
    value: string
  ) => {
    setSizeVariants((prev) =>
      prev.map((v, i) => (i === index ? { ...v, [field]: value } : v))
    );
  };

  const effectiveUnitPrice = discountPrice.trim()
    ? Number(discountPrice)
    : Number(sellingPrice) || 0;

  const buildVariantDto = (v: SizeVariantDraft): ICreateProductVariantDto => {
    const attributes: Record<string, string> = { size: v.size };
    if (color.trim()) attributes.color = color.trim();

    return {
      name: [color.trim(), v.size].filter(Boolean).join(" / "),
      sku: v.sku.trim(),
      barcode: v.barcode.trim() || undefined,
      costPrice: Number(costPrice) || 0,
      sellingPrice: Number(sellingPrice) || 0,
      discountPrice: discountPrice.trim() ? Number(discountPrice) : undefined,
      attributes,
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Garment name is required.");
      return;
    }
    if (sizeVariants.length === 0) {
      setError("Select at least one available size.");
      return;
    }
    if (sizeVariants.some((v) => !v.sku.trim())) {
      setError("Every size row must have a SKU.");
      return;
    }

    setIsSubmitting(true);
    setError(null);
    try {
      if (isEditing && initialProduct) {
        const updateRes = await updateProductAction(initialProduct.id, {
          name: name.trim(),
          categoryId: categoryId || null,
          brandId: brandId || null,
          description: description.trim() || null,
          thumbnailUrl: thumbnailUrl.trim() || null,
          isOnlineVisible,
        });

        if (!updateRes.success) {
          setError(updateRes.message || "Failed to update garment.");
          return;
        }

        for (const v of sizeVariants) {
          const dto = buildVariantDto(v);
          if (v.id) {
            const vRes = await updateProductVariantAction(v.id, dto);
            if (!vRes.success) {
              setError(vRes.message || `Failed to update size ${v.size}.`);
              return;
            }
          } else {
            const vRes = await addProductVariantAction(initialProduct.id, dto);
            if (!vRes.success) {
              setError(vRes.message || `Failed to add size ${v.size}.`);
              return;
            }
          }
        }
      } else {
        const createRes = await createProductAction({
          name: name.trim(),
          categoryId: categoryId || undefined,
          brandId: brandId || undefined,
          description: description.trim() || undefined,
          thumbnailUrl: thumbnailUrl.trim() || undefined,
          isOnlineVisible,
          variants: sizeVariants.map(buildVariantDto),
        });

        if (!createRes.success) {
          setError(createRes.message || "Failed to create garment.");
          return;
        }
      }

      invalidateCache(CACHE_KEYS.products);
      invalidateCache("pos:products:");
      invalidateCache("inventory:");
      router.push("/dashboard/products");
      router.refresh();
    } finally {
      setIsSubmitting(false);
    }
  };

  const previewVariant =
    previewVariantIndex !== null ? sizeVariants[previewVariantIndex] : null;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center gap-3">
        <Link
          href="/dashboard/products"
          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
        >
          <ArrowLeft className="h-4 w-4" />
        </Link>
        <div>
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            {isEditing ? "Edit Garment" : "Add Apparel Product"}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Enter garment details & pricing once, then 1-click toggle available
            sizes.
          </p>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* CARD 1: Garment Details & Pricing */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            1. Garment Details & Pricing
          </h3>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Garment Name *
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Piqué Knit Essential Polo"
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            {/* Category */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Category
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddType("CATEGORY");
                    setQuickAddName("");
                    setQuickAddError(null);
                  }}
                  className="text-[11px] font-semibold text-[var(--color-primary)] hover:underline"
                >
                  + Quick Add
                </button>
              </div>
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Select Category (e.g. Polo, Panjabi)</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Brand */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Brand
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setQuickAddType("BRAND");
                    setQuickAddName("");
                    setQuickAddError(null);
                  }}
                  className="text-[11px] font-semibold text-[var(--color-primary)] hover:underline"
                >
                  + Quick Add
                </button>
              </div>
              <select
                value={brandId}
                onChange={(e) => setBrandId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">Select Brand</option>
                {brands.map((brand) => (
                  <option key={brand.id} value={brand.id}>
                    {brand.name}
                  </option>
                ))}
              </select>
            </div>

            {/* Color + Quick Swatches */}
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Color
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="e.g. Navy, Black, Olive"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm sm:max-w-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
                <div className="flex flex-wrap items-center gap-1.5">
                  {COLOR_SWATCHES.map((swatch) => (
                    <button
                      key={swatch.name}
                      type="button"
                      onClick={() => setColor(swatch.name)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                        color.toLowerCase() === swatch.name.toLowerCase()
                          ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-slate-300"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      {swatch.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Unified BDT Pricing */}
            <div className="sm:col-span-2">
              <div
                className={`grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-800/40 ${
                  canViewCost ? "sm:grid-cols-3" : "sm:grid-cols-2"
                }`}
              >
                {canViewCost && (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Cost Price (৳) *
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="1"
                      required
                      value={costPrice}
                      onChange={(e) => setCostPrice(e.target.value)}
                      placeholder="550"
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                )}
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Selling Price (৳) *
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    required
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    placeholder="950"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Discount Price (৳)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    value={discountPrice}
                    onChange={(e) => setDiscountPrice(e.target.value)}
                    placeholder="Optional (e.g. 850)"
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>
            </div>

            {/* Product Image */}
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Product Image
              </label>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800">
                  {thumbnailUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={thumbnailUrl}
                      alt="Preview"
                      width={64}
                      height={64}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <ImagePlus className="h-6 w-6 text-slate-400" />
                  )}
                </div>
                <div className="flex flex-1 flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    value={thumbnailUrl}
                    onChange={(e) => {
                      setThumbnailUrl(e.target.value);
                      setRawPhotoDataUrl(null);
                    }}
                    placeholder="https://... or upload garment photo"
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                  <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    <ImagePlus className="h-4 w-4" />
                    {isUploading ? "Uploading..." : "Upload Photo"}
                    <input
                      type="file"
                      accept="image/*"
                      disabled={isUploading}
                      onChange={handleImageUpload}
                      className="hidden"
                    />
                  </label>
                  {(thumbnailUrl.trim() || rawPhotoDataUrl) && (
                    <button
                      type="button"
                      onClick={handleOpenAiStudio}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-indigo-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-90"
                    >
                      ✨ AI Studio Enhance
                    </button>
                  )}
                </div>
              </div>

              {(thumbnailUrl.trim() || rawPhotoDataUrl) &&
                (!hasConfiguredAiKey(aiSettings) || showMissingKeyPrompt) && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200">
                    <span>
                      No AI Studio API key configured yet. Add your Google
                      Gemini or OpenAI key to enhance photos and auto-watermark
                      your Store Logo.
                    </span>
                    <Link
                      href="/admin/settings#ai-studio"
                      className="inline-flex items-center gap-1 font-semibold text-amber-900 underline hover:opacity-80 dark:text-amber-100"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      Configure in Settings
                    </Link>
                  </div>
                )}
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                Fabric / Fit Notes (Optional)
              </label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="100% combed cotton piqué, regular fit..."
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/60">
                <div>
                  <span className="block text-sm font-medium text-slate-900 dark:text-slate-100">
                    Show on Online Store
                  </span>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Publish this garment to the public fashion storefront.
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

        {/* CARD 2: Available Sizes (1-Click Size Pills) */}
        <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                2. Available Sizes
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Click size pills to generate SKUs & 12-digit hang-tag barcodes.
                Pricing is inherited automatically from Card 1.
              </p>
            </div>
            {sizeVariants.length > 0 && (
              <button
                type="button"
                onClick={() => setSheetModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Tag className="h-3.5 w-3.5" />
                Print All Hang-Tags
              </button>
            )}
          </div>

          {/* 1-Click Size Pills + Custom Size */}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            {STANDARD_SIZES.map((sz) => {
              const active = sizeVariants.some(
                (v) => v.size.toUpperCase() === sz
              );
              return (
                <button
                  key={sz}
                  type="button"
                  onClick={() => toggleSize(sz)}
                  className={`min-w-[44px] rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
                    active
                      ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white shadow-xs"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  }`}
                >
                  {sz}
                </button>
              );
            })}

            <div className="ml-auto flex items-center gap-1.5">
              <input
                type="text"
                value={customSize}
                onChange={(e) => setCustomSize(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    handleAddCustomSize();
                  }
                }}
                placeholder="Custom (30, 32, 34)"
                className="w-36 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                onClick={handleAddCustomSize}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>

          {/* Generated Size Rows (Size Badge + SKU + Barcode + Print Hang-Tag) */}
          <div className="mt-5 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
            {sizeVariants.map((variant, index) => (
              <div
                key={`${variant.size}-${index}`}
                className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center"
              >
                <span className="inline-flex h-8 w-14 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                  {variant.size}
                </span>

                <div className="flex-1">
                  <label className="mb-0.5 block text-[10px] font-medium uppercase text-slate-400">
                    SKU
                  </label>
                  <input
                    type="text"
                    required
                    value={variant.sku}
                    onChange={(e) =>
                      updateSizeVariant(index, "sku", e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                </div>

                <div className="flex-1">
                  <label className="mb-0.5 block text-[10px] font-medium uppercase text-slate-400">
                    12-Digit Hang-Tag Barcode
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={variant.barcode}
                      onChange={(e) =>
                        updateSizeVariant(index, "barcode", e.target.value)
                      }
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateSizeVariant(
                          index,
                          "barcode",
                          generateBarcodeNumber(
                            sizeVariants.map((v) => v.barcode).filter(Boolean)
                          )
                        )
                      }
                      className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                      title="Regenerate 12-digit barcode"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => setPreviewVariantIndex(index)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Barcode className="h-3.5 w-3.5" />
                    Print Hang-Tag
                  </button>
                  {sizeVariants.length > 1 && !variant.id && (
                    <button
                      type="button"
                      onClick={() => toggleSize(variant.size)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      title="Remove size"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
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
                ? "Update Garment"
                : "Save Garment"}
          </button>
        </div>
      </form>

      {/* Quick Add Category / Brand Modal */}
      {quickAddType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => !isQuickAdding && setQuickAddType(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-sm font-semibold">
                Quick Add {quickAddType === "CATEGORY" ? "Category" : "Brand"}
              </h3>
              <button
                type="button"
                onClick={() => setQuickAddType(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleQuickAddSubmit} className="mt-4 space-y-3">
              {quickAddError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {quickAddError}
                </div>
              )}
              <div>
                <label className="mb-1 block text-xs font-medium">Name *</label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={quickAddName}
                  onChange={(e) => setQuickAddName(e.target.value)}
                  placeholder={
                    quickAddType === "CATEGORY"
                      ? "e.g. Panjabi, Polo, Denim"
                      : "e.g. Aarong, Yellow"
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setQuickAddType(null)}
                  className="rounded-lg border border-slate-200 px-3.5 py-1.5 text-xs font-medium dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isQuickAdding}
                  className="rounded-lg bg-[var(--color-primary)] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
                >
                  {isQuickAdding ? "Creating..." : "Create"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewVariant && (
        <BarcodeStickerModal
          isOpen={previewVariantIndex !== null}
          onClose={() => setPreviewVariantIndex(null)}
          productName={name || "Garment Preview"}
          variantLabel={[color, previewVariant.size]
            .filter(Boolean)
            .join(" / ")}
          sku={previewVariant.sku || "SKU-PREVIEW"}
          barcode={previewVariant.barcode || previewVariant.sku}
          price={effectiveUnitPrice}
        />
      )}

      {sheetModalOpen && (
        <HangTagSheetModal
          isOpen={sheetModalOpen}
          onClose={() => setSheetModalOpen(false)}
          productName={name || "Garment"}
          color={color}
          tags={sizeVariants.map((v) => ({
            size: v.size,
            sku: v.sku,
            barcode: v.barcode,
            price: effectiveUnitPrice,
          }))}
        />
      )}

      {aiModalOpen && (
        <AiStudioEnhanceModal
          isOpen={aiModalOpen}
          onClose={() => setAiModalOpen(false)}
          rawImageUrl={rawPhotoDataUrl || thumbnailUrl}
          productName={name}
          color={color}
          settings={aiSettings}
          onApply={(appliedUrl) => {
            setThumbnailUrl(appliedUrl);
            setRawPhotoDataUrl(null);
          }}
        />
      )}
    </div>
  );
}
