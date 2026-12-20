import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { executePackaging } from './creative-packaging-contract.mjs';

const ACTIVE_MANIFEST = 'state/publication/active-chapters.json';
const DEFAULT_OUTPUT = 'data/wiki/index.json';
const PUBLIC_SCHEMA_VERSION = '1.0';

function normalizePath(value) {
  return String(value ?? '').replaceAll('\\', '/').replace(/^\/+/, '');
}

function slugify(value) {
  return String(value || 'muc-wiki')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/gi, (match) => (match === 'Đ' ? 'D' : 'd'))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .replace(/-+/g, '-') || 'muc-wiki';
}

function shortHash(value) {
  return crypto.createHash('sha256').update(String(value)).digest('hex').slice(0, 7);
}

function cleanFallbackLabel(value) {
  return String(value ?? '')
    .replace(/^\d+[A-Z]?\s+/u, '')
    .replace(/^[—–:-]+\s*/u, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function readJson(file, fallback) {
  try {
    return JSON.parse(await fsp.readFile(file, 'utf8'));
  } catch {
    return fallback;
  }
}

async function writeJsonAtomic(file, value) {
  await fsp.mkdir(path.dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(temp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  await fsp.rename(temp, file);
}

async function firstMarkdownHeading(file) {
  try {
    const handle = await fsp.open(file, 'r');
    try {
      const buffer = Buffer.alloc(16 * 1024);
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
      const text = buffer.subarray(0, bytesRead).toString('utf8').normalize('NFC');
      const heading = text.match(/^#\s+(.+?)\s*$/m)?.[1]?.trim();
      return heading || null;
    } finally {
      await handle.close();
    }
  } catch {
    return null;
  }
}

function outlineOrder(graph) {
  const outlines = (graph.nodes ?? []).filter((node) => node.kind === 'outline');
  const byId = new Map(outlines.map((node) => [node.id, node]));
  const nextById = new Map();
  const incoming = new Map(outlines.map((node) => [node.id, 0]));

  for (const edge of graph.edges ?? []) {
    if (edge.kind !== 'sequence_next' || edge.scope !== 'outline') continue;
    if (!byId.has(edge.from) || !byId.has(edge.to)) continue;
    nextById.set(edge.from, edge.to);
    incoming.set(edge.to, (incoming.get(edge.to) ?? 0) + 1);
  }

  const heads = outlines
    .filter((node) => (incoming.get(node.id) ?? 0) === 0)
    .sort((left, right) => String(left.id).localeCompare(String(right.id), 'vi'));
  const ordered = [];
  const seen = new Set();

  for (const head of heads) {
    let cursor = head.id;
    while (cursor && byId.has(cursor) && !seen.has(cursor)) {
      seen.add(cursor);
      ordered.push(byId.get(cursor));
      cursor = nextById.get(cursor) ?? null;
    }
  }

  for (const node of outlines.sort((left, right) => String(left.id).localeCompare(String(right.id), 'vi'))) {
    if (!seen.has(node.id)) ordered.push(node);
  }

  return ordered;
}

function chapterNodeId(chapter) {
  return `CHAPTER-${String(Math.max(1, Math.trunc(Number(chapter) || 0))).padStart(4, '0')}`;
}

function activeProgress(activeManifest) {
  const chapters = activeManifest?.chapters && typeof activeManifest.chapters === 'object'
    ? activeManifest.chapters
    : {};
  let contiguous = 0;
  while (chapters[String(contiguous + 1)]) contiguous += 1;
  return contiguous;
}

function outlineIdsForChapter(graph, chapter) {
  const id = chapterNodeId(chapter);
  const actual = [];
  const planned = [];
  for (const edge of graph.edges ?? []) {
    if (edge.from !== id) continue;
    if (edge.kind === 'chapter_uses_outline') actual.push(edge.to);
    else if (edge.kind === 'chapter_candidate_outline') planned.push(edge.to);
  }
  const node = (graph.nodes ?? []).find((row) => row.id === id);
  const nodePlanned = Array.isArray(node?.data?.plannedOutlineNodeIds) ? node.data.plannedOutlineNodeIds : [];
  return [...new Set(actual.length ? actual : planned.length ? planned : nodePlanned.map(String))];
}

function linkedOutlineIds(graph, nodeId) {
  return [...new Set((graph.edges ?? [])
    .filter((edge) => edge.kind === 'outline_links_canon' && edge.to === nodeId)
    .map((edge) => String(edge.from)))];
}

function wikiSectionsForNode(node) {
  if (node.kind === 'character' && node.subtype !== 'character-collection') return ['characters'];
  if (node.kind === 'outline') return ['history'];
  if (node.kind === 'geography') return ['world', 'map'];
  if (node.kind === 'world' || node.kind === 'faction') return ['world'];
  if (node.kind === 'canon') {
    const source = normalizePath(node.provenance?.sourceFile);
    if (source.startsWith('canon/01-nen-tang/') || source.startsWith('canon/03-the-luc-ky-nghe/')) return ['world'];
  }
  return [];
}

function publicWikiData(node) {
  const data = node?.data && typeof node.data === 'object' ? node.data : {};
  const summary = typeof data.wikiSummary === 'string' ? data.wikiSummary.trim() : '';
  const sections = Array.isArray(data.wikiSections)
    ? data.wikiSections
      .map((row) => {
        if (!row || typeof row !== 'object') return null;
        const title = typeof row.title === 'string' ? row.title.trim() : '';
        const body = typeof row.body === 'string' ? row.body.trim() : '';
        return title && body ? { title, body } : null;
      })
      .filter(Boolean)
      .slice(0, 12)
    : [];
  const map = data.wikiMap && typeof data.wikiMap === 'object'
    ? {
        ...(Number.isFinite(Number(data.wikiMap.x)) ? { x: Number(data.wikiMap.x) } : {}),
        ...(Number.isFinite(Number(data.wikiMap.y)) ? { y: Number(data.wikiMap.y) } : {}),
        ...(typeof data.wikiMap.region === 'string' && data.wikiMap.region.trim() ? { region: data.wikiMap.region.trim() } : {}),
        ...(typeof data.wikiMap.note === 'string' && data.wikiMap.note.trim() ? { note: data.wikiMap.note.trim() } : {}),
      }
    : null;
  return { summary, sections, map: map && Object.keys(map).length ? map : null };
}

function milestoneText(node, outline) {
  const data = outline?.data && typeof outline.data === 'object' ? outline.data : {};
  if (node.kind === 'character') {
    return String(data.relationshipMovement ?? data.arcRole ?? '').trim();
  }
  if (node.kind === 'geography' || node.kind === 'world' || node.kind === 'faction') {
    return String(data.worldMovement ?? data.endState ?? data.arcRole ?? '').trim();
  }
  if (node.kind === 'canon') {
    return String(data.worldMovement ?? data.capabilityMovement ?? data.arcRole ?? '').trim();
  }
  if (node.kind === 'outline') {
    return String(data.endState ?? data.arcRole ?? '').trim();
  }
  return '';
}

function publicKind(node) {
  if (node.kind === 'outline') return 'history';
  if (node.kind === 'character') return 'character';
  if (node.kind === 'geography') return 'geography';
  if (node.kind === 'faction') return 'faction';
  if (node.kind === 'world') return 'world';
  return 'worldbuilding';
}

function isEligibleNode(node, linkedOutlines) {
  const sections = wikiSectionsForNode(node);
  if (!sections.length) return false;
  if (node.kind === 'outline') return true;
  return linkedOutlines.length > 0;
}

function currentArcState(graph, orderedOutlines, contiguousChapter) {
  if (!contiguousChapter || !orderedOutlines.length) {
    return { currentArc: null, currentArcIndex: -1, revealThroughIndex: -1, finalArcCompleted: false };
  }
  const indexById = new Map(orderedOutlines.map((node, index) => [node.id, index]));
  const currentIds = outlineIdsForChapter(graph, contiguousChapter).filter((id) => indexById.has(id));
  if (!currentIds.length) {
    return { currentArc: null, currentArcIndex: -1, revealThroughIndex: -1, finalArcCompleted: false };
  }
  const currentArcIndex = Math.max(...currentIds.map((id) => indexById.get(id)));
  const currentArc = orderedOutlines[currentArcIndex] ?? null;
  const finalArcIndex = orderedOutlines.length - 1;
  let finalArcCompleted = false;

  if (currentArcIndex === finalArcIndex && currentArc) {
    const plannedChapters = [];
    for (const edge of graph.edges ?? []) {
      if (!['chapter_candidate_outline', 'chapter_uses_outline'].includes(edge.kind) || edge.to !== currentArc.id) continue;
      const chapter = Number(String(edge.from).match(/^CHAPTER-(\d+)$/)?.[1] ?? 0);
      if (chapter > 0) plannedChapters.push(chapter);
    }
    const maxPlannedChapter = plannedChapters.length ? Math.max(...plannedChapters) : 0;
    finalArcCompleted = maxPlannedChapter > 0 && contiguousChapter >= maxPlannedChapter;
  }

  return {
    currentArc,
    currentArcIndex,
    revealThroughIndex: finalArcCompleted ? currentArcIndex + 1 : currentArcIndex,
    finalArcCompleted,
  };
}

function relatedUnlockedItems(graph, node, unlockedByGraphId) {
  const related = new Map();
  for (const edge of graph.edges ?? []) {
    if (!['character_member_of_faction', 'character_affiliated_with_faction', 'faction_part_of'].includes(edge.kind)) continue;
    let otherId = null;
    if (edge.from === node.id) otherId = edge.to;
    else if (edge.to === node.id) otherId = edge.from;
    if (!otherId) continue;
    const item = unlockedByGraphId.get(otherId);
    if (item) related.set(item.slug, { slug: item.slug, title: item.title, kind: item.kind });
  }
  return [...related.values()].slice(0, 12);
}

export async function buildPublicWikiProjection({
  root,
  runtimeRoot = '.novelos',
  websiteRoot = 'web',
  graph,
} = {}) {
  if (!root || !graph || !Array.isArray(graph.nodes) || !Array.isArray(graph.edges)) return null;
  const projectRoot = path.resolve(root);
  const publicRoot = path.join(projectRoot, websiteRoot);
  if (!fs.existsSync(publicRoot)) return null;

  const activeManifest = await readJson(path.join(projectRoot, runtimeRoot, ACTIVE_MANIFEST), { chapters: {} });
  const contiguousActiveChapter = activeProgress(activeManifest);
  const orderedOutlines = outlineOrder(graph);
  const indexByOutline = new Map(orderedOutlines.map((node, index) => [node.id, index]));
  const outlineById = new Map(orderedOutlines.map((node) => [node.id, node]));
  const progress = currentArcState(graph, orderedOutlines, contiguousActiveChapter);
  const titleCache = new Map();

  async function titleFor(node) {
    if (titleCache.has(node.id)) return titleCache.get(node.id);
    let title = '';
    const source = normalizePath(node.provenance?.sourceFile);
    if (source && String(node.id).startsWith('SRC--')) {
      title = await firstMarkdownHeading(path.join(projectRoot, source)) ?? '';
    }
    if (!title) title = String(node.label ?? node.data?.title ?? node.id).trim();
    title = cleanFallbackLabel(title) || 'Mục wiki';
    titleCache.set(node.id, title);
    return title;
  }

  const candidates = [];
  for (const node of graph.nodes) {
    const linkedOutlines = node.kind === 'outline' ? [node.id] : linkedOutlineIds(graph, node.id);
    if (!isEligibleNode(node, linkedOutlines)) continue;
    const linkedIndices = linkedOutlines.map((id) => indexByOutline.get(id)).filter(Number.isInteger);
    if (!linkedIndices.length) continue;
    const firstArcIndex = Math.min(...linkedIndices);
    const unlocked = firstArcIndex < progress.revealThroughIndex;
    const title = await titleFor(node);
    candidates.push({
      graphId: node.id,
      node,
      title,
      slugBase: slugify(title),
      sections: wikiSectionsForNode(node),
      linkedOutlines,
      firstArcIndex,
      unlocked,
    });
  }

  const slugCounts = new Map();
  for (const item of candidates) slugCounts.set(item.slugBase, (slugCounts.get(item.slugBase) ?? 0) + 1);
  for (const item of candidates) {
    item.slug = slugCounts.get(item.slugBase) > 1 ? `${item.slugBase}-${shortHash(item.graphId)}` : item.slugBase;
  }

  const unlockedByGraphId = new Map(candidates.filter((item) => item.unlocked).map((item) => [item.graphId, item]));
  const publicItems = [];

  for (const item of candidates) {
    const base = {
      slug: item.slug,
      title: item.title,
      kind: publicKind(item.node),
      sections: item.sections,
      locked: !item.unlocked,
    };
    if (!item.unlocked) {
      publicItems.push(base);
      continue;
    }

    const visibleOutlines = item.linkedOutlines
      .map((id) => ({ outline: outlineById.get(id), index: indexByOutline.get(id) }))
      .filter((row) => row.outline && Number.isInteger(row.index) && row.index < progress.revealThroughIndex)
      .sort((left, right) => left.index - right.index);
    const milestones = visibleOutlines
      .map(({ outline }) => {
        const text = milestoneText(item.node, outline);
        return text ? { arc: String(outline.label ?? outline.id), text } : null;
      })
      .filter(Boolean)
      .slice(0, 16);
    const explicit = publicWikiData(item.node);
    const summary = explicit.summary || milestones[0]?.text || `Mục này đã được công khai qua ${milestones.length || 1} chặng truyện đã phát hành.`;
    const related = relatedUnlockedItems(graph, item.node, unlockedByGraphId);

    publicItems.push({
      ...base,
      summary,
      ...(explicit.sections.length ? { detailSections: explicit.sections } : {}),
      ...(milestones.length ? { milestones } : {}),
      ...(related.length ? { related } : {}),
      ...(explicit.map ? { map: explicit.map } : {}),
    });
  }

  const candidateBySlug = new Map(candidates.map((item) => [item.slug, item]));
  publicItems.sort((left, right) => {
    const sectionOrder = { characters: 0, world: 1, map: 2, history: 3 };
    const leftOrder = Math.min(...left.sections.map((section) => sectionOrder[section] ?? 9));
    const rightOrder = Math.min(...right.sections.map((section) => sectionOrder[section] ?? 9));
    if (leftOrder !== rightOrder) return leftOrder - rightOrder;
    if (left.sections.includes('history') && right.sections.includes('history')) {
      const leftArc = candidateBySlug.get(left.slug)?.firstArcIndex ?? Number.MAX_SAFE_INTEGER;
      const rightArc = candidateBySlug.get(right.slug)?.firstArcIndex ?? Number.MAX_SAFE_INTEGER;
      if (leftArc !== rightArc) return leftArc - rightArc;
    }
    return left.title.localeCompare(right.title, 'vi');
  });

  const output = {
    schemaVersion: PUBLIC_SCHEMA_VERSION,
    generatedAt: new Date().toISOString(),
    progress: {
      contiguousActiveChapter,
      currentArcTitle: progress.currentArc ? String(progress.currentArc.label ?? '') : null,
      unlockedCount: publicItems.filter((item) => !item.locked).length,
      totalCount: publicItems.length,
    },
    items: publicItems,
  };
  return output;
}

export async function writePublicWikiProjection(options = {}) {
  const output = await buildPublicWikiProjection(options);
  if (!output) return null;
  const target = path.join(path.resolve(options.root), options.websiteRoot ?? 'web', DEFAULT_OUTPUT);
  const sourceProseVersion=String(options.sourceProseVersion??options.graph?.fingerprint??options.graph?.generatedAt??'projection-source');
  const packaged=await executePackaging({
    mode:options.mode??'PUBLISH_PACKAGE',
    target:{type:'PUBLIC_WIKI',id:normalizePath(path.relative(path.resolve(options.root),target))},
    sourceProseVersion,
    currentProseVersion:String(options.currentProseVersion??sourceProseVersion),
    events:options.events??[],
    projection:output,
    semanticMutation:false,
    runtimeOwnedSystemProjection:true,
    persist:async(payload)=>writeJsonAtomic(target,payload.projection),
  });
  return {
    file: normalizePath(path.relative(path.resolve(options.root), target)),
    mode:packaged.mode,
    persisted:packaged.persisted,
    unlockedCount: output.progress.unlockedCount,
    totalCount: output.progress.totalCount,
    contiguousActiveChapter: output.progress.contiguousActiveChapter,
  };
}
