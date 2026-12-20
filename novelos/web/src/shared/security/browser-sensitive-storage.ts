export const BROWSER_SENSITIVE_STORAGE_PREFIXES = [
  "novelos:ai-credentials:v1:",
  "novelos:support-chat:v1:",
] as const;

type SessionStorageLike = Pick<Storage, "length" | "key" | "removeItem">;

export function clearBrowserSensitiveStorage(
  storage?: SessionStorageLike,
): void {
  const target = storage ?? (typeof window !== "undefined" ? window.sessionStorage : undefined);
  if (!target) return;

  for (let index = target.length - 1; index >= 0; index -= 1) {
    const key = target.key(index);
    if (
      key &&
      BROWSER_SENSITIVE_STORAGE_PREFIXES.some((prefix) => key.startsWith(prefix))
    ) {
      target.removeItem(key);
    }
  }
}
