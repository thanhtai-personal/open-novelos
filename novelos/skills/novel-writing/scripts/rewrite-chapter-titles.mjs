#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const write = args.includes("--write");
const positional = args.filter((arg) => arg !== "--write");

if (positional.length !== 2) {
  process.stderr.write("Usage: node rewrite-chapter-titles.mjs <chapter-list-directory> <manifest.json> [--write]\n");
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
    const match = lines[index].match(/^(\|\s*(\d{1,6})\s*\|\s*)([^|]+?)(\s*\|.*)$/u);
    if (!match) continue;
    const chapter = Number(match[2]);
    if (rows.has(chapter)) throw new Error(`Chapter ${chapter} xuất hiện nhiều lần.`);
    rows.set(chapter, { file, index, match, title: match[3].trim() });
  }
}

const seenChapters = new Set();
const changedFiles = new Set();
let chainReplacements = 0;

for (const entry of manifest) {
  const chapter = Number(entry?.chapter);
  const before = String(entry?.before ?? "").trim();
  const after = String(entry?.after ?? "").trim();

  if (!Number.isInteger(chapter) || chapter <= 0) throw new Error(`Chapter không hợp lệ: ${entry?.chapter}`);
  if (seenChapters.has(chapter)) throw new Error(`Manifest lặp chapter ${chapter}.`);
  if (!before || !after || before.includes("|") || after.includes("|")) throw new Error(`Title không hợp lệ ở chapter ${chapter}.`);
  seenChapters.add(chapter);

  const row = rows.get(chapter);
  if (!row) throw new Error(`Không tìm thấy chapter ${chapter}.`);
  if (row.title !== before) throw new Error(`Chapter ${chapter}: title hiện tại "${row.title}" khác manifest "${before}".`);

  const lines = sources.get(row.file);
  lines[row.index] = `${row.match[1]}${after}${row.match[4]}`;
  changedFiles.add(row.file);

  const headingIndex = lines.findIndex((line) => line.trim() === "## Chuỗi tên chương cốt lõi");
  if (headingIndex < 0) continue;
  const chainIndex = lines.findIndex((line, index) => index > headingIndex && line.trim().length > 0);
  if (chainIndex < 0) continue;

  const chainLine = lines[chainIndex];
  const finalPeriod = chainLine.endsWith(".") ? "." : "";
  const body = finalPeriod ? chainLine.slice(0, -1) : chainLine;
  const tokens = body.split(" → ");
  const matches = tokens.reduce((count, token) => count + Number(token === before), 0);
  if (matches > 1) throw new Error(`Chapter ${chapter}: title cũ lặp trong chuỗi cốt lõi của ${row.file}.`);
  if (matches === 1) {
    lines[chainIndex] = `${tokens.map((token) => token === before ? after : token).join(" → ")}${finalPeriod}`;
    chainReplacements += 1;
  }
}

if (write) {
  for (const file of changedFiles) {
    fs.writeFileSync(path.join(chapterDir, file), `${sources.get(file).join("\n")}`, "utf8");
  }
}

process.stdout.write(`${JSON.stringify({
  ok: true,
  mode: write ? "write" : "dry-run",
  manifestRows: manifest.length,
  changedFiles: [...changedFiles],
  chainReplacements,
}, null, 2)}\n`);
