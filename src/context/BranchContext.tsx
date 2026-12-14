"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";
import {
  CACHE_KEYS,
  DEFAULT_STALE_TIMES,
  fetchWithCache,
  getCachedData,
  seedCacheIfStale,
  setCachedData,
} from "../lib/client-cache";
import {
  getCachedBranches,
  saveCachedBranches,
  savePosSessionState,
} from "../lib/offline-pos-db";
import { siteConfig } from "../config/site.config";
import {
  getBranchesAction,
  type IBranch,
} from "../services/commerce/branch.service";
import type { IAuthUser } from "../types/user";

export type SelectedBranchId = "ALL" | string;

export interface IBranchContextValue {
  selectedBranchId: SelectedBranchId;
  setSelectedBranchId: (branchId: SelectedBranchId) => void;
  isBranchLocked: boolean;
  branches: IBranch[];
  selectedBranch: IBranch | null;
  isLoadingBranches: boolean;
  refreshBranches: () => Promise<void>;
}

const BRANCH_STORAGE_KEY = `${siteConfig.appSlug}_selected_branch_id`;
const BRANCH_STORAGE_EVENT = "cartsync-branch-change";

function getBranchSnapshot(): SelectedBranchId {
  try {
    return localStorage.getItem(BRANCH_STORAGE_KEY) || "ALL";
  } catch {
    return "ALL";
  }
}

function getServerBranchSnapshot(): SelectedBranchId {
  return "ALL";
}

function subscribeBranchStorage(callback: () => void): () => void {
  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener(BRANCH_STORAGE_EVENT, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(BRANCH_STORAGE_EVENT, handler);
  };
}

const BranchContext = createContext<IBranchContextValue | null>(null);

export interface BranchProviderProps {
  user: IAuthUser;
  initialBranches?: IBranch[];
  children: React.ReactNode;
}

export function BranchProvider({
  user,
  initialBranches = [],
  children,
}: BranchProviderProps) {
  const lockedBranchId = user.branchId ? String(user.branchId) : null;
  const isBranchLocked = Boolean(lockedBranchId);

  const [branches, setBranches] = useState<IBranch[]>(() => {
    const cached = getCachedData<IBranch[]>(CACHE_KEYS.branches);
    if (cached && cached.length > 0) return cached;
    return initialBranches;
  });

  useEffect(() => {
    if (initialBranches.length > 0) {
      seedCacheIfStale(
        CACHE_KEYS.branches,
        initialBranches,
        DEFAULT_STALE_TIMES.master
      );
      void saveCachedBranches(initialBranches);
      return;
    }

    let cancelled = false;
    void getCachedBranches().then((cachedBranches) => {
      if (cancelled || cachedBranches.length === 0) return;
      setCachedData(
        CACHE_KEYS.branches,
        cachedBranches,
        DEFAULT_STALE_TIMES.master
      );
      setBranches((prev) => (prev.length > 0 ? prev : cachedBranches));
    });
    return () => {
      cancelled = true;
    };
  }, [initialBranches]);
  const [isLoadingBranches, setIsLoadingBranches] = useState(false);

  const storedBranchId = useSyncExternalStore(
    subscribeBranchStorage,
    getBranchSnapshot,
    getServerBranchSnapshot
  );

  const selectedBranchId: SelectedBranchId = useMemo(() => {
    if (lockedBranchId) return lockedBranchId;
    if (storedBranchId === "ALL") return "ALL";
    if (branches.length > 0 && !branches.some((b) => b.id === storedBranchId)) {
      return "ALL";
    }
    return storedBranchId;
  }, [lockedBranchId, storedBranchId, branches]);

  const refreshBranches = useCallback(async () => {
    setIsLoadingBranches(true);
    try {
      const fresh = await fetchWithCache<IBranch[]>(
        CACHE_KEYS.branches,
        async () => {
          const res = await getBranchesAction();
          return res.success && Array.isArray(res.data) ? res.data : null;
        },
        { staleTime: DEFAULT_STALE_TIMES.master, force: true }
      );
      if (fresh) {
        setCachedData(CACHE_KEYS.branches, fresh, DEFAULT_STALE_TIMES.master);
        setBranches(fresh);
        void saveCachedBranches(fresh);
      }
    } finally {
      setIsLoadingBranches(false);
    }
  }, []);

  const setSelectedBranchId = useCallback(
    (branchId: SelectedBranchId) => {
      if (isBranchLocked) return;
      try {
        localStorage.setItem(BRANCH_STORAGE_KEY, branchId);
        window.dispatchEvent(new Event(BRANCH_STORAGE_EVENT));
        if (branchId && branchId !== "ALL") {
          void savePosSessionState({ activeBranchId: branchId });
        }
      } catch {
        // Ignore storage quota errors
      }
    },
    [isBranchLocked]
  );

  const selectedBranch = useMemo(() => {
    if (selectedBranchId === "ALL") return null;
    return branches.find((b) => b.id === selectedBranchId) ?? null;
  }, [branches, selectedBranchId]);

  const value = useMemo<IBranchContextValue>(
    () => ({
      selectedBranchId,
      setSelectedBranchId,
      isBranchLocked,
      branches,
      selectedBranch,
      isLoadingBranches,
      refreshBranches,
    }),
    [
      selectedBranchId,
      setSelectedBranchId,
      isBranchLocked,
      branches,
      selectedBranch,
      isLoadingBranches,
      refreshBranches,
    ]
  );

  return (
    <BranchContext.Provider value={value}>{children}</BranchContext.Provider>
  );
}

export function useBranch(): IBranchContextValue {
  const context = useContext(BranchContext);
  if (!context) {
    throw new Error("useBranch must be used within a BranchProvider");
  }
  return context;
}
