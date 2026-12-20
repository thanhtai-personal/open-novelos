#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

const target = path.resolve(process.argv[2] ?? ".");
const legacySuffix = /\s*·\s*(?:Thượng|Trung|Hạ|Khởi|Biến|Quyết|Dư|Dấu Khởi|Người Đến|Gió Dậy|Đường Gãy|Một Lựa Chọn|Đường Chuyển|Phân Thắng)$/u;
const numberedSegment = /\s(?:\(\d+\)|\[\d+\])$/u;
const genericStage = /^(?:Dấu khởi|Gió dậy|Đường gãy|Đường chuyển|Phân thắng|Dư âm)$/iu;
const stopWords = new Set([
  "một", "của", "và", "ở", "trong", "trên", "dưới", "sau", "trước", "không", "có",
  "người", "đã", "lại", "được", "vẫn", "cùng", "cho", "về", "với", "để", "này", "ấy",
  "kia", "mỗi", "hai", "ba", "ai", "thì", "là",
]);

function markdownFiles(input) {
  if (!fs.existsSync(input)) throw new Error(`Không tìm thấy: ${input}`);
  const stat = fs.statSync(input);
  if (stat.isFile()) return input.endsWith(".md") ? [input] : [];
  return fs.readdirSync(input, { withFileTypes: true })
    .flatMap((entry) => entry.isFile() && entry.name.endsWith(".md") ? [path.join(input, entry.name)] : [])
    .sort();
}

function key(value) {
  return value.normalize("NFC").toLocaleLowerCase("vi-VN").replace(/[“”'"!?.,:;…—–-]/gu, "").replace(/\s+/gu, " ").trim();
}

function isTitleCaseLike(value) {
  const words = value.split(/\s+/u).filter((word) => /\p{L}/u.test(word));
  if (words.length < 4) return false;
  const capped = words.filter((word) => /^\p{Lu}/u.test(word)).length;
  return capped / words.length >= 0.8;
}

function contentWords(value) {
  return new Set(
    value.toLocaleLowerCase("vi-VN")
      .match(/[\p{L}\p{N}]+/gu)
      ?.filter((word) => !stopWords.has(word)) ?? [],
  );
}

function contentWordOverlap(left, right) {
  const leftWords = contentWords(left);
  const rightWords = contentWords(right);
  const union = new Set([...leftWords, ...rightWords]);
  const shared = [...leftWords].filter((word) => rightWords.has(word));
  return {
    shared: shared.length,
    jaccard: union.size === 0 ? 0 : shared.length / union.size,
    containment: shared.length / Math.max(1, Math.min(leftWords.size, rightWords.size)),
  };
}

const rows = [];
for (const file of markdownFiles(target)) {
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^\|\s*(\d{1,6})\s*\|\s*([^|]+?)\s*\|/u);
    if (!match || !/^\d+$/u.test(match[1])) continue;
    const cells = lines[index].split("|").map((cell) => cell.trim());
    rows.push({
      chapter: Number(match[1]),
      title: match[2].trim(),
      summary: cells[5] ?? "",
      file: path.relative(process.cwd(), file),
      line: index + 1,
    });
  }
}

const byTitle = new Map();
const byOpener = new Map();
for (const row of rows) {
  const titleKey = key(row.title);
  byTitle.set(titleKey, [...(byTitle.get(titleKey) ?? []), row]);
  const opener = key(row.title).split(" ")[0] ?? "";
  byOpener.set(opener, (byOpener.get(opener) ?? 0) + 1);
}

const errors = [];
const warnings = [];
for (const row of rows) {
  if (legacySuffix.test(row.title)) errors.push({ code: "LEGACY_MULTIPART_SUFFIX", ...row });
  if (numberedSegment.test(row.title)) errors.push({ code: "PREMATURE_NUMBERED_SEGMENT", ...row });
  if (genericStage.test(row.title)) errors.push({ code: "GENERIC_STAGE_TITLE", ...row });
  if (isTitleCaseLike(row.title)) warnings.push({ code: "ENGLISH_STYLE_TITLE_CASE", ...row });
}
for (const [title, matches] of byTitle) {
  // Same title is intentional for one uninterrupted sequence of chapters.
  const numbers = [...new Set(matches.map((row) => row.chapter))].sort((a, b) => a - b);
  const contiguous = numbers.every((number, index) => index === 0 || number === numbers[index - 1] + 1);
  const uniqueChapterRows = numbers.length === matches.length;
  if (matches.length > 1 && (!contiguous || !uniqueChapterRows)) {
    errors.push({ code: "DUPLICATE_TITLE", title, chapters: matches.map((row) => row.chapter), files: [...new Set(matches.map((row) => row.file))] });
  }
}
const orderedRows = [...rows].sort((left, right) => left.chapter - right.chapter);
const warnedPairs = new Set();
for (let index = 1; index < orderedRows.length; index += 1) {
  const previous = orderedRows[index - 1];
  const current = orderedRows[index];
  if (current.chapter !== previous.chapter + 1) continue;
  // Exact title reuse is permitted for adjacent chapters in the same story beat.
  if (key(previous.title) === key(current.title)) continue;
  const overlap = contentWordOverlap(previous.title, current.title);
  if (overlap.jaccard >= 0.5 || (overlap.shared >= 2 && overlap.containment >= 0.75)) {
    warnedPairs.add(`${previous.chapter}:${current.chapter}`);
    warnings.push({
      code: "ADJACENT_TITLE_OVERLAP",
      chapters: [previous.chapter, current.chapter],
      titles: [previous.title, current.title],
      jaccard: Number(overlap.jaccard.toFixed(4)),
      containment: Number(overlap.containment.toFixed(4)),
      sharedContentWords: overlap.shared,
      files: [...new Set([previous.file, current.file])],
    });
  }
}
const rowsBySummary = new Map();
for (const row of orderedRows) {
  const summaryKey = key(row.summary);
  if (!summaryKey) continue;
  rowsBySummary.set(summaryKey, [...(rowsBySummary.get(summaryKey) ?? []), row]);
}
for (const matches of rowsBySummary.values()) {
  if (matches.length < 2) continue;
  for (let leftIndex = 0; leftIndex < matches.length - 1; leftIndex += 1) {
    for (let rightIndex = leftIndex + 1; rightIndex < matches.length; rightIndex += 1) {
      const left = matches[leftIndex];
      const right = matches[rightIndex];
      if (right.chapter - left.chapter > 12) break;
      if (warnedPairs.has(`${left.chapter}:${right.chapter}`)) continue;
      // All chapters inside the same uninterrupted title run are one intentional multipart beat.
      if (key(left.title) === key(right.title) &&
          orderedRows.filter((row) => row.chapter >= left.chapter && row.chapter <= right.chapter)
            .every((row) => key(row.title) === key(left.title))) continue;
      const overlap = contentWordOverlap(left.title, right.title);
      if (overlap.jaccard < 0.5 && (overlap.shared < 2 || overlap.containment < 0.75)) continue;
      warnedPairs.add(`${left.chapter}:${right.chapter}`);
      warnings.push({
        code: "SAME_BEAT_TITLE_OVERLAP",
        chapters: [left.chapter, right.chapter],
        titles: [left.title, right.title],
        jaccard: Number(overlap.jaccard.toFixed(4)),
        containment: Number(overlap.containment.toFixed(4)),
        sharedContentWords: overlap.shared,
        files: [...new Set([left.file, right.file])],
      });
    }
  }
}
const openerCounts = [...byOpener.entries()].sort((a, b) => b[1] - a[1]);
const openerWarningThreshold = Math.max(12, Math.ceil(rows.length * 0.08));
for (const [opener, count] of openerCounts) {
  if (count >= openerWarningThreshold) warnings.push({ code: "REPEATED_OPENER", opener, count, ratio: Number((count / Math.max(1, rows.length)).toFixed(4)) });
}

const report = {
  ok: errors.length === 0 && warnings.length === 0,
  target: path.relative(process.cwd(), target) || ".",
  rows: rows.length,
  uniqueTitles: byTitle.size,
  errors,
  warnings,
  topOpeners: openerCounts.slice(0, 12).map(([opener, count]) => ({ opener, count })),
};
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
if (!report.ok) process.exitCode = 2;
