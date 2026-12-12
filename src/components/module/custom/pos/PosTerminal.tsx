"use client";

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Barcode,
  CheckCircle2,
  CreditCard,
  LayoutGrid,
  List,
  Lock,
  Minus,
  MonitorSmartphone,
  Package,
  PauseCircle,
  Phone,
  Plus,
  Search,
  ShoppingCart,
  Store,
  Trash2,
  UserPlus,
  Wallet,
  X,
} from "lucide-react";
import { siteConfig } from "../../../../config/site.config";
import { useBranch } from "../../../../context/BranchContext";
import { useBarcodeScanner } from "../../../../hooks/useBarcodeScanner";
import { formatBdt } from "../../../../lib/formatters";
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
  type PaymentMethod,
} from "../../../../services/commerce/order.service";
import {
  getActiveShift,
  type ICashShift,
} from "../../../../services/cash-shifts.service";
import { ThermalReceiptModal } from "./ThermalReceiptModal";
import { ExchangeReturnModal } from "../../../orders/ExchangeReturnModal";
import {
  CloseShiftModal,
  OpenRegisterModal,
  PettyCashExpenseModal,
} from "../cash-register/CashShiftModals";
import { ShiftZReportPrint } from "../../../print/ShiftZReportPrint";
import { usePermission } from "../../../shared/PermissionProvider";

export interface PosTerminalProps {
  initialProducts: IProduct[];
}

interface CartItem {
  variantId: string;
  productId: string;
  productName: string;
  sku: string;
  barcode: string;
  variantLabel: string;
  unitPrice: number;
  quantity: number;
  discount: number;
  maxStock: number;
}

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

  const activeBranchId = useMemo(() => {
    if (selectedBranchId !== "ALL") return selectedBranchId;
    return branches.find((b) => b.type === "STORE")?.id ?? branches[0]?.id ?? "";
  }, [selectedBranchId, branches]);

  const activeBranch = useMemo(
    () => selectedBranch ?? branches.find((b) => b.id === activeBranchId) ?? null,
    [selectedBranch, branches, activeBranchId]
  );

  const searchInputRef = useRef<HTMLInputElement>(null);

  const [products, setProducts] = useState<IProduct[]>(initialProducts);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [viewMode, setViewMode] = useState<"GRID" | "LIST">("GRID");
  const [scanFlash, setScanFlash] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanToast, setScanToast] = useState<string | null>(null);
  const scanFlashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scanToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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

  // Cash Register Shift State
  const [activeShift, setActiveShift] = useState<ICashShift | null>(null);
  const [isLoadingShift, setIsLoadingShift] = useState(false);
  const [openRegisterModalOpen, setOpenRegisterModalOpen] = useState(false);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [closeShiftModalOpen, setCloseShiftModalOpen] = useState(false);
  const [zReportShift, setZReportShift] = useState<ICashShift | null>(null);
  const [shiftToast, setShiftToast] = useState<string | null>(null);
  const shiftToastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const skippedBranchesRef = useRef<Set<string>>(new Set());

  const showShiftToast = useCallback((message: string) => {
    setShiftToast(message);
    if (shiftToastTimerRef.current) clearTimeout(shiftToastTimerRef.current);
    shiftToastTimerRef.current = setTimeout(() => setShiftToast(null), 3500);
  }, []);

  const refreshActiveShift = useCallback(
    async (autoPromptIfClosed = false) => {
      if (!activeBranchId) {
        setActiveShift(null);
        return;
      }
      setIsLoadingShift(true);
      try {
        const res = await getActiveShift(activeBranchId);
        const shift = res.success ? (res.data ?? null) : null;
        setActiveShift(shift);
        if (
          autoPromptIfClosed &&
          res.success &&
          !shift &&
          !skippedBranchesRef.current.has(activeBranchId)
        ) {
          setOpenRegisterModalOpen(true);
        }
      } finally {
        setIsLoadingShift(false);
      }
    },
    [activeBranchId]
  );

  useEffect(() => {
    if (!activeBranchId) return;
    let cancelled = false;
    void getActiveShift(activeBranchId).then((res) => {
      if (cancelled) return;
      const shift = res.success ? (res.data ?? null) : null;
      setActiveShift(shift);
      if (
        res.success &&
        !shift &&
        !skippedBranchesRef.current.has(activeBranchId)
      ) {
        setOpenRegisterModalOpen(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeBranchId]);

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
      closeShiftModalOpen
  );

  const focusSearchInput = useCallback(() => {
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
      if (scanToastTimerRef.current) clearTimeout(scanToastTimerRef.current);
    };
  }, []);

  const triggerScanError = useCallback((message: string) => {
    setScanError(message);
    setScanToast(message);
    playScanErrorTone();
    if (scanToastTimerRef.current) clearTimeout(scanToastTimerRef.current);
    scanToastTimerRef.current = setTimeout(() => {
      setScanToast(null);
    }, 3500);
  }, []);

  const persistHeldCarts = useCallback((next: HeldCart[]) => {
    setHeldCarts(next);
    try {
      localStorage.setItem(HELD_CARTS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  const getVariantBranchStock = useCallback(
    (variant: IProductVariant): number => {
      const stocks = variant.inventories ?? variant.stocks ?? [];
      if (!activeBranchId) {
        return stocks.reduce((sum, st) => {
          const available =
            st.availableQty ??
            st.availableStock ??
            Number(st.stockQty ?? st.physicalStock ?? 0) -
              Number(st.reservedQty ?? st.reservedStock ?? 0);
          return sum + Number(available || 0);
        }, 0);
      }
      const match = stocks.find((st) => st.branchId === activeBranchId);
      if (!match) return 0;
      const available =
        match.availableQty ??
        match.availableStock ??
        Number(match.stockQty ?? match.physicalStock ?? 0) -
          Number(match.reservedQty ?? match.reservedStock ?? 0);
      return Number(available || 0);
    },
    [activeBranchId]
  );

  const getEffectivePrice = (variant: IProductVariant): number => {
    if (
      typeof variant.discountPrice === "number" &&
      variant.discountPrice > 0 &&
      variant.discountPrice < variant.sellingPrice
    ) {
      return variant.discountPrice;
    }
    return variant.sellingPrice;
  };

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
      setScanToast(null);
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
      // 1. Try backend barcode/SKU lookup endpoint first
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
        return true;
      }

      // 2. Fallback to exact barcode/SKU match in loaded catalog
      const lower = code.toLowerCase();
      for (const product of products) {
        for (const variant of product.variants ?? []) {
          if (
            (variant.barcode?.toLowerCase() ?? "") === lower ||
            variant.sku.toLowerCase() === lower
          ) {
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
        }
      }

      triggerScanError(`No product found matching barcode or SKU "${code}".`);
      focusSearchInput();
      return false;
    },
    [
      activeBranchId,
      addItemToCart,
      focusSearchInput,
      getVariantBranchStock,
      products,
      triggerScanError,
    ]
  );

  const handleBarcodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = searchQuery.trim();
    if (!code) return;

    const matched = await lookupAndAddBarcode(code);
    if (matched) {
      setSearchQuery("");
    }
    focusSearchInput();
  };

  // Global hardware barcode gun listener (works even when search input is not focused)
  useBarcodeScanner({
    enabled: !isModalOpen,
    minLength: 4,
    maxIntervalMs: 50,
    onScan: lookupAndAddBarcode,
  });

  // Keyboard shortcuts: F2 -> Focus scanner, F9 -> Open Payment Modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === "F9") {
        e.preventDefault();
        if (cart.length > 0 && !paymentModalOpen) {
          setCheckoutError(null);
          setPaymentModalOpen(true);
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [cart.length, paymentModalOpen]);

  const categories = useMemo(() => {
    const set = new Set<string>();
    for (const p of products) {
      const catName =
        typeof p.category === "string" ? p.category : p.category?.name;
      if (catName) set.add(catName);
    }
    return ["ALL", ...Array.from(set).sort()];
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const catName =
        typeof p.category === "string" ? p.category : p.category?.name;
      if (selectedCategory !== "ALL" && catName !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      const brandName =
        typeof p.brand === "string" ? p.brand : p.brand?.name ?? "";
      return (
        p.name.toLowerCase().includes(q) ||
        brandName.toLowerCase().includes(q) ||
        (p.variants ?? []).some(
          (v) =>
            v.sku.toLowerCase().includes(q) ||
            (v.barcode?.toLowerCase().includes(q) ?? false)
        )
      );
    });
  }, [products, searchQuery, selectedCategory]);

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (sum, item) =>
          sum + Math.max(0, item.unitPrice * item.quantity - item.discount),
        0
      ),
    [cart]
  );

  const cartDiscountAmount = useMemo(() => {
    const val = Number(discountValue) || 0;
    if (val <= 0) return 0;
    if (discountType === "PERCENT") {
      return Math.min(subtotal, (subtotal * val) / 100);
    }
    return Math.min(subtotal, val);
  }, [subtotal, discountType, discountValue]);

  const grandTotal = useMemo(
    () => Math.max(0, Number((subtotal - cartDiscountAmount).toFixed(2))),
    [subtotal, cartDiscountAmount]
  );

  const handleCustomerLookup = async () => {
    const phone = customerPhone.trim();
    if (!phone) return;
    setIsLookingUpCustomer(true);
    try {
      const res = await lookupCustomerByPhoneAction(phone);
      if (res.success && res.data) {
        setFoundCustomer(res.data);
        setCustomerName(res.data.name);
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

    setIsCheckingOut(true);
    setCheckoutError(null);
    try {
      const res = await posCheckoutAction({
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
        discountAmount: cartDiscountAmount || undefined,
        paymentMethod: paymentMode,
        paidAmount,
        paymentDetails,
      });

      if (!res.success || !res.data) {
        setCheckoutError(res.message || "Checkout failed.");
        return;
      }

      setPaymentModalOpen(false);
      setCompletedOrder({
        ...res.data,
        changeAmount: res.data.changeAmount ?? cashReturn,
      });
      setCart([]);
      setCustomerPhone("");
      setCustomerName("");
      setFoundCustomer(null);
      setDiscountValue("");
      setCashTendered("");
      void refreshActiveShift(false);
    } finally {
      setIsCheckingOut(false);
    }
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-100 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Compact Top POS Header */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 dark:border-slate-800 dark:bg-slate-900">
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
            <span
              className="flex h-7 w-7 items-center justify-center rounded-lg text-white"
              style={{ backgroundColor: "var(--color-primary)" }}
            >
              <MonitorSmartphone className="h-4 w-4" />
            </span>
            <span className="text-sm font-bold tracking-tight">
              {siteConfig.appName} POS
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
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
        <section className="flex min-h-0 flex-1 flex-col border-b border-slate-200 lg:border-r lg:border-b-0 dark:border-slate-800">
          {/* Barcode Scanner & Category Bar */}
          <div className="space-y-3 border-b border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
            <form onSubmit={handleBarcodeSubmit} className="flex gap-2">
              <div className="relative flex-1">
                <Barcode className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  ref={searchInputRef}
                  autoFocus
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Scan barcode or search product name / SKU (F2)..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2.5 pr-4 pl-9 text-sm focus:border-[var(--color-primary)] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                <Search className="h-4 w-4" />
                Scan
              </button>
            </form>

            {scanFlash && (
              <div className="flex items-center gap-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                <CheckCircle2 className="h-4 w-4" />
                Added &ldquo;{scanFlash}&rdquo; to cart
              </div>
            )}

            {scanError && (
              <div className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 dark:bg-red-950/50 dark:text-red-300">
                {scanError}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <div className="scrollbar-thin flex flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
                {categories.length > 1 &&
                  categories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setSelectedCategory(cat)}
                      className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${
                        selectedCategory === cat
                          ? "bg-[var(--color-primary)] text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {cat === "ALL" ? "All Items" : cat}
                    </button>
                  ))}
              </div>

              <div className="inline-flex shrink-0 items-center rounded-lg border border-slate-200 bg-slate-50 p-0.5 dark:border-slate-700 dark:bg-slate-800">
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
          <div className="scrollbar-thin flex-1 overflow-y-auto p-3">
            {filteredProducts.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center text-center text-slate-400">
                <Package className="h-10 w-10" />
                <p className="mt-2 text-sm font-medium">No matching products</p>
              </div>
            ) : viewMode === "GRID" ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
                {filteredProducts.map((product) => {
                  const variants = product.variants ?? [];
                  const primary = variants[0];
                  const totalBranchStock = variants.reduce(
                    (sum, v) => sum + getVariantBranchStock(v),
                    0
                  );
                  const outOfStock = totalBranchStock <= 0;
                  const displayPrice = primary ? getEffectivePrice(primary) : 0;
                  const thumb = product.thumbnailUrl || product.imageUrl;

                  return (
                    <div
                      key={product.id}
                      className={`flex flex-col justify-between rounded-xl border bg-white p-2.5 shadow-xs transition-colors dark:bg-slate-900 ${
                        outOfStock
                          ? "border-slate-200 opacity-60 dark:border-slate-800"
                          : "border-slate-200 hover:border-[var(--color-primary)] dark:border-slate-800"
                      }`}
                    >
                      {/* Compact Horizontal Header */}
                      <div className="flex items-start gap-2.5">
                        <div className="h-11 w-11 shrink-0 overflow-hidden rounded-md border border-slate-100 bg-slate-100 dark:border-slate-800 dark:bg-slate-800">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumb}
                              alt={product.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-slate-400">
                              <Package className="h-4 w-4" />
                            </div>
                          )}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-start justify-between gap-1">
                            <p className="line-clamp-2 text-xs font-semibold leading-tight text-slate-900 dark:text-slate-100">
                              {product.name}
                            </p>
                            <span
                              className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold text-white ${
                                outOfStock
                                  ? "bg-red-600"
                                  : totalBranchStock <= 5
                                    ? "bg-amber-600"
                                    : "bg-emerald-600"
                              }`}
                            >
                              {outOfStock ? "Out" : totalBranchStock}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-bold text-[var(--color-primary)]">
                            {formatBdt(displayPrice)}
                          </p>
                        </div>
                      </div>

                      {/* 1-Tap Inline Size Pills */}
                      {variants.length > 0 && (
                        <div className="mt-2.5 flex flex-wrap gap-1 border-t border-slate-100 pt-2 dark:border-slate-800">
                          {variants.map((v) => {
                            const vStock = getVariantBranchStock(v);
                            const vPrice = getEffectivePrice(v);
                            const sizeLabel =
                              v.attributes?.size ?? v.size ?? v.name ?? "STD";
                            return (
                              <button
                                key={v.id ?? v.sku}
                                type="button"
                                disabled={vStock <= 0}
                                title={`${sizeLabel} — ${vStock} left (${formatBdt(vPrice)})`}
                                onClick={() =>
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
                                    unitPrice: vPrice,
                                    maxStock: vStock,
                                  })
                                }
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition-colors ${
                                  vStock <= 0
                                    ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-800"
                                    : "border-slate-200 bg-slate-50 text-slate-800 hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                }`}
                              >
                                <span>{sizeLabel}</span>
                                <span className="text-[9px] font-normal opacity-75">
                                  ({vStock})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1.5">
                {filteredProducts.map((product) => {
                  const variants = product.variants ?? [];
                  const primary = variants[0];
                  const totalBranchStock = variants.reduce(
                    (sum, v) => sum + getVariantBranchStock(v),
                    0
                  );
                  const outOfStock = totalBranchStock <= 0;
                  const displayPrice = primary ? getEffectivePrice(primary) : 0;
                  const thumb = product.thumbnailUrl || product.imageUrl;

                  return (
                    <div
                      key={product.id}
                      className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-white px-3 py-2 dark:bg-slate-900 ${
                        outOfStock
                          ? "border-slate-200 opacity-60 dark:border-slate-800"
                          : "border-slate-200 hover:border-[var(--color-primary)] dark:border-slate-800"
                      }`}
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <div className="h-9 w-9 shrink-0 overflow-hidden rounded-md bg-slate-100 dark:bg-slate-800">
                          {thumb ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={thumb}
                              alt={product.name}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-slate-400">
                              <Package className="h-4 w-4" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                            {product.name}
                          </p>
                          <p className="truncate font-mono text-[10px] text-slate-500">
                            {primary?.sku ?? "—"}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs font-bold text-[var(--color-primary)]">
                          {formatBdt(displayPrice)}
                        </span>

                        <div className="flex flex-wrap items-center gap-1">
                          {variants.map((v) => {
                            const vStock = getVariantBranchStock(v);
                            const vPrice = getEffectivePrice(v);
                            const sizeLabel =
                              v.attributes?.size ?? v.size ?? v.name ?? "STD";
                            return (
                              <button
                                key={v.id ?? v.sku}
                                type="button"
                                disabled={vStock <= 0}
                                title={`${sizeLabel} — ${vStock} left (${formatBdt(vPrice)})`}
                                onClick={() =>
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
                                    unitPrice: vPrice,
                                    maxStock: vStock,
                                  })
                                }
                                className={`rounded-md border px-2 py-1 text-[10px] font-bold transition-colors ${
                                  vStock <= 0
                                    ? "cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 line-through dark:border-slate-800 dark:bg-slate-800"
                                    : "border-slate-200 bg-slate-50 text-slate-800 hover:border-[var(--color-primary)] hover:bg-[var(--color-primary)] hover:text-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                                }`}
                              >
                                {sizeLabel} ({vStock})
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* RIGHT PANEL: Hold Tabs, Cart, Customer & Checkout */}
        <aside className="flex h-[50vh] w-full shrink-0 flex-col bg-white lg:h-auto lg:w-[420px] xl:w-[460px] dark:bg-slate-900">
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
                  <li
                    key={item.variantId}
                    className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 dark:border-slate-800 dark:bg-slate-800/50"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {item.productName}
                        </p>
                        <p className="truncate font-mono text-[10px] text-slate-500">
                          {item.sku}
                          {item.variantLabel ? ` • ${item.variantLabel}` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setCart((prev) =>
                            prev.filter((c) => c.variantId !== item.variantId)
                          );
                          focusSearchInput();
                        }}
                        className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between gap-2">
                      <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
                        <button
                          type="button"
                          onClick={() => {
                            setCart((prev) =>
                              prev
                                .map((c) =>
                                  c.variantId === item.variantId
                                    ? { ...c, quantity: c.quantity - 1 }
                                    : c
                                )
                                .filter((c) => c.quantity > 0)
                            );
                            focusSearchInput();
                          }}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-8 text-center text-xs font-bold">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={item.quantity >= item.maxStock}
                          onClick={() => {
                            setCart((prev) =>
                              prev.map((c) =>
                                c.variantId === item.variantId
                                  ? {
                                      ...c,
                                      quantity: Math.min(
                                        c.maxStock,
                                        c.quantity + 1
                                      ),
                                    }
                                  : c
                              )
                            );
                            focusSearchInput();
                          }}
                          className="p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-40 dark:text-slate-300 dark:hover:bg-slate-800"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                      </div>

                      <div
                        className="flex items-center gap-1.5"
                        title={
                          canApplyDiscount
                            ? undefined
                            : "Requires discount permission"
                        }
                      >
                        <span className="text-[10px] text-slate-400">Disc:</span>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          disabled={!canApplyDiscount}
                          value={item.discount || ""}
                          onChange={(e) => {
                            if (!canApplyDiscount) return;
                            const val = Math.max(0, Number(e.target.value) || 0);
                            setCart((prev) =>
                              prev.map((c) =>
                                c.variantId === item.variantId
                                  ? { ...c, discount: val }
                                  : c
                              )
                            );
                          }}
                          placeholder="0"
                          className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-right text-xs disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:disabled:bg-slate-800"
                        />
                      </div>

                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {formatBdt(
                          Math.max(
                            0,
                            item.unitPrice * item.quantity - item.discount
                          )
                        )}
                      </span>
                    </div>
                  </li>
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

            <div className="space-y-1 text-xs">
              <div className="flex justify-between text-slate-500">
                <span>Subtotal</span>
                <span>{formatBdt(subtotal)}</span>
              </div>
              {cartDiscountAmount > 0 && (
                <div className="flex justify-between text-emerald-600">
                  <span>Discount</span>
                  <span>-{formatBdt(cartDiscountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-slate-200 pt-2 text-base font-bold text-slate-900 dark:border-slate-800 dark:text-white">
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

      {/* Payment Modal */}
      {paymentModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs"
          onClick={() => !isCheckingOut && setPaymentModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl dark:border-slate-800 dark:bg-slate-900"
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
              <div className="rounded-xl bg-slate-50 p-3.5 text-center dark:bg-slate-800">
                <p className="text-xs text-slate-500">Amount Due</p>
                <p className="text-2xl font-bold text-slate-900 dark:text-white">
                  {formatBdt(grandTotal)}
                </p>
              </div>

              {checkoutError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
                  {checkoutError}
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-medium">
                  Payment Method
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "CASH", label: "Cash" },
                      { id: "BKASH", label: "bKash" },
                      { id: "NAGAD", label: "Nagad" },
                      { id: "CARD", label: "Card" },
                      { id: "DUE", label: "Due (বাকি)" },
                      { id: "SPLIT", label: "Split" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setPaymentMode(m.id)}
                      className={`rounded-lg border px-2.5 py-2 text-xs font-semibold transition-colors ${
                        paymentMode === m.id
                          ? "border-[var(--color-primary)] bg-[var(--color-primary)]/10 text-[var(--color-primary)]"
                          : "border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              {paymentMode === "CASH" && (
                <div className="space-y-2">
                  <label className="block text-xs font-medium">
                    Cash Tendered
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={0}
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold dark:border-slate-700 dark:bg-slate-800"
                  />
                  <div className="flex justify-between rounded-lg bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300">
                    <span>Change Return</span>
                    <span>{formatBdt(cashReturn)}</span>
                  </div>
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
                        className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-800"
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
      <ThermalReceiptModal
        order={completedOrder}
        onClose={() => setCompletedOrder(null)}
      />

      {/* Garment Exchange & Return Modal */}
      <ExchangeReturnModal
        isOpen={exchangeModalOpen}
        onClose={() => setExchangeModalOpen(false)}
        products={products}
        onExchangeSuccess={() => {
          void getProductsAction().then((res) => {
            if (res.success && Array.isArray(res.data)) {
              setProducts(res.data);
            }
          });
          void refreshActiveShift(false);
        }}
      />

      {/* Open Cash Drawer Modal */}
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
          }
          setActiveShift(shift);
          setOpenRegisterModalOpen(false);
          showShiftToast(
            `Register opened with ${formatBdt(shift.openingCash)} float.`
          );
        }}
      />

      {/* Petty Cash Expense Modal */}
      {activeShift && (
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
      <CloseShiftModal
        isOpen={closeShiftModalOpen}
        shift={activeShift}
        onClose={() => setCloseShiftModalOpen(false)}
        onSuccess={(closedShift) => {
          setCloseShiftModalOpen(false);
          setActiveShift(null);
          setCompletedOrder(null);
          setZReportShift(closedShift);
          showShiftToast("Shift closed. Printing 80mm Z-Report...");
        }}
      />

      {/* 80mm Thermal Z-Report Portal */}
      <ShiftZReportPrint shift={zReportShift} />

      {/* Floating Shift Action Toast */}
      {shiftToast && (
        <div
          role="status"
          className="fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-600 px-4 py-3 text-xs font-semibold text-white shadow-lg dark:border-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span className="flex-1">{shiftToast}</span>
          <button
            type="button"
            onClick={() => setShiftToast(null)}
            aria-label="Dismiss notification"
            className="rounded p-0.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Floating Barcode Scan Error Toast */}
      {scanToast && (
        <div
          role="alert"
          className="fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-2.5 rounded-xl border border-red-200 bg-red-600 px-4 py-3 text-xs font-semibold text-white shadow-lg dark:border-red-800"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{scanToast}</span>
          <button
            type="button"
            onClick={() => setScanToast(null)}
            aria-label="Dismiss scan error"
            className="rounded p-0.5 text-white/80 hover:bg-white/15 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
