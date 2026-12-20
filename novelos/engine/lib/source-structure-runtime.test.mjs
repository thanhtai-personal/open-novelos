import assert from "node:assert/strict";
import test from "node:test";
import { parseChapterCardsFromSource } from "./source-structure-runtime.mjs";

test("chapter-list README instructions are not parsed as chapter cards", () => {
  const cards = parseChapterCardsFromSource(
    "canon/06-danh-sach-chuong/README.md",
    "# Chương 1 — Hướng dẫn viết chapter card\n\n| Chương | Tiêu đề |\n| --- | --- |\n| 1 | Hướng dẫn |\n",
  );
  assert.deepEqual(cards, []);
});


test("deprecated chapter-list source cannot restore historical chapter cards", () => {
  const cards = parseChapterCardsFromSource(
    "canon/06-danh-sach-chuong/0001-0330.md",
    "# Danh sách chương cũ\n\n**Status:** DEPRECATED\n\n| Chương | Tiêu đề |\n| --- | --- |\n| 1 | Cũ |\n| 330 | Cũ 330 |\n",
  );
  assert.deepEqual(cards, []);
});
