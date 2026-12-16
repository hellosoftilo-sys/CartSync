"use client";

import React, { useCallback, useEffect, useId, useRef, useState } from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Flashlight,
  RefreshCw,
  SwitchCamera,
  X,
} from "lucide-react";
import {
  Html5Qrcode,
  Html5QrcodeSupportedFormats,
  type CameraDevice,
} from "html5-qrcode";

export interface CameraScanResult {
  ok: boolean;
  message: string;
}

export interface CameraBarcodeScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanCode: (code: string) => Promise<CameraScanResult>;
}

interface ScanFeedback {
  type: "success" | "error";
  message: string;
}

const SUPPORTED_FORMATS: Html5QrcodeSupportedFormats[] = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.QR_CODE,
];

const DUPLICATE_COOLDOWN_MS = 1200;

function stopStreamTracksInContainer(container: HTMLElement | null) {
  if (!container) return;
  const videos = container.querySelectorAll("video");
  videos.forEach((video) => {
    const stream = video.srcObject as MediaStream | null;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      video.srcObject = null;
    }
  });
}

function getCameraErrorMessage(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? "");
  const lower = raw.toLowerCase();
  if (lower.includes("notallowed") || lower.includes("permission")) {
    return "Camera permission was denied. Allow camera access in your browser settings and retry.";
  }
  if (lower.includes("notfound") || lower.includes("no camera")) {
    return "No camera was detected on this device.";
  }
  if (lower.includes("notreadable") || lower.includes("in use")) {
    return "Camera is currently in use by another app or tab. Close it and retry.";
  }
  if (
    typeof window !== "undefined" &&
    !window.isSecureContext &&
    window.location.hostname !== "localhost"
  ) {
    return "Camera scanning requires HTTPS (or localhost). Open CartSync over HTTPS to use the camera.";
  }
  return raw || "Unable to start camera. Please check permissions and retry.";
}

export function CameraBarcodeScannerModal({
  isOpen,
  onClose,
  onScanCode,
}: CameraBarcodeScannerModalProps) {
  const reactId = useId();
  const scannerRegionId = `pos-cam-scanner-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const isMountedRef = useRef(true);
  const isOpenRef = useRef(isOpen);
  const isProcessingRef = useRef(false);
  const lastScanRef = useRef<{ code: string; timestamp: number }>({
    code: "",
    timestamp: 0,
  });
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onScanCodeRef = useRef(onScanCode);
  const onCloseRef = useRef(onClose);

  const [continuousScan, setContinuousScan] = useState(true);
  const continuousScanRef = useRef(continuousScan);

  const [cameraStatus, setCameraStatus] = useState<
    "starting" | "active" | "error"
  >("starting");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [cameras, setCameras] = useState<CameraDevice[]>([]);
  const [activeCameraId, setActiveCameraId] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [restartToken, setRestartToken] = useState(0);

  useEffect(() => {
    isOpenRef.current = isOpen;
  }, [isOpen]);

  useEffect(() => {
    continuousScanRef.current = continuousScan;
  }, [continuousScan]);

  useEffect(() => {
    onScanCodeRef.current = onScanCode;
  }, [onScanCode]);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const releaseCamera = useCallback(async () => {
    const scanner = scannerRef.current;
    scannerRef.current = null;
    if (scanner) {
      try {
        if (scanner.isScanning) {
          await scanner.stop();
        }
      } catch {
        // Ignore stop errors if camera was not running
      }
      try {
        scanner.clear();
      } catch {
        // Ignore clear errors
      }
    }
    stopStreamTracksInContainer(containerRef.current);
  }, []);

  const handleClose = useCallback(async () => {
    await releaseCamera();
    onCloseRef.current();
  }, [releaseCamera]);

  const showFeedback = useCallback((next: ScanFeedback) => {
    setFeedback(next);
    if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
    feedbackTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        setFeedback(null);
      }
    }, 2400);
  }, []);

  const handleDecodedBarcode = useCallback(
    async (decodedText: string) => {
      const code = decodedText.trim();
      if (!code || isProcessingRef.current || !isOpenRef.current) return;

      const now = Date.now();
      if (
        lastScanRef.current.code === code &&
        now - lastScanRef.current.timestamp < DUPLICATE_COOLDOWN_MS
      ) {
        return;
      }

      lastScanRef.current = { code, timestamp: now };
      isProcessingRef.current = true;

      try {
        const result = await onScanCodeRef.current(code);
        if (!isMountedRef.current || !isOpenRef.current) return;

        showFeedback({
          type: result.ok ? "success" : "error",
          message: result.message,
        });

        if (result.ok && !continuousScanRef.current) {
          await releaseCamera();
          if (isMountedRef.current) {
            onCloseRef.current();
          }
        }
      } finally {
        isProcessingRef.current = false;
      }
    },
    [releaseCamera, showFeedback]
  );

  // Start / restart camera when modal is open or camera selection changes
  useEffect(() => {
    isMountedRef.current = true;

    if (!isOpen) {
      void releaseCamera();
      return;
    }

    let cancelled = false;

    const startScanner = async () => {
      await releaseCamera();
      if (cancelled || !isOpenRef.current) return;

      setCameraStatus("starting");
      setCameraError(null);
      setTorchSupported(false);
      setTorchOn(false);

      // Ensure container DOM node is mounted
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      if (cancelled || !isOpenRef.current) return;

      const element = document.getElementById(scannerRegionId);
      if (!element) return;

      const scanner = new Html5Qrcode(scannerRegionId, {
        verbose: false,
        formatsToSupport: SUPPORTED_FORMATS,
        useBarCodeDetectorIfSupported: true,
      });
      scannerRef.current = scanner;

      const cameraConfig: string | MediaTrackConstraints = activeCameraId
        ? activeCameraId
        : { facingMode };

      try {
        await scanner.start(
          cameraConfig,
          {
            fps: 12,
            aspectRatio: 1.333334,
            qrbox: (viewfinderWidth, viewfinderHeight) => {
              const minEdge = Math.min(viewfinderWidth, viewfinderHeight);
              const width = Math.max(
                210,
                Math.min(340, Math.floor(minEdge * 0.84))
              );
              const height = Math.max(120, Math.floor(width * 0.56));
              return { width, height };
            },
          },
          (decodedText) => {
            void handleDecodedBarcode(decodedText);
          },
          () => {
            // Ignore per-frame "no code found" errors
          }
        );

        if (cancelled || !isOpenRef.current) {
          await releaseCamera();
          return;
        }

        setCameraStatus("active");

        // Detect torch capability on the active video track
        try {
          const capabilities = scanner.getRunningTrackCameraCapabilities();
          const torch = capabilities.torchFeature();
          if (!cancelled && torch.isSupported()) {
            setTorchSupported(true);
          }
        } catch {
          // Torch capability not available on this device/browser
        }

        // Enumerate cameras after permission is granted so labels are populated
        try {
          const detected = await Html5Qrcode.getCameras();
          if (!cancelled && detected.length > 0) {
            setCameras(detected);
          }
        } catch {
          // Camera enumeration optional; facingMode toggle still works
        }
      } catch (err) {
        await releaseCamera();
        if (!cancelled && isMountedRef.current) {
          setCameraStatus("error");
          setCameraError(getCameraErrorMessage(err));
        }
      }
    };

    void startScanner();

    return () => {
      cancelled = true;
      void releaseCamera();
    };
  }, [
    isOpen,
    activeCameraId,
    facingMode,
    restartToken,
    scannerRegionId,
    handleDecodedBarcode,
    releaseCamera,
  ]);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      void releaseCamera();
    };
  }, [releaseCamera]);

  // Close on Escape key
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        void handleClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, handleClose]);

  const handleToggleTorch = async () => {
    const scanner = scannerRef.current;
    if (!scanner || !torchSupported) return;
    try {
      const torch = scanner.getRunningTrackCameraCapabilities().torchFeature();
      const next = !torchOn;
      await torch.apply(next);
      setTorchOn(next);
    } catch {
      showFeedback({
        type: "error",
        message: "Flashlight could not be toggled on this camera.",
      });
    }
  };

  const handleSwitchCamera = () => {
    if (cameras.length > 1) {
      const currentIdx = activeCameraId
        ? cameras.findIndex((c) => c.id === activeCameraId)
        : -1;
      const nextIdx = (currentIdx + 1) % cameras.length;
      setActiveCameraId(cameras[nextIdx].id);
      return;
    }
    setActiveCameraId(null);
    setFacingMode((prev) => (prev === "environment" ? "user" : "environment"));
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-0 backdrop-blur-xs sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Camera Barcode Scanner"
      onClick={() => void handleClose()}
    >
      <div
        className="flex h-[100dvh] w-full flex-col overflow-hidden rounded-none border-0 bg-white shadow-2xl sm:h-auto sm:max-w-md sm:rounded-2xl sm:border sm:border-slate-200 dark:bg-slate-900 sm:dark:border-slate-800"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-primary)]/10 text-[var(--color-primary)]">
              <Camera className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                Camera Barcode Scanner
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                1D Retail Barcodes &amp; QR • Works Offline
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleClose()}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
            aria-label="Close camera scanner"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Camera Viewfinder */}
        <div className="relative flex-1 w-full overflow-hidden bg-slate-950 sm:aspect-[4/3] sm:flex-none">
          <div
            id={scannerRegionId}
            ref={containerRef}
            className="h-full w-full [&>video]:h-full [&>video]:w-full [&>video]:object-cover"
          />

          {/* Crisp Viewfinder Overlay */}
          {cameraStatus === "active" && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-6">
              <div className="relative h-36 w-[84%] max-w-[320px] rounded-xl border border-white/25 bg-transparent shadow-[0_0_0_9999px_rgba(2,6,23,0.42)]">
                {/* Corner Brackets */}
                <span className="absolute -top-0.5 -left-0.5 h-5 w-5 rounded-tl-lg border-t-[3px] border-l-[3px] border-emerald-400" />
                <span className="absolute -top-0.5 -right-0.5 h-5 w-5 rounded-tr-lg border-t-[3px] border-r-[3px] border-emerald-400" />
                <span className="absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-lg border-b-[3px] border-l-[3px] border-emerald-400" />
                <span className="absolute -right-0.5 -bottom-0.5 h-5 w-5 rounded-br-lg border-r-[3px] border-b-[3px] border-emerald-400" />

                {/* Animated Laser Line */}
                <div className="animate-pos-laser absolute right-2 left-2 h-0.5 rounded-full bg-gradient-to-r from-transparent via-emerald-400 to-transparent shadow-[0_0_10px_rgba(52,211,153,0.9)]" />
              </div>

              <p className="mt-4 rounded-full bg-slate-950/75 px-3 py-1 text-center text-xs font-medium text-white backdrop-blur-xs">
                Point camera at garment barcode tag
              </p>
            </div>
          )}

          {/* Starting State */}
          {cameraStatus === "starting" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/90 text-white">
              <RefreshCw className="h-6 w-6 animate-spin text-emerald-400" />
              <p className="text-xs font-medium text-slate-300">
                Starting rear camera...
              </p>
            </div>
          )}

          {/* Error State */}
          {cameraStatus === "error" && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-slate-950/95 p-6 text-center">
              <div className="flex h-11 w-11 items-center justify-center rounded-full bg-amber-500/15 text-amber-400">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <p className="max-w-xs text-xs leading-relaxed text-slate-200">
                {cameraError}
              </p>
              <button
                type="button"
                onClick={() => setRestartToken((n) => n + 1)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-primary)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Retry Camera
              </button>
            </div>
          )}

          {/* Top Floating Camera Controls (Torch + Switch Camera) */}
          {cameraStatus === "active" && (
            <div className="absolute top-3 right-3 flex items-center gap-2">
              {torchSupported && (
                <button
                  type="button"
                  onClick={() => void handleToggleTorch()}
                  title={torchOn ? "Turn off flashlight" : "Turn on flashlight"}
                  className={`flex h-10 w-10 items-center justify-center rounded-full border backdrop-blur-xs transition-colors ${
                    torchOn
                      ? "border-amber-400 bg-amber-400 text-slate-950"
                      : "border-white/20 bg-slate-950/65 text-white hover:bg-slate-900"
                  }`}
                  aria-label="Toggle flashlight"
                  aria-pressed={torchOn}
                >
                  <Flashlight className="h-4 w-4" />
                </button>
              )}

              <button
                type="button"
                onClick={handleSwitchCamera}
                title="Switch camera"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-slate-950/65 text-white backdrop-blur-xs transition-colors hover:bg-slate-900"
                aria-label="Switch camera"
              >
                <SwitchCamera className="h-4 w-4" />
              </button>
            </div>
          )}
        </div>

        {/* Inline Scan Feedback Banner */}
        <div className="min-h-[48px] border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          {feedback ? (
            <div
              className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                feedback.type === "success"
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300"
              }`}
              role="status"
              aria-live="polite"
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              )}
              <span className="truncate">{feedback.message}</span>
            </div>
          ) : (
            <p className="py-1 text-center text-xs text-slate-500 dark:text-slate-400">
              Ready to scan EAN-13, EAN-8, CODE-128, UPC-A, or QR codes
            </p>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-3 dark:border-slate-800">
          <label className="flex cursor-pointer items-center gap-2.5 select-none">
            <button
              type="button"
              role="switch"
              aria-checked={continuousScan}
              onClick={() => setContinuousScan((prev) => !prev)}
              className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                continuousScan
                  ? "bg-emerald-600"
                  : "bg-slate-300 dark:bg-slate-700"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  continuousScan ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
              Continuous Scan
            </span>
          </label>

          <button
            type="button"
            onClick={() => void handleClose()}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
