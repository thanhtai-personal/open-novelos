const WORKSPACE_SHELL_ROUTES = new Set([
  "/admin",
  "/dashboard",
  "/guide",
  "/ideas",
  "/projects",
  "/workspace-sync",
]);

const WORKSPACE_SHELL_PREFIXES = ["/admin/", "/settings/"];

function normalizePathname(pathname) {
  const value = typeof pathname === "string" ? pathname.trim() : "";
  if (!value || value === "/") return "/";
  return value.replace(/\/+$/u, "") || "/";
}

export function usesPersistentWorkspaceShell(pathname) {
  const normalized = normalizePathname(pathname);
  if (WORKSPACE_SHELL_ROUTES.has(normalized)) return true;
  return WORKSPACE_SHELL_PREFIXES.some((prefix) =>
    normalized.startsWith(prefix),
  );
}
