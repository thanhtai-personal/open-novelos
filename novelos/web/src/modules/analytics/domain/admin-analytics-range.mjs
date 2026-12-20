const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/u;

function validDate(value) {
  if (!DATE_PATTERN.test(value)) return false;
  const parsed = new Date(value + "T00:00:00.000Z");
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Returns null only when two complete UTC calendar dates form a valid inclusive range. */
export function validateAnalyticsCustomRange(from, to) {
  if (!from || !to) return "missing";
  if (!validDate(from) || !validDate(to)) return "invalid";
  if (from > to) return "reverse";
  return null;
}

export function analyticsRangeKey(preset, from, to) {
  return preset === "custom" ? `custom:${from}:${to}` : `days:${preset}`;
}
