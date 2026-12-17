"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowLeftRight,
  Barcode,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  LayoutGrid,
  List,
  Lock,
  MonitorSmartphone,
  MoreVertical,
  Package,
  PauseCircle,
  Phone,
  RefreshCw,
  Search,
  ShoppingCart,
  Store,
  Tag,
  UserPlus,
  Wallet,
  X,
} from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import { useBranch } from "../../../../context/BranchContext";
import { useBarcodeScanner } from "../../../../hooks/useBarcodeScanner";
import { useCachedData } from "../../../../hooks/useCachedData";
import {
  isNetworkOrTimeoutError,
  useOfflinePosSync,
} from "../../../../hooks/useOfflinePosSync";
import {
  CACHE_KEYS,
  DEFAULT_STALE_TIMES,
  invalidateCache,
  seedCacheIfStale,
} from "../../../../lib/client-cache";
import { formatBdt, getHumanErrorMessage } from "../../../../lib/formatters";
import { useToast } from "../../../shared/ToastProvider";
import {
  validateCouponAction,
  type ICouponValidationResult,
} from "../../../../services/commerce/marketing.service";
import {
  applyStockDeltasToProducts,
  cacheReceiptOrder,
  enqueueOfflineOrder,
  generateClientOrderId,
  generateOfflineReceiptNo,
  getCachedBranches,
  getLocalStockDeltasMap,
  getPosCatalog,
  getPosSessionState,
  getStoredActiveBranchId,
  getVariantStockForBranch,
  saveCachedBranches,
  savePosCatalog,
  savePosSessionState,
  setStoredActiveBranchId,
  upsertCachedCustomer,
} from "../../../../lib/offline-pos-db";
import {
  getProductsAction,
  lookupProductByCodeAction,
  type IProduct,
  type IProductVariant,
} from "../../../../services/commerce/catalog.service";
import {
  lookupCustomerByPhoneAction,
  type ICustomer,
} from "../../../../services/commerce/customer.service";
import {
  posCheckoutAction,
  type IOrder,
  type IPaymentDetailDto,
  type IPosCheckoutDto,
  type PaymentMethod,
} from "../../../../services/commerce/order.service";
import {
  getActiveShift,
  type ICashShift,
} from "../../../../services/cash-shifts.service";
import { usePermission } from "../../../shared/PermissionProvider";
import {
  PosCartItemRow,
  PosProductGridCard,
  PosProductListRow,
  type PosCartItem,
} from "./PosMemoRows";

const ThermalReceiptModal = dynamic(
  () => import("./ThermalReceiptModal").then((m) => m.ThermalReceiptModal),
  { ssr: false }
);

const ExchangeReturnModal = dynamic(
  () =>
    import("../../../orders/ExchangeReturnModal").then(
      (m) => m.ExchangeReturnModal
    ),
  { ssr: false }
);

const OpenRegisterModal = dynamic(
  () =>
    import("../cash-register/CashShiftModals").then((m) => m.OpenRegisterModal),
  { ssr: false }
);

const CloseShiftModal = dynamic(
  () =>
    import("../cash-register/CashShiftModals").then((m) => m.CloseShiftModal),
  { ssr: false }
);

const PettyCashExpenseModal = dynamic(
  () =>
    import("../cash-register/CashShiftModals").then(
      (m) => m.PettyCashExpenseModal
    ),
  { ssr: false }
);

const ShiftZReportPrint = dynamic(
  () =>
    import("../../../print/ShiftZReportPrint").then((m) => m.ShiftZReportPrint),
  { ssr: false }
);

const OfflineQueueModal = dynamic(
  () => import("./OfflineQueueModal").then((m) => m.OfflineQueueModal),
  { ssr: false }
);

const CameraBarcodeScannerModal = dynamic(
  () =>
    import("./CameraBarcodeScannerModal").then(
      (m) => m.CameraBarcodeScannerModal
    ),
  { ssr: false }
);

import type { CameraScanResult } from "./CameraBarcodeScannerModal";

export interface PosTerminalProps {
  initialProducts: IProduct[];
}

type CartItem = PosCartItem;

interface HeldCart {
  id: string;
  label: string;
  items: CartItem[];
  customerPhone: string;
  customerName: string;
  customerId?: string;
  discountType: "FLAT" | "PERCENT";
  discountValue: string;
  createdAt: number;
}

const HELD_CARTS_KEY = `${siteConfig.appSlug}_pos_held_carts`;

function buildHeldCart(
  label: string,
  items: CartItem[],
  customerPhone: string,
  customerName: string,
  customerId: string | undefined,
  discountType: "FLAT" | "PERCENT",
  discountValue: string
): HeldCart {
  const now = Date.now();
  return {
    id: `hold_${now}`,
    label,
    items,
    customerPhone,
    customerName,
    customerId,
    discountType,
    discountValue,
    createdAt: now,
  };
}

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return null;
    if (!sharedAudioCtx) {
      sharedAudioCtx = new AudioCtx();
    }
    if (sharedAudioCtx.state === "suspended") {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playScanSuccessBeep() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(1046.5, now);
    osc.frequency.setValueAtTime(1318.5, now + 0.05);
    gain.gain.setValueAtTime(0.07, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.13);
  } catch {
    // Ignore audio errors when blocked by browser policy
  }
}

function playScanErrorTone() {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.setValueAtTime(175, now + 0.1);
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  } catch {
    // Ignore audio errors when blocked by browser policy
  }
}

export function PosTerminal({ initialProducts }: PosTerminalProps) {
  const {
    selectedBranchId,
    setSelectedBranchId,
    isBranchLocked,
    branches,
    selectedBranch,
    refreshBranches,
  } = useBranch();
  const { hasPermission } = usePermission();
  const canApplyDiscount = hasPermission("pos.apply_discount");
  const canAccessDashboard =
    hasPermission("analytics.view") ||
    hasPermission("analytics.view_profit") ||
    hasPermission("products.manage") ||
    hasPermission("branches.manage") ||
    hasPermission("users.manage") ||
    hasPermission("settings.manage");

  const [offlineSessionBranchId, setOfflineSessionBranchId] = useState<string>(
    () => getStoredActiveBranchId()
  );

  const activeBranchId = useMemo(() => {
    if (selectedBranchId !== "ALL") return selectedBranchId;
    const defaultBranchId =
      branches.find((b) => b.type === "STORE" && b.isActive !== false)?.id ??
      branches.find((b) => b.type === "STORE")?.id ??
      branches[0]?.id ??
      "";
    return defaultBranchId || offlineSessionBranchId;
  }, [selectedBranchId, branches, offlineSessionBranchId]);

  const activeBranch = useMemo(
    () => selectedBranch ?? branches.find((b) => b.id === activeBranchId) ?? null,
    [selectedBranch, branches, activeBranchId]
  );

  const searchInputRef = useRef<HTMLInputElement>(null);
  const cashInputRef = useRef<HTMLInputElement>(null);
  const toast = useToast();

  const posCatalogKey = CACHE_KEYS.posProducts(activeBranchId);
  const {
    data: products,
    mutate: mutateProducts,
    refresh: refreshProducts,
  } = useCachedData<IProduct[]>({
    cacheKey: posCatalogKey,
    initialData: initialProducts,
    staleTime: DEFAULT_STALE_TIMES.catalog,
    fetcher: async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        return null;
      }
      try {
        const res = await getProductsAction(
          activeBranchId ? { branchId: activeBranchId } : undefined
        );
        return res.success && Array.isArray(res.data) ? res.data : null;
      } catch {
        return null;
      }
    },
  });

  const [stockDeltas, setStockDeltas] = useState<Record<string, number>>({});
  const [offlineQueueModalOpen, setOfflineQueueModalOpen] = useState(false);
  const [cameraScannerOpen, setCameraScannerOpen] = useState(false);
  const cameraScannerOpenRef = useRef(false);
  useEffect(() => {
    cameraScannerOpenRef.current = cameraScannerOpen;
  }, [cameraScannerOpen]);

  const refreshLocalDeltas = useCallback(async () => {
    if (!activeBranchId) {
      setStockDeltas({});
      return;
    }
    try {
      const deltas = await getLocalStockDeltasMap(activeBranchId);
      setStockDeltas(deltas);
    } catch {
      // Ignore IndexedDB read errors
    }
  }, [activeBranchId]);

  const effectiveProducts = useMemo(
    () => applyStockDeltasToProducts(products, activeBranchId, stockDeltas),
    [products, activeBranchId, stockDeltas]
  );

  // Seed master products cache & periodically sync stock deltas in background
  useEffect(() => {
    if (initialProducts.length > 0) {
      seedCacheIfStale(
        CACHE_KEYS.products,
        initialProducts,
        DEFAULT_STALE_TIMES.catalog
      );
    }
    const interval = setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "visible") {
        void refreshProducts(true);
      }
    }, 45_000);
    return () => clearInterval(interval);
  }, [initialProducts, refreshProducts]);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [viewMode, setViewMode] = useState<"GRID" | "LIST">("GRID");
  const [scanFlash, setScanFlash] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [lastAddedVariantId, setLastAddedVariantId] = useState<string | null>(
    null
  );
  const [highlightedIndex, setHighlightedIndex] = useState<number>(-1);
  const scanFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastAddedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Variant Picker Modal when clicking a multi-variant product
  const [variantPickerProduct, setVariantPickerProduct] =
    useState<IProduct | null>(null);

  // Active Cart & Held Carts
  const [cart, setCart] = useState<CartItem[]>([]);
  const [heldCarts, setHeldCarts] = useState<HeldCart[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      const raw = localStorage.getItem(HELD_CARTS_KEY);
      return raw ? (JSON.parse(raw) as HeldCart[]) : [];
    } catch {
      return [];
    }
  });

  // Customer Quick Lookup
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [foundCustomer, setFoundCustomer] = useState<ICustomer | null>(null);
  const [isLookingUpCustomer, setIsLookingUpCustomer] = useState(false);

  // Cart Discount
  const [discountType, setDiscountType] = useState<"FLAT" | "PERCENT">("FLAT");
  const [discountValue, setDiscountValue] = useState("");

  // Promo Code
  const [promoInput, setPromoInput] = useState("");
  const [isValidatingPromo, setIsValidatingPromo] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] =
    useState<ICouponValidationResult | null>(null);

  // Payment Modal
  const [paymentModalOpen, setPaymentModalOpen] = useState(false);
  const [paymentMode, setPaymentMode] = useState<PaymentMethod>("CASH");
  const [cashTendered, setCashTendered] = useState("");
  const [splitPayments, setSplitPayments] = useState<
    Array<{ method: Exclude<PaymentMethod, "SPLIT">; amount: string }>
  >([
    { method: "CASH", amount: "" },
    { method: "BKASH", amount: "" },
  ]);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);

  // Receipt Modal
  const [completedOrder, setCompletedOrder] = useState<IOrder | null>(null);
  // Exchange / Return Modal
  const [exchangeModalOpen, setExchangeModalOpen] = useState(false);

  // Mobile-First Drawer & Menu State (< lg)
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileAccordionOpen, setMobileAccordionOpen] = useState(false);
  const [mobileHeldModalOpen, setMobileHeldModalOpen] = useState(false);

  // Cash Register Shift State
  const [activeShift, setActiveShift] = useState<ICashShift | null>(null);
  const [isLoadingShift, setIsLoadingShift] = useState(false);
  const [openRegisterModalOpen, setOpenRegisterModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [closeShiftModalOpen, setCloseShiftModalOpen] = useState(false);
  const [zReportShift, setZReportShift] = useState<ICashShift | null>(null);
  const skippedBranchesRef = useRef<Set<string>>(new Set());

  const showShiftToast = useCallback(
    (message: string) => {
      toast.success(message);
    },
    [toast]
  );

  const {
    isOnline,
    setIsOnline,
    queuedOrders,
    pendingCount,
    failedCount,
    totalQueuedCount,
    isSyncing,
    refreshQueue,
    syncNow,
    retryOrder,
    discardOrder,
  } = useOfflinePosSync({
    onSynced: (syncedCount) => {
      void refreshLocalDeltas();
      void refreshProducts(true);
      void refreshActiveShift(false);
      invalidateCache("inventory:");
      invalidateCache(CACHE_KEYS.orders);
      invalidateCache("analytics:");
      showShiftToast(
        `${syncedCount} offline bill${syncedCount === 1 ? "" : "s"} synced to server.`
      );
    },
    onSyncError: (msg) => {
      showShiftToast(msg);
    },
  });

  // Hydrate offline session state (activeBranchId & register) on mount
  useEffect(() => {
    let cancelled = false;
    void getPosSessionState()
      .then((session) => {
        if (cancelled || !session) return;
        if (session.activeBranchId && session.activeBranchId !== "ALL") {
          setOfflineSessionBranchId(session.activeBranchId);
          setStoredActiveBranchId(session.activeBranchId);
        }
        if (session.activeShift) {
          setActiveShift((prev) => prev ?? session.activeShift ?? null);
        }
      })
      .catch(() => {
        // Ignore IndexedDB errors on mount
      });

    if (isOnline && branches.length === 0) {
      void refreshBranches();
    } else if (branches.length > 0) {
      void saveCachedBranches(branches);
    } else {
      void getCachedBranches().catch(() => []);
    }

    return () => {
      cancelled = true;
    };
  }, [isOnline, branches, refreshBranches]);

  // Persist activeBranchId & load local stock deltas and hydrate catalog from IndexedDB
  useEffect(() => {
    let cancelled = false;
    void getLocalStockDeltasMap(activeBranchId)
      .then((deltas) => {
        if (!cancelled) setStockDeltas(deltas);
      })
      .catch(() => {
        // Ignore IndexedDB read errors
      });

    if (!activeBranchId) {
      return () => {
        cancelled = true;
      };
    }

    setStoredActiveBranchId(activeBranchId);
    void savePosSessionState({ activeBranchId });

    if (products.length > 0 && isOnline) {
      void savePosCatalog({
        branchId: activeBranchId,
        products,
        storeSettings: {
          appName: siteConfig.appName,
          tagline: siteConfig.tagline,
          branchId: activeBranchId,
          branchName: activeBranch?.name ?? "Main Branch",
          branchCode: activeBranch?.code,
          branchAddress: activeBranch?.address,
          branchPhone: activeBranch?.phone,
        },
      });
    } else if (!isOnline || products.length === 0) {
      void getPosCatalog(activeBranchId).then((cached) => {
        if (!cancelled && cached && cached.products.length > 0) {
          mutateProducts(cached.products);
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [
    activeBranchId,
    activeBranch?.name,
    activeBranch?.code,
    activeBranch?.address,
    activeBranch?.phone,
    products,
    isOnline,
    mutateProducts,
  ]);

  const refreshActiveShift = useCallback(
    async (autoPromptIfClosed = false) => {
      if (!activeBranchId) {
        setActiveShift(null);
        return;
      }

      if (!isOnline || (typeof navigator !== "undefined" && !navigator.onLine)) {
        const session = await getPosSessionState().catch(() => null);
        if (
          session?.activeShift &&
          (!session.activeBranchId || session.activeBranchId === activeBranchId)
        ) {
          setActiveShift(session.activeShift);
        }
        return;
      }

      setIsLoadingShift(true);
      try {
        const res = await getActiveShift(activeBranchId);
        if (res.success) {
          const shift = res.data ?? null;
          setActiveShift(shift);
          void savePosSessionState({
            activeBranchId,
            activeShift: shift,
            registerOpen: Boolean(shift),
          });
          if (
            autoPromptIfClosed &&
            !shift &&
            !skippedBranchesRef.current.has(activeBranchId)
          ) {
            setOpenRegisterModalOpen(true);
          }
        } else {
          const session = await getPosSessionState().catch(() => null);
          if (
            session?.activeShift &&
            (!session.activeBranchId || session.activeBranchId === activeBranchId)
          ) {
            setActiveShift(session.activeShift);
          }
        }
      } catch {
        const session = await getPosSessionState().catch(() => null);
        if (
          session?.activeShift &&
          (!session.activeBranchId || session.activeBranchId === activeBranchId)
        ) {
          setActiveShift(session.activeShift);
        }
      } finally {
        setIsLoadingShift(false);
      }
    },
    [activeBranchId, isOnline]
  );

  useEffect(() => {
    if (!activeBranchId) return;
    let cancelled = false;

    const hydrateAndFetchShift = async () => {
      const session = await getPosSessionState().catch(() => null);
      if (
        !cancelled &&
        session?.activeShift &&
        (!session.activeBranchId || session.activeBranchId === activeBranchId)
      ) {
        setActiveShift(session.activeShift);
      }

      if (!isOnline || (typeof navigator !== "undefined" && !navigator.onLine)) {
        return;
      }

      try {
        const res = await getActiveShift(activeBranchId);
        if (cancelled) return;
        if (res.success) {
          const shift = res.data ?? null;
          setActiveShift(shift);
          void savePosSessionState({
            activeBranchId,
            activeShift: shift,
            registerOpen: Boolean(shift),
          });
          if (!shift && !skippedBranchesRef.current.has(activeBranchId)) {
            setOpenRegisterModalOpen(true);
          }
        }
      } catch {
        // Keep hydrated offline shift state if network fails
      }
    };

    void hydrateAndFetchShift();
    return () => {
      cancelled = true;
    };
  }, [activeBranchId, isOnline]);

  useEffect(() => {
    if (!zReportShift) return;
    const timer = setTimeout(() => {
      window.print();
    }, 120);
    const handleAfterPrint = () => {
      setZReportShift(null);
    };
    window.addEventListener("afterprint", handleAfterPrint);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("afterprint", handleAfterPrint);
    };
  }, [zReportShift]);

  const cartRef = useRef<CartItem[]>(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  const isModalOpen = Boolean(
    variantPickerProduct ||
      paymentModalOpen ||
      completedOrder ||
      exchangeModalOpen ||
      openRegisterModalOpen ||
      expenseModalOpen ||
      closeShiftModalOpen ||
      offlineQueueModalOpen ||
      cameraScannerOpen ||
      mobileCartOpen ||
      mobileHeldModalOpen
  );

  const focusSearchInput = useCallback(() => {
    if (cameraScannerOpenRef.current) return;
    if (typeof window !== "undefined" && window.innerWidth < 1024) return;
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
    });
  }, []);

  // Auto-refocus barcode input whenever any modal/dialog closes
  const wasModalOpenRef = useRef(false);
  useEffect(() => {
    if (wasModalOpenRef.current && !isModalOpen) {
      focusSearchInput();
    }
    wasModalOpenRef.current = isModalOpen;
  }, [isModalOpen, focusSearchInput]);

  useEffect(() => {
    return () => {
      if (scanFlashTimerRef.current) clearTimeout(scanFlashTimerRef.current);
      if (lastAddedTimerRef.current) clearTimeout(lastAddedTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (paymentModalOpen && paymentMode === "CASH") {
      requestAnimationFrame(() => {
        cashInputRef.current?.focus();
        cashInputRef.current?.select();
      });
    }
  }, [paymentModalOpen, paymentMode]);

  const triggerScanError = useCallback(
    (message: string) => {
      setScanError(message);
      toast.error(message);
      playScanErrorTone();
    },
    [toast]
  );

  const persistHeldCarts = useCallback((next: HeldCart[]) => {
    setHeldCarts(next);
    try {
      localStorage.setItem(HELD_CARTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const getVariantBranchStock = useCallback(
    (variant: IProductVariant): number =>
      getVariantStockForBranch(variant, activeBranchId, stockDeltas),
    [activeBranchId, stockDeltas]
  );

  const getEffectivePrice = useCallback((variant: IProductVariant): number => {
    if (
      typeof variant.discountPrice === "number" &&
      variant.discountPrice > 0 &&
      variant.discountPrice < variant.sellingPrice
    ) {
      return variant.discountPrice;
    }
    return variant.sellingPrice;
  }, []);

  // O(1) in-memory barcode & SKU lookup index for < 10ms barcode scanning
  const barcodeIndex = useMemo(() => {
    const map = new Map<
      string,
      { product: IProduct; variant: IProductVariant }
    >();
    for (const product of products) {
      for (const variant of product.variants ?? []) {
        if (variant.barcode) {
          const trimmedBarcode = variant.barcode.trim();
          map.set(trimmedBarcode, { product, variant });
          map.set(trimmedBarcode.toLowerCase(), { product, variant });
        }
        if (variant.sku) {
          map.set(variant.sku.trim().toLowerCase(), { product, variant });
        }
      }
    }
    return map;
  }, [products]);

  const addItemToCart = useCallback(
    (item: Omit<CartItem, "quantity" | "discount">) => {
      if (item.maxStock <= 0) {
        triggerScanError(`"${item.productName}" is out of stock at this branch.`);
        focusSearchInput();
        return;
      }
      const existing = cartRef.current.find(
        (c) => c.variantId === item.variantId
      );
      if (existing && existing.quantity >= existing.maxStock) {
        triggerScanError(
          `Max available stock (${existing.maxStock}) reached for ${item.sku}.`
        );
        focusSearchInput();
        return;
      }

      setScanError(null);
      setCart((prev) => {
        const found = prev.find((c) => c.variantId === item.variantId);
        if (found) {
          if (found.quantity >= found.maxStock) return prev;
          return prev.map((c) =>
            c.variantId === item.variantId
              ? { ...c, quantity: c.quantity + 1 }
              : c
          );
        }
        return [...prev, { ...item, quantity: 1, discount: 0 }];
      });
      playScanSuccessBeep();
      setLastAddedVariantId(item.variantId);
      if (lastAddedTimerRef.current) clearTimeout(lastAddedTimerRef.current);
      lastAddedTimerRef.current = setTimeout(
        () => setLastAddedVariantId(null),
        850
      );
      setScanFlash(item.productName);
      if (scanFlashTimerRef.current) clearTimeout(scanFlashTimerRef.current);
      scanFlashTimerRef.current = setTimeout(() => setScanFlash(null), 1200);
      focusSearchInput();
    },
    [focusSearchInput, triggerScanError]
  );

  const lookupAndAddBarcode = useCallback(
    async (rawCode: string): Promise<boolean> => {
      const code = rawCode.trim();
      if (!code) return false;

      setScanError(null);
      const lower = code.toLowerCase();

      // 1. Instant < 1ms O(1) lookup against cached branch catalog index
      const localMatch = barcodeIndex.get(lower);
      if (localMatch) {
        const { product, variant } = localMatch;
        addItemToCart({
          variantId: variant.id ?? variant.sku,
          productId: product.id,
          productName: product.name,
          sku: variant.sku,
          barcode: variant.barcode ?? variant.sku,
          variantLabel: [
            variant.attributes?.size ?? variant.size,
            variant.attributes?.color ?? variant.color,
          ]
            .filter(Boolean)
            .join(" / "),
          unitPrice: getEffectivePrice(variant),
          maxStock: getVariantBranchStock(variant),
        });
        return true;
      }

      // 2. Fallback to backend barcode/SKU lookup only if online and missing from local cache
      if (isOnline) {
        try {
          const res = await lookupProductByCodeAction(code, activeBranchId);
          if (res.success && res.data) {
            const scanned = res.data;
            const price =
              typeof scanned.discountPrice === "number" &&
              scanned.discountPrice > 0 &&
              scanned.discountPrice < scanned.sellingPrice
                ? scanned.discountPrice
                : scanned.sellingPrice;
            const sizeAttr = scanned.attributes?.size;
            const colorAttr = scanned.attributes?.color;
            addItemToCart({
              variantId: scanned.variantId ?? scanned.id ?? scanned.sku,
              productId: scanned.productId,
              productName: scanned.productName ?? scanned.name ?? scanned.sku,
              sku: scanned.sku,
              barcode: scanned.barcode ?? scanned.sku,
              variantLabel: [sizeAttr, colorAttr].filter(Boolean).join(" / "),
              unitPrice: price,
              maxStock: scanned.availableStock,
            });
            void refreshProducts(true);
            return true;
          }
        } catch {
          // Offline or network timeout; fall through to local error
        }
      }

      triggerScanError(`No product found matching barcode or SKU "${code}".`);
      focusSearchInput();
      return false;
    },
    [
      activeBranchId,
      addItemToCart,
      barcodeIndex,
      focusSearchInput,
      getEffectivePrice,
      getVariantBranchStock,
      isOnline,
      refreshProducts,
      triggerScanError,
    ]
  );

  const handleCameraBarcodeScan = useCallback(
    async (rawCode: string): Promise<CameraScanResult> => {
      const code = rawCode.trim();
      if (!code) {
        return { ok: false, message: "Empty barcode read." };
      }

      const lower = code.toLowerCase();

      const formatAddedLabel = (name: string, variantLabel: string) =>
        variantLabel ? `+1 ${name} (${variantLabel})` : `+1 ${name}`;

      // 1. Instant < 1ms O(1) lookup against local IndexedDB-backed branch catalog
      const localMatch = barcodeIndex.get(code) ?? barcodeIndex.get(lower);
      if (localMatch) {
        const { product, variant } = localMatch;
        const variantId = variant.id ?? variant.sku;
        const maxStock = getVariantBranchStock(variant);

        if (maxStock <= 0) {
          playScanErrorTone();
          return {
            ok: false,
            message: `"${product.name}" is out of stock at this branch.`,
          };
        }

        const existing = cartRef.current.find((c) => c.variantId === variantId);
        if (existing && existing.quantity >= existing.maxStock) {
          playScanErrorTone();
          return {
            ok: false,
            message: `Max available stock (${existing.maxStock}) reached for ${variant.sku}.`,
          };
        }

        const variantLabel = [
          variant.attributes?.size ?? variant.size,
          variant.attributes?.color ?? variant.color,
        ]
          .filter(Boolean)
          .join(" / ");

        addItemToCart({
          variantId,
          productId: product.id,
          productName: product.name,
          sku: variant.sku,
          barcode: variant.barcode ?? variant.sku,
          variantLabel,
          unitPrice: getEffectivePrice(variant),
          maxStock,
        });

        return {
          ok: true,
          message: formatAddedLabel(product.name, variantLabel),
        };
      }

      // 2. Fallback to backend lookup only when online and missing from local cache
      if (isOnline) {
        try {
          const res = await lookupProductByCodeAction(code, activeBranchId);
          if (res.success && res.data) {
            const scanned = res.data;
            const variantId = scanned.variantId ?? scanned.id ?? scanned.sku;
            const productName =
              scanned.productName ?? scanned.name ?? scanned.sku;

            if (scanned.availableStock <= 0) {
              playScanErrorTone();
              return {
                ok: false,
                message: `"${productName}" is out of stock at this branch.`,
              };
            }

            const existing = cartRef.current.find(
              (c) => c.variantId === variantId
            );
            if (existing && existing.quantity >= existing.maxStock) {
              playScanErrorTone();
              return {
                ok: false,
                message: `Max available stock (${existing.maxStock}) reached for ${scanned.sku}.`,
              };
            }

            const price =
              typeof scanned.discountPrice === "number" &&
              scanned.discountPrice > 0 &&
              scanned.discountPrice < scanned.sellingPrice
                ? scanned.discountPrice
                : scanned.sellingPrice;
            const variantLabel = [
              scanned.attributes?.size,
              scanned.attributes?.color,
            ]
              .filter(Boolean)
              .join(" / ");

            addItemToCart({
              variantId,
              productId: scanned.productId,
              productName,
              sku: scanned.sku,
              barcode: scanned.barcode ?? scanned.sku,
              variantLabel,
              unitPrice: price,
              maxStock: scanned.availableStock,
            });
            void refreshProducts(true);

            return {
              ok: true,
              message: formatAddedLabel(productName, variantLabel),
            };
          }
        } catch {
          // Offline or network timeout; fall through to unknown barcode
        }
      }

      playScanErrorTone();
      return {
        ok: false,
        message: `Unknown barcode or SKU "${code}".`,
      };
    },
    [
      activeBranchId,
      addItemToCart,
      barcodeIndex,
      getEffectivePrice,
      getVariantBranchStock,
      isOnline,
      refreshProducts,
    ]
  );

  // Global hardware barcode gun listener (works even when search input is not focused)
  useBarcodeScanner({
    enabled: !isModalOpen,
    minLength: 4,
    maxIntervalMs: 50,
    onScan: lookupAndAddBarcode,
  });

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      const catName =
        typeof p.category === "string" ? p.category : p.category?.name;
      if (catName) set.add(catName);
    }
    return ["ALL", ...Array.from(set).sort()];
  }, [products]);

  // Pre-lowercased search index for < 10ms local filtering on every keystroke
  const searchableCatalog = useMemo(
    () =>
      products.map((p) => {
        const catName =
          typeof p.category === "string" ? p.category : p.category?.name ?? "";
        const brandName =
          typeof p.brand === "string" ? p.brand : p.brand?.name ?? "";
        const variantTokens = (p.variants ?? [])
          .map((v) => `${v.sku} ${v.barcode ?? ""}`)
          .join(" ");
        return {
          product: p,
          catName,
          searchText: `${p.name} ${brandName} ${variantTokens}`.toLowerCase(),
        };
      }),
    [products]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return searchableCatalog
      .filter((entry) => {
        if (selectedCategory !== "ALL" && entry.catName !== selectedCategory) {
          return false;
        }
        if (!q) return true;
        return entry.searchText.includes(q);
      })
      .map((entry) => entry.product);
  }, [searchableCatalog, searchQuery, selectedCategory]);

  const handleRemoveCartItem = useCallback(
    (variantId: string) => {
      setCart((prev) => prev.filter((c) => c.variantId !== variantId));
      focusSearchInput();
    },
    [focusSearchInput]
  );

  const handleDecrementCartItem = useCallback(
    (variantId: string) => {
      setCart((prev) =>
        prev
          .map((c) =>
            c.variantId === variantId ? { ...c, quantity: c.quantity - 1 } : c
          )
          .filter((c) => c.quantity > 0)
      );
      focusSearchInput();
    },
    [focusSearchInput]
  );

  const handleIncrementCartItem = useCallback(
    (variantId: string) => {
      setCart((prev) =>
        prev.map((c) =>
          c.variantId === variantId
            ? { ...c, quantity: Math.min(c.maxStock, c.quantity + 1) }
            : c
        )
      );
      focusSearchInput();
    },
    [focusSearchInput]
  );

  const handleCartDiscountChange = useCallback(
    (variantId: string, discount: number) => {
      setCart((prev) =>
        prev.map((c) => (c.variantId === variantId ? { ...c, discount } : c))
      );
    },
    []
  );

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum + Math.max(0, item.unitPrice * item.quantity - item.discount),
        0
      ),
    [cart]
  );

  const cartQuantities = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of cart) {
      map[item.variantId] = (map[item.variantId] ?? 0) + item.quantity;
    }
    return map;
  }, [cart]);

  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const handleRefreshOfflineData = useCallback(async () => {
    setMobileMenuOpen(false);
    try {
      await Promise.all([
        refreshProducts(true),
        refreshBranches(),
        refreshLocalDeltas(),
        refreshQueue(),
      ]);
      if (isOnline && totalQueuedCount > 0) {
        await syncNow({ includeFailed: true });
      }
      toast.success("Offline catalog & stock refreshed.");
    } catch {
      toast.error("Could not refresh offline data.");
    }
  }, [
    isOnline,
    refreshBranches,
    refreshLocalDeltas,
    refreshProducts,
    refreshQueue,
    syncNow,
    toast,
    totalQueuedCount,
  ]);

  const cartDiscountAmount = useMemo(() => {
    const val = Number(discountValue) || 0;
    if (val <= 0) return 0;
    if (discountType === "PERCENT") {
      return Math.min(subtotal, (subtotal * val) / 100);
    }
    return Math.min(subtotal, val);
  }, [subtotal, discountType, discountValue]);

  const promoDiscountAmount = useMemo(() => {
    if (!appliedCoupon) return 0;
    return Math.min(Math.max(0, subtotal - cartDiscountAmount), appliedCoupon.discountAmount);
  }, [appliedCoupon, subtotal, cartDiscountAmount]);

  const totalDiscountAmount = useMemo(
    () => Math.min(subtotal, cartDiscountAmount + promoDiscountAmount),
    [subtotal, cartDiscountAmount, promoDiscountAmount]
  );

  const grandTotal = useMemo(
    () => Math.max(0, Number((subtotal - totalDiscountAmount).toFixed(2))),
    [subtotal, totalDiscountAmount]
  );

  const addProductOrPickVariant = useCallback(
    (product: IProduct) => {
      const variants = product.variants ?? [];
      const inStockVariants = variants.filter(
        (v) => getVariantBranchStock(v) > 0
      );
      if (inStockVariants.length === 0) {
        triggerScanError(`"${product.name}" is out of stock at this branch.`);
        return;
      }
      if (inStockVariants.length === 1) {
        const v = inStockVariants[0];
        addItemToCart({
          variantId: v.id ?? v.sku,
          productId: product.id,
          productName: product.name,
          sku: v.sku,
          barcode: v.barcode ?? v.sku,
          variantLabel: [
            v.attributes?.size ?? v.size,
            v.attributes?.color ?? v.color,
          ]
            .filter(Boolean)
            .join(" / "),
          unitPrice: getEffectivePrice(v),
          maxStock: getVariantBranchStock(v),
        });
        return;
      }
      setVariantPickerProduct(product);
    },
    [addItemToCart, getEffectivePrice, getVariantBranchStock, triggerScanError]
  );

  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = searchQuery.trim();
    if (!code) {
      if (highlightedIndex >= 0 && filteredProducts[highlightedIndex]) {
        addProductOrPickVariant(filteredProducts[highlightedIndex]);
      }
      focusSearchInput();
      return;
    }

    const matched = await lookupAndAddBarcode(code);
    if (matched) {
      setSearchQuery("");
      setHighlightedIndex(-1);
    } else if (filteredProducts.length > 0) {
      const target =
        highlightedIndex >= 0 && filteredProducts[highlightedIndex]
          ? filteredProducts[highlightedIndex]
          : filteredProducts[0];
      if (target) {
        addProductOrPickVariant(target);
        setSearchQuery("");
        setHighlightedIndex(-1);
      }
    }
    focusSearchInput();
  };

  // Keyboard shortcuts: F2 -> Focus scanner, F9 -> Checkout, Esc -> Close modals,
  // ArrowUp/ArrowDown -> Navigate search results, +/- -> Adjust last cart item qty
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        return;
      }

      if (e.key === "F9") {
        e.preventDefault();
        if (cart.length > 0 && !paymentModalOpen && !isModalOpen) {
          setCheckoutError(null);
          setCashTendered(String(grandTotal));
          setPaymentModalOpen(true);
        }
        return;
      }

      if (e.key === "Escape") {
        if (variantPickerProduct) {
          e.preventDefault();
          setVariantPickerProduct(null);
          focusSearchInput();
        } else if (paymentModalOpen && !isCheckingOut) {
          e.preventDefault();
          setPaymentModalOpen(false);
          focusSearchInput();
        } else if (completedOrder) {
          e.preventDefault();
          setCompletedOrder(null);
          focusSearchInput();
        } else if (exchangeModalOpen) {
          e.preventDefault();
          setExchangeModalOpen(false);
          focusSearchInput();
        } else if (openRegisterModalOpen) {
          e.preventDefault();
          setOpenRegisterModalOpen(false);
          focusSearchInput();
        } else if (expenseModalOpen) {
          e.preventDefault();
          setExpenseModalOpen(false);
          focusSearchInput();
        } else if (closeShiftModalOpen) {
          e.preventDefault();
          setCloseShiftModalOpen(false);
          focusSearchInput();
        } else if (offlineQueueModalOpen) {
          e.preventDefault();
          setOfflineQueueModalOpen(false);
          focusSearchInput();
        } else if (searchQuery) {
          e.preventDefault();
          setSearchQuery("");
          setHighlightedIndex(-1);
        }
        return;
      }

      if (isModalOpen) return;

      const activeEl = document.activeElement;
      const isSearchFocused = activeEl === searchInputRef.current;
      const isTypingInOtherInput =
        !isSearchFocused &&
        (activeEl instanceof HTMLInputElement ||
          activeEl instanceof HTMLTextAreaElement ||
          activeEl instanceof HTMLSelectElement);

      if (isTypingInOtherInput) return;

      if (e.key === "ArrowDown" && filteredProducts.length > 0) {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev < filteredProducts.length - 1 ? prev + 1 : 0
        );
        return;
      }

      if (e.key === "ArrowUp" && filteredProducts.length > 0) {
        e.preventDefault();
        setHighlightedIndex((prev) =>
          prev > 0 ? prev - 1 : filteredProducts.length - 1
        );
        return;
      }

      if (
        (e.key === "+" || e.key === "=" || e.key === "-") &&
        cart.length > 0 &&
        (!isSearchFocused || !searchQuery.trim())
      ) {
        e.preventDefault();
        const targetId =
          lastAddedVariantId &&
          cart.some((c) => c.variantId === lastAddedVariantId)
            ? lastAddedVariantId
            : cart[cart.length - 1]?.variantId;
        if (!targetId) return;
        if (e.key === "-") {
          handleDecrementCartItem(targetId);
        } else {
          handleIncrementCartItem(targetId);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [
    cart,
    closeShiftModalOpen,
    completedOrder,
    exchangeModalOpen,
    expenseModalOpen,
    filteredProducts.length,
    focusSearchInput,
    grandTotal,
    isCheckingOut,
    isModalOpen,
    lastAddedVariantId,
    offlineQueueModalOpen,
    openRegisterModalOpen,
    paymentModalOpen,
    searchQuery,
    variantPickerProduct,
    handleDecrementCartItem,
    handleIncrementCartItem,
  ]);

  const handleApplyPromo = async () => {
    const code = promoInput.trim().toUpperCase();
    if (!code || cart.length === 0) return;
    setIsValidatingPromo(true);
    setPromoError(null);
    try {
      const res = await validateCouponAction({
        code,
        subtotal,
        channel: "POS",
        customerPhone: customerPhone.trim() || undefined,
      });
      if (!res.success || !res.data || !res.data.valid) {
        setAppliedCoupon(null);
        setPromoError(
          res.data?.message || res.message || "Invalid or expired code"
        );
        return;
      }
      setAppliedCoupon(res.data);
      setPromoInput(res.data.code || code);
    } finally {
      setIsValidatingPromo(false);
    }
  };

  const handleRemovePromo = () => {
    setAppliedCoupon(null);
    setPromoInput("");
    setPromoError(null);
  };

  const handleCustomerLookup = async () => {
    const phone = customerPhone.trim();
    if (!phone) return;
    setIsLookingUpCustomer(true);
    try {
      if (isOnline) {
        const res = await lookupCustomerByPhoneAction(phone);
        if (res.success && res.data) {
          setFoundCustomer(res.data);
          setCustomerName(res.data.name);
          void upsertCachedCustomer(activeBranchId, res.data);
          return;
        }
      }
      const cached = await getPosCatalog(activeBranchId);
      const localMatch = cached?.customers.find(
        (c) => c.phone.trim() === phone
      );
      if (localMatch) {
        setFoundCustomer(localMatch);
        setCustomerName(localMatch.name);
      } else {
        setFoundCustomer(null);
      }
    } catch {
      const cached = await getPosCatalog(activeBranchId);
      const localMatch = cached?.customers.find(
        (c) => c.phone.trim() === phone
      );
      if (localMatch) {
        setFoundCustomer(localMatch);
        setCustomerName(localMatch.name);
      } else {
        setFoundCustomer(null);
      }
    } finally {
      setIsLookingUpCustomer(false);
    }
  };

  const handleHoldCart = () => {
    if (cart.length === 0) return;
    const held = buildHeldCart(
      customerName.trim() || `Hold #${heldCarts.length + 1}`,
      cart,
      customerPhone,
      customerName,
      foundCustomer?.id,
      discountType,
      discountValue
    );
    persistHeldCarts([...heldCarts, held]);
    setCart([]);
    setCustomerPhone("");
    setCustomerName("");
    setFoundCustomer(null);
    setDiscountValue("");
    focusSearchInput();
  };

  const handleResumeHeldCart = (held: HeldCart) => {
    if (cart.length > 0) {
      handleHoldCart();
    }
    setCart(held.items);
    setCustomerPhone(held.customerPhone);
    setCustomerName(held.customerName);
    setFoundCustomer(
      held.customerId
        ? {
            id: held.customerId,
            name: held.customerName,
            phone: held.customerPhone,
            dueBalance: 0,
          }
        : null
    );
    setDiscountType(held.discountType);
    setDiscountValue(held.discountValue);
    persistHeldCarts(heldCarts.filter((h) => h.id !== held.id));
    focusSearchInput();
  };

  const handleDiscardHeldCart = (id: string) => {
    persistHeldCarts(heldCarts.filter((h) => h.id !== id));
    focusSearchInput();
  };

  const cashReturn = useMemo(() => {
    if (paymentMode === "CASH") {
      const tendered = Number(cashTendered) || 0;
      return Math.max(0, tendered - grandTotal);
    }
    if (paymentMode === "SPLIT") {
      const totalPaid = splitPayments.reduce(
        (s, p) => s + (Number(p.amount) || 0),
        0
      );
      return Math.max(0, totalPaid - grandTotal);
    }
    return 0;
  }, [paymentMode, cashTendered, splitPayments, grandTotal]);

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeBranchId) {
      setCheckoutError("Please select an active branch before checkout.");
      return;
    }
    if (cart.length === 0) {
      setCheckoutError("Cart is empty.");
      return;
    }

    let paidAmount = grandTotal;
    let paymentDetails: IPaymentDetailDto[] | undefined;

    if (paymentMode === "SPLIT") {
      const breakdown: IPaymentDetailDto[] = splitPayments
        .filter((p) => Number(p.amount) > 0)
        .map((p) => ({ method: p.method, amount: Number(p.amount) }));
      const sum = breakdown.reduce((s, p) => s + p.amount, 0);
      if (sum < grandTotal) {
        setCheckoutError(
          `Split payments total (${formatBdt(sum)}) is less than Grand Total (${formatBdt(grandTotal)}).`
        );
        return;
      }
      paidAmount = Math.min(sum, grandTotal);
      paymentDetails = breakdown;
    } else if (paymentMode === "CASH") {
      const tendered = cashTendered.trim()
        ? Number(cashTendered)
        : grandTotal;
      if (tendered < grandTotal) {
        setCheckoutError(
          "Cash tendered cannot be less than Grand Total (use Split or Due)."
        );
        return;
      }
      paidAmount = grandTotal;
      paymentDetails =
        paidAmount > 0
          ? [{ method: "CASH", amount: Number(paidAmount) }]
          : undefined;
    } else if (paymentMode === "DUE") {
      paidAmount = 0;
      paymentDetails = undefined;
    } else {
      paidAmount = grandTotal;
      paymentDetails =
        paidAmount > 0
          ? [{ method: paymentMode, amount: Number(paidAmount) }]
          : undefined;
    }

    const clientOrderId = generateClientOrderId();
    const checkoutPayload: IPosCheckoutDto = {
      clientOrderId,
      branchId: activeBranchId,
      customerId: foundCustomer?.id || undefined,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      items: cart.map((item) => ({
        variantId: item.variantId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discount: item.discount || undefined,
      })),
      discountAmount: totalDiscountAmount || undefined,
      couponCode: appliedCoupon ? appliedCoupon.code : undefined,
      paymentMethod: paymentMode,
      paidAmount,
      paymentDetails,
    };

    const completeOfflineSale = async () => {
      const offlineReceiptNo = generateOfflineReceiptNo();
      const nowIso = new Date().toISOString();
      const cachedCatalog = await getPosCatalog(activeBranchId);
      const storeSettings = cachedCatalog?.storeSettings;

      const offlineOrder: IOrder = {
        id: clientOrderId,
        invoiceNumber: offlineReceiptNo,
        branchId: activeBranchId,
        branchName: activeBranch?.name ?? storeSettings?.branchName ?? "Main Branch",
        branchCode: activeBranch?.code ?? storeSettings?.branchCode,
        branchAddress: activeBranch?.address ?? storeSettings?.branchAddress,
        branchPhone: activeBranch?.phone ?? storeSettings?.branchPhone,
        channel: "POS",
        status: "COMPLETED",
        customerId: foundCustomer?.id ?? null,
        customerName: customerName.trim() || null,
        customerPhone: customerPhone.trim() || null,
        cashierName: storeSettings?.cashierName ?? null,
        items: cart.map((item, idx) => {
          const parts = item.variantLabel.split(" / ");
          return {
            id: `${clientOrderId}_${idx}`,
            variantId: item.variantId,
            productName: item.productName,
            sku: item.sku,
            size: parts[0] || null,
            color: parts[1] || null,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discount: item.discount || 0,
            totalPrice: Math.max(0, item.unitPrice * item.quantity - (item.discount || 0)),
          };
        }),
        subtotal,
        discountAmount: totalDiscountAmount,
        grandTotal,
        paidAmount,
        changeAmount: cashReturn,
        dueAmount: paymentMode === "DUE" ? grandTotal : 0,
        paymentMethod: paymentMode,
        payments: (paymentDetails ?? []).map((p) => ({
          method: p.method,
          amount: p.amount,
        })),
        note: "OFFLINE RECEIPT",
        createdAt: nowIso,
      };

      await enqueueOfflineOrder({
        clientOrderId,
        offlineReceiptNo,
        payload: checkoutPayload,
        localCreatedAt: nowIso,
        status: "PENDING",
        receiptOrder: offlineOrder,
      });
      void cacheReceiptOrder(offlineOrder);

      await refreshLocalDeltas();
      await refreshQueue();

      setPaymentModalOpen(false);
      setCompletedOrder(offlineOrder);
      setCart([]);
      setCustomerPhone("");
      setCustomerName("");
      setFoundCustomer(null);
      setDiscountValue("");
      setPromoInput("");
      setAppliedCoupon(null);
      setPromoError(null);
      setCashTendered("");
      showShiftToast("Saved offline — receipt printed & queued for auto-sync.");
    };

    setIsCheckingOut(true);
    setCheckoutError(null);
    try {
      if (!isOnline || (typeof navigator !== "undefined" && !navigator.onLine)) {
        setIsOnline(false);
        await completeOfflineSale();
        return;
      }

      const res = await posCheckoutAction(checkoutPayload);

      if (!res.success || !res.data) {
        const status = res.statusCode ?? 0;
        const isValidationError = status >= 400 && status < 500;
        if (isValidationError) {
          setCheckoutError(res.message || "Checkout failed.");
          return;
        }
        // Network / 5xx / 503 unreachable fallback
        await completeOfflineSale();
        return;
      }

      const soldQtyByVariant = new Map<string, number>();
      for (const item of cart) {
        soldQtyByVariant.set(
          item.variantId,
          (soldQtyByVariant.get(item.variantId) ?? 0) + item.quantity
        );
      }

      // Optimistically update local branch stock immediately
      mutateProducts((prev) =>
        prev.map((p) => ({
          ...p,
          variants: (p.variants ?? []).map((v) => {
            const vid = v.id ?? v.sku;
            const soldQty = soldQtyByVariant.get(vid);
            if (!soldQty) return v;
            const adjustList = (list?: typeof v.inventories) =>
              list?.map((st) => {
                if (activeBranchId && st.branchId !== activeBranchId) return st;
                const curAvail =
                  st.availableQty ??
                  st.availableStock ??
                  Number(st.stockQty ?? st.physicalStock ?? 0) -
                    Number(st.reservedQty ?? st.reservedStock ?? 0);
                const nextAvail = Math.max(0, Number(curAvail) - soldQty);
                return {
                  ...st,
                  availableQty: nextAvail,
                  availableStock: nextAvail,
                };
              });
            return {
              ...v,
              inventories: adjustList(v.inventories),
              stocks: adjustList(v.stocks),
            };
          }),
        }))
      );

      const completedReceipt: IOrder = {
        ...res.data,
        changeAmount: res.data.changeAmount ?? cashReturn,
      };
      void cacheReceiptOrder(completedReceipt);

      setPaymentModalOpen(false);
      setCompletedOrder(completedReceipt);
      setCart([]);
      setCustomerPhone("");
      setCustomerName("");
      setFoundCustomer(null);
      setDiscountValue("");
      setPromoInput("");
      setAppliedCoupon(null);
      setPromoError(null);
      setCashTendered("");
      void refreshActiveShift(false);
      void refreshProducts(true);
      invalidateCache("inventory:");
      invalidateCache(CACHE_KEYS.orders);
      invalidateCache("analytics:");
    } catch (err) {
      if (isNetworkOrTimeoutError(err)) {
        if (typeof navigator !== "undefined" && !navigator.onLine) {
          setIsOnline(false);
        }
        await completeOfflineSale();
        return;
      }
      setCheckoutError(
        getHumanErrorMessage(err, "Checkout failed unexpectedly.")
      );
    } finally {
      setIsCheckingOut(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col overflow-x-hidden bg-slate-100 text-slate-900 lg:h-screen lg:overflow-hidden dark:bg-slate-950 dark:text-slate-100">
      {/* Mobile/Tablet Compact Top POS Header (< lg) */}
      <header className="relative z-30 flex h-12 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 lg:hidden dark:border-slate-800 dark:bg-slate-900">
        <div className="flex min-w-0 flex-1 items-center gap-1.5">
          {canAccessDashboard && (
            <Link
              href="/admin/dashboard"
              aria-label="Back to Dashboard"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
          )}

          {/* Truncated Branch Selector Pill */}
          <div className="flex min-w-0 max-w-[140px] sm:max-w-[220px] items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
            <Store className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" />
            {isBranchLocked ? (
              <span className="truncate font-semibold">
                {activeBranch ? activeBranch.name : "Branch"}
              </span>
            ) : (
              <select
                value={activeBranchId}
                onChange={(e) => {
                  setSelectedBranchId(e.target.value);
                  focusSearchInput();
                }}
                aria-label="Select POS branch"
                className="min-w-0 truncate bg-transparent text-xs font-semibold focus:outline-none"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Compact Sync Status Dot */}
          {isOnline ? (
            <span
              className="inline-flex shrink-0 items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              title={totalQueuedCount === 0 ? "Online • Synced" : "Online"}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>Online</span>
            </span>
          ) : (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-amber-500" />
              <span>Offline</span>
            </span>
          )}
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Compact Register Status Pill */}
          {isLoadingShift && !activeShift ? (
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              ...
            </span>
          ) : activeShift ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
              title={`Drawer: ${formatBdt(activeShift.expectedCashInDrawer)}`}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              <span>Open</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setOpenRegisterModalOpen(true)}
              className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
            >
              <Wallet className="h-3 w-3" />
              <span>Closed</span>
            </button>
          )}

          {/* Overflow Menu (⋮) */}
          <div className="relative">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label="More POS actions"
              aria-expanded={mobileMenuOpen}
              className="relative flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <MoreVertical className="h-4 w-4" />
              {(totalQueuedCount > 0 || heldCarts.length > 0) && (
                <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-violet-600 ring-2 ring-white dark:ring-slate-900" />
              )}
            </button>

            {mobileMenuOpen && (
              <>
                <div
                  className="fixed inset-0 z-40"
                  onClick={() => setMobileMenuOpen(false)}
                />
                <div className="absolute right-0 z-50 mt-1.5 w-56 overflow-hidden rounded-xl border border-slate-200 bg-white py-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setExchangeModalOpen(true);
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <ArrowLeftRight className="h-4 w-4 text-slate-500" />
                    <span>Exchange / Return</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      setMobileHeldModalOpen(true);
                    }}
                    className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <span className="flex items-center gap-2.5">
                      <PauseCircle className="h-4 w-4 text-slate-500" />
                      <span>Hold Orders</span>
                    </span>
                    {heldCarts.length > 0 && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        {heldCarts.length}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleRefreshOfflineData()}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <RefreshCw
                      className={`h-4 w-4 text-slate-500 ${isSyncing ? "animate-spin" : ""}`}
                    />
                    <span>Refresh Offline Data</span>
                  </button>

                  {totalQueuedCount > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileMenuOpen(false);
                        setOfflineQueueModalOpen(true);
                      }}
                      className="flex w-full items-center justify-between border-t border-slate-100 px-3.5 py-2.5 text-left text-xs font-semibold text-violet-700 hover:bg-violet-50 dark:border-slate-800 dark:text-violet-300 dark:hover:bg-violet-950/40"
                    >
                      <span>Offline Bills Queue</span>
                      <span className="rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold dark:bg-violet-900">
                        {totalQueuedCount}
                      </span>
                    </button>
                  )}

                  {activeShift && (
                    <div className="border-t border-slate-100 pt-1 dark:border-slate-800">
                      <div className="px-3.5 py-1 text-[10px] font-medium text-slate-400">
                        Drawer: {formatBdt(activeShift.expectedCashInDrawer)}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setExpenseModalOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <Wallet className="h-4 w-4 text-slate-500" />
                        <span>+ Petty Cash Expense</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setMobileMenuOpen(false);
                          setCloseShiftModalOpen(true);
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                      >
                        <X className="h-4 w-4" />
                        <span>Close Shift</span>
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Desktop Top POS Header (lg+) */}
      <header className="hidden h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 lg:flex dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-3">
          {canAccessDashboard && (
            <Link
              href="/admin/dashboard"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to Dashboard</span>
            </Link>
          )}

          <div className="flex items-center gap-2">
            {siteConfig.logoMarkUrl ? (
              <Image
                src={siteConfig.logoMarkUrl}
                alt={siteConfig.appName}
                width={28}
                height={28}
                unoptimized
                className="h-7 w-7 rounded-lg object-contain"
              />
            ) : (
              <span
                className="flex h-7 w-7 items-center justify-center rounded-lg text-white"
                style={{ backgroundColor: "var(--color-primary)" }}
              >
                <MonitorSmartphone className="h-4 w-4" />
              </span>
            )}
            <span className="text-sm font-bold tracking-tight">
              {siteConfig.appName} POS
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          {/* Online / Offline & Queue Status Pill */}
          <div className="flex items-center gap-1.5">
            {isOnline ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span className="hidden sm:inline">
                  {totalQueuedCount === 0 ? "Online • Synced" : "Online"}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                <span className="h-2 w-2 animate-pulse rounded-full bg-amber-500" />
                <span>Offline Mode</span>
              </span>
            )}

            {totalQueuedCount > 0 && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setOfflineQueueModalOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-full border border-violet-300 bg-violet-50 px-2.5 py-1 text-xs font-semibold text-violet-700 transition-colors hover:bg-violet-100 dark:border-violet-800 dark:bg-violet-950/60 dark:text-violet-300 dark:hover:bg-violet-950"
                >
                  <span>
                    {pendingCount} Offline Bills Queued
                    {failedCount > 0 ? ` (${failedCount} Failed)` : ""}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={!isOnline || isSyncing}
                  onClick={() => void syncNow({ includeFailed: true })}
                  className="inline-flex items-center gap-1 rounded-lg border border-violet-300 bg-violet-600 px-2.5 py-1 text-xs font-semibold text-white transition-colors hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3 w-3 ${isSyncing ? "animate-spin" : ""}`}
                  />
                  <span>{isSyncing ? "Syncing" : "Sync Now"}</span>
                </button>
              </div>
            )}
          </div>

          {/* Live Cash Register Status Pill */}
          {isLoadingShift && !activeShift ? (
            <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-slate-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400">
              Checking Register...
            </span>
          ) : activeShift ? (
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>
                  Register Open • Drawer:{" "}
                  {formatBdt(activeShift.expectedCashInDrawer)}
                </span>
              </span>
              <button
                type="button"
                onClick={() => setExpenseModalOpen(true)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
              >
                + Expense
              </button>
              <button
                type="button"
                onClick={() => setCloseShiftModalOpen(true)}
                className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-900 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-950"
              >
                Close Shift
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setOpenRegisterModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 py-1.5 text-xs font-bold text-amber-800 transition-colors hover:bg-amber-100 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span>Open Register</span>
            </button>
          )}

          <div className="hidden items-center gap-2 text-[11px] text-slate-500 xl:flex">
            <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-800">
              F2
            </kbd>
            <span>Scan</span>
            <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono dark:border-slate-700 dark:bg-slate-800">
              F9
            </kbd>
            <span>Checkout</span>
          </div>

          <button
            type="button"
            onClick={() => setExchangeModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-[var(--color-primary)] hover:text-[var(--color-primary)] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Exchange / Return</span>
          </button>

          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800">
            <Store className="h-3.5 w-3.5 text-[var(--color-primary)]" />
            {isBranchLocked ? (
              <span className="font-semibold">
                {activeBranch
                  ? `${activeBranch.name} (${activeBranch.code})`
                  : "Assigned Branch"}
              </span>
            ) : (
              <select
                value={activeBranchId}
                onChange={(e) => {
                  setSelectedBranchId(e.target.value);
                  focusSearchInput();
                }}
                aria-label="Select POS branch"
                className="bg-transparent font-semibold focus:outline-none"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* LEFT PANEL: Scanner + Product Grid */}
        <section className="flex min-h-0 flex-1 flex-col lg:border-r lg:border-slate-200 dark:border-slate-800">
          {/* Sticky Search + Camera Scan & Category Bar */}
          <div className="sticky top-0 z-20 border-b border-slate-200 bg-white lg:static dark:border-slate-800 dark:bg-slate-900">
            <div className="px-3 py-2 lg:p-4 lg:pb-3">
              <form onSubmit={handleBarcodeSubmit} className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Barcode className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchQuery}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchQuery(val);
                      setHighlightedIndex(val.trim() ? 0 : -1);
                    }}
                    placeholder="Search name, SKU or scan..."
                    className="h-11 w-full rounded-xl border border-slate-200 bg-slate-50 pr-9 pl-9 text-base focus:border-[var(--color-primary)] focus:bg-white focus:outline-none lg:h-auto lg:rounded-lg lg:py-2.5 lg:text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setHighlightedIndex(-1);
                      }}
                      aria-label="Clear search"
                      className="absolute top-1/2 right-2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-600 dark:hover:bg-slate-700"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  className="hidden items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-xs font-semibold text-white hover:opacity-90 lg:inline-flex"
                >
                  <Search className="h-4 w-4" />
                  Scan
                </button>
                <button
                  type="button"
                  onClick={() => setCameraScannerOpen(true)}
                  title="Scan with Camera"
                  aria-label="Scan with Camera"
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[var(--color-primary)]/30 bg-[var(--color-primary)]/10 text-[var(--color-primary)] transition-colors hover:bg-[var(--color-primary)] hover:text-white active:scale-95 lg:h-auto lg:w-auto lg:rounded-lg lg:border-slate-200 lg:bg-slate-50 lg:px-3 lg:py-2.5 lg:text-slate-700 dark:lg:border-slate-700 dark:lg:bg-slate-800 dark:lg:text-slate-200"
                >
                  <Camera className="h-5 w-5 lg:h-4 lg:w-4" />
                </button>
              </form>

              {scanFlash && (
                <div className="mt-2 flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span className="truncate">Added &ldquo;{scanFlash}&rdquo; to cart</span>
                </div>
              )}

              {scanError && (
                <div className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
                  {scanError}
                </div>
              )}
            </div>

            {/* Row 3: Horizontal Scrollable Category Chips */}
            <div className="flex items-center justify-between gap-2 border-t border-slate-100 px-3 py-2 lg:border-t-0 lg:px-4 lg:pt-0 lg:pb-3 dark:border-slate-800">
              <div className="no-scrollbar flex flex-1 items-center gap-2 overflow-x-auto">
                {categories.length > 1 &&
                  categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`min-h-[36px] shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        selectedCategory === cat
                          ? "bg-[var(--color-primary)] text-white shadow-xs"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {cat === "ALL" ? "All Items" : cat}
                    </button>
                  ))}
              </div>

              <div className="hidden shrink-0 items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 lg:inline-flex dark:border-slate-700 dark:bg-slate-800">
                <button
                  type="button"
                  onClick={() => setViewMode("GRID")}
                  aria-label="Grid view"
                  title="Compact Grid View"
                  className={`rounded-md p-1.5 transition-colors ${
                    viewMode === "GRID"
                      ? "bg-white text-[var(--color-primary)] shadow-xs dark:bg-slate-900"
                      : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("LIST")}
                  aria-label="List view"
                  title="Compact List View"
                  className={`rounded-md p-1.5 transition-colors ${
                    viewMode === "LIST"
                      ? "bg-white text-[var(--color-primary)] shadow-xs dark:bg-slate-900"
                      : "text-slate-500 hover:text-slate-700 dark:text-slate-400"
                  }`}
                >
                  <List className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* High-Density Product Grid / Compact List */}
          <div className="scrollbar-thin flex-1 overflow-y-auto px-3 pt-2.5 pb-28 lg:p-3 lg:pb-3">
            {filteredProducts.length === 0 ? (
              <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center text-slate-400">
                <Package className="h-10 w-10" />
                <p className="mt-2 text-sm font-medium">No matching products</p>
              </div>
            ) : viewMode === "GRID" ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {filteredProducts.map((product, idx) => (
                  <PosProductGridCard
                    key={product.id}
                    product={product}
                    getVariantBranchStock={getVariantBranchStock}
                    getEffectivePrice={getEffectivePrice}
                    onAddVariant={addItemToCart}
                    cartQuantities={cartQuantities}
                    lastAddedVariantId={lastAddedVariantId}
                    isHighlighted={idx === highlightedIndex}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredProducts.map((product, idx) => (
                  <PosProductListRow
                    key={product.id}
                    product={product}
                    getVariantBranchStock={getVariantBranchStock}
                    getEffectivePrice={getEffectivePrice}
                    onAddVariant={addItemToCart}
                    cartQuantities={cartQuantities}
                    lastAddedVariantId={lastAddedVariantId}
                    isHighlighted={idx === highlightedIndex}
                  />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANEL (Desktop lg+): Hold Tabs, Cart, Customer & Checkout */}
        <aside className="hidden w-full shrink-0 flex-col bg-white lg:flex lg:h-auto lg:w-[420px] xl:w-[460px] dark:bg-slate-900">
          {/* Hold / Park Cart Tabs */}
          {heldCarts.length > 0 && (
            <div className="scrollbar-thin flex items-center gap-1.5 overflow-x-auto border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
              <span className="shrink-0 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Held:
              </span>
              {heldCarts.map((held) => (
                <div
                  key={held.id}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-300"
                >
                  <button
                    type="button"
                    onClick={() => handleResumeHeldCart(held)}
                    className="hover:underline"
                  >
                    {held.label} ({held.items.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDiscardHeldCart(held.id)}
                    className="text-amber-600 hover:text-red-600"
                    title="Discard held cart"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {/* Customer Quick Lookup */}
          <div className="border-b border-slate-200 p-3 dark:border-slate-800">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Phone className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  onBlur={handleCustomerLookup}
                  placeholder="Customer phone..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-2 pl-8 text-xs focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <input
                type="text"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Customer name"
                className="w-36 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
              />
              <button
                type="button"
                disabled={isLookingUpCustomer}
                onClick={handleCustomerLookup}
                className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                title="Lookup customer"
              >
                <UserPlus className="h-3.5 w-3.5" />
              </button>
            </div>
            {foundCustomer && (
              <div className="mt-1.5 flex items-center justify-between text-[11px]">
                <span className="font-medium text-emerald-600 dark:text-emerald-400">
                  Existing: {foundCustomer.name}
                </span>
                {foundCustomer.dueBalance > 0 && (
                  <span className="rounded bg-red-50 px-1.5 py-0.5 font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-300">
                    Prev Due: {formatBdt(foundCustomer.dueBalance)}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Cart Items List */}
          <div className="scrollbar-thin flex-1 overflow-y-auto p-3">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
                <ShoppingCart className="h-9 w-9" />
                <p className="mt-2 text-xs font-medium">
                  Cart is empty. Scan a barcode or click a product.
                </p>
              </div>
            ) : (
              <ul className="space-y-2">
                {cart.map((item) => (
                  <PosCartItemRow
                    key={item.variantId}
                    item={item}
                    canApplyDiscount={canApplyDiscount}
                    isFlashing={item.variantId === lastAddedVariantId}
                    onRemove={handleRemoveCartItem}
                    onDecrement={handleDecrementCartItem}
                    onIncrement={handleIncrementCartItem}
                    onDiscountChange={handleCartDiscountChange}
                  />
                ))}
              </ul>
            )}
          </div>

          {/* Totals & Actions Footer */}
          <div className="border-t border-slate-200 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-950">
            <div className="mb-3 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <span>Cart Discount</span>
                {!canApplyDiscount && (
                  <span
                    title="Requires discount permission"
                    className="inline-flex items-center text-slate-400"
                  >
                    <Lock className="h-3 w-3" aria-hidden="true" />
                  </span>
                )}
              </span>
              <div
                className="flex items-center gap-1"
                title={
                  canApplyDiscount ? undefined : "Requires discount permission"
                }
              >
                <select
                  disabled={!canApplyDiscount}
                  value={discountType}
                  onChange={(e) =>
                    setDiscountType(e.target.value as "FLAT" | "PERCENT")
                  }
                  className="rounded border border-slate-200 bg-white px-2 py-1 text-xs disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:disabled:bg-slate-800"
                >
                  <option value="FLAT">৳ Flat</option>
                  <option value="PERCENT">% Pct</option>
                </select>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={!canApplyDiscount}
                  value={discountValue}
                  onChange={(e) => {
                    if (!canApplyDiscount) return;
                    setDiscountValue(e.target.value);
                  }}
                  placeholder="0"
                  className="w-20 rounded border border-slate-200 bg-white px-2 py-1 text-right text-xs disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:disabled:bg-slate-800"
                />
              </div>
            </div>

            <div className="mb-2.5 flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-xs text-slate-500">
                <span>Promo Code</span>
              </span>
              {appliedCoupon ? (
                <div className="flex items-center gap-1.5 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                  <Tag className="h-3 w-3" />
                  <span className="font-mono font-bold">{appliedCoupon.code}</span>
                  <span>(-{formatBdt(promoDiscountAmount)})</span>
                  <button
                    type="button"
                    onClick={handleRemovePromo}
                    className="ml-0.5 rounded hover:text-emerald-900 dark:hover:text-white"
                    aria-label="Remove promo code"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-col items-end">
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          void handleApplyPromo();
                        }
                      }}
                      placeholder="VIP300"
                      className="w-24 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-xs uppercase focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                    <button
                      type="button"
                      disabled={
                        isValidatingPromo || !promoInput.trim() || cart.length === 0
                      }
                      onClick={() => void handleApplyPromo()}
                      className="rounded bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 dark:bg-slate-700 dark:hover:bg-slate-600"
                    >
                      {isValidatingPromo ? "..." : "Apply"}
                    </button>
                  </div>
                  {promoError && (
                    <span className="mt-0.5 text-[10px] font-medium text-rose-600 dark:text-rose-400">
                      {promoError}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{formatBdt(subtotal)}</span>
              </div>
              {totalDiscountAmount > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>
                    Discount{appliedCoupon ? ` (${appliedCoupon.code})` : ""}
                  </span>
                  <span>-{formatBdt(totalDiscountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold tabular-nums text-slate-900 dark:border-slate-800 dark:text-white">
                <span>Grand Total</span>
                <span>{formatBdt(grandTotal)}</span>
              </div>
            </div>

            <div className="mt-3 flex gap-2">
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={handleHoldCart}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                title="Hold / Park Cart"
              >
                <PauseCircle className="h-4 w-4" />
                Hold
              </button>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={() => {
                  setCheckoutError(null);
                  setCashTendered(String(grandTotal));
                  setPaymentModalOpen(true);
                }}
                className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-[var(--color-primary)] px-4 py-2.5 text-sm font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-40"
              >
                <CreditCard className="h-4 w-4" />
                Checkout (F9)
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* MOBILE FLOATING BOTTOM CART BAR (< lg) */}
      <div className="pointer-events-none fixed inset-x-3 bottom-3 z-30 pb-[env(safe-area-inset-bottom)] lg:hidden">
        {cart.length > 0 ? (
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="pointer-events-auto flex h-14 w-full items-center justify-between rounded-2xl bg-slate-900 px-4 text-white shadow-xl transition-transform active:scale-[0.99] dark:bg-[var(--color-primary)]"
          >
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 items-center rounded-full bg-white/15 px-2.5 text-xs font-bold tabular-nums">
                {totalCartItems} {totalCartItems === 1 ? "Item" : "Items"}
              </span>
              <span className="text-base font-extrabold tabular-nums">
                {formatBdt(grandTotal)}
              </span>
            </div>
            <span className="text-xs font-bold tracking-tight text-emerald-300 dark:text-white">
              Review &amp; Checkout ↑
            </span>
          </button>
        ) : (
          <div className="pointer-events-auto flex h-12 w-full items-center justify-between rounded-2xl border border-slate-200/90 bg-white/95 px-4 text-slate-600 shadow-lg backdrop-blur-xs dark:border-slate-700 dark:bg-slate-900/95 dark:text-slate-300">
            <span className="flex items-center gap-2 text-xs font-medium">
              <ShoppingCart className="h-4 w-4 text-slate-400" />
              Empty Cart • Scan or Tap Product
            </span>
            {heldCarts.length > 0 && (
              <button
                type="button"
                onClick={() => setMobileHeldModalOpen(true)}
                className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
              >
                Held ({heldCarts.length})
              </button>
            )}
          </div>
        )}
      </div>

      {/* SLIDE-UP MOBILE CART & CHECKOUT DRAWER (< lg) */}
      {mobileCartOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Cart and Checkout"
          className="fixed inset-0 z-40 flex items-end bg-slate-950/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileCartOpen(false)}
        >
          <div
            className="animate-pos-sheet-up flex max-h-[90dvh] w-full flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drag Handle & Header */}
            <div className="flex flex-col items-center border-b border-slate-200 px-4 pt-2.5 pb-3 dark:border-slate-800">
              <div className="mb-2 h-1 w-10 rounded-full bg-slate-300 dark:bg-slate-700" />
              <div className="flex w-full items-center justify-between">
                <div className="flex items-center gap-2">
                  <ShoppingCart className="h-4 w-4 text-[var(--color-primary)]" />
                  <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                    Cart ({totalCartItems}{" "}
                    {totalCartItems === 1 ? "Item" : "Items"})
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {heldCarts.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileCartOpen(false);
                        setMobileHeldModalOpen(true);
                      }}
                      className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                    >
                      Held ({heldCarts.length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMobileCartOpen(false)}
                    aria-label="Close cart drawer"
                    className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* 1. Scrollable Cart Items List */}
            <div className="flex-1 overflow-y-auto px-4 py-3">
              {cart.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-10 text-center text-slate-400">
                  <ShoppingCart className="h-9 w-9" />
                  <p className="mt-2 text-xs font-medium">
                    Cart is empty. Tap a product or scan a barcode.
                  </p>
                </div>
              ) : (
                <ul className="space-y-2.5">
                  {cart.map((item) => (
                    <PosCartItemRow
                      key={item.variantId}
                      item={item}
                      canApplyDiscount={canApplyDiscount}
                      isFlashing={item.variantId === lastAddedVariantId}
                      onRemove={handleRemoveCartItem}
                      onDecrement={handleDecrementCartItem}
                      onIncrement={handleIncrementCartItem}
                      onDiscountChange={handleCartDiscountChange}
                    />
                  ))}
                </ul>
              )}
            </div>

            {/* 2. Collapsible Customer, Coupon & Discount Accordion */}
            <div className="border-t border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setMobileAccordionOpen((prev) => !prev)}
                className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800/60"
              >
                <span className="flex items-center gap-2 truncate">
                  <Tag className="h-3.5 w-3.5 shrink-0 text-[var(--color-primary)]" />
                  <span className="truncate">
                    Customer, Promo &amp; Discount
                    {foundCustomer ? ` • ${foundCustomer.name}` : ""}
                    {appliedCoupon ? ` • ${appliedCoupon.code}` : ""}
                  </span>
                </span>
                {mobileAccordionOpen ? (
                  <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                ) : (
                  <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                )}
              </button>

              {mobileAccordionOpen && (
                <div className="space-y-3 border-t border-slate-100 bg-slate-50/70 px-4 py-3 dark:border-slate-800 dark:bg-slate-950/60">
                  {/* Customer Phone & Name */}
                  <div className="space-y-2">
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Phone className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="tel"
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          onBlur={handleCustomerLookup}
                          placeholder="Customer phone..."
                          className="h-10 w-full rounded-lg border border-slate-200 bg-white pr-2 pl-9 text-base focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={isLookingUpCustomer}
                        onClick={handleCustomerLookup}
                        aria-label="Lookup customer"
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <UserPlus className="h-4 w-4" />
                      </button>
                    </div>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Customer name"
                      className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-base focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                    />
                    {foundCustomer && (
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-emerald-600 dark:text-emerald-400">
                          Existing: {foundCustomer.name}
                        </span>
                        {foundCustomer.dueBalance > 0 && (
                          <span className="rounded bg-red-50 px-1.5 py-0.5 font-semibold text-red-700 dark:bg-red-950/50 dark:text-red-300">
                            Prev Due: {formatBdt(foundCustomer.dueBalance)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Promo Code */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-500">
                      Promo
                    </span>
                    {appliedCoupon ? (
                      <div className="flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300">
                        <Tag className="h-3.5 w-3.5" />
                        <span className="font-mono font-bold">
                          {appliedCoupon.code}
                        </span>
                        <span>(-{formatBdt(promoDiscountAmount)})</span>
                        <button
                          type="button"
                          onClick={handleRemovePromo}
                          aria-label="Remove promo code"
                          className="ml-1 rounded p-0.5 hover:text-emerald-900 dark:hover:text-white"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex flex-1 flex-col items-end">
                        <div className="flex w-full max-w-[240px] items-center gap-1.5">
                          <input
                            type="text"
                            value={promoInput}
                            onChange={(e) =>
                              setPromoInput(e.target.value.toUpperCase())
                            }
                            placeholder="Promo code"
                            className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 font-mono text-base uppercase focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-900"
                          />
                          <button
                            type="button"
                            disabled={
                              isValidatingPromo ||
                              !promoInput.trim() ||
                              cart.length === 0
                            }
                            onClick={() => void handleApplyPromo()}
                            className="h-10 shrink-0 rounded-lg bg-slate-900 px-3 text-xs font-semibold text-white disabled:opacity-40 dark:bg-slate-700"
                          >
                            {isValidatingPromo ? "..." : "Apply"}
                          </button>
                        </div>
                        {promoError && (
                          <span className="mt-1 text-[11px] font-medium text-rose-600 dark:text-rose-400">
                            {promoError}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Flat / % Discount */}
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500">
                      <span>Discount</span>
                      {!canApplyDiscount && (
                        <Lock className="h-3 w-3 text-slate-400" />
                      )}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <select
                        disabled={!canApplyDiscount}
                        value={discountType}
                        onChange={(e) =>
                          setDiscountType(e.target.value as "FLAT" | "PERCENT")
                        }
                        className="h-10 rounded-lg border border-slate-200 bg-white px-2.5 text-base disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                      >
                        <option value="FLAT">৳ Flat</option>
                        <option value="PERCENT">% Pct</option>
                      </select>
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        disabled={!canApplyDiscount}
                        value={discountValue}
                        onChange={(e) => {
                          if (!canApplyDiscount) return;
                          setDiscountValue(e.target.value);
                        }}
                        placeholder="0"
                        className="h-10 w-24 rounded-lg border border-slate-200 bg-white px-2.5 text-right text-base disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Sticky Drawer Footer */}
            <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] dark:border-slate-800 dark:bg-slate-950">
              <div className="mb-2.5 flex items-center justify-between text-xs text-slate-500">
                <span>
                  Subtotal: {formatBdt(subtotal)}
                  {totalDiscountAmount > 0
                    ? ` • Disc: -${formatBdt(totalDiscountAmount)}`
                    : ""}
                </span>
                <span className="text-sm font-bold tabular-nums text-slate-900 dark:text-white">
                  {formatBdt(grandTotal)}
                </span>
              </div>

              <div className="flex gap-2.5">
                <button
                  type="button"
                  disabled={cart.length === 0}
                  onClick={() => {
                    handleHoldCart();
                    setMobileCartOpen(false);
                  }}
                  className="inline-flex h-12 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                >
                  <PauseCircle className="h-4 w-4" />
                  <span>Hold Order</span>
                </button>
                <button
                  type="button"
                  disabled={cart.length === 0}
                  onClick={() => {
                    setCheckoutError(null);
                    setCashTendered(String(grandTotal));
                    setMobileCartOpen(false);
                    setPaymentModalOpen(true);
                  }}
                  className="flex h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[var(--color-primary)] px-4 text-sm font-bold text-white shadow-sm hover:opacity-90 disabled:opacity-40"
                >
                  <CreditCard className="h-4 w-4" />
                  <span>Checkout • {formatBdt(grandTotal)}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MOBILE HELD ORDERS SHEET (< lg) */}
      {mobileHeldModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Held Orders"
          className="fixed inset-0 z-40 flex items-end bg-slate-950/60 backdrop-blur-xs lg:hidden"
          onClick={() => setMobileHeldModalOpen(false)}
        >
          <div
            className="animate-pos-sheet-up flex max-h-[75dvh] w-full flex-col rounded-t-3xl bg-white shadow-2xl dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 dark:border-slate-800">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Held Orders ({heldCarts.length})
              </h3>
              <button
                type="button"
                onClick={() => setMobileHeldModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">
              {heldCarts.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  No held orders right now.
                </p>
              ) : (
                heldCarts.map((held) => (
                  <div
                    key={held.id}
                    className="flex items-center justify-between rounded-xl border border-amber-200 bg-amber-50/80 px-3.5 py-3 dark:border-amber-900/60 dark:bg-amber-950/40"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        handleResumeHeldCart(held);
                        setMobileHeldModalOpen(false);
                        setMobileCartOpen(true);
                      }}
                      className="flex-1 text-left"
                    >
                      <p className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        {held.label}
                      </p>
                      <p className="mt-0.5 text-[11px] text-amber-700 dark:text-amber-400">
                        {held.items.length} items • Tap to resume
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDiscardHeldCart(held.id)}
                      aria-label="Discard held order"
                      className="flex h-9 w-9 items-center justify-center rounded-lg text-amber-700 hover:bg-red-50 hover:text-red-600 dark:text-amber-300"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Size Picker Modal (1-Tap Apparel Size Selection) */}
      {variantPickerProduct && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => setVariantPickerProduct(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-5 shadow-xl dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <div>
                <h3 className="text-sm font-semibold">
                  Pick Size — {variantPickerProduct.name}
                </h3>
                <p className="text-[11px] text-slate-500">
                  Tap a size to add directly to cart
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantPickerProduct(null)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {(variantPickerProduct.variants ?? []).map((v) => {
                const stock = getVariantBranchStock(v);
                const price = getEffectivePrice(v);
                const sizeLabel =
                  v.attributes?.size ?? v.size ?? v.name ?? v.sku;
                return (
                  <button
                    key={v.id ?? v.sku}
                    type="button"
                    disabled={stock <= 0}
                    onClick={() => {
                      addItemToCart({
                        variantId: v.id ?? v.sku,
                        productId: variantPickerProduct.id,
                        productName: variantPickerProduct.name,
                        sku: v.sku,
                        barcode: v.barcode ?? v.sku,
                        variantLabel: [
                          v.attributes?.size ?? v.size,
                          v.attributes?.color ?? v.color,
                        ]
                          .filter(Boolean)
                          .join(" / "),
                        unitPrice: price,
                        maxStock: stock,
                      });
                      setVariantPickerProduct(null);
                    }}
                    className="flex flex-col items-center justify-center rounded-xl border border-slate-200 p-3 text-center transition-colors hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)]/5 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-700"
                  >
                    <span className="text-base font-bold text-slate-900 dark:text-white">
                      {sizeLabel}
                    </span>
                    <span
                      className={`mt-1 text-[11px] font-semibold ${
                        stock <= 0
                          ? "text-red-500"
                          : stock <= 5
                            ? "text-amber-600"
                            : "text-emerald-600"
                      }`}
                    >
                      {stock > 0 ? `${stock} left` : "Out"}
                    </span>
                    <span className="mt-1 text-xs font-bold text-[var(--color-primary)]">
                      {formatBdt(price)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Payment Modal (Bottom Sheet on Mobile, Centered Modal on Desktop) */}
      {paymentModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => !isCheckingOut && setPaymentModalOpen(false)}
        >
          <div
            className="animate-pos-sheet-up max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] shadow-xl sm:rounded-xl sm:p-6 dark:border-slate-800 dark:bg-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 dark:border-slate-800">
              <h3 className="text-base font-semibold">Complete Payment</h3>
              <button
                type="button"
                onClick={() => setPaymentModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCheckout} className="mt-4 space-y-4">
              <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 text-center dark:border-slate-800 dark:bg-slate-800/80">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Total Payable
                </p>
                <p className="mt-1 text-3xl font-extrabold tracking-tight tabular-nums text-slate-900 sm:text-4xl dark:text-white">
                  {formatBdt(grandTotal)}
                </p>
              </div>

              {checkoutError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {checkoutError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Payment Method
                </label>
                <div className="grid grid-cols-3 gap-2" role="tablist">
                  {(
                    [
                      { id: "CASH", label: "Cash" },
                      { id: "BKASH", label: "bKash" },
                      { id: "CARD", label: "Card" },
                      { id: "DUE", label: "Due (বাকি)" },
                      { id: "NAGAD", label: "Nagad" },
                      { id: "SPLIT", label: "Split" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      role="tab"
                      aria-selected={paymentMode === m.id}
                      onClick={() => setPaymentMode(m.id)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-all ${
                        paymentMode === m.id
                          ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white shadow-xs"
                          : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMode === "CASH" && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                      Cash Tendered
                    </label>
                    <span className="text-[11px] text-slate-400">
                      Tap quick note
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[
                      { label: "Exact", amount: grandTotal },
                      { label: "৳500", amount: 500 },
                      { label: "৳1,000", amount: 1000 },
                      { label: "৳2,000", amount: 2000 },
                      { label: "৳5,000", amount: 5000 },
                    ].map((preset) => {
                      const isActive =
                        Number(cashTendered) === preset.amount;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() =>
                            setCashTendered(String(preset.amount))
                          }
                          className={`rounded-lg border px-2.5 py-1.5 text-xs font-bold tabular-nums transition-colors ${
                            isActive
                              ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    ref={cashInputRef}
                    type="number"
                    step="0.01"
                    min={0}
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-lg font-bold tabular-nums focus:border-[var(--color-primary)] focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                  />
                  {Number(cashTendered || 0) < grandTotal ? (
                    <div className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
                      <span>Remaining Due</span>
                      <span className="text-base font-extrabold tabular-nums">
                        {formatBdt(
                          Math.max(0, grandTotal - Number(cashTendered || 0))
                        )}
                      </span>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <span>Change Due (ফেরত টাকা)</span>
                      <span className="text-lg font-extrabold tabular-nums">
                        {formatBdt(cashReturn)}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {paymentMode === "SPLIT" && (
                <div className="space-y-2">
                  {splitPayments.map((sp, idx) => (
                    <div key={idx} className="flex gap-2">
                      <select
                        value={sp.method}
                        onChange={(e) =>
                          setSplitPayments((prev) =>
                            prev.map((row, i) =>
                              i === idx
                                ? {
                                    ...row,
                                    method: e.target.value as Exclude<
                                      PaymentMethod,
                                      "SPLIT"
                                    >,
                                  }
                                : row
                            )
                          )
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
                      >
                        <option value="CASH">Cash</option>
                        <option value="BKASH">bKash</option>
                        <option value="NAGAD">Nagad</option>
                        <option value="CARD">Card</option>
                        <option value="DUE">Due (বাকি)</option>
                      </select>
                      <input
                        type="number"
                        step="0.01"
                        min={0}
                        value={sp.amount}
                        onChange={(e) =>
                          setSplitPayments((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, amount: e.target.value } : row
                            )
                          )
                        }
                        placeholder="0.00"
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-base sm:text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                    </div>
                  ))}
                  {cashReturn > 0 && (
                    <div className="flex justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                      <span>Change Return</span>
                      <span>{formatBdt(cashReturn)}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setPaymentModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-xs font-medium dark:border-slate-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCheckingOut}
                  className="rounded-lg bg-[var(--color-primary)] px-5 py-2 text-xs font-bold text-white shadow-xs hover:opacity-90 disabled:opacity-50"
                >
                  {isCheckingOut ? "Processing..." : "Confirm & Print Receipt"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Thermal Receipt Print Modal */}
      {completedOrder && (
        <ThermalReceiptModal
          order={completedOrder}
          onClose={() => {
            setCompletedOrder(null);
            focusSearchInput();
          }}
        />
      )}

      {/* Garment Exchange & Return Modal */}
      {exchangeModalOpen && (
        <ExchangeReturnModal
          isOpen={exchangeModalOpen}
          onClose={() => setExchangeModalOpen(false)}
          products={effectiveProducts}
          onExchangeSuccess={() => {
            void refreshProducts(true);
            void refreshActiveShift(false);
            invalidateCache("inventory:");
            invalidateCache(CACHE_KEYS.orders);
          }}
        />
      )}

      {/* Open Cash Drawer Modal */}
      {openRegisterModalOpen && (
        <OpenRegisterModal
          isOpen={openRegisterModalOpen}
          branchId={activeBranchId}
          branchName={activeBranch?.name}
          allowSkip
          onClose={() => {
            if (activeBranchId) {
              skippedBranchesRef.current.add(activeBranchId);
            }
            setOpenRegisterModalOpen(false);
          }}
          onSuccess={(shift) => {
            if (activeBranchId) {
              skippedBranchesRef.current.delete(activeBranchId);
              void savePosSessionState({
                activeBranchId,
                activeShift: shift,
                registerOpen: true,
              });
            }
            setActiveShift(shift);
            setOpenRegisterModalOpen(false);
            showShiftToast(
              `Register opened with ${formatBdt(shift.openingCash)} float.`
            );
          }}
        />
      )}

      {/* Petty Cash Expense Modal */}
      {activeShift && expenseModalOpen && (
        <PettyCashExpenseModal
          isOpen={expenseModalOpen}
          shiftId={activeShift.id}
          onClose={() => setExpenseModalOpen(false)}
          onSuccess={(message) => {
            setExpenseModalOpen(false);
            showShiftToast(message);
            void refreshActiveShift(false);
          }}
        />
      )}

      {/* Day-End Cash Reconciliation & Close Shift Modal */}
      {closeShiftModalOpen && (
        <CloseShiftModal
          isOpen={closeShiftModalOpen}
          shift={activeShift}
          onClose={() => setCloseShiftModalOpen(false)}
          onSuccess={(closedShift) => {
            setCloseShiftModalOpen(false);
            setActiveShift(null);
            if (activeBranchId) {
              void savePosSessionState({
                activeBranchId,
                activeShift: null,
                registerOpen: false,
              });
            }
            setCompletedOrder(null);
            setZReportShift(closedShift);
            showShiftToast("Shift closed. Printing 80mm Z-Report...");
          }}
        />
      )}

      {/* 80mm Thermal Z-Report Portal */}
      {zReportShift && <ShiftZReportPrint shift={zReportShift} />}

      {/* Offline Bills Queue Drawer / Modal */}
      {offlineQueueModalOpen && (
        <OfflineQueueModal
          isOpen={offlineQueueModalOpen}
          isOnline={isOnline}
          isSyncing={isSyncing}
          queuedOrders={queuedOrders}
          onClose={() => setOfflineQueueModalOpen(false)}
          onSyncAll={() => void syncNow({ includeFailed: true })}
          onRetryOrder={(clientOrderId) => void retryOrder(clientOrderId)}
          onDiscardOrder={(clientOrderId) => {
            void discardOrder(clientOrderId).then(() => refreshLocalDeltas());
          }}
          onPrintReceipt={(order) => setCompletedOrder(order)}
        />
      )}

      {/* Camera Barcode Scanner Modal */}
      {cameraScannerOpen && (
        <CameraBarcodeScannerModal
          isOpen={cameraScannerOpen}
          onClose={() => setCameraScannerOpen(false)}
          onScanCode={handleCameraBarcodeScan}
        />
      )}

    </div>
  );
}
