import test from "node:test";
import assert from "node:assert/strict";
import { localSaveCloudMessage } from "./local-save-cloud-message.mjs";

test("local-first save reports Cloud failures without implying the Local save failed", () => {
  const failed = localSaveCloudMessage({ status: "FAILED", message: "timeout" }, (vi) => vi);
  assert.match(failed, /^Đã lưu(?:\.|,)/u);
  assert.match(failed, /lưu lên Cloud thất bại: timeout/u);
  assert.doesNotMatch(failed, /Đã lưu Local/u);
  assert.match(localSaveCloudMessage({ status: "SYNCED", changed: 1 }, (vi) => vi), /^Đã lưu\.$/u);
});

test("offline and unlinked saves are clearly deferred instead of reported as failures", () => {
  const offline = localSaveCloudMessage({ status: "OFFLINE" }, (vi) => vi);
  assert.match(offline, /Đã lưu\./u);
  assert.match(offline, /ngoại tuyến/u);
  assert.doesNotMatch(offline, /Đã lưu Local/u);
  const unlinked = localSaveCloudMessage({ status: "UNLINKED" }, (vi) => vi);
  assert.match(unlinked, /Cloud chưa liên kết/u);
});
