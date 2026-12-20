import fs from 'node:fs';
import path from 'node:path';
import { RUNTIME, ensureDir, nowIso, rel, safeResolve, writeJson } from '@novelos/root/engine/lib/core.mjs';
import { parseSourceSemantics } from '@novelos/root/shared/story-markdown/story-markdown-structure.mjs';
import {
  buildOutlineLinkedListProjection,
  parseCharacterGraphRelationsFromSource,
  parseFactionNodesFromSource,
  parseForeshadowNodesFromSource,
  parseOutlineNodesFromSource
} from '@novelos/root/engine/lib/story-graph-runtime.mjs';

export const STRUCTURE_ROOT = path.join(RUNTIME, 'state', 'structure');
export const STRUCTURE_HEALTH_FILE = path.join(STRUCTURE_ROOT, 'health.json');
export const STRUCTURE_QUARANTINE_FILE = path.join(STRUCTURE_ROOT, 'quarantine.json');

function normalize(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[*_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanCell(value) {
  return String(value ?? '')
    .trim()
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/^`|`$/g, '')
    .trim();
}

function tableCells(line) {
  if (!/^\s*\|/.test(line)) return [];
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cleanCell(cell.replace(/\\\|/g, '|')));
}

function headerIndex(headers, patterns) {
  return headers.findIndex((header) => patterns.some((pattern) => pattern.test(normalize(header))));
}

function chapterFromCell(value) {
  const match = String(value ?? '').match(/(?:chuong\s*)?(\d{1,5})/i);
  return match ? Number(match[1]) : 0;
}

function titleFromCombinedCell(value) {
  const text = cleanCell(value);
  const match = text.match(/(?:chuong\s*)?\d{1,5}\s*[—–:-]\s*(.+)$/i);
  return match ? cleanCell(match[1]) : '';
}

function markdownLinks(value) {
  return [...String(value ?? '').matchAll(/\[[^\]]+\]\(([^)]+\.md)(?:#[^)]+)?\)/gi)].map((match) => match[1].trim());
}

function resolveRelativeLink(source, target) {
  if (!target || /^(?:https?:|mailto:|#)/i.test(target)) return null;
  let decoded = target;
  try { decoded = decodeURIComponent(target); } catch { decoded = target; }
  const normalized = decoded.replaceAll('\\', '/');
  if (normalized.startsWith('/')) return normalized.replace(/^\/+/, '');
  return path.posix.normalize(path.posix.join(path.posix.dirname(source), normalized));
}

function parseChapterTable(relative, lines) {
  const cards = [];
  for (let index = 0; index < lines.length - 1; index += 1) {
    const headers = tableCells(lines[index]);
    if (!headers.length) continue;
    const normalizedHeaders = headers.map(normalize);
    const chapterIndex = headerIndex(headers, [/^chuong$/, /^chapter$/, /^stt$/]);
    const titleIndex = headerIndex(headers, [/tieu de/, /^title$/]);
    const looksLikeChapterTable = chapterIndex >= 0 && (titleIndex >= 0 || normalizedHeaders.some((value) => /pov|dien bien|tom tat|huong chuong/.test(value)));
    if (!looksLikeChapterTable) continue;
    if (!/^\s*\|?\s*:?-{3,}/.test(lines[index + 1] ?? '')) continue;

    const povIndex = headerIndex(headers, [/pov/, /truong canh/, /goc nhin/]);
    const plotIndex = headerIndex(headers, [/dien bien/, /tom tat/, /huong chuong/, /noi dung/, /plot/, /muc tieu/]);
    const endingIndex = headerIndex(headers, [/diem ket/, /ket chuong/, /ending/, /hook/]);
    const constraintsIndex = headerIndex(headers, [/rang buoc/, /constraints?/, /khoa nang luc/, /tranh/]);
    const detailIndex = headerIndex(headers, [/chi tiet/, /detail/]);
    const outlineIndex = headerIndex(headers, [/node dan y/, /outline node/, /^outline$/]);

    for (let rowIndex = index + 2; rowIndex < lines.length; rowIndex += 1) {
      const line = lines[rowIndex];
      if (!/^\s*\|/.test(line)) break;
      if (/^\s*\|?\s*:?-{3,}/.test(line)) continue;
      const cells = tableCells(line);
      const chapter = chapterFromCell(cells[chapterIndex]);
      if (!chapter) continue;
      const combinedTitle = titleFromCombinedCell(cells[chapterIndex]);
      const title = cleanCell(titleIndex >= 0 ? cells[titleIndex] : combinedTitle) || combinedTitle || `Chương ${chapter}`;
      const plot = cleanCell(plotIndex >= 0 ? cells[plotIndex] : '');
      const detailLinks = markdownLinks(detailIndex >= 0 ? cells[detailIndex] : '').map((target) => resolveRelativeLink(relative, target)).filter(Boolean);
      const outlineNodeIds = (outlineIndex >= 0 ? String(cells[outlineIndex] ?? '') : '')
        .split(/[,;\s]+/).map((value) => cleanCell(value)).filter((value) => /^[A-Za-z][A-Za-z0-9._-]*$/.test(value));
      cards.push({
        chapter,
        title,
        file: relative,
        line: rowIndex + 1,
        pov: cleanCell(povIndex >= 0 ? cells[povIndex] : ''),
        plot,
        summary: plot,
        ending: cleanCell(endingIndex >= 0 ? cells[endingIndex] : ''),
        constraints: cleanCell(constraintsIndex >= 0 ? cells[constraintsIndex] : ''),
        detailLinks,
        outlineNodeIds,
        sourceKind: 'chapter-table',
        detailLevel: 1,
        raw: line,
      });
    }
  }
  return cards;
}

function parseLegacyCombinedRows(relative, lines) {
  const rows = [];
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const match = line.match(/^\s*\|\s*\*\*(\d{1,5})\s+[—–-]\s+([^*|]+)\*\*\s*\|/);
    if (!match) continue;
    const cells = tableCells(line);
    rows.push({
      chapter: Number(match[1]),
      title: cleanCell(match[2]),
      file: relative,
      line: index + 1,
      pov: cleanCell(cells[1] ?? ''),
      plot: cleanCell(cells[2] ?? ''),
      summary: cleanCell(cells[2] ?? ''),
      ending: cleanCell(cells[3] ?? ''),
      constraints: cleanCell(cells[4] ?? ''),
      detailLinks: markdownLinks(line).map((target) => resolveRelativeLink(relative, target)).filter(Boolean),
      outlineNodeIds: [],
      sourceKind: 'chapter-table-legacy',
      detailLevel: 1,
      raw: line,
    });
  }
  return rows;
}

function labelValue(block, labels) {
  const lines = block.split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^\s*(?:[-*]\s*)?(?:\*\*)?([^:*]+)(?:\*\*)?\s*:\s*(.+)$/);
    if (!match) continue;
    const key = normalize(match[1]);
    if (labels.some((label) => key.includes(label))) return cleanCell(match[2]);
  }
  return '';
}

function parseChapterHeadings(relative, content) {
  const matches = [...content.matchAll(/^(#{2,5})\s+(?:Chương\s*)?(\d{1,5})\s*[—–:-]\s*(.+?)\s*$/gimu)];
  const cards = [];
  for (let index = 0; index < matches.length; index += 1) {
    const match = matches[index];
    const start = (match.index ?? 0) + match[0].length;
    const end = matches[index + 1]?.index ?? content.length;
    const block = content.slice(start, end).trim();
    const chapter = Number(match[2]);
    const summary = labelValue(block, ['tom tat', 'huong chuong', 'dien bien', 'muc tieu', 'noi dung']) || block.split(/\n\s*\n/)[0]?.replace(/^[-*]\s*/gm, '').trim().slice(0, 2400) || '';
    const before = content.slice(0, match.index ?? 0);
    cards.push({
      chapter,
      title: cleanCell(match[3]),
      file: relative,
      line: before.split(/\r?\n/).length,
      pov: labelValue(block, ['pov', 'goc nhin', 'truong canh']),
      plot: summary,
      summary,
      ending: labelValue(block, ['diem ket', 'ket chuong', 'ending', 'hook']),
      constraints: labelValue(block, ['rang buoc', 'khoa nang luc', 'tranh']),
      detailLinks: markdownLinks(block).map((target) => resolveRelativeLink(relative, target)).filter(Boolean),
      outlineNodeIds: labelValue(block, ['node dan y','outline node','outline']).split(/[,;\s]+/).map(cleanCell).filter((value)=>/^[A-Za-z][A-Za-z0-9._-]*$/.test(value)),
      sourceKind: 'chapter-detail',
      detailLevel: 2,
      raw: match[0],
    });
  }
  return cards;
}

export function parseChapterCardsFromSource(relative, content) {
  if (
    !relative.startsWith('canon/06-danh-sach-chuong/') ||
    !isCurrentStructuredSource(relative, content)
  ) return [];
  const lines = String(content ?? '').split(/\r?\n/);
  const candidates = [
    ...parseChapterTable(relative, lines),
    ...parseLegacyCombinedRows(relative, lines),
    ...parseChapterHeadings(relative, content),
  ];
  const byChapter = new Map();
  for (const card of candidates) {
    const previous = byChapter.get(card.chapter);
    if (!previous || Number(card.detailLevel ?? 0) > Number(previous.detailLevel ?? 0)) byChapter.set(card.chapter, card);
  }
  return [...byChapter.values()].sort((a, b) => a.chapter - b.chapter);
}

function artifactKind(relative, content) {
  if (relative.startsWith('canon/07-phuc-but/')) return 'foreshadow';
  if (relative.startsWith('canon/06-danh-sach-chuong/')) {
    if (relative.includes('/chi-tiet/') || /^(?:#{2,5})\s+(?:Chương\s*)?\d{1,5}\s*[—–:-]/gimu.test(content)) return 'chapter-detail';
    if (/\/README\.md$/i.test(`/${relative}`) || /\/000_/i.test(`/${relative}`)) return 'chapter-governance';
    if (/##\s+Danh sách chương/i.test(content)) return 'chapter-list';
    return 'chapter-list-support';
  }
  if (relative.startsWith('canon/05-dan-y/')) return 'outline';
  if (relative.startsWith('canon/')) return 'canon';
  if (relative.startsWith('characters/')) return 'character';
  if (relative.startsWith('ideas/')) return 'idea';
  if (/^manuscript\/(?:raw|drafts|ready)\/README\.md$/i.test(relative)) return 'prose-guide';
  if (/^manuscript\/(?:raw|drafts|ready)\//.test(relative)) return 'prose';
  if (/^publishing\//.test(relative)) return 'publishing';
  if (/^(?:AGENTS|README)\.md$/i.test(relative) || relative.startsWith('skills/')
    || relative === 'DEMO_STORY_MASTER_SOURCE_FIRST_PROMPT.md' || relative === 'master-promp.md'
    || relative.startsWith('.agents/skills/')) return 'governance';
  return 'supporting';
}

function proseChapter(relative, content) {
  const fileChapter = Number(path.posix.basename(relative).match(/(?:Chuong-|chapter[-_]?)(\d+)/i)?.[1] ?? 0);
  const headingChapter = Number(String(content).match(/^#\s+Chương\s+(\d+)/mi)?.[1] ?? 0);
  return { fileChapter, headingChapter };
}

export function analyzeStructuredSource(relative, content) {
  const kind = artifactKind(relative, content);
  const current = isCurrentStructuredSource(relative, content);
  const cards = current ? parseChapterCardsFromSource(relative, content) : [];
  const outlineNodes = current ? parseOutlineNodesFromSource(relative, content) : [];
  const foreshadowNodes = current ? parseForeshadowNodesFromSource(relative, content) : [];
  const factionNodes = current ? parseFactionNodesFromSource(relative, content) : [];
  const characterGraph = current
    ? parseCharacterGraphRelationsFromSource(relative, content)
    : { nodes: [], edges: [] };
  const issues = [];
  const warnings = [];
  const links = markdownLinks(content).map((target) => resolveRelativeLink(relative, target)).filter(Boolean);
  const h1 = /^#\s+\S+/m.test(content);

  if (kind === 'chapter-list' && cards.length === 0) issues.push('Có khối “Danh sách chương” nhưng không parse được chapter card nào.');
  if (kind === 'chapter-detail' && cards.length === 0) issues.push('File chi tiết chương không có heading/table chương theo contract NovelOS.');
  if (['outline', 'canon', 'character', 'foreshadow'].includes(kind) && !h1) warnings.push('Thiếu H1; vẫn index text nhưng cấu trúc điều hướng yếu.');
  if (kind === 'outline' && content.includes('[OUTLINE-NODE:') && outlineNodes.length === 0) issues.push('Có marker OUTLINE-NODE nhưng parser không đọc được node nào.');
  if (relative.startsWith('canon/07-phuc-but/') && content.includes('[FORESHADOW-NODE:') && foreshadowNodes.length === 0) issues.push('Có marker FORESHADOW-NODE nhưng parser không đọc được node nào.');
  if (kind === 'prose') {
    const prose = proseChapter(relative, content);
    if (!prose.fileChapter) issues.push('Tên file prose không chứa số chương theo convention Chuong-N/chapter-N.');
    if (!prose.headingChapter) issues.push('Prose thiếu heading “# Chương N - ...”.');
    if (prose.fileChapter && prose.headingChapter && prose.fileChapter !== prose.headingChapter) issues.push(`Số chương trong tên file (${prose.fileChapter}) không khớp heading (${prose.headingChapter}).`);
    const name=path.posix.basename(relative);
    if (relative.startsWith('manuscript/raw/') && !/(?:--|-)\d{2,3}\.md$/i.test(name)) warnings.push('Raw phải có suffix segment -01 hoặc --01, -02/--02... để Codex/NovelOS ghép đúng thứ tự; NovelOS tạo mới theo dạng --NN.');
    if (relative.startsWith('manuscript/drafts/') && /(?:--|-)\d{2,3}\.md$/i.test(name)) warnings.push('Draft là một working copy/chapter; không dùng suffix segment --01/--02 cho Draft.');
    if (relative.startsWith('manuscript/ready/') && !/--ready-\d{3,}\.md$/i.test(name)) issues.push('Ready for read phải có suffix --ready-NNN.md.');
  }

  const status = issues.length ? 'quarantined' : warnings.length ? 'partial' : 'healthy';
  return { path: relative, kind, current, status, cards, outlineNodes, foreshadowNodes, factionNodes, characterGraph, links, issues, warnings };
}

export function isCurrentStructuredSource(relative, content) {
  const normalized = String(relative ?? '').replaceAll('\\', '/').toLowerCase();
  if (
    /^canon\/05-dan-y\/(?:.*\/)?bug_base\.md$/u.test(normalized) ||
    /^canon\/06-danh-sach-chuong\/(?:.*\/)?readme\.md$/u.test(normalized)
  ) {
    return false;
  }
  return isCurrentRetrievalSource(relative, content);
}

export function isCurrentRetrievalSource(relative, content) {
  const normalized = String(relative ?? '').replaceAll('\\', '/').toLowerCase();
  if (/^canon\/06-danh-sach-chuong\/(?:.*\/)?readme\.md$/u.test(normalized)) {
    return false;
  }
  const title = String(content ?? '').match(/^#\s+(.+)$/mu)?.[1]?.trim() || '';
  return parseSourceSemantics(String(content ?? ''), title).isCurrent;
}

function dedupeCards(rows) {
  const grouped = new Map();
  for (const row of rows) {
    const group = grouped.get(row.chapter) ?? [];
    group.push(row);
    grouped.set(row.chapter, group);
  }
  const cards = [];
  const duplicates = [];
  for (const [chapter, group] of grouped) {
    const sorted = [...group].sort((a, b) => Number(b.detailLevel ?? 0) - Number(a.detailLevel ?? 0) || a.file.localeCompare(b.file, 'vi'));
    cards.push(sorted[0]);
    if (group.length > 1) duplicates.push({ chapter, selected: sorted[0].file, candidates: sorted.map((item) => ({ path: item.file, line: item.line, detailLevel: item.detailLevel, sourceKind: item.sourceKind })) });
  }
  return { cards: cards.sort((a, b) => a.chapter - b.chapter), duplicates };
}

export async function persistStructureHealth(analyses, rawCards) {
  await ensureDir(STRUCTURE_ROOT);
  const sourcePaths = new Set(analyses.map((row) => row.path));
  const outlineNodes = analyses.flatMap((row) => row.outlineNodes ?? []);
  const foreshadowNodes = analyses.flatMap((row) => row.foreshadowNodes ?? []);
  const outlineProjection = buildOutlineLinkedListProjection(outlineNodes, analyses);
  const outlineNodeById = new Map(outlineNodes.map((node) => [node.id, node]));
  const outlineIssuesBySource = new Map();
  for (const issue of outlineProjection.issues ?? []) {
    const source = outlineNodeById.get(issue.nodeId)?.sourceFile;
    if (!source) continue;
    const rows = outlineIssuesBySource.get(source) ?? [];
    rows.push(issue);
    outlineIssuesBySource.set(source, rows);
  }
  const brokenReferences = [];
  const brokenSeen = new Set();
  for (const row of analyses) {
    if (!['chapter-list','chapter-detail','chapter-list-support','chapter-governance','outline'].includes(row.kind)) continue;
    for (const target of row.links ?? []) {
      const key = `${row.path}=>${target}`;
      if (brokenSeen.has(key)) continue;
      if (target?.endsWith('.md') && !sourcePaths.has(target) && !fs.existsSync(safeResolve(target))) {
        brokenSeen.add(key);
        brokenReferences.push({ source: row.path, target, reason: 'missing-target' });
      }
    }
  }

  const { cards, duplicates } = dedupeCards(rawCards);
  const healthRows = analyses.map((row) => {
    const broken = brokenReferences.filter((item) => item.source === row.path);
    const outlineIssues = outlineIssuesBySource.get(row.path) ?? [];
    const status = row.status === 'quarantined' ? 'quarantined' : (broken.length || outlineIssues.length) ? 'partial' : row.status;
    return {
      path: row.path,
      kind: row.kind,
      status,
      current: row.current !== false,
      parsedChapterCards: row.cards.length,
      parsedOutlineNodes: (row.outlineNodes ?? []).length,
      parsedForeshadowNodes: (row.foreshadowNodes ?? []).length,
      issues: row.issues,
      warnings: [
        ...row.warnings,
        ...broken.map((item) => `Link Markdown không tồn tại: ${item.target}`),
        ...outlineIssues.map((item) => `Outline linked list ${item.nodeId}: ${item.message}`),
      ],
    };
  });
  const draftByChapter = new Map();
  for (const row of healthRows.filter((item)=>item.path.startsWith('manuscript/drafts/') && item.kind==='prose')) {
    const chapter=Number(path.posix.basename(row.path).match(/(?:Chuong-|chapter[-_]?)(\d+)/i)?.[1]??0);
    if (!chapter) continue;
    const group=draftByChapter.get(chapter)??[]; group.push(row.path); draftByChapter.set(chapter,group);
  }
  const duplicateDrafts=[...draftByChapter.entries()].filter(([,paths])=>paths.length>1).map(([chapter,paths])=>({chapter,paths,reason:'multiple-working-drafts'}));
  for (const duplicate of duplicateDrafts) {
    for (const target of healthRows.filter((row)=>duplicate.paths.includes(row.path))) {
      if (target.status==='healthy') target.status='partial';
      target.warnings.push(`Chương ${duplicate.chapter} có ${duplicate.paths.length} Draft; contract chỉ cho phép một Draft đang chỉnh.`);
    }
  }
  const quarantined = healthRows.filter((row) => row.status === 'quarantined');
  const partial = healthRows.filter((row) => row.status === 'partial');
  const healthy = healthRows.filter((row) => row.status === 'healthy');
  const report = {
    schemaVersion: '1.0',
    generatedAt: nowIso(),
    status: quarantined.length ? 'error' : partial.length || brokenReferences.length || duplicates.length ? 'warning' : 'healthy',
    counts: { files: healthRows.length, healthy: healthy.length, partial: partial.length, quarantined: quarantined.length, chapterCards: cards.length, outlineNodes: outlineNodes.length, foreshadowNodes: foreshadowNodes.length, outlineGraphIssues: outlineProjection.issues.length, duplicateChapters: duplicates.length, brokenReferences: brokenReferences.length, duplicateDrafts: duplicateDrafts.length },
    rows: healthRows,
    duplicateChapters: duplicates,
    duplicateDrafts,
    brokenReferences,
  };
  const quarantine = {
    schemaVersion: '1.0',
    generatedAt: report.generatedAt,
    policy: 'Source gốc luôn được giữ nguyên. “Quarantine” chỉ loại artifact khỏi structured projection; text vẫn còn trên filesystem để người dùng/Codex sửa.',
    rows: quarantined.map((row) => ({ ...row, disposition: 'preserved-source', recoverBy: 'Sửa cấu trúc file theo Source Structure Contract rồi chạy `npm run novel -- health` hoặc `sync --force`.' })),
  };
  await writeJson(STRUCTURE_HEALTH_FILE, report);
  await writeJson(STRUCTURE_QUARANTINE_FILE, quarantine);
  return { report, quarantine, chapterCards: cards };
}

export async function sourceStructureStatus() {
  if (!fs.existsSync(STRUCTURE_HEALTH_FILE)) return { schemaVersion: '1.0', generatedAt: null, status: 'unknown', counts: { files: 0, healthy: 0, partial: 0, quarantined: 0, chapterCards: 0, outlineNodes: 0, outlineGraphIssues: 0, duplicateChapters: 0, brokenReferences: 0, duplicateDrafts: 0 }, rows: [], duplicateChapters: [], duplicateDrafts: [], brokenReferences: [] };
  const text = await import('node:fs/promises').then((module) => module.readFile(STRUCTURE_HEALTH_FILE, 'utf8'));
  return JSON.parse(text);
}
