const freezeValues=(values)=>Object.freeze(Object.fromEntries(values.map((value)=>[value,value])));

export const WORKFLOW_STAGES=freezeValues([
  'CONTEXT_COMPILE','SCENE_PLANNER','WRITER','CRITIC','REVISER',
  'WRITING_EVAL','VIETNAMESE_FINAL','NARRATIVE_DELTA','SETTLEMENT','PACKAGING',
]);

export const SKILL_MODES=freezeValues([
  'GENERATE','DIAGNOSE','REWRITE','EVALUATE','POLISH','PREVIEW','PUBLISH_PACKAGE',
]);

export const CREATIVE_STAGE_ORDER=Object.freeze(Object.values(WORKFLOW_STAGES));

const SKILL_OWNED_STAGES=new Set(['SCENE_PLANNER','WRITER','CRITIC','REVISER','WRITING_EVAL','VIETNAMESE_FINAL','PACKAGING']);
const FORBIDDEN_OUTPUT_STATUSES=new Set(['DONE','SETTLED','PUBLISHED']);
const CONTEXT_IDENTITY_FIELDS=Object.freeze([
  'taskId','projectId','storyId','chapterId','knowledgeVersion','language',
  'styleProfile','styleIntensity','provenanceRefs','lockedConstraints',
]);
const TRANSITIONS=Object.freeze({
  CONTEXT_COMPILE:Object.freeze(['SCENE_PLANNER','WRITER']),
  SCENE_PLANNER:Object.freeze(['WRITER']),
  WRITER:Object.freeze(['CRITIC','REVISER','WRITING_EVAL','VIETNAMESE_FINAL','NARRATIVE_DELTA']),
  CRITIC:Object.freeze(['REVISER','WRITING_EVAL','VIETNAMESE_FINAL','NARRATIVE_DELTA']),
  REVISER:Object.freeze(['WRITING_EVAL','VIETNAMESE_FINAL','NARRATIVE_DELTA']),
  WRITING_EVAL:Object.freeze(['VIETNAMESE_FINAL','NARRATIVE_DELTA']),
  VIETNAMESE_FINAL:Object.freeze(['NARRATIVE_DELTA']),
  NARRATIVE_DELTA:Object.freeze(['SETTLEMENT']),
  SETTLEMENT:Object.freeze(['PACKAGING']),
  PACKAGING:Object.freeze([]),
});
const MODE_BY_STAGE=Object.freeze({
  SCENE_PLANNER:'GENERATE',WRITER:'GENERATE',CRITIC:'DIAGNOSE',REVISER:'REWRITE',
  WRITING_EVAL:'EVALUATE',VIETNAMESE_FINAL:'POLISH',PACKAGING:'PREVIEW',
});

function upper(value) {
  return String(value??'').trim().toUpperCase();
}

function list(value) {
  return [...new Set((Array.isArray(value)?value:[]).map(upper).filter(Boolean))];
}

function clone(value) {
  if (typeof structuredClone==='function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

function deepFreeze(value) {
  if (!value || typeof value!=='object' || Object.isFrozen(value)) return value;
  for (const child of Object.values(value)) deepFreeze(child);
  return Object.freeze(value);
}

function requiredString(value,label) {
  const normalized=String(value??'').trim();
  if (!normalized) throw new Error(`${label} là bắt buộc.`);
  return normalized;
}

function assertNoRuntimeStatus(output,label) {
  for (const field of ['status','workflowStatus','lifecycleStatus']) {
    const status=upper(output?.[field]);
    if (FORBIDDEN_OUTPUT_STATUSES.has(status)) {
      throw new Error(`${label} không được tự đặt ${field}=${status}.`);
    }
  }
}

function assertContextIdentity(actual,expected) {
  for (const field of CONTEXT_IDENTITY_FIELDS) {
    if (JSON.stringify(actual?.[field]??null)!==JSON.stringify(expected?.[field]??null)) {
      throw new Error(`Reviser phải giữ nguyên Creative Context field ${field}.`);
    }
  }
}

export function stageModeForTask(taskType,{packagingMode='PREVIEW'}={}) {
  const task=String(taskType??'').trim().toLowerCase();
  if (task==='write_chapter') return {stage:'WRITER',mode:'GENERATE'};
  if (task==='writing_feedback') return {stage:'CRITIC',mode:'DIAGNOSE'};
  if (task==='prose_revise') return {stage:'REVISER',mode:'REWRITE'};
  if (task==='writing_evaluation') return {stage:'WRITING_EVAL',mode:'EVALUATE'};
  if (task==='reader_packaging') return {stage:'PACKAGING',mode:upper(packagingMode)};
  return {stage:'CONTEXT_COMPILE',mode:null};
}

export function validateStageTransition(from,to) {
  const source=upper(from);
  const target=upper(to);
  if (!WORKFLOW_STAGES[source]) throw new Error(`Workflow stage không hợp lệ: ${source||'(empty)'}.`);
  if (!WORKFLOW_STAGES[target]) throw new Error(`Workflow stage không hợp lệ: ${target||'(empty)'}.`);
  if (!(TRANSITIONS[source]??[]).includes(target)) {
    throw new Error(`Workflow transition không hợp lệ: ${source} → ${target}.`);
  }
  return {from:source,to:target};
}

export function validateSkillInvocation({skill,stage,mode,projectId,output=null}={}) {
  if (!skill || typeof skill!=='object') throw new Error('Skill invocation thiếu skill contract.');
  const currentStage=upper(stage);
  const requestedMode=upper(mode);
  if (upper(skill.status)!=='ACTIVE') throw new Error(`Skill ${skill.name??skill.skillId??'(unknown)'} phải ở trạng thái ACTIVE.`);
  if (!SKILL_OWNED_STAGES.has(currentStage)) {
    throw new Error(`Stage ${currentStage} do runtime sở hữu, không được thay bằng skill.`);
  }
  const allowedStages=list(skill.allowedStages??skill.runtimeStages);
  if (!allowedStages.includes(currentStage)) {
    throw new Error(`Skill ${skill.name??skill.skillId??'(unknown)'} không được gọi ở stage ${currentStage}.`);
  }
  const supportedModes=list(skill.supportedModes);
  const effectiveModes=supportedModes.length?supportedModes:[MODE_BY_STAGE[currentStage]].filter(Boolean);
  if (!effectiveModes.includes(requestedMode)) {
    throw new Error(`Skill ${skill.name??skill.skillId??'(unknown)'} không hỗ trợ mode ${requestedMode}.`);
  }
  const forbiddenScope=list(skill.mutationScopes).find((scope)=>/CANON|STATE|SETTLEMENT|PUBLICATION/.test(scope));
  if (forbiddenScope) throw new Error(`Skill không được sở hữu mutation scope ${forbiddenScope}.`);
  if (currentStage==='CRITIC' && requestedMode!=='DIAGNOSE') {
    throw new Error('Critic chỉ được gọi specialist ở mode DIAGNOSE.');
  }
  if (currentStage==='REVISER' && requestedMode!=='REWRITE') {
    throw new Error('Reviser chỉ được gọi specialist ở mode REWRITE.');
  }
  if (currentStage==='VIETNAMESE_FINAL' && requestedMode!=='POLISH') throw new Error('Vietnamese Final must run in POLISH mode.');
  if (skill.scope==='PROJECT' && requiredString(projectId,'projectId')!==String(skill.source??'')) {
    throw new Error(`Project-scoped skill ${skill.name??skill.skillId??'(unknown)'} không thuộc project ${projectId}.`);
  }
  if (output) assertNoRuntimeStatus(output,'Skill output');
  return {skillId:skill.skillId??null,stage:currentStage,mode:requestedMode};
}

export function planSkillInvocations(skills=[],{projectId='',knowledgeVersion='',packagingMode='PREVIEW'}={}) {
  const plan=[];
  for (const skill of skills) {
    if (upper(skill?.status)!=='ACTIVE') continue;
    requiredString(skill.skillId,'Skill invocation skillId');
    if (skill.version==null || String(skill.version).trim()==='') throw new Error(`Skill ${skill.skillId} thiếu exact version.`);
    for (const stage of list(skill.allowedStages??skill.runtimeStages)) {
      if (!SKILL_OWNED_STAGES.has(stage)) continue;
      const mode=stage==='PACKAGING'?upper(packagingMode):MODE_BY_STAGE[stage];
      if (!mode) continue;
      validateSkillInvocation({skill,stage,mode,projectId});
      plan.push({
        skillId:skill.skillId??null,
        slug:String(skill.slug??skill.name??String(skill.sourceRef??skill.entrypoint??'').split('/').filter(Boolean).at(-2)??skill.skillId??'unknown'),
        skillVersion:skill.version??null,
        versionId:`${skill.skillId??'unknown'}@${skill.version??'unknown'}`,
        stage,
        mode,
        reasons:clone(Array.isArray(skill.reasons)?skill.reasons:[]),
        knowledgeVersion:String(knowledgeVersion??''),
        source:skill.source??null,
        scope:skill.scope??null,
        sourceRef:skill.sourceRef??skill.entrypoint??null,
        sourceVersion:skill.sourceHash??null,
      });
    }
  }
  return plan;
}

export function createCreativeContextPackage(input={}) {
  const styleIntensity=input.styleIntensity==null?0.5:Number(input.styleIntensity);
  if (!Number.isFinite(styleIntensity) || styleIntensity<0 || styleIntensity>1) {
    throw new Error('Creative Context styleIntensity phải trong khoảng 0..1.');
  }
  const context={
    schemaVersion:'1.0',
    taskId:requiredString(input.taskId,'Creative Context taskId'),
    projectId:requiredString(input.projectId,'Creative Context projectId'),
    storyId:requiredString(input.storyId??input.projectId,'Creative Context storyId'),
    ...(input.chapterId==null?{}:{chapterId:String(input.chapterId)}),
    knowledgeVersion:requiredString(input.knowledgeVersion,'Creative Context knowledgeVersion'),
    provenanceRefs:clone(Array.isArray(input.provenanceRefs)?input.provenanceRefs:[]),
    language:String(input.language??'vi').trim()||'vi',
    styleProfile:String(input.styleProfile??'VI_MODERN_LITERARY').trim()||'VI_MODERN_LITERARY',
    styleIntensity,
    pov:clone(input.pov&&typeof input.pov==='object'?input.pov:{}),
    knowledgeState:clone(input.knowledgeState&&typeof input.knowledgeState==='object'?input.knowledgeState:{}),
    lockedConstraints:clone(Array.isArray(input.lockedConstraints)?input.lockedConstraints:[]),
    terminology:clone(Array.isArray(input.terminology)?input.terminology:[]),
    projectVoice:clone(input.projectVoice&&typeof input.projectVoice==='object'?input.projectVoice:{}),
    selectedRoute:clone(input.selectedRoute??null),
    localIntent:clone(input.localIntent??null),
    unresolvedThreads:clone(Array.isArray(input.unresolvedThreads)?input.unresolvedThreads:[]),
  };
  return deepFreeze(context);
}

export function validateCriticResult(result={}) {
  assertNoRuntimeStatus(result,'Critic output');
  const mutationFields=['revisedProse','authoritativeProse','changedFiles','delta','settlement','publicationMapping'];
  const illegal=mutationFields.find((field)=>result?.[field]!=null);
  if (illegal) throw new Error(`Critic là diagnostic-only; không được trả authoritative mutation field ${illegal}.`);
  const findings=Array.isArray(result.findings)?result.findings:[];
  for (const [index,finding] of findings.entries()) {
    for (const field of ['location','issue','severity','suggestedDirection','constraintRisk']) {
      if (!String(finding?.[field]??'').trim()) throw new Error(`Critic finding[${index}].${field} là bắt buộc.`);
    }
  }
  return {findings:clone(findings)};
}

export function validateReviserResult(result={},expectedContext={}) {
  assertNoRuntimeStatus(result,'Reviser output');
  requiredString(result.revisedProse,'Reviser revisedProse');
  if (!result.context) throw new Error('Reviser output thiếu Creative Context.');
  assertContextIdentity(result.context,expectedContext);
  if (result.delta!=null || result.settlement!=null || result.publicationMapping!=null) {
    throw new Error('Reviser không được tự tạo authoritative Delta, Settlement hoặc publication mapping.');
  }
  return {revisedProse:result.revisedProse,context:expectedContext};
}

export function validateNarrativeDeltaContract(delta={},expected={}) {
  if (!delta.target || typeof delta.target!=='object') throw new Error('Narrative Delta thiếu target identity.');
  requiredString(delta.target.type,'Narrative Delta target.type');
  requiredString(delta.target.id,'Narrative Delta target.id');
  const sourceProseVersion=requiredString(delta.sourceProseVersion,'Narrative Delta sourceProseVersion');
  const knowledgeVersion=requiredString(delta.knowledgeVersion,'Narrative Delta knowledgeVersion');
  if (expected.sourceProseVersion && sourceProseVersion!==String(expected.sourceProseVersion)) {
    throw new Error(`Narrative Delta sourceProseVersion stale: ${sourceProseVersion} → ${expected.sourceProseVersion}.`);
  }
  if (expected.knowledgeVersion && knowledgeVersion!==String(expected.knowledgeVersion)) {
    throw new Error(`Narrative Delta knowledgeVersion stale: ${knowledgeVersion} → ${expected.knowledgeVersion}.`);
  }
  if (!Array.isArray(delta.provenanceRefs) || delta.provenanceRefs.length===0) {
    throw new Error('Narrative Delta provenanceRefs là bắt buộc.');
  }
  assertNoRuntimeStatus(delta,'Narrative Delta');
  return clone(delta);
}
