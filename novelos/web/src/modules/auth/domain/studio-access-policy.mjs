const PUBLIC_STUDIO_PATHS = new Set([
  "/",
  "/auth/callback",
  "/oauth/consent",
  "/privacy",
  "/rules",
  "/support",
  "/terms",
]);
const PUBLIC_STORY_PREFIX = "/stories";
const PUBLIC_STUDIO_PREFIXES = [PUBLIC_STORY_PREFIX];
const ADMIN_ONLY_PATHS = new Set([
  "/settings/admin-gpts",
]);

function normalizePathname(pathname) {
  const value = typeof pathname === "string" ? pathname.trim() : "";
  if (!value || value === "/") return "/";
  return value.replace(/\/+$/u, "") || "/";
}

export function requiresStudioAuthorization(pathname) {
  const normalized = normalizePathname(pathname);
  if (PUBLIC_STUDIO_PATHS.has(normalized)) return false;
  return !PUBLIC_STUDIO_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`),
  );
}

export function shouldShowHelpAssistant(pathname) {
  const normalized = normalizePathname(pathname);
  // The landing page is a pure showcase: the floating AI assistant
  // button stays out of the way. The Studio keeps it.
  if (normalized === "/") return false;
  return !(
    normalized === PUBLIC_STORY_PREFIX ||
    normalized.startsWith(`${PUBLIC_STORY_PREFIX}/`)
  );
}

export function canRenderWithoutStudioAccountContext(pathname, accessStatus) {
  return !requiresStudioAuthorization(pathname) && accessStatus !== "authorized";
}

export function requiresAdminRole(pathname) {
  const normalized = normalizePathname(pathname);
  if (normalized === "/admin/skills" || normalized.startsWith("/admin/skills/")) return false;
  return normalized === "/admin" || normalized.startsWith("/admin/") || ADMIN_ONLY_PATHS.has(normalized);
}

export function canAccessStudioPath(pathname, role) {
  return !requiresAdminRole(pathname) || role === "admin";
}

export function canEnterNovelOsStudio(role) {
  return role === "editor" || role === "admin";
}
