import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  RUNTIME, ensureDir, nowIso, readJson, rel, writeJson
} from '@novelos/root/engine/lib/core.mjs';

export const CURRENT_STATE = path.join(RUNTIME, 'state', 'narrative', 'current-state.json');
export const SUMMARIES = path.join(RUNTIME, 'state', 'narrative', 'chapter-summaries.json');
export const FACTS = path.join(RUNTIME, 'state', 'narrative', 'facts.json');
export const HOOKS = path.join(RUNTIME, 'state', 'narrative', 'hooks.json');
export const HISTORY_ROOT = path.join(RUNTIME, 'state', 'narrative', 'history');
export const HISTORY_INDEX = path.join(HISTORY_ROOT, 'index.json');
export const REBASE_LOG = path.join(HISTORY_ROOT, 'rebase-log.json');
export const PROSE_BOOTSTRAP_LOG = path.join(HISTORY_ROOT, 'prose-bootstrap-log.json');

function chapterKey(chapter) {
  return String(Number(chapter));
}
function chapterDir(chapter) {
  return path.join(HISTORY_ROOT, `chapter-${String(Number(chapter)).padStart(4, '0')}`);
}
function snapshotFile(chapter, phase) {
  return path.join(chapterDir(chapter), `${phase}.json`);
}

async function readLoose(file, fallback) {
  try { return JSON.parse(await fsp.readFile(file, 'utf8')); }
  catch { return fallback; }
}

export async function ensureNarrativeHistory() {
  await ensureDir(HISTORY_ROOT);
  if (!fs.existsSync(HISTORY_INDEX)) {
    await writeJson(HISTORY_INDEX, { schemaVersion:'1.0', chapters:{}, invalidations:[], updatedAt:null });
  }
  if (!fs.existsSync(REBASE_LOG)) {
    await writeJson(REBASE_LOG, { schemaVersion:'1.0', rows:[] });
  }
  if (!fs.existsSync(PROSE_BOOTSTRAP_LOG)) {
    await writeJson(PROSE_BOOTSTRAP_LOG, { schemaVersion:'1.0', rows:[] });
  }
}

export function narrativeRuntimeFiles() {
  return [CURRENT_STATE, SUMMARIES, FACTS, HOOKS, HISTORY_INDEX, REBASE_LOG, PROSE_BOOTSTRAP_LOG];
}

export function narrativeChapterSnapshotFiles(chapter) {
  const n = Number(chapter);
  if (!Number.isInteger(n) || n <= 0) return [];
  return [snapshotFile(n,'before'), snapshotFile(n,'after')];
}

async function readNarrativeBundle() {
  const [currentState, summaries, facts, hooks] = await Promise.all([
    readJson(CURRENT_STATE),
    readJson(SUMMARIES),
    readJson(FACTS),
    readJson(HOOKS),
  ]);
  return { currentState, summaries, facts, hooks };
}

export async function snapshotNarrativeChapter(chapter, phase, meta={}) {
  const n = Number(chapter);
  if (!Number.isInteger(n) || n <= 0) throw new Error('chapter phải là số dương khi snapshot narrative.');
  if (!['before','after'].includes(phase)) throw new Error(`phase narrative snapshot không hợp lệ: ${phase}`);
  await ensureNarrativeHistory();
  await ensureDir(chapterDir(n));
  const bundle = await readNarrativeBundle();
  const payload = {
    schemaVersion:'1.0',
    chapter:n,
    phase,
    createdAt:nowIso(),
    knowledgeVersion:meta.knowledgeVersion ?? bundle.currentState?.sourceKnowledgeVersion ?? null,
    taskId:meta.taskId ?? null,
    reason:meta.reason ?? null,
    bundle,
  };
  const file = snapshotFile(n,phase);
  await writeJson(file,payload);
  const index = await readJson(HISTORY_INDEX);
  const key = chapterKey(n);
  index.chapters ??= {};
  index.chapters[key] = {
    ...(index.chapters[key] ?? {}),
    chapter:n,
    valid:true,
    [`${phase}File`]:rel(file),
    [`${phase}At`]:payload.createdAt,
    knowledgeVersion:payload.knowledgeVersion,
    taskId:payload.taskId,
    updatedAt:payload.createdAt,
  };
  index.updatedAt = payload.createdAt;
  await writeJson(HISTORY_INDEX,index);
  return { chapter:n, phase, file:rel(file), bundle };
}

export async function narrativeHistoryStatus(chapter) {
  const n = Number(chapter);
  await ensureNarrativeHistory();
  const index = await readJson(HISTORY_INDEX);
  const row = index.chapters?.[chapterKey(n)] ?? null;
  // rel() is project-relative, so resolve recorded paths against project root (RUNTIME/..).
  const root = path.resolve(RUNTIME, '..');
  const beforeFile = row?.beforeFile ? path.resolve(root,row.beforeFile) : snapshotFile(n,'before');
  const afterFile = row?.afterFile ? path.resolve(root,row.afterFile) : snapshotFile(n,'after');
  return {
    chapter:n,
    valid:row?.valid !== false,
    beforeAvailable:Boolean(row?.valid !== false && fs.existsSync(beforeFile)),
    afterAvailable:Boolean(row?.valid !== false && fs.existsSync(afterFile)),
    beforeFile:row?.beforeFile ?? (fs.existsSync(snapshotFile(n,'before')) ? rel(snapshotFile(n,'before')) : null),
    afterFile:row?.afterFile ?? (fs.existsSync(snapshotFile(n,'after')) ? rel(snapshotFile(n,'after')) : null),
    row,
  };
}

export async function rewindNarrativeToBeforeChapter(chapter, meta={}) {
  const n = Number(chapter);
  await ensureNarrativeHistory();
  const status = await narrativeHistoryStatus(n);
  if (!status.beforeAvailable || !status.beforeFile) {
    const error = new Error(`Không có pre-chapter narrative snapshot cho Chương ${n}. Không thể continuity rewrite an toàn.`);
    error.code = 'NARRATIVE_HISTORY_MISSING';
    throw error;
  }
  const root = path.resolve(RUNTIME,'..');
  const snapshot = await readJson(path.resolve(root,status.beforeFile));
  const bundle = snapshot.bundle;
  if (!bundle?.currentState || !bundle?.summaries || !bundle?.facts || !bundle?.hooks) {
    throw new Error(`Narrative snapshot Chương ${n} không đầy đủ.`);
  }
  await writeJson(CURRENT_STATE,{
    ...bundle.currentState,
    schemaVersion:'2.2',
    stale:false,
    staleReason:null,
    rewritePendingFromChapter:n,
    rewoundAt:nowIso(),
    rewoundReason:meta.reason ?? 'continuity_rewrite',
    rewoundByTask:meta.taskId ?? null,
  });
  await writeJson(SUMMARIES,bundle.summaries);
  await writeJson(FACTS,bundle.facts);
  await writeJson(HOOKS,bundle.hooks);

  const index = await readJson(HISTORY_INDEX);
  const invalidated = [];
  for (const [key,row] of Object.entries(index.chapters ?? {})) {
    const c = Number(key);
    if (c <= n) continue;
    row.valid = false;
    row.invalidatedAt = nowIso();
    row.invalidatedByChapter = n;
    row.invalidatedReason = meta.reason ?? 'upstream_chapter_rewrite';
    invalidated.push(c);
  }
  index.invalidations ??= [];
  index.invalidations.push({
    fromChapter:n+1,
    throughChapter:invalidated.length ? Math.max(...invalidated) : n,
    causedByChapter:n,
    taskId:meta.taskId ?? null,
    reason:meta.reason ?? 'upstream_chapter_rewrite',
    at:nowIso(),
  });
  index.updatedAt = nowIso();
  await writeJson(HISTORY_INDEX,index);
  return {
    chapter:n,
    restoredTo:Number(bundle.currentState.lastCompletedChapter ?? n-1),
    invalidatedChapters:invalidated.sort((a,b)=>a-b),
    sourceSnapshot:status.beforeFile,
  };
}

export async function acknowledgeNarrativeRebase({knowledgeVersion, reason, approved=false}={}) {
  if (!approved) {
    const error = new Error('Narrative rebase cần --approved vì đây là thao tác xác nhận state hiện tại vẫn đúng sau khi canon/source đổi.');
    error.code = 'AUTHOR_APPROVAL_REQUIRED';
    throw error;
  }
  if (!knowledgeVersion) throw new Error('Thiếu knowledgeVersion khi rebase narrative.');
  await ensureNarrativeHistory();
  const [current,summaries,facts,hooks] = await Promise.all([
    readJson(CURRENT_STATE), readJson(SUMMARIES), readJson(FACTS), readJson(HOOKS)
  ]);
  const at = nowIso();
  const patchVersion = (value) => ({
    ...value,
    schemaVersion:value.schemaVersion ?? '2.2',
    sourceKnowledgeVersion:knowledgeVersion,
    currentKnowledgeVersion:knowledgeVersion,
    stale:false,
    staleReason:null,
    rebasedAt:at,
    rebaseReason:reason ?? 'author_acknowledged_source_change',
  });
  await writeJson(CURRENT_STATE,patchVersion(current));
  await writeJson(SUMMARIES,patchVersion(summaries));
  await writeJson(FACTS,patchVersion(facts));
  await writeJson(HOOKS,patchVersion(hooks));
  const log = await readJson(REBASE_LOG);
  log.rows ??= [];
  log.rows.push({
    at,
    knowledgeVersion,
    lastCompletedChapter:Number(current.lastCompletedChapter ?? 0),
    reason:reason ?? 'author_acknowledged_source_change',
  });
  log.rows = log.rows.slice(-200);
  await writeJson(REBASE_LOG,log);
  return { ok:true, knowledgeVersion, lastCompletedChapter:Number(current.lastCompletedChapter ?? 0), at };
}


export async function bootstrapNarrativeProjectionFromProse({
  knowledgeVersion,
  throughChapter,
  reason,
  approved=false,
  proseFiles=[],
}={}) {
  if (!approved) {
    const error = new Error('Prose-grounded narrative bootstrap cần --approved vì thao tác này loại projection structured cũ khỏi CURRENT.');
    error.code = 'AUTHOR_APPROVAL_REQUIRED';
    throw error;
  }
  const through=Number(throughChapter);
  if (!knowledgeVersion) throw new Error('Thiếu knowledgeVersion khi bootstrap narrative từ prose.');
  if (!Number.isInteger(through) || through<1) throw new Error('throughChapter phải là số nguyên dương khi bootstrap narrative từ prose.');
  await ensureNarrativeHistory();

  const [previousCurrent,previousSummaries,previousFacts,previousHooks,index,log] = await Promise.all([
    readJson(CURRENT_STATE),
    readJson(SUMMARIES),
    readJson(FACTS),
    readJson(HOOKS),
    readJson(HISTORY_INDEX),
    readJson(PROSE_BOOTSTRAP_LOG),
  ]);
  const at=nowIso();
  const normalizedProseFiles=[...new Set((proseFiles??[]).map((value)=>String(value??'').replaceAll('\\','/')).filter(Boolean))];

  const currentState={
    schemaVersion:'2.3',
    lastCompletedChapter:through,
    characters:{},
    locations:{},
    items:{},
    knowledge:{},
    continuityMode:'prose-grounded-bootstrap',
    continuitySource:'current-prose',
    structuredStateCoverageFromChapter:through+1,
    historyCoverageFromChapter:through+1,
    bootstrapThroughChapter:through,
    bootstrapAt:at,
    bootstrapReason:reason??'author_approved_prose_grounded_bootstrap',
    bootstrapProseFiles:normalizedProseFiles,
    sourceKnowledgeVersion:knowledgeVersion,
    currentKnowledgeVersion:knowledgeVersion,
    stale:false,
    staleReason:null,
    rewritePendingFromChapter:null,
    rewoundAt:null,
    rewoundReason:null,
    rewoundByTask:null,
    updatedAt:at,
  };
  const emptyProjection=(schemaVersion='2.3')=>({
    schemaVersion,
    sourceKnowledgeVersion:knowledgeVersion,
    currentKnowledgeVersion:knowledgeVersion,
    continuityMode:'prose-grounded-bootstrap',
    structuredStateCoverageFromChapter:through+1,
    updatedAt:at,
    rows:[],
  });
  await writeJson(CURRENT_STATE,currentState);
  await writeJson(SUMMARIES,emptyProjection());
  await writeJson(FACTS,emptyProjection());
  await writeJson(HOOKS,emptyProjection());

  const invalidated=[];
  for (const [key,row] of Object.entries(index.chapters??{})) {
    const chapter=Number(key);
    if (!Number.isInteger(chapter) || chapter>through) continue;
    row.valid=false;
    row.invalidatedAt=at;
    row.invalidatedReason='prose_grounded_bootstrap_replaced_legacy_projection';
    row.replacedByBootstrapThroughChapter=through;
    invalidated.push(chapter);
  }
  index.invalidations??=[];
  if (invalidated.length) {
    index.invalidations.push({
      fromChapter:Math.min(...invalidated),
      throughChapter:Math.max(...invalidated),
      causedByChapter:null,
      taskId:null,
      reason:'prose_grounded_bootstrap_replaced_legacy_projection',
      at,
    });
  }
  index.bootstrap={
    mode:'prose-grounded-bootstrap',
    throughChapter:through,
    knowledgeVersion,
    proseFiles:normalizedProseFiles,
    at,
  };
  index.updatedAt=at;
  await writeJson(HISTORY_INDEX,index);

  log.rows??=[];
  log.rows.push({
    at,
    mode:'prose-grounded-bootstrap',
    knowledgeVersion,
    throughChapter:through,
    reason:reason??'author_approved_prose_grounded_bootstrap',
    proseFiles:normalizedProseFiles,
    replaced:{
      lastCompletedChapter:Number(previousCurrent?.lastCompletedChapter??0),
      sourceKnowledgeVersion:previousCurrent?.sourceKnowledgeVersion??null,
      summaries:Number(previousSummaries?.rows?.length??0),
      facts:Number(previousFacts?.rows?.length??0),
      hooks:Number(previousHooks?.rows?.length??0),
    },
  });
  log.rows=log.rows.slice(-100);
  await writeJson(PROSE_BOOTSTRAP_LOG,log);
  return {
    ok:true,
    mode:'prose-grounded-bootstrap',
    throughChapter:through,
    knowledgeVersion,
    invalidatedLegacyHistoryChapters:invalidated.sort((a,b)=>a-b),
    proseFiles:normalizedProseFiles,
    at,
  };
}


export async function resetNarrativeProjectionToFreshStart({
  knowledgeVersion,
  reason,
  approved=false,
}={}) {
  if (!approved) {
    const error=new Error('Narrative fresh-start cần --approved vì thao tác này xóa CURRENT structured continuity và đưa truyện về Chương 0.');
    error.code='AUTHOR_APPROVAL_REQUIRED';
    throw error;
  }
  if (!knowledgeVersion) throw new Error('Thiếu knowledgeVersion khi fresh-start narrative.');
  await ensureNarrativeHistory();

  const [previousCurrent,previousSummaries,previousFacts,previousHooks,index,log] = await Promise.all([
    readJson(CURRENT_STATE),
    readJson(SUMMARIES),
    readJson(FACTS),
    readJson(HOOKS),
    readJson(HISTORY_INDEX),
    readJson(PROSE_BOOTSTRAP_LOG),
  ]);
  const at=nowIso();
  const resetReason=reason??'author_approved_fresh_start';

  const currentState={
    schemaVersion:'2.4',
    lastCompletedChapter:0,
    characters:{},
    locations:{},
    items:{},
    knowledge:{},
    continuityMode:'fresh-start',
    continuitySource:null,
    structuredStateCoverageFromChapter:1,
    historyCoverageFromChapter:1,
    bootstrapThroughChapter:0,
    bootstrapProseFiles:[],
    freshStartAt:at,
    freshStartReason:resetReason,
    sourceKnowledgeVersion:knowledgeVersion,
    currentKnowledgeVersion:knowledgeVersion,
    stale:false,
    staleReason:null,
    rewritePendingFromChapter:null,
    rewoundAt:null,
    rewoundReason:null,
    rewoundByTask:null,
    updatedAt:at,
  };
  const emptyProjection=()=>({
    schemaVersion:'2.4',
    sourceKnowledgeVersion:knowledgeVersion,
    currentKnowledgeVersion:knowledgeVersion,
    continuityMode:'fresh-start',
    structuredStateCoverageFromChapter:1,
    updatedAt:at,
    rows:[],
  });
  await writeJson(CURRENT_STATE,currentState);
  await writeJson(SUMMARIES,emptyProjection());
  await writeJson(FACTS,emptyProjection());
  await writeJson(HOOKS,emptyProjection());

  const invalidated=[];
  for (const [key,row] of Object.entries(index.chapters??{})) {
    const chapter=Number(key);
    if (!Number.isInteger(chapter) || chapter<1) continue;
    row.valid=false;
    row.invalidatedAt=at;
    row.invalidatedReason='author_fresh_start_rewrite';
    row.replacedByFreshStart=true;
    invalidated.push(chapter);
  }
  index.invalidations??=[];
  if (invalidated.length) {
    index.invalidations.push({
      fromChapter:Math.min(...invalidated),
      throughChapter:Math.max(...invalidated),
      causedByChapter:null,
      taskId:null,
      reason:'author_fresh_start_rewrite',
      at,
    });
  }
  index.bootstrap=null;
  index.freshStart={
    mode:'fresh-start',
    knowledgeVersion,
    reason:resetReason,
    at,
  };
  index.updatedAt=at;
  await writeJson(HISTORY_INDEX,index);

  log.rows??=[];
  log.rows.push({
    at,
    mode:'fresh-start-reset',
    knowledgeVersion,
    throughChapter:0,
    reason:resetReason,
    proseFiles:[],
    replaced:{
      lastCompletedChapter:Number(previousCurrent?.lastCompletedChapter??0),
      sourceKnowledgeVersion:previousCurrent?.sourceKnowledgeVersion??null,
      summaries:Number(previousSummaries?.rows?.length??0),
      facts:Number(previousFacts?.rows?.length??0),
      hooks:Number(previousHooks?.rows?.length??0),
    },
  });
  log.rows=log.rows.slice(-100);
  await writeJson(PROSE_BOOTSTRAP_LOG,log);

  return {
    ok:true,
    mode:'fresh-start',
    lastCompletedChapter:0,
    knowledgeVersion,
    invalidatedHistoricalChapters:invalidated.sort((a,b)=>a-b),
    at,
  };
}


export async function narrativeHistoryReport({from=1,to=null}={}) {
  await ensureNarrativeHistory();
  const index = await readJson(HISTORY_INDEX);
  const rows = Object.entries(index.chapters ?? {})
    .map(([key,row])=>({chapter:Number(key),...row}))
    .filter((row)=>row.chapter>=Number(from||1) && (!to || row.chapter<=Number(to)))
    .sort((a,b)=>a.chapter-b.chapter);
  return {
    schemaVersion:'1.0',
    generatedAt:nowIso(),
    rows,
    invalidations:index.invalidations ?? [],
    counts:{
      chapters:rows.length,
      valid:rows.filter((x)=>x.valid!==false).length,
      invalid:rows.filter((x)=>x.valid===false).length,
      withBefore:rows.filter((x)=>x.beforeFile).length,
      withAfter:rows.filter((x)=>x.afterFile).length,
    }
  };
}
