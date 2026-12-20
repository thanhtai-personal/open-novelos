#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const maintenanceOnly = args.includes("--maintenance-only");
const target = path.resolve(args.find((argument) => !argument.startsWith("--")) ?? ".");
const maintenancePattern = /\b(?:giữ suất|trả (?:tiền|phí)|xin (?:quyền|phép|suất)|tìm người bảo chứng|đủ (?:chuẩn|điều kiện|công huân)|chờ (?:xét|duyệt|được)|được (?:nhận|phép|chọn))\b/iu;
const movementTemplatePatterns = [
  ["OPEN_LAYER", /mở thêm một lớp của cục/iu],
  ["DIRECT_CAUSE_INSTRUCTION", /chi tiết ở chương này phải tạo nguyên nhân trực tiếp/iu],
  ["GENERIC_RESISTANCE", /lực cản đến từ|lực cản này chạm trực tiếp vào đường đi/iu],
  ["CHOICE_INSTRUCTION", /lựa chọn được đặt ra|phải thực hiện lựa chọn bằng hành động/iu],
  ["GENERIC_CLOSED_RETREAT", /quyết định này loại bỏ một đường lui/iu],
  ["GENERIC_PRICE", /là nơi lựa chọn trước bắt đầu trả giá|phần mất mát này còn hiệu lực/iu],
  ["GENERIC_RELATIONSHIP_BRIDGE", /quan hệ, năng lực hoặc thế đứng xã hội đã đổi và trở thành cầu sang/iu],
  ["GENERIC_NEXT_TITLE_BRIDGE", /không thể làm theo cách cũ; trước mắt|lựa chọn ấy lập tức dẫn tới/iu],
  ["GENERIC_CHOICE_REPLAY", /giữ nguyên việc .+ ngay cả khi không còn đường lui|trở thành hệ quả phải nhận/iu],
  ["GENERIC_COST_CARRYOVER", /khi .+ bắt đầu, phần mất mát ấy vẫn chưa được bù lại|hậu quả của việc .+ vẫn đè lên/iu],
];

function markdownFiles(input) {
  if (!fs.existsSync(input)) throw new Error(`Không tìm thấy: ${input}`);
  const stat = fs.statSync(input);
  if (stat.isFile()) return input.endsWith(".md") ? [input] : [];
  return fs.readdirSync(input, { withFileTypes: true })
    .flatMap((entry) => entry.isFile() && entry.name.endsWith(".md") ? [path.join(input, entry.name)] : [])
    .sort();
}

function normalize(value) {
  return value.normalize("NFC")
    .toLocaleLowerCase("vi-VN")
    .replace(/[“”'"!?.,:;…—–-]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

function semanticMovement(row, nextRow) {
  let value = row.movement.normalize("NFC");
  for (const title of [row.title, nextRow?.title].filter(Boolean)) {
    value = value.replace(new RegExp(escapeRegExp(title), "giu"), " ");
  }
  return normalize(value);
}

function chapterRows(file) {
  const rows = [];
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const cells = lines[index].split("|").map((cell) => cell.trim());
    if (cells.length < 7 || !/^\d{1,6}$/u.test(cells[1] ?? "")) continue;
    rows.push({
      chapter: Number(cells[1]),
      title: cells[2] ?? "",
      node: (cells[3] ?? "").replace(/`/gu, ""),
      movement: cells[5] ?? "",
      file: path.relative(process.cwd(), file),
      line: index + 1,
    });
  }
  return rows;
}

const rows = markdownFiles(target).flatMap(chapterRows).sort((left, right) => left.chapter - right.chapter);
const byMovement = new Map();
const bySemanticMovement = new Map();
const byNode = new Map();

for (let index = 0; index < rows.length; index += 1) {
  const row = rows[index];
  const movementKey = normalize(row.movement);
  if (movementKey) byMovement.set(movementKey, [...(byMovement.get(movementKey) ?? []), row]);
  const semanticMovementKey = semanticMovement(row, rows[index + 1]);
  if (semanticMovementKey) {
    bySemanticMovement.set(semanticMovementKey, [...(bySemanticMovement.get(semanticMovementKey) ?? []), row]);
  }
  byNode.set(row.node, [...(byNode.get(row.node) ?? []), row]);
}

const repeatedMovementGroups = [...byMovement.values()]
  .filter((matches) => matches.length > 1)
  .map((matches) => ({
    chapters: matches.map((row) => row.chapter),
    nodeIds: [...new Set(matches.map((row) => row.node))],
    movement: matches[0].movement,
  }));
const duplicateMovementRows = new Set(repeatedMovementGroups.flatMap((group) => group.chapters));
const repeatedSemanticMovementGroups = [...bySemanticMovement.values()]
  .filter((matches) => matches.length > 1)
  .map((matches) => ({
    chapters: matches.map((row) => row.chapter),
    nodeIds: [...new Set(matches.map((row) => row.node))],
    movement: matches[0].movement,
  }));
const duplicateSemanticMovementRows = new Set(repeatedSemanticMovementGroups.flatMap((group) => group.chapters));

let longestIdenticalRun = 0;
let currentRun = 0;
let previousMovement = null;
let longestSemanticRun = 0;
let currentSemanticRun = 0;
let previousSemanticMovement = null;
for (let index = 0; index < rows.length; index += 1) {
  const row = rows[index];
  const movement = normalize(row.movement);
  currentRun = movement && movement === previousMovement ? currentRun + 1 : 1;
  previousMovement = movement;
  longestIdenticalRun = Math.max(longestIdenticalRun, currentRun);

  const semantic = semanticMovement(row, rows[index + 1]);
  currentSemanticRun = semantic && semantic === previousSemanticMovement ? currentSemanticRun + 1 : 1;
  previousSemanticMovement = semantic;
  longestSemanticRun = Math.max(longestSemanticRun, currentSemanticRun);
}

const maintenanceGoalHits = rows
  .filter((row) => maintenancePattern.test(row.movement))
  .map(({ chapter, title, node, movement, file, line }) => ({ chapter, title, node, movement, file, line }));
const templateMovementHits = rows
  .map((row) => ({
    chapter: row.chapter,
    title: row.title,
    node: row.node,
    patterns: movementTemplatePatterns
      .filter(([, pattern]) => pattern.test(row.movement))
      .map(([code]) => code),
    file: row.file,
    line: row.line,
  }))
  .filter((row) => row.patterns.length > 0);

const nodeCoverage = [...byNode.entries()].map(([node, matches]) => ({
  node,
  chapters: matches.length,
  distinctMovements: new Set(matches.map((row) => normalize(row.movement))).size,
  repeatedRows: matches.filter((row) => duplicateMovementRows.has(row.chapter)).length,
}));

const errors = [];
if (rows.length === 0) {
  errors.push({
    code: "NO_CHAPTER_ROWS",
    target: path.relative(process.cwd(), target) || ".",
    note: "Audit không đọc được chapter card nào; không được coi tập rỗng là bằng chứng reader-pull đạt.",
  });
}
if (!maintenanceOnly && rows.length > 0 && duplicateMovementRows.size / rows.length > 0.25) {
  errors.push({
    code: "CHAPTER_TURNS_TOO_REPETITIVE",
    rows: rows.length,
    duplicateRows: duplicateMovementRows.size,
    ratio: Number((duplicateMovementRows.size / rows.length).toFixed(4)),
  });
}
if (!maintenanceOnly && longestIdenticalRun >= 3) errors.push({ code: "IDENTICAL_TURN_RUN", longestRun: longestIdenticalRun });
if (!maintenanceOnly && rows.length > 0 && duplicateSemanticMovementRows.size / rows.length > 0.25) {
  errors.push({
    code: "CHAPTER_TURNS_SEMANTICALLY_TOO_REPETITIVE",
    rows: rows.length,
    duplicateRows: duplicateSemanticMovementRows.size,
    ratio: Number((duplicateSemanticMovementRows.size / rows.length).toFixed(4)),
    note: "Đã bỏ tiêu đề chương hiện tại/kế tiếp trước khi so movement.",
  });
}
if (!maintenanceOnly && longestSemanticRun >= 3) {
  errors.push({ code: "SEMANTIC_TURN_RUN", longestRun: longestSemanticRun });
}
if (!maintenanceOnly && rows.length > 0 && templateMovementHits.length / rows.length > 0.25) {
  errors.push({
    code: "MOVEMENT_TEMPLATE_DOMINANCE",
    rows: rows.length,
    templateRows: templateMovementHits.length,
    ratio: Number((templateMovementHits.length / rows.length).toFixed(4)),
    note: "Câu khung biên tập không chứng minh một biến cố cụ thể hoặc state change.",
  });
}

const warnings = [];
if (!maintenanceOnly && duplicateMovementRows.size > 0) {
  warnings.push({
    code: "EXACT_MOVEMENT_DUPLICATES_REQUIRE_REVIEW",
    count: duplicateMovementRows.size,
    note: "Dù chưa vượt ngưỡng lỗi, mỗi thẻ trùng nguyên văn vẫn phải được tách thành biến cố hoặc state change riêng.",
  });
}
if (!maintenanceOnly && duplicateSemanticMovementRows.size > 0) {
  warnings.push({
    code: "SEMANTIC_MOVEMENT_DUPLICATES_REQUIRE_REVIEW",
    count: duplicateSemanticMovementRows.size,
    note: "Đã che tiêu đề hiện tại/kế tiếp; các thẻ còn trùng nghĩa không được dùng exact-title uniqueness để chứng minh reader-pull.",
  });
}
if (maintenanceGoalHits.length > 0) {
  warnings.push({
    code: "MAINTENANCE_GOAL_REQUIRES_MANUAL_PRESSURE_REVIEW",
    count: maintenanceGoalHits.length,
    note: "Từ khóa chỉ khoanh vùng. Đọc tay để kiểm đồng hồ, đối thủ hữu hình, mất mát và phản công chủ động.",
  });
}
if (templateMovementHits.length > 0) {
  warnings.push({
    code: "MOVEMENT_TEMPLATE_REQUIRES_MANUAL_REVIEW",
    count: templateMovementHits.length,
    note: "Đọc movement sau khi che tiêu đề; xác nhận actor, hành động, vật cản, kết quả hữu hình và carryover.",
  });
}

const report = {
  ok: errors.length === 0,
  mode: maintenanceOnly ? "maintenance-only" : "full-reader-pull",
  target: path.relative(process.cwd(), target) || ".",
  rows: rows.length,
  distinctMovements: byMovement.size,
  duplicateMovementRows: duplicateMovementRows.size,
  longestIdenticalRun,
  distinctSemanticMovements: bySemanticMovement.size,
  duplicateSemanticMovementRows: duplicateSemanticMovementRows.size,
  longestSemanticRun,
  templateMovementRows: templateMovementHits.length,
  errors,
  warnings,
  maintenanceGoalHits,
  templateMovementHits,
  repeatedMovementGroups,
  repeatedSemanticMovementGroups,
  nodeCoverage,
};

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
if (!report.ok) process.exitCode = 2;
