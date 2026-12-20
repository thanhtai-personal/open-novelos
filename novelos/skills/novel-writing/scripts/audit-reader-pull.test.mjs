import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "audit-reader-pull.mjs");

function audit(rows) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "novelos-reader-pull-"));
  const file = path.join(directory, "chapters.md");
  const header = [
    "| Chương | Tiêu đề | Node dàn ý | POV / trường cảnh | Diễn biến, cái giá và móc nối | Từ và hình ảnh neo cảnh |",
    "|---:|---|---|---|---|---|",
  ];
  fs.writeFileSync(file, `${[...header, ...rows].join("\n")}\n`, "utf8");

  const result = spawnSync(process.execPath, [script, directory], { encoding: "utf8" });
  fs.rmSync(directory, { recursive: true, force: true });
  assert.equal(result.stderr, "");
  return JSON.parse(result.stdout);
}

test("fails closed when the target contains no chapter rows", () => {
  const report = audit([]);

  assert.equal(report.rows, 0);
  assert.equal(report.ok, false);
  assert.ok(report.errors.some((error) => error.code === "NO_CHAPTER_ROWS"));
});

test("masks current and next titles before checking semantic movement duplication", () => {
  const report = audit([
    "| 0001 | Cửa mở | `P1-01` | An | “Cửa mở” mở thêm một lớp của cục: An thấy chiếc ấn đã vỡ. Chi tiết ở chương này phải tạo nguyên nhân trực tiếp để đi sang “Người đến”. | cửa, ấn |",
    "| 0002 | Người đến | `P1-01` | An | “Người đến” mở thêm một lớp của cục: An thấy chiếc ấn đã vỡ. Chi tiết ở chương này phải tạo nguyên nhân trực tiếp để đi sang “Lời hỏi”. | cửa, ấn |",
    "| 0003 | Lời hỏi | `P1-01` | Bình | Bình nhận chiếc ấn vỡ và nhận ra vết máu trên mặt trong thuộc về người giữ miếu. | máu, ấn |",
  ]);

  assert.equal(report.duplicateMovementRows, 0);
  assert.equal(report.duplicateSemanticMovementRows, 2);
  assert.ok(report.errors.some((error) => error.code === "CHAPTER_TURNS_SEMANTICALLY_TOO_REPETITIVE"));
  assert.ok(report.warnings.some((warning) => warning.code === "SEMANTIC_MOVEMENT_DUPLICATES_REQUIRE_REVIEW"));
});

test("reports movement-template dominance instead of treating generated scaffolding as proof", () => {
  const report = audit([
    "| 0001 | Cửa mở | `P1-01` | An | Tại “Cửa mở”, Quyết định này loại bỏ một đường lui và buộc nhân vật chịu hệ quả ngay trong cục. An phải thực hiện lựa chọn bằng hành động; hệ quả đầu tiên lộ ngay ở “Người đến”. | cửa, ấn |",
    "| 0002 | Người đến | `P1-01` | An | “Người đến” là nơi lựa chọn trước bắt đầu trả giá: Cái giá hiện ra ở mất chiếc ấn. Phần mất mát này còn hiệu lực khi truyện bước sang “Lời hỏi”. | cửa, ấn |",
  ]);

  assert.equal(report.templateMovementRows, 2);
  assert.ok(report.errors.some((error) => error.code === "MOVEMENT_TEMPLATE_DOMINANCE"));
});

test("keeps concrete, distinct chapter movements clear of semantic-duplication errors", () => {
  const report = audit([
    "| 0001 | Cửa mở | `P1-01` | An · sân miếu | An bẻ khóa đồng, bước vào miếu và phát hiện chiếc ấn đã bị lấy mất trước giờ tế. | cửa, ấn |",
    "| 0002 | Người đến | `P1-01` | Bình · bến sông | Bình giao chiếc ấn cho lái đò để đổi lấy đường thoát, khiến quân giữ miếu chuyển sang phong tỏa bến. | bến, thuyền |",
  ]);

  assert.equal(report.duplicateSemanticMovementRows, 0);
  assert.equal(report.templateMovementRows, 0);
  assert.equal(report.ok, true);
});

test("flags rewritten scaffolding that merely points at the next title", () => {
  const report = audit([
    "| 0001 | Cửa mở | `P1-01` | An | Khóa đồng khiến An không thể làm theo cách cũ; trước mắt An là người đến. | cửa, ấn |",
    "| 0002 | Người đến | `P1-01` | An | An giữ nguyên việc mở cửa ngay cả khi không còn đường lui; lời hỏi trở thành hệ quả phải nhận. | cửa, ấn |",
  ]);

  assert.equal(report.templateMovementRows, 2);
  assert.ok(report.errors.some((error) => error.code === "MOVEMENT_TEMPLATE_DOMINANCE"));
});
