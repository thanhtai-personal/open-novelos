import fs from 'node:fs';
import path from 'node:path';
import {
  RUNTIME, ensureDir, nowIso, readJson, rel, writeJson
} from '@novelos/root/engine/lib/core.mjs';
import {
  inheritedOutlineCanonNodeIds, outlineGraphStatus, sourceRefsForCanonNodeIds, storyGraphStatus
} from '@novelos/root/engine/lib/story-graph-runtime.mjs';

const CHAPTER_PLAN_ROOT = path.join(RUNTIME, 'plans', 'chapters');
const KNOWLEDGE_MANIFEST = path.join(RUNTIME, 'state', 'knowledge', 'manifest.json');

function chapterKey(chapter) {
  const value = Number(chapter);
  if (!Number.isInteger(value) || value < 1) throw new Error(`Số chương không hợp lệ: ${chapter}`);
  return `chapter-${String(value).padStart(4, '0')}`;
}

export function chapterPlanPaths(chapter) {
  const key = chapterKey(chapter);
  return {
    proposal: path.join(CHAPTER_PLAN_ROOT, `${key}.proposal.json`),
    approved: path.join(CHAPTER_PLAN_ROOT, `${key}.approved.json`),
  };
}

export async function readChapterPlanState(chapter) {
  const files = chapterPlanPaths(chapter);
  const approved = fs.existsSync(files.approved) ? await readJson(files.approved) : null;
  const proposal = fs.existsSync(files.proposal) ? await readJson(files.proposal) : null;
  return {
    chapter: Number(chapter),
    status: approved ? 'approved' : proposal ? 'proposal' : 'missing',
    proposal,
    approved,
    proposalFile: proposal ? rel(files.proposal) : null,
    approvedFile: approved ? rel(files.approved) : null,
  };
}

export async function saveChapterPlanProposal({ chapter, plan, knowledgeVersion = null, instruction = '', sourceTaskId = null }) {
  const files = chapterPlanPaths(chapter);
  await ensureDir(CHAPTER_PLAN_ROOT);
  let outlineNodeIds = Array.isArray(plan.outlineNodeIds) ? [...new Set(plan.outlineNodeIds.map(String).filter(Boolean))] : [];
  const workflowWarnings = [];
  if (!outlineNodeIds.length) workflowWarnings.push('Kế hoạch chương không bind outline node; chương có thể chạy ở freeform/source-grounded mode.');
  if (outlineNodeIds.length > 2) workflowWarnings.push('Kế hoạch chương bind hơn hai outline node; nên rà lại phạm vi chapter nhưng không chặn.');
  const [outlineGraph,graph] = await Promise.all([outlineGraphStatus(),storyGraphStatus()]);
  const byId = new Map((outlineGraph.nodes ?? []).map((node)=>[String(node.id),node]));
  for (const id of outlineNodeIds) {
    const node = byId.get(id);
    if (!node) workflowWarnings.push(`Kế hoạch chương trỏ tới outline node không tồn tại: ${id}; node này sẽ không được dùng làm provenance.`);
    else if (!node.readyForChapterization) workflowWarnings.push(`Outline node ${id} chưa READY_FOR_CHAPTERIZATION; đây chỉ là readiness warning.`);
  }
  outlineNodeIds = outlineNodeIds.filter((id)=>byId.has(id));
  if (outlineNodeIds.length === 2 && byId.get(outlineNodeIds[0])?.nextId !== outlineNodeIds[1]) {
    workflowWarnings.push(`Hai outline node của chapter plan không liền kề: ${outlineNodeIds[0]} → ${outlineNodeIds[1]}; cho phép tiếp tục theo chỉ thị tác giả.`);
  }
  const canonNodeIds = inheritedOutlineCanonNodeIds(graph,outlineNodeIds);
  const sourceRefs = sourceRefsForCanonNodeIds(graph,canonNodeIds);
  const payload = {
    schemaVersion: '1.0',
    kind: 'chapter-plan',
    status: 'proposal',
    chapter: Number(chapter),
    title: String(plan.title ?? '').trim(),
    pov: String(plan.pov ?? '').trim(),
    summary: String(plan.summary ?? plan.purpose ?? '').trim(),
    purpose: String(plan.purpose ?? plan.summary ?? '').trim(),
    beats: Array.isArray(plan.beats) ? plan.beats.map(String).filter(Boolean) : [],
    ending: String(plan.ending ?? '').trim(),
    constraints: Array.isArray(plan.constraints) ? plan.constraints.map(String).filter(Boolean) : [],
    continuityChecks: Array.isArray(plan.continuityChecks) ? plan.continuityChecks.map(String).filter(Boolean) : [],
    avoid: Array.isArray(plan.avoid) ? plan.avoid.map(String).filter(Boolean) : [],
    outlineNodeIds,
    canonNodeIds,
    sourceRefs,
    workflowWarnings,
    authorInstruction: String(instruction ?? '').trim(),
    knowledgeVersion,
    sourceTaskId,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
  if (!payload.title) throw new Error('Kế hoạch chương thiếu tiêu đề.');
  if (!payload.summary && !payload.purpose && payload.beats.length === 0) throw new Error('Kế hoạch chương cần ít nhất tóm tắt/hướng chương hoặc nhịp diễn biến.');
  await writeJson(files.proposal, payload);
  return { ...payload, file: rel(files.proposal) };
}

export async function approveChapterPlan({ chapter }) {
  const files = chapterPlanPaths(chapter);
  if (!fs.existsSync(files.proposal)) throw new Error(`Chương ${chapter} chưa có kế hoạch đề xuất để duyệt.`);
  const proposal = await readJson(files.proposal);
  const knowledge = fs.existsSync(KNOWLEDGE_MANIFEST) ? await readJson(KNOWLEDGE_MANIFEST) : {};
  if (proposal.knowledgeVersion && knowledge.version && proposal.knowledgeVersion !== knowledge.version) {
    throw new Error(`Kế hoạch Chương ${chapter} đã cũ vì source thay đổi. Hãy tạo lại đề xuất trên phiên bản tri thức mới.`);
  }
  const approved = {
    ...proposal,
    status: 'approved',
    approvedAt: nowIso(),
    updatedAt: nowIso(),
  };
  await ensureDir(CHAPTER_PLAN_ROOT);
  await writeJson(files.approved, approved);
  return { ...approved, file: rel(files.approved) };
}

export async function approvedChapterCard(chapter) {
  const files = chapterPlanPaths(chapter);
  if (!fs.existsSync(files.approved)) return null;
  const plan = await readJson(files.approved);
  if (plan.status !== 'approved') return null;
  return {
    chapter: Number(chapter),
    title: String(plan.title ?? '').trim(),
    file: rel(files.approved),
    line: 1,
    pov: String(plan.pov ?? ''),
    plot: (plan.beats ?? []).length ? (plan.beats ?? []).map(String).join(' → ') : String(plan.summary ?? plan.purpose ?? ''),
    ending: String(plan.ending ?? ''),
    constraints: [
      ...(plan.constraints ?? []).map(String),
      ...(plan.avoid ?? []).map((item) => `Tránh: ${item}`),
    ].join('; '),
    outlineNodeIds: Array.isArray(plan.outlineNodeIds) ? plan.outlineNodeIds.map(String) : [],
    canonNodeIds: Array.isArray(plan.canonNodeIds) ? plan.canonNodeIds.map(String) : [],
    sourceRefs: plan.sourceRefs ?? { characters: [], world: [], canon: [] },
    sourceKind: 'approved-plan',
  };
}
