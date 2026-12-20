import fs from 'node:fs';
import path from 'node:path';

import {
  RUNTIME, ensureDir, nowIso, readJson, writeJson,
} from '@novelos/root/engine/lib/core.mjs';
import { withRuntimeLock } from '@novelos/root/engine/lib/runtime-integrity.mjs';

export const LIVING_OUTLINE_ROOT = path.join(RUNTIME, 'plans', 'outlines', 'living');
export const LIVING_OUTLINE_INDEX_FILE = path.join(LIVING_OUTLINE_ROOT, 'index.json');
const SESSION_ROOT = path.join(LIVING_OUTLINE_ROOT, 'sessions');
const EVALUATION_FIELDS = [
  'characterTruth', 'agency', 'worldAutonomy', 'causalDensity', 'readerPull',
  'surpriseInevitability', 'progressionIntegrity', 'longTermGenerativity',
  'residueQuality', 'canonSafety',
];

const scoreProperties = Object.fromEntries(EVALUATION_FIELDS.map((field) => [field, {
  type: 'integer', minimum: 1, maximum: 5,
}]));

export const LIVING_OUTLINE_GENERATION_SCHEMA = {
  type: 'object',
  required: [
    'currentCausalState', 'ownerLocks', 'targetHorizon', 'spoilerBoundary',
    'liveVectors', 'candidates', 'recommendedCandidateId', 'selectionReason',
    'intentionalResidues',
  ],
  properties: {
    currentCausalState: { type: 'string' },
    ownerLocks: { type: 'array', minItems: 1, maxItems: 20, items: { type: 'string' } },
    targetHorizon: { type: 'string' },
    spoilerBoundary: { type: 'string' },
    liveVectors: {
      type: 'array', minItems: 2, maxItems: 5,
      items: {
        type: 'object',
        required: ['id','label','actor','desire','pressure','capability','unresolvedConsequence','independentAction'],
        properties: {
          id: { type: 'string' }, label: { type: 'string' }, actor: { type: 'string' },
          desire: { type: 'string' }, pressure: { type: 'string' }, capability: { type: 'string' },
          unresolvedConsequence: { type: 'string' }, independentAction: { type: 'string' },
        },
      },
    },
    candidates: {
      type: 'array', minItems: 3, maxItems: 5,
      items: {
        type: 'object',
        required: [
          'id','title','causalGeometry','story','vectorIds','independentInitiative',
          'decisiveChoice','price','carryover','readerPull','residue','progressionPath',
          'canonSafety','structuralDifference','evaluation',
        ],
        properties: {
          id: { type: 'string' }, title: { type: 'string' }, causalGeometry: { type: 'string' },
          story: { type: 'string' }, vectorIds: { type: 'array', minItems: 1, maxItems: 5, items: { type: 'string' } },
          independentInitiative: { type: 'boolean' }, decisiveChoice: { type: 'string' },
          price: { type: 'string' }, carryover: { type: 'string' }, readerPull: { type: 'string' },
          residue: { type: 'string' }, progressionPath: { type: 'string' }, canonSafety: { type: 'string' },
          structuralDifference: { type: 'string' },
          evaluation: { type: 'object', required: EVALUATION_FIELDS, properties: scoreProperties },
        },
      },
    },
    recommendedCandidateId: { type: 'string' },
    selectionReason: { type: 'string' },
    intentionalResidues: { type: 'array', minItems: 1, maxItems: 12, items: { type: 'string' } },
  },
};

function requiredText(value, label) {
  const text = String(value ?? '').normalize('NFC').trim();
  if (!text) throw new Error(`${label} không được để trống.`);
  return text;
}

function optionalText(value) {
  return String(value ?? '').normalize('NFC').trim();
}

function uniqueTextRows(rows, label, { min = 0, max = 50 } = {}) {
  const values = [...new Set((Array.isArray(rows) ? rows : []).map((row) => requiredText(row, label)))];
  if (values.length < min || values.length > max) {
    throw new Error(`${label} cần từ ${min} đến ${max} mục.`);
  }
  return values;
}

function safeSessionId(value) {
  const id = requiredText(value, 'sessionId');
  if (!/^[A-Za-z0-9._-]+$/.test(id)) throw new Error('sessionId chứa ký tự không hợp lệ.');
  return id;
}

function normalizeEvaluation(value, candidateId) {
  const source = value && typeof value === 'object' ? value : {};
  return Object.fromEntries(EVALUATION_FIELDS.map((field) => {
    const score = Number(source[field]);
    if (!Number.isInteger(score) || score < 1 || score > 5) {
      throw new Error(`Candidate ${candidateId} thiếu điểm ${field} trong khoảng 1–5.`);
    }
    return [field, score];
  }));
}

function normalizeVector(row, index) {
  return {
    id: requiredText(row?.id, `liveVectors[${index}].id`),
    label: requiredText(row?.label, `liveVectors[${index}].label`),
    actor: requiredText(row?.actor, `liveVectors[${index}].actor`),
    desire: requiredText(row?.desire, `liveVectors[${index}].desire`),
    pressure: requiredText(row?.pressure, `liveVectors[${index}].pressure`),
    capability: requiredText(row?.capability, `liveVectors[${index}].capability`),
    unresolvedConsequence: requiredText(row?.unresolvedConsequence, `liveVectors[${index}].unresolvedConsequence`),
    independentAction: requiredText(row?.independentAction, `liveVectors[${index}].independentAction`),
  };
}

function normalizeCandidate(row, index, vectorIds) {
  const id = requiredText(row?.id, `candidates[${index}].id`);
  const usedVectorIds = uniqueTextRows(row?.vectorIds, `Candidate ${id}.vectorIds`, { min: 1, max: 5 });
  const unknown = usedVectorIds.filter((vectorId) => !vectorIds.has(vectorId));
  if (unknown.length) throw new Error(`Candidate ${id} dùng live vector không tồn tại: ${unknown.join(', ')}.`);
  return {
    id,
    title: requiredText(row?.title, `Candidate ${id}.title`),
    causalGeometry: requiredText(row?.causalGeometry, `Candidate ${id}.causalGeometry`),
    story: requiredText(row?.story, `Candidate ${id}.story`),
    vectorIds: usedVectorIds,
    independentInitiative: row?.independentInitiative === true,
    decisiveChoice: requiredText(row?.decisiveChoice, `Candidate ${id}.decisiveChoice`),
    price: requiredText(row?.price, `Candidate ${id}.price`),
    carryover: requiredText(row?.carryover, `Candidate ${id}.carryover`),
    readerPull: requiredText(row?.readerPull, `Candidate ${id}.readerPull`),
    residue: requiredText(row?.residue, `Candidate ${id}.residue`),
    progressionPath: requiredText(row?.progressionPath, `Candidate ${id}.progressionPath`),
    canonSafety: requiredText(row?.canonSafety, `Candidate ${id}.canonSafety`),
    structuralDifference: requiredText(row?.structuralDifference, `Candidate ${id}.structuralDifference`),
    evaluation: normalizeEvaluation(row?.evaluation, id),
  };
}

export function createLivingOutlineSession({
  sessionId,
  anchorNodeId,
  anchorNextNodeId = null,
  parentNodeId = null,
  knowledgeVersion,
  graphGeneratedAt,
  sourceTaskId = null,
  instruction = '',
  generation,
  createdAt = nowIso(),
} = {}) {
  const source = generation && typeof generation === 'object' ? generation : {};
  const liveVectors = (Array.isArray(source.liveVectors) ? source.liveVectors : []).map(normalizeVector);
  if (liveVectors.length < 2 || liveVectors.length > 5) throw new Error('Living Outline cần từ 2 đến 5 live causal vectors.');
  const vectorIds = new Set(liveVectors.map((row) => row.id));
  if (vectorIds.size !== liveVectors.length) throw new Error('Live causal vector ID phải duy nhất.');

  const candidateRows = Array.isArray(source.candidates) ? source.candidates : [];
  if (candidateRows.length < 3 || candidateRows.length > 5) throw new Error('Living Outline cần từ 3 đến 5 candidate futures.');
  const candidates = candidateRows.map((row, index) => normalizeCandidate(row, index, vectorIds));
  if (new Set(candidates.map((row) => row.id)).size !== candidates.length) throw new Error('Candidate future ID phải duy nhất.');
  if (new Set(candidates.map((row) => row.causalGeometry.toLocaleLowerCase('vi'))).size !== candidates.length) {
    throw new Error('Candidate futures phải khác causal geometry, không chỉ khác cosmetic content.');
  }
  if (!candidates.some((row) => row.independentInitiative)) {
    throw new Error('Cần ít nhất một candidate để actor hoặc world vector khác giành initiative.');
  }
  const recommendedCandidateId = requiredText(source.recommendedCandidateId, 'recommendedCandidateId');
  if (!candidates.some((row) => row.id === recommendedCandidateId)) {
    throw new Error(`recommendedCandidateId không tồn tại: ${recommendedCandidateId}.`);
  }

  return {
    schemaVersion: 'living-outline/v1',
    sessionId: safeSessionId(sessionId),
    status: 'CANDIDATES_READY',
    canonStatus: 'NON_CANON',
    createdAt,
    updatedAt: createdAt,
    anchorNodeId: requiredText(anchorNodeId, 'anchorNodeId'),
    anchorNextNodeId: optionalText(anchorNextNodeId) || null,
    parentNodeId: optionalText(parentNodeId) || null,
    knowledgeVersion: requiredText(knowledgeVersion, 'knowledgeVersion'),
    graphGeneratedAt: requiredText(graphGeneratedAt, 'graphGeneratedAt'),
    sourceTaskId: optionalText(sourceTaskId) || null,
    instruction: optionalText(instruction),
    currentCausalState: requiredText(source.currentCausalState, 'currentCausalState'),
    ownerLocks: uniqueTextRows(source.ownerLocks, 'ownerLocks', { min: 1, max: 20 }),
    targetHorizon: requiredText(source.targetHorizon, 'targetHorizon'),
    spoilerBoundary: requiredText(source.spoilerBoundary, 'spoilerBoundary'),
    liveVectors,
    candidates,
    recommendedCandidateId,
    selectionReason: requiredText(source.selectionReason, 'selectionReason'),
    intentionalResidues: uniqueTextRows(source.intentionalResidues, 'intentionalResidues', { min: 1, max: 12 }),
    selectedCandidateId: null,
    selectedAt: null,
    engineeredProposalId: null,
    engineeredAt: null,
    approvedAt: null,
  };
}

export function selectLivingOutlineCandidateRecord(session, candidateId, selectedAt = nowIso()) {
  if (!session || session.canonStatus !== 'NON_CANON') throw new Error('Living Outline session không còn ở trạng thái non-canon.');
  if (!['CANDIDATES_READY', 'ROUTE_SELECTED'].includes(session.status)) {
    throw new Error(`Không thể chọn route khi session ở trạng thái ${session.status}.`);
  }
  const id = requiredText(candidateId, 'candidateId');
  if (!(session.candidates ?? []).some((row) => row.id === id)) throw new Error(`Candidate future không tồn tại: ${id}.`);
  return {
    ...session,
    status: 'ROUTE_SELECTED',
    selectedCandidateId: id,
    selectedAt,
    updatedAt: selectedAt,
  };
}

function sessionFile(sessionId) {
  return path.join(SESSION_ROOT, `${safeSessionId(sessionId)}.json`);
}

async function updateIndex(session) {
  const current = fs.existsSync(LIVING_OUTLINE_INDEX_FILE)
    ? await readJson(LIVING_OUTLINE_INDEX_FILE)
    : { schemaVersion: 'living-outline-index/v1', activeSessionId: null, sessions: [] };
  const summary = {
    sessionId: session.sessionId,
    anchorNodeId: session.anchorNodeId,
    targetHorizon: session.targetHorizon,
    status: session.status,
    selectedCandidateId: session.selectedCandidateId,
    candidateCount: session.candidates.length,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
  };
  const sessions = [summary, ...(current.sessions ?? []).filter((row) => row.sessionId !== session.sessionId)]
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  await writeJson(LIVING_OUTLINE_INDEX_FILE, {
    schemaVersion: 'living-outline-index/v1',
    activeSessionId: session.sessionId,
    updatedAt: session.updatedAt,
    sessions,
  });
}

export async function saveLivingOutlineSession(session) {
  await ensureDir(SESSION_ROOT);
  await writeJson(sessionFile(session.sessionId), session);
  await updateIndex(session);
  return session;
}

export async function readLivingOutlineSession({ sessionId = null } = {}) {
  let targetId = optionalText(sessionId);
  if (!targetId) {
    if (!fs.existsSync(LIVING_OUTLINE_INDEX_FILE)) return null;
    targetId = optionalText((await readJson(LIVING_OUTLINE_INDEX_FILE)).activeSessionId);
  }
  const file = targetId ? sessionFile(targetId) : null;
  return file && fs.existsSync(file) ? readJson(file) : null;
}

export async function livingOutlineStatus() {
  if (!fs.existsSync(LIVING_OUTLINE_INDEX_FILE)) {
    return { ok: true, schemaVersion: 'living-outline-index/v1', activeSessionId: null, sessions: [], activeSession: null };
  }
  const index = await readJson(LIVING_OUTLINE_INDEX_FILE);
  return { ok: true, ...index, activeSession: await readLivingOutlineSession({ sessionId: index.activeSessionId }) };
}

export async function selectLivingOutlineCandidate({ sessionId = null, candidateId } = {}) {
  return withRuntimeLock('living-outline-select', async () => {
    const session = await readLivingOutlineSession({ sessionId });
    if (!session) throw new Error('Không có Living Outline session để chọn route.');
    return saveLivingOutlineSession(selectLivingOutlineCandidateRecord(session, candidateId));
  });
}

export async function markLivingOutlineEngineered({ sessionId, proposalId } = {}) {
  return withRuntimeLock('living-outline-engineer', async () => {
    const session = await readLivingOutlineSession({ sessionId });
    if (!session || session.status !== 'ROUTE_SELECTED') throw new Error('Living Outline chưa có route được tác giả chọn.');
    const at = nowIso();
    return saveLivingOutlineSession({
      ...session,
      status: 'ENGINEERING_REVIEW',
      engineeredProposalId: requiredText(proposalId, 'proposalId'),
      engineeredAt: at,
      updatedAt: at,
    });
  });
}

export async function markLivingOutlineApproved({ sessionId } = {}) {
  return withRuntimeLock('living-outline-approved', async () => {
    const session = await readLivingOutlineSession({ sessionId });
    if (!session || session.status !== 'ENGINEERING_REVIEW') return session;
    const at = nowIso();
    return saveLivingOutlineSession({
      ...session,
      status: 'APPROVED_TO_SOURCE',
      canonStatus: 'SOURCE_PROPOSAL_APPROVED',
      approvedAt: at,
      updatedAt: at,
    });
  });
}
