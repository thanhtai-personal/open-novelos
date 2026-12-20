import assert from "node:assert/strict";
import test from "node:test";
import { studioErrorMessage } from "./studio-error-message.mjs";

test("explains why a connected browser folder cannot satisfy a legacy server filesystem request", () => {
  const message = studioErrorMessage(new Error("LOCAL_MODE_REQUIRED"), "Không tải được ý tưởng.");
  assert.match(message, /folder.*trình duyệt/iu);
  assert.match(message, /máy chủ/iu);
  assert.doesNotMatch(message, /LOCAL_MODE_REQUIRED/u);
});

test("preserves actionable errors and uses a fallback for unknown failures", () => {
  assert.equal(studioErrorMessage(new Error("Không có quyền truy cập project."), "Lỗi"), "Không có quyền truy cập project.");
  assert.equal(studioErrorMessage(null, "Lỗi"), "Lỗi");
});
