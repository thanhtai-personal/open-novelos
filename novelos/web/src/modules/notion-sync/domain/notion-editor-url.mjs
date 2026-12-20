const NOTION_HOSTS = ["notion.so", "notion.site"];

export function safeNotionEditorUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    const isNotionHost = NOTION_HOSTS.some(
      (host) => url.hostname === host || url.hostname.endsWith(`.${host}`),
    );
    if (url.protocol !== "https:" || !isNotionHost || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}
