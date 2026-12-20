const GOOGLE_ANALYTICS_ORIGINS = [
  "https://www.google-analytics.com",
  "https://region1.google-analytics.com",
  "https://analytics.google.com",
  "https://www.googletagmanager.com",
];

const GOOGLE_IMAGE_ORIGINS = [
  "https://lh3.googleusercontent.com",
  "https://www.google-analytics.com",
  "https://analytics.google.com",
];
const GOOGLE_FONT_STYLESHEET_ORIGIN = "https://fonts.googleapis.com";
const GOOGLE_FONT_FILES_ORIGIN = "https://fonts.gstatic.com";
// Donate QR image (VietQR) — img-src only, never connect/script.
const DONATE_QR_IMAGE_ORIGIN = "https://img.vietqr.io";

function originOf(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

export function buildContentSecurityPolicy({
  apiBaseUrl,
  supabaseUrl,
  production = false,
} = {}) {
  const connectOrigins = unique([
    originOf(apiBaseUrl),
    originOf(supabaseUrl),
    ...GOOGLE_ANALYTICS_ORIGINS,
  ]);
  const imageOrigins = unique([
    originOf(supabaseUrl),
    ...GOOGLE_IMAGE_ORIGINS,
    DONATE_QR_IMAGE_ORIGIN,
  ]);
  const directives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'self'",
    "form-action 'self'",
    "script-src 'self' https://www.googletagmanager.com",
    `style-src 'self' 'unsafe-inline' ${GOOGLE_FONT_STYLESHEET_ORIGIN}`,
    // blob: — Phaser's loader fetches images via XHR and decodes them
    // through a blob: object URL, so the office sprite atlas (and any
    // loader image) is blocked without it. blob: URLs are same-origin
    // (only this page's own scripts can create them).
    `img-src 'self' data: blob: ${imageOrigins.join(" ")}`,
    `font-src 'self' data: ${GOOGLE_FONT_FILES_ORIGIN}`,
    `connect-src 'self' ${connectOrigins.join(" ")}`,
    "frame-src 'none'",
    "media-src 'self' blob: https:",
    "worker-src 'self' blob:",
  ];
  if (production) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}
