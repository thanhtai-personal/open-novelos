const PROJECT_MARKER = "/projects/";
const APP_MANAGED_DIRS = ["/manuscript", "/.novelos"];

function normalizeWatchPath(filePath) {
  const normalized = String(filePath ?? "").replaceAll("\\", "/");
  return `/${normalized.replace(/^\/+/, "")}`;
}

export function isAppManagedProjectDataPath(filePath) {
  const normalized = normalizeWatchPath(filePath);
  if (!normalized.includes(PROJECT_MARKER)) return false;
  return APP_MANAGED_DIRS.some(
    (directory) => normalized.endsWith(directory) || normalized.includes(`${directory}/`),
  );
}

export function shouldIgnoreNovelOsWatchPath(filePath) {
  return isAppManagedProjectDataPath(filePath);
}
