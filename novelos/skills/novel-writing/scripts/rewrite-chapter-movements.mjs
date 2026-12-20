#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const write = args.includes("--write");
const positional = args.filter((argument) => argument !== "--write");

if (positional.length !== 2) {
  process.stderr.write("Usage: node rewrite-chapter-movements.mjs <chapter-list-directory> <manifest.json> [--write]\n");
  process.exit(1);
}

const chapterDir = path.resolve(positional[0]);
const manifestPath = path.resolve(positional[1]);
const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));

if (!Array.isArray(manifest) || manifest.length === 0) {
  throw new Error("Manifest phải là một mảng không rỗng.");
}

const files = fs.readdirSync(chapterDir)
  .filter((name) => name.endsWith(".md"))
  .sort();
const sources = new Map(files.map((name) => [name, fs.readFileSync(path.join(chapterDir, name), "utf8").split(/\r?\n/u)]));
const rows = new Map();

for (const [file, lines] of sources) {
  for (let index = 0; index < lines.length; index += 1) {
    const cells = lines[index].split("|");
    if (cells.length < 8 || !/^\s*\d{1,6}\s*$/u.test(cells[1] ?? "")) continue;
    const chapter = Number(cells[1].trim());
    if (rows.has(chapter)) throw new Error(`Chapter ${chapter} xuất hiện nhiều lần.`);
    rows.set(chapter, { file, index, cells, movement: cells[5].trim() });
  }
}

const seenChapters = new Set();
const changedFiles = new Set();

for (const entry of manifest) {
  const chapter = Number(entry?.chapter);
  const before = String(entry?.before ?? "").normalize("NFC").trim();
  const after = String(entry?.after ?? "").normalize("NFC").trim();

  if (!Number.isInteger(chapter) || chapter <= 0) throw new Error(`Chapter không hợp lệ: ${entry?.chapter}`);
  if (seenChapters.has(chapter)) throw new Error(`Manifest lặp chapter ${chapter}.`);
  if (!before || !after || before.includes("|") || after.includes("|")) {
    throw new Error(`Movement không hợp lệ ở chapter ${chapter}.`);
  }
  seenChapters.add(chapter);

  const row = rows.get(chapter);
  if (!row) throw new Error(`Không tìm thấy chapter ${chapter}.`);
  if (row.movement !== before) {
    throw new Error(`Chapter ${chapter}: movement hiện tại "${row.movement}" khác manifest "${before}".`);
  }

  row.cells[5] = ` ${after} `;
  sources.get(row.file)[row.index] = row.cells.join("|");
  changedFiles.add(row.file);
}

if (write) {
  for (const file of changedFiles) {
    fs.writeFileSync(path.join(chapterDir, file), sources.get(file).join("\n"), "utf8");
  }
}

process.stdout.write(`${JSON.stringify({
  ok: true,
  mode: write ? "write" : "dry-run",
  manifestRows: manifest.length,
  changedFiles: [...changedFiles],
}, null, 2)}\n`);
