"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Barcode,
  ChevronDown,
  ChevronUp,
  ImagePlus,
  Layers,
  Palette,
  Plus,
  Sparkles,
  Tag,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
import {
  DEFAULT_AI_STUDIO_SETTINGS,
  fileToResizedDataUrl,
  loadAiStudioSettings,
  prepareImageForUpload,
  type AiStudioSettings,
} from "../../../../lib/ai-studio-settings";
import {
  addProductVariantAction,
  createBrandAction,
  createCategoryAction,
  createProductAction,
  updateProductAction,
  updateProductVariantAction,
  uploadManyMediaAction,
  uploadMediaAction,
  type IBrand,
  type ICategory,
  type ICreateProductVariantDto,
  type IProduct,
  type IProductVariant,
} from "../../../../services/commerce/catalog.service";
import { createInventoryMovementAction } from "../../../../services/commerce/inventory.service";
import { CACHE_KEYS, invalidateCache } from "../../../../lib/client-cache";
import { useBranch } from "../../../../context/BranchContext";
import { usePermission } from "../../../shared/PermissionProvider";
import { ProductImageUploader } from "./ProductImageUploader";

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
  openingStock: string;
  existingStock?: number;
}

type SizePresetKey = "TOPWEAR" | "BOTTOMWEAR" | "FREE";

const SIZE_PRESETS: Record<
  SizePresetKey,
  { label: string; sizes: string[] }
> = {
  TOPWEAR: {
    label: "Topwear S–XXL",
    sizes: ["XS", "S", "M", "L", "XL", "XXL"],
  },
  BOTTOMWEAR: {
    label: "Bottomwear 28–38",
    sizes: ["28", "30", "32", "34", "36", "38"],
  },
  FREE: {
    label: "Free Size",
    sizes: ["FREE"],
  },
};

const COLOR_SWATCHES = [
  { name: "Black", hex: "#0f172a" },
  { name: "Navy", hex: "#1e3a8a" },
  { name: "White", hex: "#f8fafc" },
  { name: "Olive", hex: "#4d7c0f" },
  { name: "Maroon", hex: "#881337" },
  { name: "Beige", hex: "#d6d3d1" },
  { name: "Grey", hex: "#64748b" },
  { name: "Emerald", hex: "#059669" },
  { name: "Mustard", hex: "#ca8a04" },
];

const resolveColorHex = (colorValue: string): string => {
  const trimmed = colorValue.trim();
  if (!trimmed) return "#94a3b8";
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(trimmed)) {
    return trimmed;
  }
  const matched = COLOR_SWATCHES.find(
    (s) => s.name.toLowerCase() === trimmed.toLowerCase()
  );
  return matched ? matched.hex : "#64748b";
};

const getVariantExistingStock = (variant: IProductVariant): number => {
  const rows = variant.inventories ?? variant.stocks ?? [];
  return rows.reduce(
    (sum, r) => sum + Number(r.stockQty ?? r.physicalStock ?? 0),
    0
  );
};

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
  const { branches, selectedBranchId } = useBranch();
  const canViewCost = hasPermission("products.view_cost");
  const isEditing = Boolean(initialProduct);

  const [categories, setCategories] = useState<ICategory[]>(initialCategories);
  const [brands, setBrands] = useState<IBrand[]>(initialBrands);

  // Zone A: Primary Details + Hero Image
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
  const [thumbnailUrl, setThumbnailUrl] = useState(
    initialProduct?.thumbnailUrl ?? initialProduct?.imageUrl ?? ""
  );
  const [galleryUrls, setGalleryUrls] = useState<string[]>(
    initialProduct?.galleryUrls ?? []
  );

  // Zone B Strip 1: Color
  const [color, setColor] = useState(() => {
    const first = initialProduct?.variants?.[0];
    return first?.attributes?.color ?? first?.color ?? "Black";
  });

  // Zone B Strip 2: Pricing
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

  // Zone B Strip 3: Size Matrix & Initial Stock
  const [sizePreset, setSizePreset] = useState<SizePresetKey>("TOPWEAR");
  const [sizeVariants, setSizeVariants] = useState<SizeVariantDraft[]>(() => {
    if (initialProduct?.variants?.length) {
      return initialProduct.variants.map((v) => ({
        id: v.id,
        size: v.attributes?.size ?? v.size ?? v.name ?? "STD",
        sku: v.sku,
        barcode: v.barcode ?? generateBarcodeNumber(),
        openingStock: "",
        existingStock: getVariantExistingStock(v),
      }));
    }
    return [
      {
        size: "M",
        sku: "ITEM-BLK-M",
        barcode: generateBarcodeNumber(),
        openingStock: "10",
      },
    ];
  });
  const [customSize, setCustomSize] = useState("");
  const [bulkStockInput, setBulkStockInput] = useState("");
  const [stockBranchId, setStockBranchId] = useState("");
  const effectiveStockBranchId =
    stockBranchId ||
    (selectedBranchId && selectedBranchId !== "ALL"
      ? selectedBranchId
      : branches[0]?.id ?? "");

  // Optional secondary details (Fabric notes, Storefront visibility, Gallery)
  const [showExtraDetails, setShowExtraDetails] = useState(() =>
    Boolean(
      initialProduct?.description ||
        (initialProduct?.galleryUrls && initialProduct.galleryUrls.length > 0)
    )
  );
  const [description, setDescription] = useState(
    initialProduct?.description ?? ""
  );
  const [isOnlineVisible, setIsOnlineVisible] = useState(
    initialProduct?.isOnlineVisible ?? true
  );

  // Inline Quick Add Category / Brand Modal
  const [quickAddType, setQuickAddType] = useState<"CATEGORY" | "BRAND" | null>(
    null
  );
  const [quickAddName, setQuickAddName] = useState("");
  const [quickAddError, setQuickAddError] = useState<string | null>(null);
  const [isQuickAdding, setIsQuickAdding] = useState(false);

  const [isUploading, setIsUploading] = useState(false);
  const [isUploadingGallery, setIsUploadingGallery] = useState(false);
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

  const handlePrimaryImageFile = async (file: File) => {
    setIsUploading(true);
    setError(null);
    try {
      const [localPreview, readyFile] = await Promise.all([
        fileToResizedDataUrl(file, 1024).catch(() => null),
        prepareImageForUpload(file),
      ]);
      if (localPreview) {
        setRawPhotoDataUrl(localPreview);
      }

      const formData = new FormData();
      formData.append("file", readyFile);
      formData.append("folder", "products");
      const res = await uploadMediaAction(formData, "products");
      if (res.success && res.data?.url) {
        setThumbnailUrl(res.data.url);
      } else {
        setError(res.message || "Image upload failed. Please try again.");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Image upload failed. Please try again."
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.target;
    const selectedFiles = Array.from(inputEl.files ?? []);
    if (selectedFiles.length === 0) return;

    const remainingSlots = Math.max(0, 10 - galleryUrls.length);
    if (remainingSlots === 0) {
      setError("You can attach up to 10 gallery images per garment.");
      inputEl.value = "";
      return;
    }

    const filesToUpload = selectedFiles.slice(0, remainingSlots);
    setIsUploadingGallery(true);
    setError(null);
    try {
      const preparedFiles = await Promise.all(
        filesToUpload.map((file) => prepareImageForUpload(file))
      );
      const formData = new FormData();
      for (const file of preparedFiles) {
        formData.append("files", file);
      }
      formData.append("folder", "products");

      const res = await uploadManyMediaAction(formData, "products");
      if (res.success && Array.isArray(res.data)) {
        const uploadedUrls = res.data
          .map((item) => item?.url)
          .filter(
            (url): url is string => typeof url === "string" && url.length > 0
          );
        if (uploadedUrls.length > 0) {
          setGalleryUrls((prev) => [...prev, ...uploadedUrls].slice(0, 10));
        } else {
          setError("Gallery upload succeeded but returned no image URLs.");
        }
      } else {
        setError(res.message || "Gallery upload failed. Please try again.");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gallery upload failed. Please try again."
      );
    } finally {
      inputEl.value = "";
      setIsUploadingGallery(false);
    }
  };

  const handleOpenAiStudio = () => {
    const latest = loadAiStudioSettings();
    setAiSettings(latest);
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
          openingStock: bulkStockInput.trim() || "0",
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

  const handleApplyBulkStock = (valueOverride?: string) => {
    const raw = (valueOverride ?? bulkStockInput).trim();
    if (raw === "") return;
    const sanitized = String(Math.max(0, Math.trunc(Number(raw) || 0)));
    setBulkStockInput(sanitized);
    setSizeVariants((prev) =>
      prev.map((v) => (v.id ? v : { ...v, openingStock: sanitized }))
    );
  };

  // Live Pricing & Margin Calculations
  const costNum = Number(costPrice) || 0;
  const sellingNum = Number(sellingPrice) || 0;
  const discountNum = discountPrice.trim() ? Number(discountPrice) : 0;
  const effectiveUnitPrice =
    discountPrice.trim() && discountNum > 0 ? discountNum : sellingNum;
  const profitPerPiece = effectiveUnitPrice - costNum;
  const marginPercent =
    effectiveUnitPrice > 0
      ? Math.round((profitPerPiece / effectiveUnitPrice) * 100)
      : 0;
  const hasPricingInput = sellingPrice.trim() !== "" && effectiveUnitPrice > 0;

  // Live Summary Calculations
  const summaryStats = useMemo(() => {
    const newOpeningUnits = sizeVariants.reduce((sum, v) => {
      if (v.id) return sum;
      return sum + Math.max(0, Math.trunc(Number(v.openingStock) || 0));
    }, 0);
    const totalExistingUnits = sizeVariants.reduce(
      (sum, v) => sum + (v.existingStock ?? 0),
      0
    );
    const totalUnits = isEditing
      ? totalExistingUnits + newOpeningUnits
      : newOpeningUnits;
    const unitValuation =
      canViewCost && costNum > 0 ? costNum : effectiveUnitPrice;
    const estStockValue = totalUnits * unitValuation;

    return {
      variantCount: sizeVariants.length,
      totalUnits,
      newOpeningUnits,
      estStockValue,
    };
  }, [sizeVariants, isEditing, canViewCost, costNum, effectiveUnitPrice]);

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

  const applyOpeningStockForVariants = async (
    createdVariants: Array<{ variantId: string; sku: string; qty: number }>
  ) => {
    const targetBranch = effectiveStockBranchId;
    if (!targetBranch) return;

    const tasks = createdVariants
      .filter((item) => item.qty > 0 && item.variantId)
      .map((item) =>
        createInventoryMovementAction({
          branchId: targetBranch,
          variantId: item.variantId,
          type: "PURCHASE",
          quantity: item.qty,
          note: "Opening stock on garment creation",
        })
      );

    if (tasks.length > 0) {
      await Promise.allSettled(tasks);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Garment name is required.");
      return;
    }
    if (categories.length > 0 && !categoryId) {
      setError("Please select a category.");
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
          galleryUrls,
          isOnlineVisible,
        });

        if (!updateRes.success) {
          setError(updateRes.message || "Failed to update garment.");
          return;
        }

        const newlyAddedForStock: Array<{
          variantId: string;
          sku: string;
          qty: number;
        }> = [];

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
            const qty = Math.max(0, Math.trunc(Number(v.openingStock) || 0));
            if (vRes.data?.id && qty > 0) {
              newlyAddedForStock.push({
                variantId: vRes.data.id,
                sku: v.sku,
                qty,
              });
            }
          }
        }

        await applyOpeningStockForVariants(newlyAddedForStock);
      } else {
        const createRes = await createProductAction({
          name: name.trim(),
          categoryId: categoryId || undefined,
          brandId: brandId || undefined,
          description: description.trim() || undefined,
          thumbnailUrl: thumbnailUrl.trim() || undefined,
          galleryUrls: galleryUrls.length > 0 ? galleryUrls : undefined,
          isOnlineVisible,
          variants: sizeVariants.map(buildVariantDto),
        });

        if (!createRes.success) {
          setError(createRes.message || "Failed to create garment.");
          return;
        }

        const createdVariants = createRes.data?.variants ?? [];
        const stockPayload = sizeVariants
          .map((draft, idx) => {
            const matched =
              createdVariants.find(
                (cv) => cv.sku.toLowerCase() === draft.sku.trim().toLowerCase()
              ) ?? createdVariants[idx];
            return {
              variantId: matched?.id ?? "",
              sku: draft.sku,
              qty: Math.max(0, Math.trunc(Number(draft.openingStock) || 0)),
            };
          })
          .filter((item) => item.variantId && item.qty > 0);

        await applyOpeningStockForVariants(stockPayload);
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
  const activeColorHex = resolveColorHex(color);

  return (
    <div className="mx-auto max-w-6xl space-y-6 pb-8">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/dashboard/products"
            className="rounded-xl border border-slate-200 bg-white p-2.5 text-slate-600 shadow-xs transition hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div>
            <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {isEditing ? "Edit Apparel Product" : "Add Apparel Product"}
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Fast showroom entry: upload photo, pick color & pricing, and
              generate size variants in one view.
            </p>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* ================================================================ */}
        {/* ZONE A: Top Split Grid (Primary Inputs Left + Hero Upload Right) */}
        {/* ================================================================ */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column: 3 Stacked Primary Inputs */}
            <div className="flex flex-col justify-between space-y-4 lg:col-span-7">
              {/* Row 1: Garment Name * */}
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Garment Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g., Piqué Knit Essential Polo"
                  className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {/* Row 2: Category * */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Category <span className="text-red-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickAddType("CATEGORY");
                      setQuickAddName("");
                      setQuickAddError(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
                  >
                    + Quick Add
                  </button>
                </div>
                <select
                  required={categories.length > 0}
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">
                    Select Category (e.g., Polo, Panjabi, Denim)
                  </option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Row 3: Brand */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Brand
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickAddType("BRAND");
                      setQuickAddName("");
                      setQuickAddError(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-semibold text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/40"
                  >
                    + Quick Add
                  </button>
                </div>
                <select
                  value={brandId}
                  onChange={(e) => setBrandId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">Select Brand (Optional)</option>
                  {brands.map((brand) => (
                    <option key={brand.id} value={brand.id}>
                      {brand.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Right Column: Hero Drag-and-Drop Image Upload Box */}
            <div className="lg:col-span-5">
              <ProductImageUploader
                imageUrl={thumbnailUrl}
                previewFallbackUrl={rawPhotoDataUrl}
                isUploading={isUploading}
                onFileSelected={handlePrimaryImageFile}
                onRemove={() => {
                  setThumbnailUrl("");
                  setRawPhotoDataUrl(null);
                }}
                onOpenAiStudio={
                  thumbnailUrl.trim() || rawPhotoDataUrl
                    ? handleOpenAiStudio
                    : undefined
                }
                onError={(msg) => setError(msg)}
              />
            </div>
          </div>
        </div>

        {/* ================================================================ */}
        {/* ZONE B: Full-Width Stacked Horizontal Strips                     */}
        {/* ================================================================ */}
        <div className="mt-6 space-y-4">
          {/* Strip 1: Color Selection & Swatch Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              {/* Left: Color Input with Live Dot Preview */}
              <div className="w-full lg:max-w-xs">
                <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  <Palette className="h-3.5 w-3.5 text-slate-400" />
                  Garment Color
                </label>
                <div className="relative flex items-center">
                  <span
                    className="pointer-events-none absolute left-3 h-4 w-4 rounded-full border border-slate-300 shadow-2xs dark:border-slate-600"
                    style={{ backgroundColor: activeColorHex }}
                  />
                  <input
                    type="text"
                    value={color}
                    onChange={(e) => setColor(e.target.value)}
                    placeholder="e.g., Black"
                    className="w-full rounded-xl border border-slate-200 bg-white py-2.5 pr-3 pl-9 text-sm font-medium text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              </div>

              {/* Right: Interactive Swatch Pills + Custom Color Picker */}
              <div className="flex flex-1 flex-wrap items-center gap-2 lg:justify-end">
                {COLOR_SWATCHES.map((swatch) => {
                  const isActive =
                    color.trim().toLowerCase() === swatch.name.toLowerCase();
                  return (
                    <button
                      key={swatch.name}
                      type="button"
                      onClick={() => setColor(swatch.name)}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all ${
                        isActive
                          ? "border-blue-600 bg-blue-50 text-blue-700 ring-2 ring-blue-500/25 dark:border-blue-500 dark:bg-blue-950/50 dark:text-blue-300"
                          : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-slate-300/80"
                        style={{ backgroundColor: swatch.hex }}
                      />
                      {swatch.name}
                    </button>
                  );
                })}

                <label
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-dashed border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-500 hover:bg-blue-50/40 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
                  title="Pick a custom color"
                >
                  <Plus className="h-3.5 w-3.5 text-blue-600" />
                  Custom Color
                  <input
                    type="color"
                    value={activeColorHex}
                    onChange={(e) => setColor(e.target.value.toUpperCase())}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          </div>

          {/* Strip 2: Pricing & Live Profit Margin Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <div
              className={`grid grid-cols-1 items-end gap-4 ${
                canViewCost ? "md:grid-cols-4" : "md:grid-cols-3"
              }`}
            >
              {canViewCost && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                    Cost Price (৳) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="1"
                    required
                    value={costPrice}
                    onChange={(e) => setCostPrice(e.target.value)}
                    placeholder="550"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Selling Price (৳) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  required
                  value={sellingPrice}
                  onChange={(e) => setSellingPrice(e.target.value)}
                  placeholder="950"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Discount Price (৳){" "}
                  <span className="font-normal normal-case text-slate-400">
                    (Optional)
                  </span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="1"
                  value={discountPrice}
                  onChange={(e) => setDiscountPrice(e.target.value)}
                  placeholder="e.g. 850"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm font-semibold text-slate-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                />
              </div>

              {/* 4th Column: Live Profit & Margin Visualizer Pill */}
              <div>
                {canViewCost ? (
                  !hasPricingInput ? (
                    <div className="flex h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-400">
                      Enter price to preview margin
                    </div>
                  ) : profitPerPiece < 0 ? (
                    <div className="flex h-[42px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-bold text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                      <AlertTriangle className="h-4 w-4 shrink-0" />
                      <span>
                        Loss: -৳{Math.abs(profitPerPiece).toLocaleString()} / pc
                        ({marginPercent}%)
                      </span>
                    </div>
                  ) : (
                    <div className="flex h-[42px] items-center justify-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 text-xs font-bold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <TrendingUp className="h-4 w-4 shrink-0" />
                      <span>
                        Profit: ৳{profitPerPiece.toLocaleString()} / pc (
                        {marginPercent}% Margin)
                      </span>
                    </div>
                  )
                ) : (
                  <div className="flex h-[42px] items-center justify-center rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                    Active Tag Price: ৳{effectiveUnitPrice.toLocaleString()}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Strip 3: 1-Click Size Matrix & Initial Stock Bar */}
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-slate-900">
            {/* Top Bar: Title + Preset Switcher + Print Hang-Tags */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  1-Click Size Matrix & Opening Stock
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Toggle sizes to auto-generate SKUs, 12-digit hang-tag barcodes,
                  and opening stock.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Preset Switcher */}
                <div className="inline-flex rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
                  {(Object.keys(SIZE_PRESETS) as SizePresetKey[]).map((key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setSizePreset(key)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                        sizePreset === key
                          ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-900 dark:text-slate-100"
                          : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
                      }`}
                    >
                      {SIZE_PRESETS[key].label}
                    </button>
                  ))}
                </div>

                {sizeVariants.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSheetModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <Tag className="h-3.5 w-3.5" />
                    Print All Hang-Tags
                  </button>
                )}
              </div>
            </div>

            {/* Interactive Size Toggle Pills + Custom Size + Bulk Set All Stock */}
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {SIZE_PRESETS[sizePreset].sizes.map((sz) => {
                const active = sizeVariants.some(
                  (v) => v.size.toUpperCase() === sz
                );
                return (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => toggleSize(sz)}
                    className={`min-w-[46px] rounded-xl border px-3.5 py-1.5 text-xs font-bold transition-all ${
                      active
                        ? "border-blue-600 bg-blue-600 text-white shadow-xs"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                  >
                    {sz}
                  </button>
                );
              })}

              {/* Custom Size Input */}
              <div className="flex items-center gap-1.5">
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
                  placeholder="Custom size..."
                  className="w-28 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
                <button
                  type="button"
                  onClick={handleAddCustomSize}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add
                </button>
              </div>

              {/* Bulk "Set All Stock" + Target Branch */}
              <div className="ml-auto flex flex-wrap items-center gap-2">
                {branches.length > 1 && (
                  <select
                    value={effectiveStockBranchId}
                    onChange={(e) => setStockBranchId(e.target.value)}
                    aria-label="Opening stock branch"
                    className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        Stock @ {b.name}
                      </option>
                    ))}
                  </select>
                )}

                <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 p-1 dark:border-slate-700 dark:bg-slate-800">
                  <input
                    type="number"
                    min={0}
                    value={bulkStockInput}
                    onChange={(e) => setBulkStockInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleApplyBulkStock();
                      }
                    }}
                    placeholder="Qty"
                    className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-600 dark:bg-slate-900 dark:text-slate-100"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyBulkStock()}
                    className="rounded-lg bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
                  >
                    Set All Stock
                  </button>
                </div>
              </div>
            </div>

            {/* Compact Inline Size Variant Rows */}
            <div className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-800">
              {sizeVariants.map((variant, index) => (
                <div
                  key={`${variant.size}-${index}`}
                  className="grid grid-cols-1 items-center gap-3 p-3.5 sm:grid-cols-12"
                >
                  {/* Size Badge */}
                  <div className="sm:col-span-1">
                    <span className="inline-flex h-9 w-full min-w-[46px] items-center justify-center rounded-xl bg-slate-900 px-2 text-xs font-bold text-white dark:bg-slate-100 dark:text-slate-900">
                      {variant.size}
                    </span>
                  </div>

                  {/* SKU */}
                  <div className="sm:col-span-3">
                    <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      SKU
                    </label>
                    <input
                      type="text"
                      required
                      value={variant.sku}
                      onChange={(e) =>
                        updateSizeVariant(index, "sku", e.target.value)
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  {/* 12-Digit Barcode */}
                  <div className="sm:col-span-4">
                    <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      12-Digit Barcode
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={variant.barcode}
                        onChange={(e) =>
                          updateSizeVariant(index, "barcode", e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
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
                        className="rounded-lg border border-slate-200 px-2 py-1 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                        title="Regenerate 12-digit barcode"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Opening Stock Qty */}
                  <div className="sm:col-span-2">
                    <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                      {variant.id ? "Current Stock" : "Opening Stock"}
                    </label>
                    {variant.id ? (
                      <div className="flex h-[30px] items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-200">
                        {variant.existingStock ?? 0} pcs
                      </div>
                    ) : (
                      <input
                        type="number"
                        min={0}
                        step="1"
                        value={variant.openingStock}
                        onChange={(e) =>
                          updateSizeVariant(
                            index,
                            "openingStock",
                            e.target.value
                          )
                        }
                        placeholder="0"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                      />
                    )}
                  </div>

                  {/* Row Actions */}
                  <div className="flex items-center justify-end gap-1.5 sm:col-span-2 sm:pt-4">
                    <button
                      type="button"
                      onClick={() => setPreviewVariantIndex(index)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      title="Print Hang-Tag"
                    >
                      <Barcode className="h-3.5 w-3.5" />
                      <span className="hidden xl:inline">Tag</span>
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

          {/* Optional Compact Strip: Fabric Notes, Gallery & Online Visibility */}
          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs dark:border-slate-800 dark:bg-slate-900">
            <button
              type="button"
              onClick={() => setShowExtraDetails((prev) => !prev)}
              className="flex w-full items-center justify-between px-5 py-3.5 text-left"
            >
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-slate-400" />
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                  Optional: Gallery Photos, Fabric Notes & Storefront Visibility
                </span>
                {galleryUrls.length > 0 && (
                  <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    {galleryUrls.length} gallery
                  </span>
                )}
              </div>
              {showExtraDetails ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {showExtraDetails && (
              <div className="space-y-4 border-t border-slate-100 px-5 py-4 dark:border-slate-800">
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Fabric / Fit Notes (Optional)
                    </label>
                    <textarea
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      placeholder="100% combed cotton piqué, regular fit..."
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>

                  <div className="flex flex-col justify-between gap-3">
                    <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-800/60">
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
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Gallery Photos ({galleryUrls.length}/10)
                    </span>
                    <label
                      className={`inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 ${
                        isUploadingGallery || galleryUrls.length >= 10
                          ? "cursor-not-allowed opacity-50"
                          : "cursor-pointer"
                      }`}
                    >
                      <ImagePlus className="h-3.5 w-3.5" />
                      {isUploadingGallery
                        ? "Uploading..."
                        : "Add Gallery Photos"}
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={
                          isUploadingGallery || galleryUrls.length >= 10
                        }
                        onChange={handleGalleryUpload}
                        className="hidden"
                      />
                    </label>
                  </div>

                  {galleryUrls.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {galleryUrls.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="group relative h-14 w-14 overflow-hidden rounded-xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-800"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={url}
                            alt={`Gallery ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setGalleryUrls((prev) =>
                                prev.filter((_, itemIdx) => itemIdx !== idx)
                              )
                            }
                            aria-label="Remove gallery photo"
                            className="absolute top-0.5 right-0.5 hidden rounded-full bg-slate-900/80 p-0.5 text-white group-hover:block"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ================================================================ */}
        {/* STICKY BOTTOM ACTION BAR & LIVE SUMMARY                          */}
        {/* ================================================================ */}
        <div className="sticky bottom-4 z-20 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3.5 shadow-lg backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <span className="h-2 w-2 rounded-full bg-emerald-500" />
              <span>
                {isEditing ? "Ready to update:" : "Ready to create:"}{" "}
                {summaryStats.variantCount} Size{" "}
                {summaryStats.variantCount === 1 ? "Variant" : "Variants"} •
                Total {summaryStats.totalUnits.toLocaleString()} pcs • Est.
                Stock Value ৳{summaryStats.estStockValue.toLocaleString()}
              </span>
            </div>

            <div className="flex items-center justify-end gap-3">
              <Link
                href="/dashboard/products"
                className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                Cancel
              </Link>
              <button
                type="submit"
                disabled={isSubmitting || isUploading}
                className="rounded-xl bg-[var(--color-primary)] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:opacity-90 disabled:opacity-50"
              >
                {isSubmitting
                  ? "Saving..."
                  : isEditing
                    ? "Update Apparel Product"
                    : "Save Apparel Product"}
              </button>
            </div>
          </div>
        </div>
      </form>

      {/* Quick Add Category / Brand Modal */}
      {quickAddType && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => !isQuickAdding && setQuickAddType(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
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
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setQuickAddType(null)}
                  className="rounded-xl border border-slate-200 px-3.5 py-1.5 text-xs font-medium dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isQuickAdding}
                  className="rounded-xl bg-[var(--color-primary)] px-4 py-1.5 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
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
