import { NextResponse } from "next/server";
import { z } from "zod";
import {
  getBackdropOption,
  type StudioBackdropId,
} from "../../../../lib/ai-studio-settings";
import { getSessionUser } from "../../../../services/core/auth.service";

const EnhanceRequestSchema = z.object({
  imageSource: z.string().min(1, "Garment image is required"),
  provider: z.enum(["gemini", "openai"]),
  apiKey: z.string().min(1, "API key is required"),
  backdropStyle: z.enum([
    "clean-white",
    "warm-cream",
    "urban-concrete",
    "pastel-gradient",
    "dark-slate",
  ]),
  productName: z.string().optional(),
  color: z.string().optional(),
});

interface ResolvedImage {
  mimeType: string;
  base64: string;
}

async function resolveImageToBase64(
  imageSource: string,
  requestUrl: string
): Promise<ResolvedImage> {
  if (imageSource.startsWith("data:")) {
    const match = imageSource.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
    if (!match) {
      throw new Error("Invalid base64 image data URL.");
    }
    return { mimeType: match[1], base64: match[2] };
  }

  const targetUrl = imageSource.startsWith("/")
    ? new URL(imageSource, requestUrl).toString()
    : imageSource;

  const res = await fetch(targetUrl, { cache: "no-store" });
  if (!res.ok) {
    throw new Error(`Could not fetch source garment image (HTTP ${res.status}).`);
  }

  const contentType = res.headers.get("content-type") || "image/jpeg";
  const mimeType = contentType.split(";")[0].trim();
  const arrayBuffer = await res.arrayBuffer();
  const base64 = Buffer.from(arrayBuffer).toString("base64");
  return { mimeType, base64 };
}

function buildStudioPrompt(params: {
  backdropStyle: StudioBackdropId;
  productName?: string;
  color?: string;
}): string {
  const backdrop = getBackdropOption(params.backdropStyle);
  const garmentDesc = [params.color?.trim(), params.productName?.trim()]
    .filter(Boolean)
    .join(" ");

  return [
    `Transform this raw garment photo${garmentDesc ? ` (${garmentDesc})` : ""} into a crisp, high-converting commercial e-commerce apparel studio photograph.`,
    `Preserve the exact garment silhouette, fabric texture, seams, prints, buttons, and true color without altering the product design.`,
    `Remove any messy background, hangers, hands, or clutter, and place the garment neatly steamed and centered against a ${backdrop.promptDirective}.`,
    `Deliver balanced studio color grading, sharp fabric detail, and natural depth.`,
  ].join(" ");
}

async function enhanceWithGemini(
  apiKey: string,
  image: ResolvedImage,
  prompt: string
): Promise<string> {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash-exp-image-generation:generateContent?key=${encodeURIComponent(
    apiKey
  )}`;

  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: image.mimeType,
                data: image.base64,
              },
            },
          ],
        },
      ],
      generationConfig: {
        responseModalities: ["TEXT", "IMAGE"],
      },
    }),
  });

  const payload = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    candidates?: Array<{
      content?: {
        parts?: Array<{
          inlineData?: { mimeType?: string; data?: string };
        }>;
      };
    }>;
  } | null;

  if (!response.ok) {
    throw new Error(
      payload?.error?.message ||
        `Gemini API request failed (HTTP ${response.status}).`
    );
  }

  const parts = payload?.candidates?.[0]?.content?.parts ?? [];
  const imagePart = parts.find((p) => p.inlineData?.data);
  if (!imagePart?.inlineData?.data) {
    throw new Error(
      "Gemini did not return an enhanced image. Please try again or switch backdrop."
    );
  }

  const outMime = imagePart.inlineData.mimeType || "image/png";
  return `data:${outMime};base64,${imagePart.inlineData.data}`;
}

async function enhanceWithOpenAI(
  apiKey: string,
  image: ResolvedImage,
  prompt: string
): Promise<string> {
  const buffer = Buffer.from(image.base64, "base64");
  const ext = image.mimeType.includes("png")
    ? "png"
    : image.mimeType.includes("webp")
      ? "webp"
      : "jpg";
  const imageFile = new File([buffer], `garment.${ext}`, {
    type: image.mimeType,
  });

  const formData = new FormData();
  formData.append("model", "gpt-image-1");
  formData.append("prompt", prompt);
  formData.append("image", imageFile);
  formData.append("size", "1024x1024");

  const response = await fetch("https://api.openai.com/v1/images/edits", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    body: formData,
  });

  const payload = (await response.json().catch(() => null)) as {
    error?: { message?: string };
    data?: Array<{ b64_json?: string; url?: string }>;
  } | null;

  if (!response.ok) {
    throw new Error(
      payload?.error?.message ||
        `OpenAI API request failed (HTTP ${response.status}).`
    );
  }

  const first = payload?.data?.[0];
  if (first?.b64_json) {
    return `data:image/png;base64,${first.b64_json}`;
  }
  if (first?.url) {
    const fetched = await resolveImageToBase64(first.url, "https://api.openai.com");
    return `data:${fetched.mimeType};base64,${fetched.base64}`;
  }

  throw new Error("OpenAI did not return an enhanced image.");
}

export async function POST(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.json(
      { success: false, message: "Unauthorized" },
      { status: 401 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { success: false, message: "Invalid JSON request body." },
      { status: 400 }
    );
  }

  const parsed = EnhanceRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      {
        success: false,
        message: parsed.error.issues[0]?.message || "Invalid request payload.",
      },
      { status: 400 }
    );
  }

  const { imageSource, provider, apiKey, backdropStyle, productName, color } =
    parsed.data;

  try {
    const resolvedImage = await resolveImageToBase64(imageSource, request.url);
    const prompt = buildStudioPrompt({ backdropStyle, productName, color });

    const enhancedDataUrl =
      provider === "openai"
        ? await enhanceWithOpenAI(apiKey.trim(), resolvedImage, prompt)
        : await enhanceWithGemini(apiKey.trim(), resolvedImage, prompt);

    return NextResponse.json({
      success: true,
      data: { enhancedDataUrl },
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "AI Studio enhancement failed.";
    return NextResponse.json(
      { success: false, message },
      { status: 502 }
    );
  }
}
