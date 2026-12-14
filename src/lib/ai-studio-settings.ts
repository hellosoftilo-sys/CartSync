export type AiProvider = "gemini" | "openai";

export type StudioBackdropId =
  | "clean-white"
  | "warm-cream"
  | "urban-concrete"
  | "pastel-gradient"
  | "dark-slate";

export interface StudioBackdropOption {
  id: StudioBackdropId;
  label: string;
  description: string;
  previewClass: string;
  promptDirective: string;
}

export const STUDIO_BACKDROPS: StudioBackdropOption[] = [
  {
    id: "clean-white",
    label: "Clean Studio White",
    description: "Crisp e-commerce cyclorama with soft natural floor shadow",
    previewClass: "bg-gradient-to-b from-white to-slate-100 border-slate-200",
    promptDirective:
      "pure seamless studio white cyclorama background with soft diffused overhead key lighting and a subtle, realistic contact shadow beneath the garment",
  },
  {
    id: "warm-cream",
    label: "Warm Minimalist Cream",
    description: "Editorial warm ivory plaster with soft natural window light",
    previewClass: "bg-gradient-to-br from-amber-50 via-stone-100 to-amber-100/70 border-amber-200",
    promptDirective:
      "warm minimalist ivory and cream plaster studio backdrop with soft natural directional window light and gentle editorial shadows",
  },
  {
    id: "urban-concrete",
    label: "Urban Concrete Loft",
    description: "Subtle architectural concrete studio with crisp rim lighting",
    previewClass: "bg-gradient-to-br from-slate-200 via-zinc-300 to-slate-400 border-slate-300",
    promptDirective:
      "modern architectural light-grey concrete studio backdrop with clean directional rim lighting and subtle surface texture",
  },
  {
    id: "pastel-gradient",
    label: "Soft Pastel Gradient",
    description: "Smooth boutique neutral-blush & slate studio gradient",
    previewClass: "bg-gradient-to-br from-rose-50 via-slate-50 to-indigo-50 border-rose-200",
    promptDirective:
      "soft boutique pastel gradient studio backdrop blending warm neutral blush and cool alabaster tones with even commercial fashion lighting",
  },
  {
    id: "dark-slate",
    label: "Luxury Dark Slate",
    description: "High-contrast charcoal studio for premium apparel",
    previewClass: "bg-gradient-to-br from-slate-800 via-slate-900 to-zinc-950 border-slate-700",
    promptDirective:
      "luxury dark charcoal slate studio backdrop with dramatic three-point fashion lighting and crisp edge highlights",
  },
];

export interface AiStudioSettings {
  provider: AiProvider;
  apiKey: string;
  backdropStyle: StudioBackdropId;
  storeLogoDataUrl: string;
  autoWatermark: boolean;
  updatedAt?: string;
}

const STORAGE_KEY = "cartsync_ai_studio_settings_v1";

export const DEFAULT_AI_STUDIO_SETTINGS: AiStudioSettings = {
  provider: "gemini",
  apiKey: "",
  backdropStyle: "clean-white",
  storeLogoDataUrl: "",
  autoWatermark: true,
};

export function loadAiStudioSettings(): AiStudioSettings {
  if (typeof window === "undefined") {
    return DEFAULT_AI_STUDIO_SETTINGS;
  }
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_AI_STUDIO_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AiStudioSettings>;
    return {
      provider: parsed.provider === "openai" ? "openai" : "gemini",
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      backdropStyle: STUDIO_BACKDROPS.some((b) => b.id === parsed.backdropStyle)
        ? (parsed.backdropStyle as StudioBackdropId)
        : "clean-white",
      storeLogoDataUrl:
        typeof parsed.storeLogoDataUrl === "string"
          ? parsed.storeLogoDataUrl
          : "",
      autoWatermark:
        typeof parsed.autoWatermark === "boolean" ? parsed.autoWatermark : true,
      updatedAt:
        typeof parsed.updatedAt === "string" ? parsed.updatedAt : undefined,
    };
  } catch {
    return DEFAULT_AI_STUDIO_SETTINGS;
  }
}

export function saveAiStudioSettings(
  settings: AiStudioSettings
): AiStudioSettings {
  const next: AiStudioSettings = {
    ...settings,
    apiKey: settings.apiKey.trim(),
    updatedAt: new Date().toISOString(),
  };
  if (typeof window !== "undefined") {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }
  return next;
}

export function maskApiKey(key: string): string {
  const trimmed = key.trim();
  if (!trimmed) return "";
  if (trimmed.length <= 8) {
    return `${trimmed.slice(0, 2)}••••${trimmed.slice(-2)}`;
  }
  return `${trimmed.slice(0, 4)}••••••••${trimmed.slice(-4)}`;
}

export function hasConfiguredAiKey(settings: AiStudioSettings): boolean {
  return settings.apiKey.trim().length > 0;
}

export function getBackdropOption(id: StudioBackdropId): StudioBackdropOption {
  return (
    STUDIO_BACKDROPS.find((b) => b.id === id) ?? STUDIO_BACKDROPS[0]
  );
}

/**
 * Converts an uploaded image file to a resized Data URL so it can be safely
 * stored in browser localStorage and composited on Canvas without CORS issues.
 */
export function fileToResizedDataUrl(
  file: File,
  maxDimension = 512
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (!result) {
        reject(new Error("Empty image file."));
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(result);
      img.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
        const width = Math.max(1, Math.round(img.width * scale));
        const height = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(result);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        const outputMime =
          file.type === "image/png" || file.type === "image/webp"
            ? "image/png"
            : "image/jpeg";
        resolve(canvas.toDataURL(outputMime, 0.9));
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Failed to load image for compositing."));
    img.src = src;
  });
}

/**
 * Composites the store logo onto the bottom-right corner of the enhanced image.
 */
export async function applyStoreLogoWatermark(
  baseImageDataUrl: string,
  logoDataUrl: string
): Promise<string> {
  if (!logoDataUrl) return baseImageDataUrl;
  const [baseImg, logoImg] = await Promise.all([
    loadImageElement(baseImageDataUrl),
    loadImageElement(logoDataUrl),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = baseImg.naturalWidth || baseImg.width;
  canvas.height = baseImg.naturalHeight || baseImg.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return baseImageDataUrl;

  ctx.drawImage(baseImg, 0, 0, canvas.width, canvas.height);

  const targetLogoWidth = Math.max(48, Math.round(canvas.width * 0.14));
  const aspectRatio =
    (logoImg.naturalHeight || logoImg.height || 1) /
    (logoImg.naturalWidth || logoImg.width || 1);
  const targetLogoHeight = Math.max(24, Math.round(targetLogoWidth * aspectRatio));
  const padding = Math.max(16, Math.round(canvas.width * 0.03));

  const x = canvas.width - targetLogoWidth - padding;
  const y = canvas.height - targetLogoHeight - padding;

  ctx.save();
  ctx.globalAlpha = 0.88;
  ctx.shadowColor = "rgba(15, 23, 42, 0.25)";
  ctx.shadowBlur = 8;
  ctx.shadowOffsetY = 2;
  ctx.drawImage(logoImg, x, y, targetLogoWidth, targetLogoHeight);
  ctx.restore();

  return canvas.toDataURL("image/png");
}

export function dataUrlToFile(dataUrl: string, filename: string): File {
  const [header, base64] = dataUrl.split(",");
  const mimeMatch = header?.match(/data:(.*?);/);
  const mime = mimeMatch?.[1] || "image/png";
  const binary = atob(base64 || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new File([bytes], filename, { type: mime });
}

const MAX_UPLOAD_BYTES = 3.5 * 1024 * 1024; // Keep safely below Next.js 4mb / Vercel 4.5mb limit

/**
 * Validates an image File and compresses/resizes it if it exceeds the safe
 * serverless upload threshold (3.5 MB).
 */
export async function prepareImageForUpload(file: File): Promise<File> {
  if (!file.type.startsWith("image/") && !/\.(png|jpe?g|webp|gif|avif)$/i.test(file.name)) {
    throw new Error("Please select a valid image file (PNG, JPG, or WebP).");
  }

  if (file.size <= MAX_UPLOAD_BYTES) {
    return file;
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file."));
    reader.onload = () => {
      if (typeof reader.result === "string" && reader.result) {
        resolve(reader.result);
      } else {
        reject(new Error("Empty image file."));
      }
    };
    reader.readAsDataURL(file);
  });

  const img = await loadImageElement(dataUrl);
  const maxDim = 1600;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  const height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return file;

  ctx.drawImage(img, 0, 0, width, height);

  const baseName = file.name.replace(/\.[^.]+$/, "") || "product-image";
  for (const quality of [0.88, 0.72]) {
    const compressedUrl = canvas.toDataURL("image/jpeg", quality);
    const compressedFile = dataUrlToFile(compressedUrl, `${baseName}.jpg`);
    if (compressedFile.size <= MAX_UPLOAD_BYTES) {
      return compressedFile;
    }
  }

  const fallbackUrl = canvas.toDataURL("image/jpeg", 0.6);
  return dataUrlToFile(fallbackUrl, `${baseName}.jpg`);
}
