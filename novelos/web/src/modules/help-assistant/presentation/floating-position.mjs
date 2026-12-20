export const FLOATING_POSITION_STORAGE_KEY = "novelos.help-assistant.position";

const DEFAULT_MARGIN = 16;

export function clampFloatingPosition(
  position,
  viewport,
  elementSize,
  margin = DEFAULT_MARGIN,
) {
  const safeMargin = Math.max(0, margin);
  const maxLeft = Math.max(safeMargin, viewport.width - elementSize.width - safeMargin);
  const maxTop = Math.max(safeMargin, viewport.height - elementSize.height - safeMargin);

  return {
    left: clampNumber(position.left, safeMargin, maxLeft),
    top: clampNumber(position.top, safeMargin, maxTop),
  };
}

export function readFloatingPosition(storage, key = FLOATING_POSITION_STORAGE_KEY) {
  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value || !Number.isFinite(value.left) || !Number.isFinite(value.top)) return null;
    return { left: value.left, top: value.top };
  } catch {
    return null;
  }
}

export function writeFloatingPosition(storage, position, key = FLOATING_POSITION_STORAGE_KEY) {
  try {
    storage.setItem(key, JSON.stringify(position));
  } catch {
    // Storage can be unavailable in private browsing or restrictive browser policies.
  }
}

function clampNumber(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, Number.isFinite(value) ? value : minimum));
}
