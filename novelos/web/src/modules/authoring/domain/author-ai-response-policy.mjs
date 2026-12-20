const EDITOR_OPERATIONS = new Set(["none", "replace_selection", "replace_document", "append"]);
const EDITING_REQUEST = /(?:viết\s*(?:tiếp|thêm|lại)|viet\s*(?:tiep|them|lai)|nối\s*trực\s*tiếp|noi\s*truc\s*tiep|làm\s*thay|lam\s*thay|sửa|chỉnh|rewrite|revision|biên\s*tập|polish|thay\s*thế|đổi\s*câu)/iu;

export const MAX_CORRECTION_LEARNING_CHANGES = 50;
export const MAX_CORRECTION_LEARNING_ISSUE_TYPES = 20;
export const MAX_CORRECTION_LEARNING_LESSONS = 20;

export const MAX_CORRECTION_LEARNING_SUMMARY_LENGTH = 4_000;
export const MAX_CORRECTION_LEARNING_ISSUE_TYPE_LENGTH = 100;
export const MAX_CORRECTION_LEARNING_LESSON_LENGTH = 1_000;
export const MAX_CORRECTION_LEARNING_CHANGE_TYPE_LENGTH = 100;
export const MAX_CORRECTION_LEARNING_LOCATION_LENGTH = 2_000;
export const MAX_CORRECTION_LEARNING_EXCERPT_LENGTH = 4_000;
export const MAX_CORRECTION_LEARNING_REASON_LENGTH = 2_000;
export const MAX_CORRECTION_LEARNING_ANALYSIS_BYTES = 64 * 1_024;
export const MAX_CORRECTION_LEARNING_CHANGE_SET_BYTES = 256 * 1_024;

function stripJsonFence(value) {
  return String(value ?? "").trim().replace(/^```(?:json)?\s*/iu, "").replace(/\s*```$/u, "").trim();
}

export function isAuthorAiEditingRequest(message, hasSelection = false) {
  return Boolean(hasSelection) || EDITING_REQUEST.test(String(message ?? ""));
}

function isRecord(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function boundedString(value, maximum, truncation) {
  if (typeof value !== "string") return null;
  if (value.length > maximum) truncation.value = true;
  return value.slice(0, maximum);
}

function boundedStringArray(value, maximumItems, maximumLength, truncation) {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) return null;
  if (value.length > maximumItems) truncation.value = true;
  return value.slice(0, maximumItems).map((item) => boundedString(item, maximumLength, truncation));
}

function jsonByteLength(value) {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength;
}

function retainWithinBytes(items, maximumBytes, container, truncation) {
  const retained = [];
  for (const item of items) {
    const candidate = [...retained, item];
    if (jsonByteLength(container(candidate)) > maximumBytes) {
      truncation.value = true;
      break;
    }
    retained.push(item);
  }
  if (retained.length < items.length) truncation.value = true;
  return retained;
}

function normalizeLearning(value) {
  if (value == null) return { learning: null, learningStatus: "MISSING", isTruncated: false };
  if (!isRecord(value) || !isRecord(value.analysis) || !Array.isArray(value.changes)) {
    return { learning: null, learningStatus: "INVALID", isTruncated: false };
  }

  const truncation = { value: false };
  const summary = boundedString(value.analysis.summary, MAX_CORRECTION_LEARNING_SUMMARY_LENGTH, truncation);
  const issueTypes = boundedStringArray(
    value.analysis.issueTypes,
    MAX_CORRECTION_LEARNING_ISSUE_TYPES,
    MAX_CORRECTION_LEARNING_ISSUE_TYPE_LENGTH,
    truncation,
  );
  const normalizedLessons = boundedStringArray(
    value.analysis.lessons,
    MAX_CORRECTION_LEARNING_LESSONS,
    MAX_CORRECTION_LEARNING_LESSON_LENGTH,
    truncation,
  );
  if (summary == null || issueTypes == null || normalizedLessons == null) {
    return { learning: null, learningStatus: "INVALID", isTruncated: false };
  }

  const lessons = retainWithinBytes(
    normalizedLessons,
    MAX_CORRECTION_LEARNING_ANALYSIS_BYTES,
    (items) => ({ summary, issueTypes, lessons: items }),
    truncation,
  );

  if (value.changes.length > MAX_CORRECTION_LEARNING_CHANGES) truncation.value = true;
  const changes = [];
  for (const candidate of value.changes.slice(0, MAX_CORRECTION_LEARNING_CHANGES)) {
    if (!isRecord(candidate)) {
      return { learning: null, learningStatus: "INVALID", isTruncated: false };
    }
    const type = boundedString(candidate.type, MAX_CORRECTION_LEARNING_CHANGE_TYPE_LENGTH, truncation);
    const location = boundedString(candidate.location, MAX_CORRECTION_LEARNING_LOCATION_LENGTH, truncation);
    const before = boundedString(candidate.before, MAX_CORRECTION_LEARNING_EXCERPT_LENGTH, truncation);
    const after = boundedString(candidate.after, MAX_CORRECTION_LEARNING_EXCERPT_LENGTH, truncation);
    const reason = boundedString(candidate.reason, MAX_CORRECTION_LEARNING_REASON_LENGTH, truncation);
    if ([type, location, before, after, reason].some((item) => item == null)) {
      return { learning: null, learningStatus: "INVALID", isTruncated: false };
    }
    changes.push({ type, location, before, after, reason });
  }

  const retainedChanges = retainWithinBytes(
    changes,
    MAX_CORRECTION_LEARNING_CHANGE_SET_BYTES,
    (items) => items,
    truncation,
  );

  return {
    learning: { analysis: { summary, issueTypes, lessons }, changes: retainedChanges },
    learningStatus: "CAPTURED",
    isTruncated: truncation.value,
  };
}

export function parseAuthorAiResponse(value) {
  try {
    const parsed = JSON.parse(stripJsonFence(value));
    if (!parsed || typeof parsed !== "object" || !EDITOR_OPERATIONS.has(parsed.operation)) return null;
    const operation = String(parsed.operation);
    const text = String(parsed.text ?? "");
    if (operation !== "none" && !text.trim()) return null;
    const learningCapture = normalizeLearning(parsed.learning);
    return {
      suggestion: {
        message: String(parsed.message ?? "AI đã xử lý yêu cầu."),
        operation,
        text,
      },
      ...learningCapture,
    };
  } catch {
    return null;
  }
}

export function parseAuthorAiSuggestion(value) {
  return parseAuthorAiResponse(value)?.suggestion ?? null;
}

export function shouldRetryAuthorAiSuggestion(value, { requiresDocumentChange = false } = {}) {
  const suggestion = parseAuthorAiSuggestion(value);
  if (!suggestion) return true;
  return requiresDocumentChange && suggestion.operation === "none";
}
