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

interface CameraOption {
  id: string;
  label: string;
}

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect(source: ImageBitmapSource): Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
  getSupportedFormats?: () => Promise<string[]>;
}

interface ExtendedMediaTrackCapabilities extends MediaTrackCapabilities {
  torch?: boolean;
  focusMode?: string[];
  zoom?: {
    min: number;
    max: number;
    step?: number;
  };
}

interface ExtendedMediaTrackConstraintSet extends MediaTrackConstraintSet {
  torch?: boolean;
  focusMode?: string;
  zoom?: number;
}

const NATIVE_BARCODE_FORMATS = [
  "ean_13",
  "ean_8",
  "code_128",
  "code_39",
  "upc_a",
  "upc_e",
  "qr_code",
] as const;

const FALLBACK_SUPPORTED_FORMATS: Html5QrcodeSupportedFormats[] = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.QR_CODE,
];

const DUPLICATE_COOLDOWN_MS = 1000;
const NATIVE_SCAN_INTERVAL_MS = 40; // ~25 FPS hardware-accelerated loop
const ZOOM_PRESETS = [1, 1.5, 2] as const;

function getBarcodeDetectorConstructor(): BarcodeDetectorConstructor | null {
  if (typeof window === "undefined" || !("BarcodeDetector" in window)) {
    return null;
  }
  return (
    (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor })
      .BarcodeDetector ?? null
  );
}

async function createNativeBarcodeDetector(): Promise<BarcodeDetectorInstance | null> {
  const Ctor = getBarcodeDetectorConstructor();
  if (!Ctor) return null;

  try {
    let formats: string[] = [...NATIVE_BARCODE_FORMATS];
    if (typeof Ctor.getSupportedFormats === "function") {
      const supported = await Ctor.getSupportedFormats();
      const filtered = formats.filter((f) => supported.includes(f));
      if (filtered.length === 0) {
        return null;
      }
      formats = filtered;
    }
    return new Ctor({ formats });
  } catch {
    return null;
  }
}

function stopMediaStream(stream: MediaStream | null) {
  if (!stream) return;
  stream.getTracks().forEach((track) => {
    try {
      track.stop();
    } catch {
      // Ignore track stop errors
    }
  });
}

function stopStreamTracksInContainer(container: HTMLElement | null) {
  if (!container) return;
  const videos = container.querySelectorAll("video");
  videos.forEach((video) => {
    const stream = video.srcObject as MediaStream | null;
    if (stream) {
      stopMediaStream(stream);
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

function computeBarcodeCropRect(video: HTMLVideoElement): {
  sx: number;
  sy: number;
  sw: number;
  sh: number;
} {
  const vw = video.videoWidth;
  const vh = video.videoHeight;
  const cw = video.clientWidth;
  const ch = video.clientHeight;

  // Map the wide horizontal viewfinder (min(320, 85% viewport) x 120) to video source pixels
  if (cw > 0 && ch > 0) {
    const scale = Math.max(cw / vw, ch / vh); // object-cover scale
    const renderedW = vw * scale;
    const renderedH = vh * scale;
    const offsetX = (renderedW - cw) / 2;
    const offsetY = (renderedH - ch) / 2;

    const boxDisplayW = Math.min(320, Math.floor(cw * 0.85));
    const boxDisplayH = 120;
    const boxLeft = (cw - boxDisplayW) / 2;
    const boxTop = (ch - boxDisplayH) / 2;

    // Add a small padding margin so slightly misaligned barcodes still decode cleanly
    const padX = 16;
    const padY = 16;

    const sx = Math.max(0, Math.floor((boxLeft - padX + offsetX) / scale));
    const sy = Math.max(0, Math.floor((boxTop - padY + offsetY) / scale));
    const sw = Math.min(
      vw - sx,
      Math.ceil((boxDisplayW + padX * 2) / scale)
    );
    const sh = Math.min(
      vh - sy,
      Math.ceil((boxDisplayH + padY * 2) / scale)
    );

    if (sw > 32 && sh > 24) {
      return { sx, sy, sw, sh };
    }
  }

  // Fallback centered horizontal strip (85% width x 36% height)
  const sw = Math.floor(vw * 0.85);
  const sh = Math.floor(vh * 0.36);
  return {
    sx: Math.floor((vw - sw) / 2),
    sy: Math.floor((vh - sh) / 2),
    sw,
    sh,
  };
}

export function CameraBarcodeScannerModal({
  isOpen,
  onClose,
  onScanCode,
}: CameraBarcodeScannerModalProps) {
  const reactId = useId();
  const scannerRegionId = `pos-cam-scanner-${reactId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const videoTrackRef = useRef<MediaStreamTrack | null>(null);
  const cropCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const isMountedRef = useRef(true);
  const isOpenRef = useRef(isOpen);
  const isProcessingRef = useRef(false);
  const lastScanRef = useRef<{ code: string; timestamp: number }>({
    code: "",
    timestamp: 0,
  });
  const feedbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onScanCodeRef = useRef(onScanCode);
  const onCloseRef = useRef(onClose);

  const [continuousScan, setContinuousScan] = useState(true);
  const continuousScanRef = useRef(continuousScan);

  const [cameraStatus, setCameraStatus] = useState<
    "starting" | "active" | "error"
  >("starting");
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [decoderTier, setDecoderTier] = useState<"native" | "fallback" | null>(
    null
  );
  const [feedback, setFeedback] = useState<ScanFeedback | null>(null);
  const [scanFlash, setScanFlash] = useState(false);

  const [cameras, setCameras] = useState<CameraOption[]>([]);
  const [activeCameraId, setActiveCameraId] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [zoomRange, setZoomRange] = useState<{
    min: number;
    max: number;
  } | null>(null);
  const [activeZoom, setActiveZoom] = useState<number>(1);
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

  const stopRafLoop = useCallback(() => {
    if (rafIdRef.current !== null) {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
  }, []);

  const releaseCamera = useCallback(async () => {
    stopRafLoop();

    videoTrackRef.current = null;

    if (streamRef.current) {
      stopMediaStream(streamRef.current);
      streamRef.current = null;
    }

    if (videoRef.current) {
      const elStream = videoRef.current.srcObject as MediaStream | null;
      if (elStream) {
        stopMediaStream(elStream);
        videoRef.current.srcObject = null;
      }
    }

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
  }, [stopRafLoop]);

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

  const triggerSuccessFlash = useCallback(() => {
    setScanFlash(true);
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => {
      if (isMountedRef.current) {
        setScanFlash(false);
      }
    }, 450);
  }, []);

  const configureVideoTrack = useCallback(
    async (track: MediaStreamTrack | null | undefined, cancelled: () => boolean) => {
      if (!track) return;
      videoTrackRef.current = track;

      try {
        const capabilities =
          typeof track.getCapabilities === "function"
            ? (track.getCapabilities() as ExtendedMediaTrackCapabilities)
            : null;

        if (!capabilities || cancelled()) return;

        // Enable continuous autofocus if supported for crisp thin barcode lines
        if (
          Array.isArray(capabilities.focusMode) &&
          capabilities.focusMode.includes("continuous")
        ) {
          try {
            const focusConstraint: ExtendedMediaTrackConstraintSet = {
              focusMode: "continuous",
            };
            await track.applyConstraints({
              advanced: [focusConstraint],
            });
          } catch {
            // Ignore if browser rejects continuous focus constraint
          }
        }

        if (cancelled()) return;

        if (capabilities.torch) {
          setTorchSupported(true);
        }

        if (
          capabilities.zoom &&
          typeof capabilities.zoom.min === "number" &&
          typeof capabilities.zoom.max === "number" &&
          capabilities.zoom.max > capabilities.zoom.min
        ) {
          setZoomRange({
            min: capabilities.zoom.min,
            max: capabilities.zoom.max,
          });
          setActiveZoom(Math.max(capabilities.zoom.min, 1));
        }
      } catch {
        // Track capabilities unsupported on this browser
      }
    },
    []
  );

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

        if (result.ok) {
          if (typeof navigator !== "undefined" && "vibrate" in navigator) {
            try {
              navigator.vibrate(60);
            } catch {
              // Ignore vibration errors
            }
          }
          triggerSuccessFlash();
        }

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
    [releaseCamera, showFeedback, triggerSuccessFlash]
  );

  // Start / restart camera when modal is open or camera selection changes
  useEffect(() => {
    isMountedRef.current = true;

    if (!isOpen) {
      void releaseCamera();
      return;
    }

    let cancelled = false;
    const isCancelled = () => cancelled || !isOpenRef.current;

    const startScanner = async () => {
      await releaseCamera();
      if (isCancelled()) return;

      setCameraStatus("starting");
      setCameraError(null);
      setDecoderTier(null);
      setTorchSupported(false);
      setTorchOn(false);
      setZoomRange(null);
      setActiveZoom(1);

      // Ensure container DOM node is mounted
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => resolve())
      );
      if (isCancelled()) return;

      const hdConstraints: MediaTrackConstraints = activeCameraId
        ? {
            deviceId: { exact: activeCameraId },
            width: { ideal: 1280, min: 640 },
            height: { ideal: 720, min: 480 },
          }
        : {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280, min: 640 },
            height: { ideal: 720, min: 480 },
          };

      // Tier 1: Native Hardware BarcodeDetector API (Android Chrome / Edge)
      const nativeDetector = await createNativeBarcodeDetector();
      if (isCancelled()) return;

      if (nativeDetector && navigator.mediaDevices?.getUserMedia) {
        try {
          let stream: MediaStream;
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: false,
              video: hdConstraints,
            });
          } catch (constraintErr) {
            // Retry without min constraints if device rejects min 640x480
            const errName =
              constraintErr instanceof Error ? constraintErr.name : "";
            if (
              errName === "OverconstrainedError" ||
              errName === "ConstraintNotSatisfiedError"
            ) {
              stream = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: activeCameraId
                  ? { deviceId: { exact: activeCameraId } }
                  : { facingMode: { ideal: facingMode } },
              });
            } else {
              throw constraintErr;
            }
          }

          if (isCancelled()) {
            stopMediaStream(stream);
            return;
          }

          streamRef.current = stream;
          const videoEl = videoRef.current;
          if (!videoEl) {
            stopMediaStream(stream);
            return;
          }

          videoEl.srcObject = stream;
          await videoEl.play();
          if (isCancelled()) {
            stopMediaStream(stream);
            return;
          }

          setDecoderTier("native");
          setCameraStatus("active");

          const track = stream.getVideoTracks()[0];
          await configureVideoTrack(track, isCancelled);
          if (isCancelled()) return;

          // Enumerate cameras after permission is granted
          try {
            const devices = await navigator.mediaDevices.enumerateDevices();
            const videoInputs = devices
              .filter((d) => d.kind === "videoinput")
              .map((d, idx) => ({
                id: d.deviceId,
                label: d.label || `Camera ${idx + 1}`,
              }));
            if (!isCancelled() && videoInputs.length > 0) {
              setCameras(videoInputs);
            }
          } catch {
            // Camera enumeration optional
          }

          // Start throttled ~25 FPS rAF loop reading cropped center barcode region
          if (!cropCanvasRef.current) {
            cropCanvasRef.current = document.createElement("canvas");
          }
          const canvas = cropCanvasRef.current;
          const ctx = canvas.getContext("2d", { willReadFrequently: false });

          let lastFrameTime = 0;
          let detectInFlight = false;

          const scanLoop = (timestamp: number) => {
            if (isCancelled()) return;
            rafIdRef.current = requestAnimationFrame(scanLoop);

            if (
              detectInFlight ||
              timestamp - lastFrameTime < NATIVE_SCAN_INTERVAL_MS
            ) {
              return;
            }

            if (
              videoEl.readyState < HTMLMediaElement.HAVE_CURRENT_DATA ||
              videoEl.videoWidth === 0 ||
              videoEl.videoHeight === 0 ||
              !ctx
            ) {
              return;
            }

            lastFrameTime = timestamp;
            detectInFlight = true;

            const { sx, sy, sw, sh } = computeBarcodeCropRect(videoEl);
            if (canvas.width !== sw || canvas.height !== sh) {
              canvas.width = sw;
              canvas.height = sh;
            }
            ctx.drawImage(videoEl, sx, sy, sw, sh, 0, 0, sw, sh);

            nativeDetector
              .detect(canvas)
              .then((barcodes) => {
                if (isCancelled() || barcodes.length === 0) return;
                const raw = barcodes[0]?.rawValue;
                if (raw) {
                  void handleDecodedBarcode(raw);
                }
              })
              .catch(() => {
                // Ignore transient per-frame detector errors
              })
              .finally(() => {
                detectInFlight = false;
              });
          };

          rafIdRef.current = requestAnimationFrame(scanLoop);
          return;
        } catch (err) {
          await releaseCamera();
          if (!isCancelled() && isMountedRef.current) {
            setCameraStatus("error");
            setCameraError(getCameraErrorMessage(err));
          }
          return;
        }
      }

      // Tier 2: Optimized html5-qrcode fallback (iOS Safari / Firefox)
      const element = document.getElementById(scannerRegionId);
      if (!element) return;

      const scanner = new Html5Qrcode(scannerRegionId, {
        verbose: false,
        formatsToSupport: FALLBACK_SUPPORTED_FORMATS,
        experimentalFeatures: {
          useBarCodeDetectorIfSupported: true,
        },
      });
      scannerRef.current = scanner;

      const cameraConfig: string | MediaTrackConstraints = activeCameraId
        ? activeCameraId
        : { facingMode };

      try {
        await scanner.start(
          cameraConfig,
          {
            fps: 20,
            qrbox: (viewfinderWidth) => ({
              width: Math.min(320, Math.floor(viewfinderWidth * 0.85)),
              height: 120,
            }),
            videoConstraints: hdConstraints,
          },
          (decodedText) => {
            void handleDecodedBarcode(decodedText);
          },
          () => {
            // Ignore per-frame "no code found" errors
          }
        );

        if (isCancelled()) {
          await releaseCamera();
          return;
        }

        setDecoderTier("fallback");
        setCameraStatus("active");

        // Configure continuous autofocus, torch, and zoom on the active video track
        const fallbackVideo = containerRef.current?.querySelector("video");
        const fallbackStream = fallbackVideo?.srcObject as MediaStream | null;
        const fallbackTrack = fallbackStream?.getVideoTracks()?.[0];
        await configureVideoTrack(fallbackTrack, isCancelled);

        // Enumerate cameras after permission is granted
        try {
          const detected = await Html5Qrcode.getCameras();
          if (!isCancelled() && detected.length > 0) {
            setCameras(
              detected.map((c) => ({ id: c.id, label: c.label }))
            );
          }
        } catch {
          // Camera enumeration optional; facingMode toggle still works
        }
      } catch (err) {
        await releaseCamera();
        if (!isCancelled() && isMountedRef.current) {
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
    configureVideoTrack,
    handleDecodedBarcode,
    releaseCamera,
  ]);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      if (feedbackTimerRef.current) clearTimeout(feedbackTimerRef.current);
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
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
    const track = videoTrackRef.current;
    if (!track || !torchSupported) return;
    try {
      const next = !torchOn;
      const torchConstraint: ExtendedMediaTrackConstraintSet = { torch: next };
      await track.applyConstraints({ advanced: [torchConstraint] });
      setTorchOn(next);
    } catch {
      showFeedback({
        type: "error",
        message: "Flashlight could not be toggled on this camera.",
      });
    }
  };

  const handleZoomChange = async (targetZoom: number) => {
    const track = videoTrackRef.current;
    if (!track || !zoomRange) return;
    const clamped = Math.min(
      zoomRange.max,
      Math.max(zoomRange.min, targetZoom)
    );
    try {
      const zoomConstraint: ExtendedMediaTrackConstraintSet = {
        zoom: clamped,
      };
      await track.applyConstraints({ advanced: [zoomConstraint] });
      setActiveZoom(targetZoom);
    } catch {
      showFeedback({
        type: "error",
        message: "Digital zoom is not supported on this camera.",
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

  const availableZoomPresets = zoomRange
    ? ZOOM_PRESETS.filter((z) => z === 1 || z <= zoomRange.max + 0.05)
    : [];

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
                1D Retail Barcodes &amp; QR •{" "}
                {decoderTier === "native"
                  ? "Hardware Accelerated"
                  : "Works Offline"}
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
          {/* Native BarcodeDetector video surface */}
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className={`h-full w-full object-cover ${
              decoderTier === "fallback" ? "hidden" : "block"
            }`}
          />

          {/* Fallback html5-qrcode mount container */}
          <div
            id={scannerRegionId}
            ref={containerRef}
            className={`h-full w-full [&>video]:h-full [&>video]:w-full [&>video]:object-cover ${
              decoderTier === "native" ? "hidden" : "block"
            }`}
          />

          {/* Wide Rectangular 1D Barcode Viewfinder Overlay */}
          {cameraStatus === "active" && (
            <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center p-4">
              <div
                className={`relative h-[120px] w-[85%] max-w-[320px] rounded-xl border bg-transparent shadow-[0_0_0_9999px_rgba(2,6,23,0.48)] transition-all duration-150 ${
                  scanFlash
                    ? "border-2 border-emerald-400 ring-4 ring-emerald-400/40"
                    : "border-white/30"
                }`}
              >
                {/* Corner Brackets */}
                <span
                  className={`absolute -top-0.5 -left-0.5 h-5 w-5 rounded-tl-lg border-t-[3px] border-l-[3px] transition-colors ${
                    scanFlash ? "border-emerald-300" : "border-emerald-400"
                  }`}
                />
                <span
                  className={`absolute -top-0.5 -right-0.5 h-5 w-5 rounded-tr-lg border-t-[3px] border-r-[3px] transition-colors ${
                    scanFlash ? "border-emerald-300" : "border-emerald-400"
                  }`}
                />
                <span
                  className={`absolute -bottom-0.5 -left-0.5 h-5 w-5 rounded-bl-lg border-b-[3px] border-l-[3px] transition-colors ${
                    scanFlash ? "border-emerald-300" : "border-emerald-400"
                  }`}
                />
                <span
                  className={`absolute -right-0.5 -bottom-0.5 h-5 w-5 rounded-br-lg border-r-[3px] border-b-[3px] transition-colors ${
                    scanFlash ? "border-emerald-300" : "border-emerald-400"
                  }`}
                />

                {/* Animated Red/Emerald Scan Laser Line */}
                <div
                  className={`animate-pos-laser absolute right-2 left-2 h-0.5 rounded-full bg-gradient-to-r from-transparent to-transparent ${
                    scanFlash
                      ? "via-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.95)]"
                      : "via-rose-500 shadow-[0_0_10px_rgba(244,63,94,0.9)]"
                  }`}
                />
              </div>

              <p className="mt-4 rounded-full bg-slate-950/80 px-3.5 py-1 text-center text-xs font-medium text-white backdrop-blur-xs">
                Align barcode lines horizontally inside the box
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

          {/* Bottom Floating Digital Zoom Pills (1x / 1.5x / 2x) */}
          {cameraStatus === "active" && availableZoomPresets.length > 1 && (
            <div
              className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full border border-white/15 bg-slate-950/75 p-1 backdrop-blur-xs"
              role="group"
              aria-label="Camera digital zoom"
            >
              {availableZoomPresets.map((preset) => {
                const isSelected = Math.abs(activeZoom - preset) < 0.1;
                return (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => void handleZoomChange(preset)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold transition-colors ${
                      isSelected
                        ? "bg-emerald-500 text-slate-950"
                        : "text-white/85 hover:bg-white/10"
                    }`}
                    aria-pressed={isSelected}
                  >
                    {preset}x
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Inline Scan Feedback Banner (Toast Pill) */}
        <div className="min-h-[48px] border-t border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
          {feedback ? (
            <div
              className={`flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-semibold ${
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
              Ready to scan EAN-13, EAN-8, CODE-128, CODE-39, UPC-A, or QR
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
