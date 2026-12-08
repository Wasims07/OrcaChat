// =========================================
// The image generator's vocabulary, shared by the client and the route.
//
// Both sides need the same answers to "which aspect ratios exist" and "which
// output formats exist". When the list lived only in the route handler the
// composer had no way to render the picker, and any drift between the two
// copies would show up as a 400 the visitor cannot act on.
//
// Deliberately free of Node built-ins so the composer can import it too.
// =========================================

/** The aspect ratios FLUX.2 [klein] 4B advertises. Anything else is rejected upstream. */
export const IMAGE_ASPECT_RATIOS = [
  "1:1",
  "4:3",
  "3:4",
  "3:2",
  "2:3",
  "16:9",
  "9:16",
  "21:9",
] as const;

export type ImageAspectRatio = (typeof IMAGE_ASPECT_RATIOS)[number];

/** klein 4B offers jpeg and png only — there is no webp. */
export const IMAGE_OUTPUT_FORMATS = ["jpeg", "png"] as const;

export type ImageOutputFormat = (typeof IMAGE_OUTPUT_FORMATS)[number];

export const DEFAULT_IMAGE_ASPECT_RATIO: ImageAspectRatio = "1:1";

/**
 * jpeg rather than png: every generated image is stored inline in the message
 * it belongs to, and jpeg is several times smaller for photographic output.
 */
export const DEFAULT_IMAGE_OUTPUT_FORMAT: ImageOutputFormat = "jpeg";

/** Short names so the picker reads as a choice rather than as arithmetic. */
export const ASPECT_RATIO_LABELS: Record<ImageAspectRatio, string> = {
  "1:1": "Square",
  "4:3": "Landscape",
  "3:4": "Portrait",
  "3:2": "Photo",
  "2:3": "Photo tall",
  "16:9": "Wide",
  "9:16": "Tall",
  "21:9": "Ultra-wide",
};

export const OUTPUT_FORMAT_LABELS: Record<ImageOutputFormat, string> = {
  jpeg: "JPEG",
  png: "PNG",
};

const ASPECT_RATIO_SET = new Set<string>(IMAGE_ASPECT_RATIOS);
const OUTPUT_FORMAT_SET = new Set<string>(IMAGE_OUTPUT_FORMATS);

/**
 * Coerce whatever arrived over the wire into a supported value, falling back
 * to the default rather than forwarding it. The route uses this on untrusted
 * input; the composer uses it to keep a restored value from a previous version
 * from putting the select into a state the model does not support.
 */
export function parseAspectRatio(raw: unknown): ImageAspectRatio {
  return typeof raw === "string" && ASPECT_RATIO_SET.has(raw)
    ? (raw as ImageAspectRatio)
    : DEFAULT_IMAGE_ASPECT_RATIO;
}

export function parseOutputFormat(raw: unknown): ImageOutputFormat {
  return typeof raw === "string" && OUTPUT_FORMAT_SET.has(raw)
    ? (raw as ImageOutputFormat)
    : DEFAULT_IMAGE_OUTPUT_FORMAT;
}

export type ImageOptions = {
  aspectRatio: ImageAspectRatio;
  format: ImageOutputFormat;
};

// Aspect ratio and encoding are per-visitor preferences rather than per-message
// state, so they survive a reload the way the web-search toggle does. Storage
// is a convenience here, never a source of truth: anything unreadable or from a
// build that offered different options falls back to the defaults.
const STORAGE_KEY = "orcachat_image_options";

export function readStoredImageOptions(): ImageOptions {
  const fallback: ImageOptions = {
    aspectRatio: DEFAULT_IMAGE_ASPECT_RATIO,
    format: DEFAULT_IMAGE_OUTPUT_FORMAT,
  };
  if (typeof window === "undefined") return fallback;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fallback;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== "object" || parsed === null) return fallback;
    const record = parsed as Record<string, unknown>;
    return {
      aspectRatio: parseAspectRatio(record.aspectRatio),
      format: parseOutputFormat(record.format),
    };
  } catch {
    return fallback;
  }
}

export function writeStoredImageOptions(options: ImageOptions): void {
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ aspectRatio: options.aspectRatio, format: options.format })
    );
  } catch {
    // Private-browsing quotas and disabled storage both throw here. The picker
    // still works for this session; it just will not be remembered.
  }
}
