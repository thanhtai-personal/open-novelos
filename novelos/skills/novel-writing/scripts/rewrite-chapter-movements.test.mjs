import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "rewrite-chapter-movements.mjs");

function fixture() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "novelos-movement-rewrite-"));
  const chapterDir = path.join(directory, "chapters");
  const manifest = path.join(directory, "manifest.json");
  fs.mkdirSync(chapterDir);
  fs.writeFileSync(path.join(chapterDir, "001.md"), [
    "| Chương | Tiêu đề | Node dàn ý | POV / trường cảnh | Diễn biến, cái giá và móc nối | Từ và hình ảnh neo cảnh |",
    "|---:|---|---|---|---|---|",
    "| 0001 | Cửa mở | `P1-01` | An · sân miếu | Movement cũ. | cửa, ấn |",
    "",
  ].join("\n"), "utf8");
  fs.writeFileSync(manifest, JSON.stringify([
    { chapter: 1, before: "Movement cũ.", after: "An bẻ khóa đồng và phát hiện chiếc ấn đã bị lấy trước giờ tế." },
  ]), "utf8");
  return { directory, chapterDir, manifest };
}

test("dry-run validates an exact movement replacement without writing", () => {
  const value = fixture();
  const result = spawnSync(process.execPath, [script, value.chapterDir, value.manifest], { encoding: "utf8" });
  const source = fs.readFileSync(path.join(value.chapterDir, "001.md"), "utf8");
  fs.rmSync(value.directory, { recursive: true, force: true });

  assert.equal(result.status, 0);
  assert.equal(JSON.parse(result.stdout).mode, "dry-run");
  assert.match(source, /Movement cũ\./u);
});

test("write mode changes only the movement column", () => {
  const value = fixture();
  const result = spawnSync(process.execPath, [script, value.chapterDir, value.manifest, "--write"], { encoding: "utf8" });
  const source = fs.readFileSync(path.join(value.chapterDir, "001.md"), "utf8");
  fs.rmSync(value.directory, { recursive: true, force: true });

  assert.equal(result.status, 0);
  assert.match(source, /\| 0001 \| Cửa mở \| `P1-01` \| An · sân miếu \| An bẻ khóa đồng/u);
  assert.match(source, /\| cửa, ấn \|/u);
});

test("refuses a stale manifest when the current movement does not match", () => {
  const value = fixture();
  fs.writeFileSync(value.manifest, JSON.stringify([
    { chapter: 1, before: "Một movement khác.", after: "An bẻ khóa đồng." },
  ]), "utf8");
  const result = spawnSync(process.execPath, [script, value.chapterDir, value.manifest, "--write"], { encoding: "utf8" });
  fs.rmSync(value.directory, { recursive: true, force: true });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /khác manifest/u);
});
