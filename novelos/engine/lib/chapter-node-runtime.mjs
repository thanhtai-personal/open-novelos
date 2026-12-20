import fs from 'node:fs';
import path from 'node:path';
import {
  RUNTIME, ensureDir, nowIso, readJson, writeJson
} from '@novelos/root/engine/lib/core.mjs';
import {
  chapterNodeId, inheritedOutlineCanonNodeIds, outlineNodeView, sourceRefsForCanonNodeIds
} from '@novelos/root/engine/lib/story-graph-runtime.mjs';

export const CHAPTER_NODE_USAGE_FILE = path.join(RUNTIME, 'state', 'narrative', 'chapter-node-usage.json');

function uniq(values=[]) {
  return [...new Set((values ?? []).map((value)=>String(value ?? '').trim()).filter(Boolean))];
}

function outlineMap(graph) {
  return new Map(outlineNodeView(graph).map((node)=>[String(node.id),node]));
}

function chapterPredecessor(graph,chapter) {
  const target=chapterNodeId(chapter);
  const incoming=(graph?.edges??[]).filter((edge)=>
    edge.kind==='sequence_next' && edge.scope==='chapter' && edge.to===target
  );
  if (incoming.length>1) return {error:`Chapter node ${target} có nhiều predecessor trong linked list.`,chapter:null,nodeId:null};
  if (!incoming.length) return {error:null,chapter:null,nodeId:null};
  const nodeId=incoming[0].from;
  const node=(graph?.nodes??[]).find((item)=>item.id===nodeId&&item.kind==='chapter');
  const previousChapter=Number(node?.data?.chapter);
  if (!Number.isInteger(previousChapter) || previousChapter<1) {
    return {error:`Predecessor ${nodeId} không có chapter number hợp lệ.`,chapter:null,nodeId};
  }
  return {error:null,chapter:previousChapter,nodeId};
}

function canonBindingForOutline(graph,nodeId) {
  const canonNodeIds=uniq(inheritedOutlineCanonNodeIds(graph,[nodeId]));
  return {
    outlineNodeId:String(nodeId),
    canonNodeIds,
    sourceRefs:sourceRefsForCanonNodeIds(graph,canonNodeIds),
  };
}

function unionCanonBindings(bindings=[]) {
  const canonNodeIds=new Set();
  const refs={characters:new Set(),world:new Set(),canon:new Set()};
  for (const binding of bindings) {
    for (const id of binding?.canonNodeIds ?? []) canonNodeIds.add(String(id));
    for (const key of Object.keys(refs)) {
      for (const ref of binding?.sourceRefs?.[key] ?? []) refs[key].add(String(ref));
    }
  }
  return {
    canonNodeIds:[...canonNodeIds],
    sourceRefs:{
      characters:[...refs.characters],
      world:[...refs.world],
      canon:[...refs.canon],
    },
  };
}

function orderedSubset(values,order) {
  const index=new Map(order.map((value,i)=>[value,i]));
  const positions=values.map((value)=>index.get(value));
  if (positions.some((value)=>value==null)) return false;
  return positions.every((value,i)=>i===0 || positions[i-1] <= value);
}

export async function ensureChapterNodeUsage() {
  await ensureDir(path.dirname(CHAPTER_NODE_USAGE_FILE));
  if (!fs.existsSync(CHAPTER_NODE_USAGE_FILE)) {
    await writeJson(CHAPTER_NODE_USAGE_FILE,{
      schemaVersion:'2.0',
      rows:[],
      updatedAt:null,
    });
  }
}

export async function readChapterNodeUsage() {
  await ensureChapterNodeUsage();
  const payload=await readJson(CHAPTER_NODE_USAGE_FILE);
  return {
    schemaVersion:String(payload.schemaVersion ?? '2.0'),
    rows:Array.isArray(payload.rows) ? payload.rows : [],
    updatedAt:payload.updatedAt ?? null,
  };
}

export function chapterUsageFor(usage,chapter) {
  return (usage?.rows ?? []).find((row)=>Number(row.chapter)===Number(chapter)) ?? null;
}

export function deriveChapterWriteEnvelope({chapter,card,graph,usage}) {
  const n=Number(chapter);
  const errors=[];
  const warnings=[];
  const byId=outlineMap(graph);
  const plannedOutlineNodeIds=uniq(card?.outlineNodeIds);

  if (!Number.isInteger(n) || n < 1) errors.push('chapter phải là số nguyên dương.');
  if (!card) warnings.push(`Chương ${n || '?'} không có chapter card CURRENT; cho phép freeform/source-grounded writing.`);
  if (!plannedOutlineNodeIds.length) warnings.push(`Chương ${n || '?'} chưa có outlineNodeIds; outline là tùy chọn.`);

  const validPlannedOutlineNodeIds=[];
  for (const id of plannedOutlineNodeIds) {
    const node=byId.get(id);
    if (!node) {
      warnings.push(`Chapter card trỏ tới outline node không tồn tại: ${id}; bỏ node khỏi graph envelope.`);
      continue;
    }
    validPlannedOutlineNodeIds.push(id);
    if (!node.readyForChapterization) {
      warnings.push(`Outline node ${id} chưa READY_FOR_CHAPTERIZATION; đây là readiness warning, không phải write gate.`);
    }
  }

  const predecessor=chapterPredecessor(graph,n);
  if (predecessor.error) errors.push(predecessor.error);
  const previousChapter=predecessor.chapter;
  const previousUsage=previousChapter ? chapterUsageFor(usage,previousChapter) : null;
  const previousOutlineNodeIds=uniq(previousUsage?.outlineNodeIds);
  const previousTerminalOutlineNodeId=String(previousUsage?.terminalOutlineNodeId ?? previousOutlineNodeIds.at(-1) ?? '').trim() || null;
  let nextOutlineNodeId=null;
  let continuityOutlineNodeIds=[];

  if (previousChapter) {
    if (!previousUsage) {
      warnings.push(`Thiếu chapter-node usage đã settle của predecessor Chương ${previousChapter}; continuity outline chỉ còn là gợi ý.`);
    } else if (!previousTerminalOutlineNodeId || !byId.has(previousTerminalOutlineNodeId)) {
      warnings.push(`Chương ${previousChapter} không có terminal outline node hợp lệ; cho phép viết tiếp không bind outline.`);
    } else {
      nextOutlineNodeId=byId.get(previousTerminalOutlineNodeId)?.nextId ?? null;
      continuityOutlineNodeIds=uniq([previousTerminalOutlineNodeId,nextOutlineNodeId]);
    }
  } else {
    continuityOutlineNodeIds=[...validPlannedOutlineNodeIds];
  }

  const candidateOutlineNodeIds=[...validPlannedOutlineNodeIds];

  if (previousChapter && continuityOutlineNodeIds.length) {
    const outside=candidateOutlineNodeIds.filter((id)=>!continuityOutlineNodeIds.includes(id));
    if (outside.length) {
      warnings.push(`Chapter card đi ngoài current/next outline node: ${outside.join(', ')}. Current=${previousTerminalOutlineNodeId}; next=${nextOutlineNodeId ?? 'NONE'}. Cho phép tiếp tục theo chỉ thị tác giả.`);
    }
  }

  if (candidateOutlineNodeIds.length > 2) {
    warnings.push(`Một chương bind ${candidateOutlineNodeIds.length} outline node; nên rà lại phạm vi nhưng không chặn.`);
  }
  if (candidateOutlineNodeIds.length === 2) {
    const [first,second]=candidateOutlineNodeIds;
    if (byId.get(first)?.nextId !== second) {
      warnings.push(`Hai outline node của chương không liền kề: ${first} → ${second}; cho phép off-plan.`);
    }
  }
  if (candidateOutlineNodeIds.length && continuityOutlineNodeIds.length && !orderedSubset(
    candidateOutlineNodeIds.filter((id)=>continuityOutlineNodeIds.includes(id)),
    continuityOutlineNodeIds
  )) {
    warnings.push('Thứ tự outlineNodeIds không đi cùng chiều linked list; chỉ cảnh báo.');
  }

  const bindings=candidateOutlineNodeIds.map((id)=>canonBindingForOutline(graph,id));
  const candidate=unionCanonBindings(bindings);
  const outlineSourceFiles=uniq(candidateOutlineNodeIds.map((id)=>byId.get(id)?.sourceFile).filter(Boolean));
  const possibleTransitions=!candidateOutlineNodeIds.length
    ? ['freeform']
    : !previousChapter
      ? ['start','off-plan']
      : [
          ...(candidateOutlineNodeIds.includes(previousTerminalOutlineNodeId) ? ['stay'] : []),
          ...(nextOutlineNodeId && candidateOutlineNodeIds.includes(nextOutlineNodeId) ? ['advance'] : []),
          ...(candidateOutlineNodeIds.includes(previousTerminalOutlineNodeId) && candidateOutlineNodeIds.includes(nextOutlineNodeId) ? ['bridge'] : []),
          'off-plan',
        ];

  return {
    schemaVersion:'2.1',
    mode:candidateOutlineNodeIds.length ? 'guided' : 'freeform',
    chapter:n,
    chapterNodeId:chapterNodeId(n),
    previousChapter:previousChapter ?? null,
    previousChapterNodeId:predecessor.nodeId ?? null,
    previousOutlineNodeIds,
    previousTerminalOutlineNodeId,
    nextOutlineNodeId,
    plannedOutlineNodeIds,
    continuityOutlineNodeIds,
    candidateOutlineNodeIds,
    possibleTransitions:uniq(possibleTransitions),
    canonBindings:bindings,
    candidateCanonNodeIds:candidate.canonNodeIds,
    candidateSourceRefs:candidate.sourceRefs,
    outlineSourceFiles,
    warnings,
    errors,
    valid:errors.length===0,
  };
}

function actualTransition(envelope,outlineNodeIds) {
  if (!outlineNodeIds.length) return 'freeform';
  if (!envelope.previousChapter) return 'start';
  const current=envelope.previousTerminalOutlineNodeId;
  const next=envelope.nextOutlineNodeId;
  if (outlineNodeIds.length===2 && outlineNodeIds[0]===current && outlineNodeIds[1]===next) return 'bridge';
  if (outlineNodeIds.length===1 && outlineNodeIds[0]===current) return 'stay';
  if (outlineNodeIds.length===1 && outlineNodeIds[0]===next) return 'advance';
  return 'off-plan';
}

export function validateNodeUsageEvidence(nodeUsage={}) {
  const nodeIds=uniq([...(nodeUsage.outlineNodeIds??[]),...(nodeUsage.canonNodeIds??[])]);
  if (!nodeIds.length) return [];
  const evidence=Array.isArray(nodeUsage.evidence)?nodeUsage.evidence:[];
  const evidenced=new Set(evidence
    .filter((row)=>String(row?.sourcePath??'').startsWith('manuscript/')
      && Number.isInteger(Number(row?.start)) && Number(row.start)>=0
      && Number.isInteger(Number(row?.end)) && Number(row.end)>=Number(row.start))
    .map((row)=>String(row.nodeId??'').trim()).filter(Boolean));
  return nodeIds.filter((nodeId)=>!evidenced.has(nodeId))
    .map((nodeId)=>`nodeUsage thiếu prose evidence cho node: ${nodeId}.`);
}

export function validateChapterNodeUsage({chapter,nodeUsage,envelope,graph,allowUnevidenced=false}) {
  const errors=[];
  const warnings=[...(envelope?.warnings ?? [])];
  const outlineNodeIds=uniq(nodeUsage?.outlineNodeIds);
  const canonNodeIds=uniq(nodeUsage?.canonNodeIds);
  if (!allowUnevidenced) errors.push(...validateNodeUsageEvidence(nodeUsage));

  if (!envelope?.valid) {
    errors.push(...(envelope?.errors ?? ['Chapter write envelope không hợp lệ vì lỗi kỹ thuật.']));
  }

  if (!outlineNodeIds.length) {
    warnings.push('narrative.nodeUsage không có outlineNodeIds; settle theo freeform mode.');
  }

  const candidateSet=new Set(envelope?.candidateOutlineNodeIds ?? []);
  for (const id of outlineNodeIds) {
    if (!candidateSet.has(id)) warnings.push(`Chapter usage chứa outline node ngoài write envelope: ${id}; giữ như off-plan usage.`);
  }
  if (outlineNodeIds.length && envelope?.candidateOutlineNodeIds?.length && !orderedSubset(
    outlineNodeIds.filter((id)=>candidateSet.has(id)),
    envelope.candidateOutlineNodeIds
  )) {
    warnings.push('Thứ tự outline node đã dùng không đi cùng chiều linked list; chỉ cảnh báo.');
  }

  const bindings=outlineNodeIds.map((id)=>canonBindingForOutline(graph,id));
  const allowedOwners=new Map();
  for (const binding of bindings) {
    for (const canonId of binding.canonNodeIds ?? []) {
      const owners=allowedOwners.get(canonId) ?? [];
      owners.push(binding.outlineNodeId);
      allowedOwners.set(canonId,owners);
    }
  }

  const actualBindings={};
  for (const id of outlineNodeIds) actualBindings[id]=[];
  for (const canonId of canonNodeIds) {
    const owners=allowedOwners.get(canonId) ?? [];
    if (!owners.length) {
      warnings.push(`Canon node ${canonId} không được outline retained cấp; giữ direct canon provenance trong freeform/off-plan mode.`);
      continue;
    }
    for (const owner of owners) actualBindings[owner].push(canonId);
  }

  const transition=actualTransition(envelope,outlineNodeIds);
  if (transition==='off-plan') {
    warnings.push(`Actual outline usage đi ngoài stay/advance/bridge từ ${envelope?.previousTerminalOutlineNodeId ?? 'START'}; cho phép theo author override.`);
  }

  return {
    valid:errors.length===0,
    errors,
    warnings,
    row:{
      chapter:Number(chapter),
      chapterNodeId:chapterNodeId(chapter),
      outlineNodeIds,
      terminalOutlineNodeId:outlineNodeIds.at(-1) ?? null,
      transition,
      canonNodeIds,
      canonBindings:actualBindings,
      sourceRefs:sourceRefsForCanonNodeIds(graph,canonNodeIds),
      evidence:(nodeUsage?.evidence??[]).filter((row)=>String(row?.nodeId??'').trim()),
      workflowWarnings:warnings,
    },
  };
}

export async function persistChapterNodeUsage({row,taskId=null,contextKnowledgeVersion=null,settledKnowledgeVersion=null}) {
  await ensureChapterNodeUsage();
  const payload=await readChapterNodeUsage();
  const chapter=Number(row.chapter);
  const nextRow={
    schemaVersion:'2.0',
    ...row,
    taskId,
    contextKnowledgeVersion,
    settledKnowledgeVersion,
    updatedAt:nowIso(),
  };
  payload.schemaVersion='2.0';
  payload.rows=payload.rows.filter((item)=>Number(item.chapter)!==chapter);
  payload.rows.push(nextRow);
  payload.rows.sort((a,b)=>Number(a.chapter)-Number(b.chapter));
  payload.updatedAt=nowIso();
  await writeJson(CHAPTER_NODE_USAGE_FILE,payload);
  return nextRow;
}

export async function updateChapterNodeUsageKnowledge(chapter,settledKnowledgeVersion) {
  await ensureChapterNodeUsage();
  const payload=await readChapterNodeUsage();
  const row=payload.rows.find((item)=>Number(item.chapter)===Number(chapter));
  if (!row) return null;
  row.settledKnowledgeVersion=settledKnowledgeVersion ?? row.settledKnowledgeVersion ?? null;
  row.updatedAt=nowIso();
  payload.updatedAt=nowIso();
  await writeJson(CHAPTER_NODE_USAGE_FILE,payload);
  return row;
}

export async function pruneChapterNodeUsageFrom(chapter) {
  await ensureChapterNodeUsage();
  const payload=await readChapterNodeUsage();
  const from=Number(chapter);
  const removed=payload.rows.filter((row)=>Number(row.chapter)>=from).map((row)=>Number(row.chapter));
  payload.rows=payload.rows.filter((row)=>Number(row.chapter)<from);
  payload.updatedAt=nowIso();
  await writeJson(CHAPTER_NODE_USAGE_FILE,payload);
  return removed.sort((a,b)=>a-b);
}
