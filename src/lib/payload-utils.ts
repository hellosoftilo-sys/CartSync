const OPTIONAL_EMPTY_TO_STRIP = new Set([
  "categoryId",
  "brandId",
  "parentId",
  "customerId",
  "customerEmail",
  "customerName",
  "customerPhone",
  "email",
  "barcode",
  "slug",
  "phone",
  "address",
  "note",
  "thumbnailUrl",
  "description",
  "referenceId",
  "city",
  "courierNote",
  "name",
]);

function cleanValue(
  value: unknown,
  nullOnEmptySet: Set<string>,
  key?: string
): unknown {
  if (value === undefined) return undefined;

  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") {
      if (key && nullOnEmptySet.has(key)) return null;
      if (!key || OPTIONAL_EMPTY_TO_STRIP.has(key)) return undefined;
      return "";
    }
    return trimmed;
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => cleanValue(item, nullOnEmptySet))
      .filter((item) => item !== undefined);
  }

  if (value !== null && typeof value === "object") {
    return cleanPayload(value as Record<string, unknown>, {
      nullOnEmpty: Array.from(nullOnEmptySet),
    });
  }

  return value;
}

/**
 * Strips `undefined` and empty strings `""` on optional fields so NestJS
 * `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true })` never
 * rejects optional UUID/email/string fields.
 */
export function cleanPayload<T extends Record<string, unknown>>(
  obj: T,
  options?: { nullOnEmpty?: string[] }
): Partial<T> {
  const nullOnEmptySet = new Set(options?.nullOnEmpty ?? []);
  const result: Record<string, unknown> = {};

  for (const [key, raw] of Object.entries(obj)) {
    const cleaned = cleanValue(raw, nullOnEmptySet, key);
    if (cleaned !== undefined) {
      result[key] = cleaned;
    }
  }

  return result as Partial<T>;
}
