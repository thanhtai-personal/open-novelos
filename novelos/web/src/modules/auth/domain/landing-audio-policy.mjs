export const DEFAULT_LANDING_AUDIO_VOLUME = 0.12;
export const MAX_LANDING_AUDIO_VOLUME = 1;

export function clampLandingAudioVolume(value) {
  const numericValue =
    typeof value === "number" && Number.isFinite(value)
      ? value
      : DEFAULT_LANDING_AUDIO_VOLUME;
  return Math.min(MAX_LANDING_AUDIO_VOLUME, Math.max(0, numericValue));
}

export function normalizeLandingMusicUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.toString();
  } catch {
    return null;
  }
}
