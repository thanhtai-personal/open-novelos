import assert from "node:assert/strict";
import test from "node:test";
import {
  shouldAcknowledgeCapture,
  shouldStopCaptureFlush,
} from "./correction-experience-sync-policy.mjs";

test("acknowledges only confirmed central captures", () => {
  assert.equal(shouldAcknowledgeCapture({ ok: true, status: 200 }), true);
  assert.equal(shouldAcknowledgeCapture({ ok: false, status: 409, code: "IDEMPOTENT_REPLAY" }), true);
  assert.equal(shouldAcknowledgeCapture({ ok: false, status: 401 }), false);
  assert.equal(shouldAcknowledgeCapture({ ok: false, status: 503 }), false);
});

test("stops a bounded flush only when connectivity or authentication is unavailable", () => {
  assert.equal(shouldStopCaptureFlush({ ok: false, status: 0, code: "OFFLINE" }), true);
  assert.equal(shouldStopCaptureFlush({ ok: false, status: 401 }), true);
  assert.equal(shouldStopCaptureFlush({ ok: false, status: 403 }), true);
  assert.equal(shouldStopCaptureFlush({ ok: false, status: 422 }), false);
  assert.equal(shouldStopCaptureFlush({ ok: false, status: 503 }), false);
});
