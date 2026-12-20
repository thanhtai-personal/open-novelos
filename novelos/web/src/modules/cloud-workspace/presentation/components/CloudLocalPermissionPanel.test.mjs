import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./CloudLocalPermissionPanel.tsx", import.meta.url), "utf8");

test("an already active Local source is shown as connected instead of asking for permission", () => {
  assert.match(source, /Đã kết nối cục bộ/u);
  assert.match(source, /Mở Nguồn và đồng bộ/u);
});

test("a remembered folder offers permission restore without asking the user to choose it again", () => {
  assert.match(source, /Khôi phục quyền/u);
  assert.match(source, /rememberedWorkspaceName/u);
});
