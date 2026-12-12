"use client";

import { useEffect, useRef } from "react";

export interface UseBarcodeScannerOptions {
  /** Whether the global barcode listener is active (disable when modals are open). */
  enabled?: boolean;
  /** Minimum barcode length required to trigger a scan on Enter. Defaults to 4. */
  minLength?: number;
  /** Maximum interval (ms) between consecutive keystrokes to qualify as hardware scanner input. Defaults to 50ms. */
  maxIntervalMs?: number;
  /** Callback invoked with the scanned barcode string when Enter is received. */
  onScan: (code: string) => unknown;
}

const IGNORED_MODIFIER_KEYS = new Set([
  "Shift",
  "CapsLock",
  "NumLock",
  "ScrollLock",
]);

const BARCODE_CHAR_REGEX = /^[a-zA-Z0-9\-_./]$/;

function isEditableElement(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") {
    return true;
  }
  if (el.isContentEditable || el.closest('[contenteditable="true"]')) {
    return true;
  }
  return false;
}

/**
 * Global hardware USB/wireless barcode gun listener.
 * Buffers rapid keystrokes (< maxIntervalMs apart) when no modal/dialog is open
 * and the user is not typing inside an input/textarea/select, then invokes `onScan` on Enter.
 */
export function useBarcodeScanner({
  enabled = true,
  minLength = 4,
  maxIntervalMs = 50,
  onScan,
}: UseBarcodeScannerOptions) {
  const bufferRef = useRef("");
  const lastKeyTimeRef = useRef(0);
  const onScanRef = useRef(onScan);

  useEffect(() => {
    onScanRef.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) {
      bufferRef.current = "";
      lastKeyTimeRef.current = 0;
      return;
    }

    const resetBuffer = () => {
      bufferRef.current = "";
      lastKeyTimeRef.current = 0;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        return;
      }

      if (IGNORED_MODIFIER_KEYS.has(e.key)) {
        return;
      }

      // Do not intercept typing in inputs, textareas, selects, or open dialogs
      if (
        isEditableElement(e.target) ||
        isEditableElement(document.activeElement) ||
        document.querySelector('[role="dialog"], [aria-modal="true"]')
      ) {
        resetBuffer();
        return;
      }

      const now = performance.now();

      if (e.key === "Enter") {
        const code = bufferRef.current.trim();
        const withinWindow = now - lastKeyTimeRef.current <= maxIntervalMs * 2;
        resetBuffer();

        if (code.length >= minLength && withinWindow) {
          e.preventDefault();
          e.stopPropagation();
          void onScanRef.current(code);
        }
        return;
      }

      if (e.key.length === 1 && BARCODE_CHAR_REGEX.test(e.key)) {
        if (
          bufferRef.current.length === 0 ||
          now - lastKeyTimeRef.current <= maxIntervalMs
        ) {
          bufferRef.current += e.key;
        } else {
          // Gap exceeded threshold: treat as start of a new scan
          bufferRef.current = e.key;
        }
        lastKeyTimeRef.current = now;
        return;
      }

      resetBuffer();
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      resetBuffer();
    };
  }, [enabled, minLength, maxIntervalMs]);
}
