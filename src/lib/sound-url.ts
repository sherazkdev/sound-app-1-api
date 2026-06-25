/**
 * Media URL helpers for the Sounds API.
 *
 * Uploaded media is stored on disk under public/uploads, but database and API
 * values must be full public URLs built from NEXT_PUBLIC_APP_URL.
 */

const UPLOADS_PREFIX = "uploads/";
const ABSOLUTE_HTTP_URL = /^https?:\/\//i;

export class PublicAppUrlConfigError extends Error {
  constructor(
    message = "NEXT_PUBLIC_APP_URL must be set to a valid http(s) URL before saving or returning media URLs."
  ) {
    super(message);
    this.name = "PublicAppUrlConfigError";
  }
}

export function isAbsoluteMediaUrl(value: string): boolean {
  return ABSOLUTE_HTTP_URL.test(value.trim());
}

export function getPublicAppUrl(): string {
  const raw = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (!raw) {
    throw new PublicAppUrlConfigError();
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new PublicAppUrlConfigError(
      "NEXT_PUBLIC_APP_URL must be a valid absolute URL including http:// or https://."
    );
  }

  if (!["http:", "https:"].includes(parsed.protocol) || !parsed.hostname) {
    throw new PublicAppUrlConfigError(
      "NEXT_PUBLIC_APP_URL must use http:// or https:// and include a host."
    );
  }

  if (parsed.search || parsed.hash) {
    throw new PublicAppUrlConfigError("NEXT_PUBLIC_APP_URL must not include a query string or hash.");
  }

  return parsed.href.replace(/\/+$/, "");
}

/** Normalize any stored path to a single relative `/uploads/...` path. */
export function normalizeMediaPath(path: string): string {
  if (!path) return "";

  let value = path.trim().replace(/\\/g, "/");

  if (isAbsoluteMediaUrl(value)) {
    try {
      value = new URL(value).pathname;
    } catch {
      // keep value as-is
    }
  }

  value = value.replace(/^\/+/, "");

  while (value.startsWith(`${UPLOADS_PREFIX}${UPLOADS_PREFIX}`)) {
    value = value.slice(UPLOADS_PREFIX.length);
  }

  if (!value.startsWith(UPLOADS_PREFIX) && value.startsWith("sounds/")) {
    value = `${UPLOADS_PREFIX}${value}`;
  }

  return `/${value}`;
}

export function buildSoundPublicPath(categorySlug: string, storedFileName: string): string {
  const safeName = storedFileName.replace(/\\/g, "/").split("/").pop() || storedFileName;
  return normalizeMediaPath(`${UPLOADS_PREFIX}sounds/${categorySlug}/${safeName}`);
}

export function buildSoundPublicPathFromFileName(fileName: string): string {
  const normalized = fileName.replace(/\\/g, "/").replace(/^\/+/, "");
  return normalizeMediaPath(`${UPLOADS_PREFIX}sounds/${normalized}`);
}

export function buildPublicMediaUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return "";
  const trimmed = pathOrUrl.trim();

  if (isAbsoluteMediaUrl(trimmed)) {
    return trimmed;
  }

  return `${getPublicAppUrl()}${normalizeMediaPath(trimmed)}`;
}

export function buildSoundPublicUrl(categorySlug: string, storedFileName: string): string {
  return buildPublicMediaUrl(buildSoundPublicPath(categorySlug, storedFileName));
}

export function buildSoundPublicUrlFromFileName(fileName: string): string {
  return buildPublicMediaUrl(buildSoundPublicPathFromFileName(fileName));
}

/** Normalize a sound URL for database storage or API responses (always absolute). */
export function normalizeSoundUrl(storedUrl: string, fileName?: string): string {
  const trimmed = storedUrl?.trim() || "";

  if (trimmed && isAbsoluteMediaUrl(trimmed)) {
    return trimmed;
  }

  if (!trimmed) {
    return fileName ? buildSoundPublicUrlFromFileName(fileName) : "";
  }

  const normalized = normalizeMediaPath(trimmed);

  if (
    fileName &&
    (normalized === "/uploads" ||
      normalized === "/uploads/sounds" ||
      !normalized.includes("/sounds/"))
  ) {
    return buildSoundPublicUrlFromFileName(fileName);
  }

  return buildPublicMediaUrl(normalized);
}

/**
 * Resolve a media path to a full playable URL.
 * On the client side, resolves local files to the current window origin.
 * On the server side, falls back to NEXT_PUBLIC_APP_URL.
 */
export function resolveMediaUrl(path: string): string {
  if (!path) return "";
  const trimmed = path.trim();

  if (typeof window !== "undefined") {
    if (isAbsoluteMediaUrl(trimmed)) {
      try {
        const urlObj = new URL(trimmed);
        if (urlObj.pathname.startsWith("/uploads/")) {
          return `${window.location.origin}${urlObj.pathname}`;
        }
      } catch {
        // fallback
      }
    } else if (trimmed.startsWith("/uploads/") || trimmed.startsWith("uploads/")) {
      return `${window.location.origin}${normalizeMediaPath(trimmed)}`;
    }
  }

  if (isAbsoluteMediaUrl(trimmed)) {
    return trimmed;
  }

  return `${getPublicAppUrl()}${normalizeMediaPath(trimmed)}`;
}

/** @deprecated Use resolveMediaUrl - kept for backwards compatibility */
export function resolveSoundUrl(storedUrl: string, fileName?: string): string {
  return resolveMediaUrl(normalizeSoundUrl(storedUrl, fileName));
}
