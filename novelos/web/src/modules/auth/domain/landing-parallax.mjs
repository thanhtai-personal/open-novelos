const DEFAULT_STRENGTH = 0.14;
const DEFAULT_MAX_OFFSET = 80;

export function calculateLandingParallaxOffset(
  elementTop,
  strength = DEFAULT_STRENGTH,
  maxOffset = DEFAULT_MAX_OFFSET,
) {
  if (!Number.isFinite(elementTop)) return 0;
  const offset = -elementTop * strength;
  const clamped = Math.max(-maxOffset, Math.min(maxOffset, offset));
  return Math.round(clamped * 10) / 10;
}
