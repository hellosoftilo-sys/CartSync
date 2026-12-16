export function formatBdt(
    amount: number | string | null | undefined,
    options?: { alwaysDecimals?: boolean }
): string {
    const num = typeof amount === "string" ? Number(amount) : amount;
    if (typeof num !== "number" || Number.isNaN(num)) return "৳0";
    const isNegative = num < 0;
    const abs = Math.abs(num);
    const hasFraction = Math.abs(abs % 1) > 0.001;
    const formatted = new Intl.NumberFormat("en-US", {
        minimumFractionDigits: options?.alwaysDecimals || hasFraction ? 2 : 0,
        maximumFractionDigits: 2,
    }).format(abs);
    return isNegative ? `-৳${formatted}` : `৳${formatted}`;
}

export function getInitials(name: string): string {
    return name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);
}

export function formatDateTime(date: string | Date): string {
    const d = date instanceof Date ? date : new Date(date);
    if (Number.isNaN(d.getTime())) return "—";
    const day = String(d.getDate()).padStart(2, "0");
    const month = d.toLocaleString("en-US", { month: "short" });
    const year = d.getFullYear();
    const hours24 = d.getHours();
    const ampm = hours24 >= 12 ? "PM" : "AM";
    const hours12 = String(hours24 % 12 || 12).padStart(2, "0");
    const minutes = String(d.getMinutes()).padStart(2, "0");
    return `${day} ${month} ${year}, ${hours12}:${minutes} ${ampm}`;
}

/**
 * Extracts a clean, human-readable message from API/network errors without exposing
 * raw JSON payloads or stack traces.
 */
export function getHumanErrorMessage(
    err: unknown,
    fallback = "Something went wrong. Please try again."
): string {
    if (!err) return fallback;
    let raw = "";
    if (typeof err === "string") {
        raw = err;
    } else if (err instanceof Error) {
        raw = err.message;
    } else if (typeof err === "object" && "message" in err && typeof (err as { message: unknown }).message === "string") {
        raw = (err as { message: string }).message;
    }
    const trimmed = raw.trim();
    if (!trimmed) return fallback;
    // Avoid showing raw JSON or stack traces to end users
    if (
        (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
        (trimmed.startsWith("[") && trimmed.endsWith("]")) ||
        trimmed.includes("\n    at ")
    ) {
        try {
            const parsed = JSON.parse(trimmed) as { message?: string | string[] };
            if (typeof parsed?.message === "string" && parsed.message.trim()) {
                return parsed.message.trim();
            }
            if (Array.isArray(parsed?.message) && parsed.message.length > 0) {
                return String(parsed.message[0]);
            }
        } catch {
            // Fall through to fallback
        }
        return fallback;
    }
    return trimmed.length > 220 ? `${trimmed.slice(0, 217)}...` : trimmed;
}


export function queryStringFormatter(searchParamsObj: { [key: string]: string | string[] | undefined }): string {
    let queryString = "";
    // {searchTerm: "John", speciality: "Cardiology"}
    // after entries: [ ["searchTerm", "John"], ["speciality", "Cardiology"] ]
    const queryArray = Object.entries(searchParamsObj).map(([key, value]) => {
        if (Array.isArray(value)) {
            // { speciality: ["Cardiology", "Neurology"] } 
            // ["Cardiology", "Neurology"]
            // ?speciality=Cardiology&speciality=Neurology
            return value.map((v) => `${key}=${encodeURIComponent(v)}`).join("&");
        }
        else if (value !== undefined) {
            return `${key}=${encodeURIComponent(value)}`;
        }
        return "";
    });
    queryString = queryArray.filter((q) => q !== "").join("&"); // searchTerm=John&speciality=Cardiology&speciality=Neurology
    return queryString;
}


export const formatRemainingTime = (milliseconds: number): string => {
    if (milliseconds <= 0) return "Starting soon";

    const totalSeconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;

    // মিনিট ও সেকেন্ড সবসময় দেখাবে
    if (minutes > 0) {
        return `${minutes}min ${seconds}sec`;
    }

    // ১ মিনিটের কম হলে শুধু সেকেন্ড
    return `${seconds}sec`;
};


// lib/formatters.ts - এডভান্সড ভার্সন

/**
 * Dynamic duration formatter - duration এর উপর ভিত্তি করে smart format
 * @param seconds - total seconds
 * @returns smart formatted string
 */
export const formatDurationSmart = (seconds: number): string => {
    if (!seconds || seconds <= 0) return "0s";

    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;

    // 1 ঘন্টার বেশি হলে ঘন্টা+মিনিট
    if (hours > 0) {
        if (minutes > 0) {
            return `${hours}h ${minutes}m`;
        }
        return `${hours}h`;
    }

    // 1 মিনিটের বেশি হলে মিনিট+সেকেন্ড
    if (minutes > 0) {
        if (secs > 0) {
            return `${minutes}m ${secs}s`;
        }
        return `${minutes}m`;
    }

    // 1 মিনিটের কম হলে শুধু সেকেন্ড
    return `${secs}s`;
};

/**
 * Color-coded duration (UI helper)
 */
export const getDurationColor = (seconds: number): string => {
    if (!seconds || seconds <= 0) return "text-gray-500";

    const minutes = Math.floor(seconds / 60);

    if (minutes >= 45) return "text-green-600"; // 45+ মিনিট - পুরো ক্লাস
    if (minutes >= 30) return "text-emerald-600"; // 30-44 মিনিট - ভালো
    if (minutes >= 15) return "text-yellow-600"; // 15-29 মিনিট - মাঝারি
    if (minutes >= 5) return "text-orange-600"; // 5-14 মিনিট - কম
    return "text-red-600"; // 5 মিনিটের কম - খুব কম
};

/**
 * Duration with icon and color
 */
export const getDurationDisplay = (seconds: number): { text: string; color: string; icon: string } => {
    const text = formatDurationSmart(seconds);
    const color = getDurationColor(seconds);

    let icon = "🕒";
    const minutes = Math.floor(seconds / 60);

    if (minutes >= 45) icon = "🎯"; // পুরো ক্লাস
    else if (minutes >= 30) icon = "👍"; // ভালো
    else if (minutes >= 15) icon = "👌"; // মাঝারি
    else if (minutes >= 5) icon = "⚠️"; // কম
    else icon = "❌"; // খুব কম

    return { text, color, icon };
};