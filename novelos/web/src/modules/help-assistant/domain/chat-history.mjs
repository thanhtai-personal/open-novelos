export const SUPPORT_CHAT_STORAGE_PREFIX = "novelos:support-chat:v1:";
const MAX_HISTORY_ROWS = 60;
const MAX_MESSAGE_LENGTH = 30_000;

export function supportChatStorageKey(projectId, provider) {
  return `${SUPPORT_CHAT_STORAGE_PREFIX}${encodeURIComponent(projectId)}:${provider}`;
}

export function readSupportChatHistory(storage, projectId, provider) {
  if (!storage || !projectId) return [];
  try {
    const raw = storage.getItem(supportChatStorageKey(projectId, provider));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((row) =>
        row &&
        (row.role === "user" || row.role === "assistant") &&
        typeof row.text === "string" &&
        row.text.trim().length > 0,
      )
      .slice(-MAX_HISTORY_ROWS)
      .map(({ role, text }) => ({ role, text: text.slice(0, MAX_MESSAGE_LENGTH) }));
  } catch {
    return [];
  }
}

export function writeSupportChatHistory(storage, projectId, provider, rows) {
  if (!storage || !projectId) return false;
  try {
    const safeRows = rows
      .filter((row) => (row.role === "user" || row.role === "assistant") && typeof row.text === "string")
      .slice(-MAX_HISTORY_ROWS)
      .map(({ role, text }) => ({ role, text: text.slice(0, MAX_MESSAGE_LENGTH) }));
    storage.setItem(supportChatStorageKey(projectId, provider), JSON.stringify(safeRows));
    return true;
  } catch {
    return false;
  }
}
