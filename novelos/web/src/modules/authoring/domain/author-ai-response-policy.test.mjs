import assert from "node:assert/strict";
import test from "node:test";
import {
  isAuthorAiEditingRequest,
  MAX_CORRECTION_LEARNING_CHANGES,
  MAX_CORRECTION_LEARNING_ANALYSIS_BYTES,
  MAX_CORRECTION_LEARNING_CHANGE_SET_BYTES,
  MAX_CORRECTION_LEARNING_EXCERPT_LENGTH,
  parseAuthorAiResponse,
  parseAuthorAiSuggestion,
  shouldRetryAuthorAiSuggestion,
} from "./author-ai-response-policy.mjs";

test("retries a prose refusal that is not a structured editor suggestion", () => {
  const refusal = "Tôi chưa ghi revision prose vì Chương 6–85 chưa settle.";

  assert.equal(parseAuthorAiSuggestion(refusal), null);
  assert.equal(shouldRetryAuthorAiSuggestion(refusal), true);
});

test("accepts a valid append suggestion without a retry", () => {
  const response = JSON.stringify({
    message: "Đã viết tiếp đúng điểm dừng.",
    operation: "append",
    text: "Linh quang chợt tắt giữa đầu ngón tay hắn.",
  });

  assert.deepEqual(parseAuthorAiSuggestion(response), {
    message: "Đã viết tiếp đúng điểm dừng.",
    operation: "append",
    text: "Linh quang chợt tắt giữa đầu ngón tay hắn.",
  });
  assert.equal(shouldRetryAuthorAiSuggestion(response), false);
});

test("accepts a genuine structured discussion response", () => {
  const response = "```json\n{\"message\":\"Đoạn này đang lệch POV.\",\"operation\":\"none\",\"text\":\"\"}\n```";

  assert.deepEqual(parseAuthorAiSuggestion(response), {
    message: "Đoạn này đang lệch POV.",
    operation: "none",
    text: "",
  });
  assert.equal(shouldRetryAuthorAiSuggestion(response, { requiresDocumentChange: false }), false);
  assert.equal(shouldRetryAuthorAiSuggestion(response, { requiresDocumentChange: true }), true);
});

test("identifies a requested revision without mistaking a question for an edit", () => {
  assert.equal(isAuthorAiEditingRequest("Biên tập và viết lại đoạn này.", false), true);
  assert.equal(isAuthorAiEditingRequest("Đoạn này đang có vấn đề gì?", false), false);
  assert.equal(isAuthorAiEditingRequest("Giải thích giúp tôi", true), true);
});

test("keeps a valid correction when learning is malformed", () => {
  const parsed = parseAuthorAiResponse(JSON.stringify({
    message: "Đã sửa",
    operation: "replace_selection",
    text: "Bản sửa",
    learning: { analysis: "bad", changes: "bad" },
  }));

  assert.equal(parsed.suggestion.text, "Bản sửa");
  assert.equal(parsed.learning, null);
  assert.equal(parsed.learningStatus, "INVALID");
});

test("normalizes bounded correction evidence", () => {
  const parsed = parseAuthorAiResponse(JSON.stringify({
    message: "Đã sửa",
    operation: "replace_document",
    text: "Bản sửa",
    learning: {
      analysis: { summary: "x", issueTypes: ["VOICE"], lessons: ["y"] },
      changes: Array.from({ length: 51 }, () => ({
        type: "VOICE",
        location: "l",
        before: "b",
        after: "a".repeat(MAX_CORRECTION_LEARNING_EXCERPT_LENGTH + 1),
        reason: "r",
      })),
    },
  }));

  assert.equal(parsed.learning.changes.length, MAX_CORRECTION_LEARNING_CHANGES);
  assert.equal(parsed.learning.changes[0].after.length, MAX_CORRECTION_LEARNING_EXCERPT_LENGTH);
  assert.equal(parsed.isTruncated, true);
  assert.equal(parsed.learningStatus, "CAPTURED");
});

test("marks absent learning independently from a valid editor suggestion", () => {
  const parsed = parseAuthorAiResponse(JSON.stringify({
    message: "Đã viết tiếp",
    operation: "append",
    text: "Đoạn nối tiếp",
    learning: null,
  }));

  assert.equal(parsed.suggestion.operation, "append");
  assert.equal(parsed.learning, null);
  assert.equal(parsed.learningStatus, "MISSING");
  assert.equal(parsed.isTruncated, false);
});

test("keeps serialized analysis and changes within the private capture limits", () => {
  const parsed = parseAuthorAiResponse(JSON.stringify({
    message: "Đã sửa",
    operation: "replace_document",
    text: "Bản sửa",
    learning: {
      analysis: {
        summary: "界".repeat(4_000),
        issueTypes: Array.from({ length: 20 }, (_, index) => `問題${index}${"界".repeat(90)}`),
        lessons: Array.from({ length: 20 }, () => "界".repeat(1_000)),
      },
      changes: Array.from({ length: 50 }, () => ({
        type: "VOICE",
        location: "界".repeat(2_000),
        before: "界".repeat(4_000),
        after: "界".repeat(4_000),
        reason: "界".repeat(2_000),
      })),
    },
  }));

  const bytes = (value) => new TextEncoder().encode(JSON.stringify(value)).byteLength;
  assert.ok(bytes(parsed.learning.analysis) <= MAX_CORRECTION_LEARNING_ANALYSIS_BYTES);
  assert.ok(bytes(parsed.learning.changes) <= MAX_CORRECTION_LEARNING_CHANGE_SET_BYTES);
  assert.equal(parsed.isTruncated, true);
});
