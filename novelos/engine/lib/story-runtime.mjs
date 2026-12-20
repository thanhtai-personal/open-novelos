import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  GLOBAL_SKILLS_ROOT, ROOT, RUNTIME, USER_SKILLS_ROOT, atomicWrite, buildIndex, collectStorySourceFiles,
  ensureDir, fileHash, loadConfig, nowIso, readJson, rel, resolveStorySourcePath, safeResolve, sha256,
  sourcePathIsExcluded, storySourcePath, stripMarkdown, tokenize, walkFiles, writeJson
} from '@novelos/root/engine/lib/core.mjs';
import {
  WRITING_CATEGORIES, createWritingArtifacts, ensureWritingState, inferWritingFacets,
  loadWritingMemory, settleWritingMemory, writingAuthority, writingCategoryFor, writingPathBoost, writingStatus
} from '@novelos/root/engine/lib/writing-runtime.mjs';
import { approvedChapterCard } from '@novelos/root/engine/lib/author-flow-runtime.mjs';
import { recoverPendingRuntimeTransactions, runtimeTransactionStatus, withRuntimeLock, withRuntimeTransaction } from '@novelos/root/engine/lib/runtime-integrity.mjs';
import { acknowledgeNarrativeRebase, bootstrapNarrativeProjectionFromProse, narrativeChapterSnapshotFiles, narrativeHistoryReport, narrativeHistoryStatus, narrativeRuntimeFiles, resetNarrativeProjectionToFreshStart, rewindNarrativeToBeforeChapter, snapshotNarrativeChapter } from '@novelos/root/engine/lib/narrative-history-runtime.mjs';
import { analyzeStructuredSource, isCurrentRetrievalSource, parseChapterCardsFromSource, persistStructureHealth, sourceStructureStatus } from '@novelos/root/engine/lib/source-structure-runtime.mjs';
import { approvedChapterOutlineNodes } from '@novelos/root/engine/lib/approved-chapter-outline-projection.mjs';
import {
  STORY_GRAPH_FILE, chapterNodeId, inheritedOutlineCanonNodeIds, outlineGraphStatus, persistStoryGraph,
  sourceRefsForCanonNodeIds, storyGraphStatus
} from '@novelos/root/engine/lib/story-graph-runtime.mjs';
import { buildGraphContextEnvelope } from '@novelos/root/engine/lib/story-graph-context.mjs';
import { isStoryGraphSourcePath, parseStoryGraphSourceRecord } from '@novelos/root/engine/lib/story-graph-source-edits.mjs';
import { clearDirtyNodes, markDirtyNodesForSourceChanges, updatedDirtyNodeIdsForSourceEdits } from '@novelos/root/engine/lib/story-dirty-runtime.mjs';
import {
  CHAPTER_NODE_USAGE_FILE, deriveChapterWriteEnvelope, ensureChapterNodeUsage, persistChapterNodeUsage,
  pruneChapterNodeUsageFrom, readChapterNodeUsage, updateChapterNodeUsageKnowledge, validateChapterNodeUsage
} from '@novelos/root/engine/lib/chapter-node-runtime.mjs';
import { writePublicWikiProjection } from '@novelos/root/engine/lib/public-wiki-projection.mjs';
import { buildSkillCatalog, rankSkillCatalog } from '@novelos/root/engine/lib/skill-catalog.mjs';
import { latestProjectionBeforeChapter } from '@novelos/root/engine/lib/chapter-state-timeline.mjs';
import {
  buildVietnameseWritingContext, composeVietnameseSkillRoute, normalizeRevisionMode,
} from '@novelos/root/engine/lib/vietnamese-skill-runtime.mjs';
import { loadVietnameseLexicalContext } from '@novelos/root/engine/lib/vietnamese-lexicon.mjs';
import {
  createCreativeContextPackage, planSkillInvocations, stageModeForTask, validateNarrativeDeltaContract,
} from '@novelos/root/engine/lib/creative-workflow-contract.mjs';
import { requireApprovedOutlineNodes } from '@novelos/root/engine/lib/ai-approved-outline-gate.mjs';
import { chapterGraphCardsFromRegistry, missingChapterGraphBindings } from '@novelos/root/engine/lib/chapter-registry-graph.mjs';

const SOURCE_INDEX = path.join(RUNTIME, 'indexes', 'source-index.json');
const STORY_INDEX = path.join(RUNTIME, 'indexes', 'story-section-index.json');
const SKILL_CATALOG = path.join(RUNTIME, 'indexes', 'skill-catalog.json');
const STORY_MAP = path.join(RUNTIME, 'state', 'development', 'story-map.json');
const TASK_MEMORY = path.join(RUNTIME, 'state', 'development', 'task-memory.json');
const DECISIONS = path.join(RUNTIME, 'state', 'development', 'decision-ledger.json');
const CURRENT_STATE = path.join(RUNTIME, 'state', 'narrative', 'current-state.json');
const SUMMARIES = path.join(RUNTIME, 'state', 'narrative', 'chapter-summaries.json');
const FACTS = path.join(RUNTIME, 'state', 'narrative', 'facts.json');
const HOOKS = path.join(RUNTIME, 'state', 'narrative', 'hooks.json');
const TASK_ROOT = path.join(RUNTIME, 'runtime', 'tasks');
const ACTIVE_TASK = path.join(RUNTIME, 'runtime', 'active-task.json');
const KNOWLEDGE_MANIFEST = path.join(RUNTIME, 'state', 'knowledge', 'manifest.json');
const STORY_GRAPH_DIRTY_FILE = path.join(RUNTIME, 'state', 'graph', 'dirty-nodes.json');
const OUTLINE_STORY_FIRST_PATH = '@novelos/skills/outline-engineering/references/story-first-overtechnicalization.md';
const OUTLINE_ENGINEERING_PATH = '@novelos/skills/outline-engineering/SKILL.md';
const LIVING_OUTLINE_PATH = '@novelos/skills/living-outline-generation/SKILL.md';
const PROJECT_LIVING_OUTLINE_PATH = 'skills/novelos-living-outline-generation/SKILL.md';
const PROJECT_OUTLINE_ADAPTER_PATH = 'skills/outline-engineering/SKILL.md';
const SCENE_BEAT_PLANNING_PATH = '@novelos/skills/scene-beat-planning/SKILL.md';
const NOVEL_WRITING_PATH = '@novelos/skills/novel-writing/SKILL.md';
const FICTION_CRITIC_PATH = '@novelos/skills/fiction-critic/SKILL.md';
const PROSE_EDITING_REWRITE_PATH = '@novelos/skills/prose-editing-rewrite/SKILL.md';
const VIETNAMESE_NATIVE_PROSE_PATH = '@novelos/skills/vietnamese-native-prose/SKILL.md';
const WRITING_EVALUATION_MEMORY_PATH = '@novelos/skills/writing-evaluation-memory/SKILL.md';
const CASEBOOK_PROTOCOL_PATH = '@novelos/skills/outline-engineering/references/recognizable-plot-prose-study-protocol.md';
const VOID_CASEBOOK_PATH = '@novelos/skills/outline-engineering/references/comparative-casebook-void-rule-worlds.md';
const CULTIVATION_CASEBOOK_PATH = '@novelos/skills/outline-engineering/references/comparative-casebook-cultivation-civilizations.md';
const PRIMORDIAL_CASEBOOK_PATH = '@novelos/skills/outline-engineering/references/comparative-casebook-primordial-cosmologies.md';
const PROJECT_WRITING_PROFILE_PATH = 'writing-profile/Ho_So_Tieu_Chi_Sang_Tac.md';

export const AI_WRITE_CHAPTER_STAGE_CONTRACT = Object.freeze([
  Object.freeze({ id:'scene_planner', label:'Scene Planner', owner:'runtime+skill', activation:'conditional' }),
  Object.freeze({ id:'writer', label:'Writer', owner:'runtime+skill', activation:'required' }),
  Object.freeze({ id:'critic', label:'Critic', owner:'runtime+skill', activation:'required_diagnosis' }),
  Object.freeze({ id:'reviser', label:'Reviser', owner:'runtime+skill', activation:'on_material_findings' }),
  Object.freeze({ id:'writing_eval', label:'Writing Eval', owner:'runtime+skill', activation:'conditional' }),
  Object.freeze({ id:'delta', label:'Delta', owner:'runtime', activation:'required_for_ai_persistence' }),
  Object.freeze({ id:'settle', label:'Settle', owner:'runtime', activation:'required_for_ai_persistence' }),
]);

export const AI_WRITE_CHAPTER_PIPELINE_LABEL = AI_WRITE_CHAPTER_STAGE_CONTRACT
  .map((stage)=>stage.label)
  .join(' → ');

const CRAFT_CATEGORIES = ['writing-rule','writing-craft','writing-genre','writing-example','writing-contrast','writing-anti-pattern','writing-rubric','style'];
const DEFAULT_PROFILES = {
  write_chapter:      { budgetChars: 50000, topSections: 18, maxSkillBodies:4, categories: ['chapter-list','outline','canon','character','idea','audit-rule','governance',...CRAFT_CATEGORIES], recentProse: 2, writingReserveRatio:0.32, writingTopSections:7 },
  prose_revise:       { budgetChars: 50000, topSections: 17, maxSkillBodies:5, categories: ['chapter-list','outline','canon','character','audit-rule','governance','prose',...CRAFT_CATEGORIES], recentProse: 2, writingReserveRatio:0.36, writingTopSections:7 },
  outline_edit:       { budgetChars: 52000, topSections: 17, maxSkillBodies:4, categories: ['outline','chapter-list','canon','character','idea','audit-rule','governance',...CRAFT_CATEGORIES], recentProse: 0, writingReserveRatio:0.12, writingTopSections:3 },
  chapter_list_edit:  { budgetChars: 56000, topSections: 19, maxSkillBodies:4, categories: ['chapter-list','outline','canon','character','idea','audit-rule','governance',...CRAFT_CATEGORIES], recentProse: 0, writingReserveRatio:0.12, writingTopSections:3 },
  canon_edit:         { budgetChars: 44000, topSections: 14, maxSkillBodies:3, categories: ['canon','character','outline','chapter-list','governance','audit-rule'], recentProse: 0, writingReserveRatio:0 },
  character_edit:     { budgetChars: 46000, topSections: 15, maxSkillBodies:3, categories: ['character','canon','outline','chapter-list','governance',...CRAFT_CATEGORIES], recentProse: 0, writingReserveRatio:0.10, writingTopSections:2 },
  faction_edit:       { budgetChars: 44000, topSections: 14, maxSkillBodies:3, categories: ['canon','character','outline','chapter-list','governance'], recentProse: 0, writingReserveRatio:0 },
  audit_conflict:     { budgetChars: 60000, topSections: 23, maxSkillBodies:3, categories: ['canon','outline','chapter-list','character','idea','audit-rule','governance',...CRAFT_CATEGORIES], recentProse: 1, writingReserveRatio:0.18, writingTopSections:4 },
  writing_feedback:   { budgetChars: 30000, topSections: 10, maxSkillBodies:3, categories: ['prose','character',...CRAFT_CATEGORIES], recentProse: 1, writingReserveRatio:0.45, writingTopSections:6 },
  skill_update:       { budgetChars: 28000, topSections: 14, maxSkillBodies:6, categories: ['governance','writing-rule','writing-craft','writing-rubric','writing-genre','style','supporting'], recentProse: 0, writingReserveRatio:0, writingTopSections:0 },
  research_lookup:    { budgetChars: 36000, topSections: 12, maxSkillBodies:3, categories: ['canon','character','outline','chapter-list','idea','governance','style','supporting'], recentProse: 0, writingReserveRatio:0 }
};

function normalizeText(value) {
  return String(value ?? '').normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
}

function wantsLivingOutline(query) {
  const q = normalizeText(query);
  return /living outline|causal future|candidate future|possibility space|route selection|nhieu (?:tuong lai|huong|route)|3\s*[–—-]\s*5/.test(q)
    || (/kham pha|sinh|tao|mo/.test(q) && /tuong lai|phuong an|route|tuyen tiep|arc moi|phase moi|zero rebuild/.test(q));
}

export function isSkillEntrypointPath(relative) {
  const p=String(relative??'').replaceAll('\\','/');
  return p==='skills/SKILL.md'
    || /^(?:skills|\.agents\/skills)\/[^/]+\/SKILL\.md$/.test(p)
    || /^@novelos\/(?:skills|user-skills)\/[^/]+\/SKILL\.md$/.test(p);
}

export function isSkillSystemSourcePath(relative) {
  const p=String(relative??'').replaceAll('\\','/');
  return p==='AGENTS.md'
    || p==='DEMO_STORY_MASTER_SOURCE_FIRST_PROMPT.md'
    || p.startsWith('skills/')
    || p.startsWith('.agents/skills/')
    || p.startsWith('@novelos/skills/')
    || p.startsWith('@novelos/user-skills/');
}

export function workflowSkillEntrypoints(taskType,routeOptions={}) {
  const base=({
    write_chapter:[
      SCENE_BEAT_PLANNING_PATH,
      NOVEL_WRITING_PATH,
      FICTION_CRITIC_PATH,
      PROSE_EDITING_REWRITE_PATH,
      WRITING_EVALUATION_MEMORY_PATH,
    ],
    prose_revise:[PROSE_EDITING_REWRITE_PATH],
    writing_feedback:[FICTION_CRITIC_PATH,WRITING_EVALUATION_MEMORY_PATH],
  })[taskType]??[];
  const composition=composeVietnameseSkillRoute({taskType,...routeOptions});
  return [...new Set([...base,...composition.capabilities.map((row)=>row.sourceRef)])];
}

// Full workflow routing is recorded independently from context hydration.
// Stage contracts generated by the runtime cover planner/critic/evaluation;
// only bodies needed by the active model pass consume the finite truth budget.
export function workflowSkillBodies(taskType,routeOptions={}) {
  const composition=composeVietnameseSkillRoute({taskType,...routeOptions});
  const pathFor=(slug)=>`@novelos/skills/${slug}/SKILL.md`;
  const isVietnamese=/^(?:vi|vietnamese)(?:$|[-_])/iu.test(composition.outputLanguage);
  const primaryGenre=isVietnamese && composition.genres[0]
    ? pathFor(`genre-${composition.genres[0]}-vi`) : null;
  return ({
    write_chapter:[NOVEL_WRITING_PATH,primaryGenre,
      ...composition.capabilities.filter(row=>row.stages.includes('writer') &&
        /\/action-combat|\/dialogue-subtext|\/description-atmosphere/.test(row.sourceRef))
        .slice(0,2).map(row=>row.sourceRef)].filter(Boolean),
    prose_revise:[PROSE_EDITING_REWRITE_PATH,primaryGenre].filter(Boolean),
    writing_feedback:[FICTION_CRITIC_PATH].filter(Boolean),
  })[taskType]??[];
}

function nodeIdList(value) {
  const rows=Array.isArray(value)?value:String(value??'').split(/[,;\s]+/);
  return [...new Set(rows.map((item)=>String(item??'').trim()).filter(Boolean))];
}

function argumentList(value) {
  if (Array.isArray(value)) return [...new Set(value.map((item)=>String(item??'').trim()).filter(Boolean))];
  return [...new Set(String(value??'').split(/[,;|]/).map((item)=>item.trim()).filter(Boolean))];
}

export function creativeIdeaScopesForTask(taskType) {
  const normalized=String(taskType??'').trim().toLowerCase();
  if (['world_initial','world_bootstrap','project_create','concept'].some((token)=>normalized.includes(token))) {
    return ['GENERAL','WORLD_INITIAL'];
  }
  if (['write_chapter','prose_revise','writing_feedback','scene'].some((token)=>normalized.includes(token))) {
    return ['GENERAL','SCENE'];
  }
  return ['GENERAL','MOTIF'];
}

export function ideaScopeAllowedForTask(taskType, metadata={}) {
  const scope=String(metadata.creativeScope??'GENERAL').trim().toUpperCase()||'GENERAL';
  if (!creativeIdeaScopesForTask(taskType).includes(scope)) return false;
  return !(String(taskType??'').toLowerCase()==='write_chapter'
    && String(metadata.role??'PROJECT').toUpperCase()==='SOURCE_PATTERN'
    && scope==='GENERAL');
}

export function isSceneDescriptionResourcePath(relative) {
  const value=String(relative??'').replaceAll('\\','/');
  return value.startsWith('@novelos/skills/novel-writing/references/craft/')
    || value.endsWith('/novel-writing/references/xianxia-scene-description.md');
}

function isMotifResourcePath(relative) {
  return /(?:^|[/_-])motif(?:[/_.-]|$)/iu.test(String(relative??''));
}

function categoryFor(relative) {
  const writingCategory = writingCategoryFor(relative);
  if (writingCategory) return writingCategory;
  if (relative.includes('BUG_BASE')) return 'audit-rule';
  if (relative.startsWith('canon/06-danh-sach-chuong/')) return 'chapter-list';
  if (relative.startsWith('canon/05-dan-y/')) return 'outline';
  if (relative.startsWith('canon/')) return 'canon';
  if (relative.startsWith('characters/')) return 'character';
  if (relative.startsWith('ideas/')) return 'idea';
  if (relative === 'skills/SKILL.md' || relative === 'README.md' || relative === 'AGENTS.md'
    || relative === 'DEMO_STORY_MASTER_SOURCE_FIRST_PROMPT.md' || relative === 'master-promp.md'
    || relative.startsWith('.agents/skills/')) return 'governance';
  if (relative.startsWith('@novelos/skills/project-source-management/')) return 'governance';
  if (/^manuscript\/(raw|drafts|ready)\//.test(relative)) return 'prose';
  return 'supporting';
}

function authorityFor(category) {
  const writing = writingAuthority(category);
  if (writing) return writing;
  return ({ canon:100, 'chapter-list':100, outline:98, character:96, 'audit-rule':94, governance:88, prose:82, idea:58, supporting:50 })[category] ?? 40;
}

function runtimeSkillCategory(category) {
  return ({
    ARC_OUTLINE:'writing-rule',CHAPTER_OUTLINE:'writing-craft',CHAPTER_WRITING:'writing-craft',
    CONTINUITY:'governance',CRITIQUE:'writing-rubric',IDEATION:'writing-craft',POV:'writing-craft',
    REVISION:'writing-craft',SCENE_WRITING:'writing-craft',STYLE:'style',XIANXIA_AUTHENTICITY:'writing-genre',
  })[category]??category;
}

async function loadStoryConfig() {
  const base = await loadConfig();
  const configured = base.storyRuntime?.taskProfiles ?? {};
  const profiles = {};
  for (const [name, defaults] of Object.entries(DEFAULT_PROFILES)) profiles[name] = { ...defaults, ...(configured[name] ?? {}) };
  return {
    ...base,
    storyRuntime: {
      sectionMaxChars: 5200,
      sectionOverlapChars: 450,
      ...(base.storyRuntime ?? {}),
      taskProfiles: profiles
    }
  };
}

async function ensureState() {
  await ensureWritingState();
  await ensureChapterNodeUsage();
  const defaults = [
    [TASK_MEMORY, { schemaVersion:'2.0', rows:[] }],
    [DECISIONS, { schemaVersion:'2.0', rows:[] }],
    [CURRENT_STATE, { schemaVersion:'2.0', lastCompletedChapter:0, characters:{}, locations:{}, items:{}, knowledge:{}, updatedAt:null }],
    [SUMMARIES, { schemaVersion:'2.0', rows:[] }],
    [FACTS, { schemaVersion:'2.0', rows:[] }],
    [HOOKS, { schemaVersion:'2.0', rows:[] }],
    [KNOWLEDGE_MANIFEST, { schemaVersion:'1.0', version:null, generatedAt:null, files:[], changedFiles:[] }]
  ];
  for (const [file, value] of defaults) {
    await ensureDir(path.dirname(file));
    if (!fs.existsSync(file)) await writeJson(file, value);
  }
  await ensureDir(TASK_ROOT);
}


export function parseSectionContextDirective(line) {
  const match=String(line??'').match(/^\s*<!--\s*NOVELOS-CONTEXT\s*:\s*(.*?)\s*-->\s*$/i);
  if (!match) return null;
  const values={};
  for (const token of match[1].split(/\s*;\s*/).filter(Boolean)) {
    const pair=token.match(/^([A-Za-z][A-Za-z0-9_-]*)\s*=\s*(.+)$/);
    if (!pair) continue;
    const key=pair[1];
    const raw=pair[2].trim().replace(/^["']|["']$/g,'');
    if (['availableFromChapter','availableUntilChapter','povRevealFromChapter'].includes(key)) {
      const value=Number(raw);
      if (Number.isFinite(value)&&value>0) values[key]=Math.trunc(value);
      continue;
    }
    if (['authorOnly'].includes(key)) values[key]=/^(?:1|true|yes|on)$/i.test(raw);
  }
  return values;
}

function splitSectionByContextDirectives(section) {
  const lines=String(section.text??'').split(/\r?\n/);
  const out=[];
  let metadata={};
  let buffer=[];
  let startLine=section.startLine;
  let lineNo=section.startLine;
  const onlyHeadingOrWhitespace=()=>buffer.every((line)=>!line.trim()||/^#{1,6}\s+/.test(line));
  const flush=()=>{
    const text=buffer.join('\n').trim();
    if (text && !onlyHeadingOrWhitespace()) out.push({...section,startLine,text,...metadata});
    buffer=[];
  };
  for (const line of lines) {
    const directive=parseSectionContextDirective(line);
    if (directive) {
      if (!onlyHeadingOrWhitespace()) flush();
      metadata={...metadata,...directive};
      if (!buffer.length) startLine=lineNo+1;
      lineNo+=1;
      continue;
    }
    if (!buffer.length) startLine=lineNo;
    buffer.push(line);
    lineNo+=1;
  }
  const text=buffer.join('\n').trim();
  if (text) out.push({...section,startLine,text,...metadata});
  return out;
}

function splitMarkdown(relative, content, maxChars) {
  const lines = content.split(/\r?\n/);
  const raw = [];
  let heading = '(mở đầu)';
  let start = 1;
  let buffer = [];
  const flush = () => {
    if (!buffer.length) return;
    raw.push({ heading, startLine:start, text:buffer.join('\n').trim() });
    buffer = [];
  };
  for (let i=0; i<lines.length; i+=1) {
    const match = lines[i].match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (match) {
      flush(); heading = match[2].trim(); start = i + 1; buffer = [lines[i]];
    } else {
      if (!buffer.length) start = i + 1;
      buffer.push(lines[i]);
    }
  }
  flush();
  const out = [];
  const contextualRaw=raw.flatMap((section)=>splitSectionByContextDirectives(section));
  for (const section of contextualRaw) {
    if (section.text.length <= maxChars) { out.push(section); continue; }
    const sectionLines = section.text.split(/\r?\n/);
    let chunk = '';
    let chunkStart = section.startLine;
    let lineNo = section.startLine;
    let part = 1;
    for (const line of sectionLines) {
      if (chunk && chunk.length + line.length + 1 > maxChars) {
        out.push({ ...section, heading:`${section.heading} [${part}]`, startLine:chunkStart, text:chunk.trim() });
        part += 1; chunk = ''; chunkStart = lineNo;
      }
      chunk += `${line}\n`; lineNo += 1;
    }
    if (chunk.trim()) out.push({ ...section, heading:`${section.heading} [${part}]`, startLine:chunkStart, text:chunk.trim() });
  }
  return out.map((section, i) => ({ ...section, id:`${relative}::${section.startLine}::${i+1}` }));
}

function ideaInlineField(content, label) {
  const escaped=String(label).replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
  const pattern='^\\*\\*'+escaped+':\\*\\*\\s*`?([^\\n`]*)`?\\s*$';
  const match=String(content??'').match(new RegExp(pattern,'mi'));
  return String(match?.[1]??'').trim();
}

function ideaRetrievalMetadata(relative, content) {
  if (!relative.startsWith('ideas/items/')) return null;
  const role=(ideaInlineField(content,'Role')||'PROJECT').toUpperCase();
  const type=(ideaInlineField(content,'Type')||'OTHER').toUpperCase();
  const inferredScope=role==='SOURCE_PATTERN'
    ? 'MOTIF'
    : type==='SCENE'
      ? 'SCENE'
      : type==='WORLDBUILDING'
        ? 'WORLD_INITIAL'
        : ['ARC','FORESHADOW','MYSTERY','CHARACTER','PAYOFF','CRAFT'].includes(type)
          ? 'MOTIF'
          : 'GENERAL';
  const metadata={
    role,
    creativeScope:(ideaInlineField(content,'Creative scope')||inferredScope).toUpperCase(),
    patternId:ideaInlineField(content,'Pattern ID'),
    motifFamilies:ideaInlineField(content,'Motif families'),
    storyFunctions:ideaInlineField(content,'Story functions'),
    pressureAxes:ideaInlineField(content,'Pressure axes'),
    retrievalKeys:ideaInlineField(content,'Retrieval keys'),
    sourceWorks:ideaInlineField(content,'Source works'),
    useWhen:ideaInlineField(content,'Use when'),
    avoidWhen:ideaInlineField(content,'Avoid when'),
    tags:ideaInlineField(content,'Tags'),
    scope:ideaInlineField(content,'Scope'),
  };
  metadata.hints=[
    metadata.role,metadata.creativeScope,metadata.patternId,metadata.motifFamilies,metadata.storyFunctions,
    metadata.pressureAxes,metadata.retrievalKeys,metadata.sourceWorks,metadata.useWhen,
    metadata.tags,metadata.scope
  ].filter(Boolean);
  return metadata;
}

function ideaRetrievalCapsule(relative, content, metadata) {
  const heading=String(content??'').match(/^#\s+(.+)$/m)?.[1]?.trim() || path.basename(relative);
  const summaryMatch=String(content??'').match(/^##\s+Tóm tắt\s*$([\s\S]*?)(?=^##\s+|\Z)/mi);
  const summary=stripMarkdown(summaryMatch?.[1]??'').replace(/\s+/g,' ').trim();
  const compactSummary=summary.length<=700 ? summary : `${summary.slice(0,699).trimEnd()}…`;
  const lines=[
    `Role: ${metadata.role||'PROJECT'}`,
    `Creative scope: ${metadata.creativeScope||'GENERAL'}`,
    metadata.patternId ? `Pattern: ${metadata.patternId}` : '',
    metadata.motifFamilies ? `Families: ${metadata.motifFamilies}` : '',
    metadata.storyFunctions ? `Functions: ${metadata.storyFunctions}` : '',
    metadata.pressureAxes ? `Pressure: ${metadata.pressureAxes}` : '',
    metadata.sourceWorks ? `Source works: ${metadata.sourceWorks}` : '',
    metadata.scope ? `Scope: ${metadata.scope}` : '',
    metadata.useWhen ? `Use when: ${metadata.useWhen}` : '',
    metadata.avoidWhen ? `Avoid when: ${metadata.avoidWhen}` : '',
    compactSummary ? `Summary: ${compactSummary}` : '',
    `Deep read: npm run novel -- idea show --id ${ideaInlineField(content,'Idea ID')||'IDEA-xxxx'}`,
  ].filter(Boolean);
  return { heading, text:lines.join('\n'), startLine:1 };
}

function ideaRouteCapsule(relative, content) {
  const heading=String(content??'').match(/^#\s+(.+)$/m)?.[1]?.trim() || path.basename(relative);
  const plain=stripMarkdown(content).replace(/\s+/g,' ').trim();
  const excerpt=plain.length<=900 ? plain : `${plain.slice(0,899).trimEnd()}…`;
  const text=[
    'Idea-system router/governance document. Do not treat this index page as story canon.',
    excerpt,
    'Retrieval: npm run novel -- idea search --query "<bài toán>" --limit 8',
    'Deep read: npm run novel -- idea show --id IDEA-xxxx',
  ].join('\n');
  return { heading, text, startLine:1 };
}

function sectionKeywords(relative, heading, text, retrievalHints=[]) {
  const priority = tokenize(`${relative} ${heading}`);
  const hinted = tokenize((retrievalHints ?? []).join(' '));
  const body = tokenize(stripMarkdown(text));
  return [...new Set([...priority, ...hinted, ...body])].slice(0, 320);
}

async function userSkillRetrievalMetadata(file) {
  if (!USER_SKILLS_ROOT) return null;
  const relative = path.relative(USER_SKILLS_ROOT,file);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || path.basename(file).toLowerCase() !== 'skill.md') return null;
  const indexFile = path.join(path.dirname(file),'skill.index.json');
  if (!fs.existsSync(indexFile)) return null;
  try {
    const value = await readJson(indexFile);
    const indexing = value?.indexing ?? {};
    const keywords = Array.isArray(indexing.keywords) ? indexing.keywords.map(String).filter(Boolean) : [];
    const triggerPhrases = Array.isArray(indexing.triggerPhrases) ? indexing.triggerPhrases.map(String).filter(Boolean) : [];
    const negativeTriggers = Array.isArray(indexing.negativeTriggers) ? indexing.negativeTriggers.map(String).filter(Boolean) : [];
    const taskTypes = Array.isArray(indexing.taskTypes) ? indexing.taskTypes.map(String).filter(Boolean) : [];
    const writingFacets = Array.isArray(indexing.writingFacets) ? indexing.writingFacets.map(String).filter(Boolean) : [];
    const hints = [...keywords,...triggerPhrases,...taskTypes,...writingFacets];
    const allowed = new Set(['writing-rule','writing-craft','writing-genre','writing-rubric','writing-anti-pattern','governance','supporting']);
    const category = allowed.has(String(indexing.category)) ? String(indexing.category) : 'writing-craft';
    const stat = await fsp.stat(indexFile);
    return {
      indexFile, category, hints, negativeTriggers, taskTypes, writingFacets, triggerPhrases,
      bytes:stat.size, mtimeMs:stat.mtimeMs
    };
  } catch {
    return null;
  }
}

function chapterRangeFromSection(relative, heading, text) {
  if (!['chapter-list','outline'].includes(categoryFor(relative))) return null;
  const source = `${heading}\n${text.slice(0,1200)}`;
  const match = source.match(/(?:`|\(|\[)?(\d{1,4})\s*[–—-]\s*(\d{1,4})(?:`|\)|\])?/);
  if (!match) return null;
  const from = Number(match[1]), to = Number(match[2]);
  if (!from || !to || to < from || to-from > 1500) return null;
  return { from, to };
}


export function sectionVisibleAtChapter(section, chapter) {
  const n=Number(chapter??0);
  if (!Number.isFinite(n)||n<=0) return true;
  const from=Number(section?.availableFromChapter??0);
  const until=Number(section?.availableUntilChapter??0);
  if (Number.isFinite(from)&&from>0&&n<from) return false;
  if (Number.isFinite(until)&&until>0&&n>until) return false;
  return true;
}

function sectionEpistemicLabel(section, chapter) {
  const n=Number(chapter??0);
  const reveal=Number(section?.povRevealFromChapter??0);
  const labels=[];
  if (section?.authorOnly===true) labels.push('AUTHOR-ONLY');
  if (Number.isFinite(reveal)&&reveal>0&&(!n||n<reveal)) labels.push(`POV-LOCKED<${reveal}`);
  return labels;
}

function parseChapterRows(relative, content) {
  return parseChapterCardsFromSource(relative, content);
}

async function indexStillFresh(index, files, skillCatalog=null) {
  if (index?.schemaVersion !== '3.5') return false;
  if (index?.parserVersion !== 'source-structure-v4-current-authority') return false;
  if (!index?.files || index.files.length !== files.length) return false;
  const byPath = new Map(index.files.map((row)=>[row.path,row]));
  const skillByPath = new Map((skillCatalog?.entries??[]).map((row)=>[row.entrypoint,row]));
  for (const file of files) {
    const relative = storySourcePath(file);
    const row = byPath.get(relative);
    if (!row || row.mtimeMs == null) return false;
    const stat = await fsp.stat(file);
    if (Number(row.bytes) !== stat.size || Math.abs(Number(row.mtimeMs)-stat.mtimeMs) > 1) return false;
    const catalogSkill=skillByPath.get(relative);
    if (catalogSkill) {
      if (row.hash!==catalogSkill.sourceHash) return false;
      if ((row.retrievalMetadataBytes??null)!==(catalogSkill.metadataBytes??null)) return false;
      if ((row.retrievalMetadataMtimeMs??null)!==(catalogSkill.metadataMtimeMs??null)) return false;
      continue;
    }
    const metadata = await userSkillRetrievalMetadata(file);
    if (metadata) {
      if (Number(row.retrievalMetadataBytes ?? -1) !== metadata.bytes) return false;
      if (Math.abs(Number(row.retrievalMetadataMtimeMs ?? 0)-metadata.mtimeMs) > 1) return false;
    } else if (row.retrievalMetadataBytes != null || row.retrievalMetadataMtimeMs != null) {
      return false;
    }
  }
  return true;
}

async function updateKnowledgeManifest(index, { reason='auto', persist=true }={}) {
  const previous = fs.existsSync(KNOWLEDGE_MANIFEST)
    ? await readJson(KNOWLEDGE_MANIFEST)
    : { schemaVersion:'1.0', version:null, files:[] };
  const files = (index.files ?? []).map((row)=>({ path:row.path, hash:row.hash, category:row.category })).sort((a,b)=>a.path.localeCompare(b.path,'vi'));
  const previousByPath = new Map((previous.files ?? []).map((row)=>[row.path,row.hash]));
  const nextByPath = new Map(files.map((row)=>[row.path,row.hash]));
  const changedFiles = [];
  for (const row of files) if (previousByPath.get(row.path)!==row.hash) changedFiles.push({ path:row.path, change:previousByPath.has(row.path)?'modified':'added' });
  for (const row of previous.files ?? []) if (!nextByPath.has(row.path)) changedFiles.push({ path:row.path, change:'removed' });
  const version = sha256(files.map((row)=>`${row.path}:${row.hash}`).join('\n')).slice(0,20);
  const manifest = {
    schemaVersion:'1.0',
    version,
    previousVersion:previous.version ?? null,
    generatedAt:nowIso(),
    reason,
    sourceFileCount:files.length,
    changedFiles,
    files
  };
  if (persist) await writeJson(KNOWLEDGE_MANIFEST,manifest);
  return manifest;
}

function proseChapterNumber(relative) {
  const name = path.basename(String(relative ?? ''));
  const match = name.match(/(?:chuong|chapter)[-_ ]*0*(\d{1,6})/i) ?? name.match(/^0*(\d{1,6})[_-]/);
  return match ? Number(match[1]) : 0;
}

async function currentProseChapters(config) {
  const chapters = new Set();
  for (const rootName of config.chapterRoots ?? []) {
    const root = safeResolve(rootName);
    if (!fs.existsSync(root)) continue;
    const stat = await fsp.stat(root);
    const files = stat.isFile() ? [root] : await walkFiles(root,{extensions:new Set(['.md','.txt'])});
    for (const file of files) {
      const chapter = proseChapterNumber(rel(file));
      if (chapter > 0) chapters.add(chapter);
    }
  }
  return [...chapters].sort((a,b)=>a-b);
}


function proseSourceRank(relative) {
  const p=`/${String(relative??'').replaceAll('\\','/').replace(/^\/+/, '')}`;
  if (p.includes('/manuscript/drafts/')) return 300;
  if (p.includes('/manuscript/ready/')) return 200;
  if (p.includes('/manuscript/raw/')) return 100;
  return 0;
}

function readySnapshotSequence(relative) {
  const match=String(relative??'').match(/--ready-(\d+)\.(?:md|txt)$/i);
  return match?Number(match[1]):-1;
}

export function selectPreferredChapterProsePaths(paths=[]) {
  const rows=[...new Set((paths??[]).map((value)=>String(value??'').replaceAll('\\','/')).filter(Boolean))];
  if (!rows.length) return [];
  const topRank=Math.max(...rows.map((value)=>proseSourceRank(value)));
  let candidates=rows.filter((value)=>proseSourceRank(value)===topRank);
  if (topRank===200 && candidates.length>1) {
    candidates.sort((a,b)=>readySnapshotSequence(b)-readySnapshotSequence(a)||b.localeCompare(a,'vi'));
    return [candidates[0]];
  }
  // A Draft is contractually unique per chapter. Raw can be segmented, so
  // preserve every segment only when no Draft/Ready exists.
  return candidates.sort((a,b)=>a.localeCompare(b,'vi'));
}

async function preferredChapterProseFiles(chapter) {
  const files=await findChapterFiles(chapter);
  const byRelative=new Map(files.map((file)=>[rel(file),file]));
  return selectPreferredChapterProsePaths([...byRelative.keys()]).map((relative)=>byRelative.get(relative)).filter(Boolean);
}

async function currentProseFilesThrough(chapter) {
  const rows=[];
  for (let n=1;n<=Number(chapter);n+=1) {
    const selected=await preferredChapterProseFiles(n);
    if (!selected.length) throw new Error(`Thiếu prose CURRENT cho Chương ${n}; không thể prose-grounded bootstrap.`);
    for (const file of selected) rows.push({chapter:n,path:rel(file)});
  }
  return rows;
}


function chapterRegistryRow(card) {
  return {
    chapter: Math.max(1, Math.trunc(Number(card?.chapter ?? 0))),
    title: String(card?.title ?? '').normalize('NFC').trim(),
    summary: String(card?.summary ?? card?.plot ?? '').normalize('NFC').trim(),
    pov: String(card?.pov ?? '').normalize('NFC').trim(),
    ending: String(card?.ending ?? '').normalize('NFC').trim(),
    constraints: String(card?.constraints ?? '').normalize('NFC').trim(),
    sourcePath: card?.file ? String(card.file) : card?.sourcePath ? String(card.sourcePath) : null,
    ...(Array.isArray(card?.outlineNodeIds) ? {
      outlineNodeIds:[...new Set(card.outlineNodeIds.map((id)=>String(id).trim()).filter(Boolean))],
    } : {}),
  };
}

function chapterRegistryFingerprint(rows) {
  return sha256(JSON.stringify((rows ?? []).map((row)=>chapterRegistryRow(row)).filter((row)=>row.chapter>0 && row.title).sort((a,b)=>a.chapter-b.chapter)));
}

async function reconcileChapterRegistryProjection(storyMap, knowledgeVersion) {
  const root = path.join(RUNTIME, 'plans', 'chapter-list');
  const draftFile = path.join(root, 'draft.json');
  const readyDir = path.join(root, 'ready');
  await Promise.all([ensureDir(root), ensureDir(readyDir)]);

  const sourceRows = (storyMap?.chapterCards ?? []).map(chapterRegistryRow)
    .filter((row)=>row.chapter>0 && row.title)
    .sort((a,b)=>a.chapter-b.chapter);
  const sourceFingerprint = chapterRegistryFingerprint(sourceRows);
  let draft = fs.existsSync(draftFile) ? await readJson(draftFile) : null;
  let draftAction = 'unchanged';

  if (!draft) {
    draft = {
      schemaVersion:'1.1',
      updatedAt:nowIso(),
      sourceFingerprint,
      sourceKnowledgeVersion:knowledgeVersion,
      rows:sourceRows
    };
    await writeJson(draftFile,draft);
    draftAction = 'seeded_from_source';
  } else {
    const existingRows = Array.isArray(draft.rows) ? draft.rows : [];
    const existingRowsFingerprint = chapterRegistryFingerprint(existingRows);
    const previousSourceFingerprint = String(draft.sourceFingerprint ?? '');
    const sourceChanged = previousSourceFingerprint !== sourceFingerprint;
    const draftUntouched = Boolean(previousSourceFingerprint) && existingRowsFingerprint === previousSourceFingerprint;
    const draftMatchesCurrentSource = existingRowsFingerprint === sourceFingerprint;
    const draftEmpty = existingRows.length === 0;

    if (sourceChanged && sourceRows.length && (draftUntouched || draftMatchesCurrentSource || draftEmpty)) {
      draft = {
        ...draft,
        schemaVersion:'1.1',
        updatedAt:nowIso(),
        sourceFingerprint,
        sourceKnowledgeVersion:knowledgeVersion,
        currentSourceFingerprint:sourceFingerprint,
        sourceChangedAt:null,
        rows:sourceRows
      };
      await writeJson(draftFile,draft);
      draftAction = draftEmpty ? 'reseeded_empty_draft' : 'rebased_untouched_draft';
    } else if (sourceChanged) {
      draft = {
        ...draft,
        schemaVersion:'1.1',
        currentSourceFingerprint:sourceFingerprint,
        currentSourceKnowledgeVersion:knowledgeVersion,
        sourceChangedAt:nowIso()
      };
      await writeJson(draftFile,draft);
      draftAction = 'preserved_author_draft_source_changed';
    } else if (draft.sourceKnowledgeVersion !== knowledgeVersion || draft.currentSourceFingerprint !== sourceFingerprint) {
      draft = {
        ...draft,
        schemaVersion:'1.1',
        sourceKnowledgeVersion:knowledgeVersion,
        currentSourceFingerprint:sourceFingerprint,
        currentSourceKnowledgeVersion:knowledgeVersion
      };
      await writeJson(draftFile,draft);
      draftAction = 'refreshed_provenance';
    }
  }

  let staleReady = 0;
  let currentReady = 0;
  if (fs.existsSync(readyDir)) {
    for (const entry of await fsp.readdir(readyDir,{withFileTypes:true})) {
      if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
      const payload = await readJson(path.join(readyDir,entry.name));
      if (String(payload.sourceFingerprint ?? '') === sourceFingerprint) currentReady += 1;
      else staleReady += 1;
    }
  }

  return {
    sourceRows:sourceRows.length,
    sourceFingerprint,
    draftAction,
    currentReady,
    staleReady
  };
}

async function invalidateActiveTaskForKnowledge(knowledgeVersion) {
  if (!fs.existsSync(ACTIVE_TASK)) return null;
  const active = await readJson(ACTIVE_TASK);
  const taskId = String(active.taskId ?? '');
  if (!taskId) return null;
  const contextFile = path.join(TASK_ROOT,taskId,'context.json');
  if (!fs.existsSync(contextFile)) return null;
  const context = await readJson(contextFile);
  if (!context.knowledgeVersion || context.knowledgeVersion === knowledgeVersion) return null;
  const next = {
    ...active,
    status:'stale',
    staleReason:'source_knowledge_changed',
    contextKnowledgeVersion:context.knowledgeVersion,
    currentKnowledgeVersion:knowledgeVersion,
    updatedAt:nowIso()
  };
  await writeJson(ACTIVE_TASK,next);
  return { taskId, previousStatus:active.status ?? null, status:'stale' };
}

async function reconcileRuntimeAfterSourceSync(rebuilt) {
  const knowledgeVersion = rebuilt.knowledge.version;
  const config = await loadStoryConfig();
  const proseChapters = await currentProseChapters(config);
  const current = await readJson(CURRENT_STATE);
  const lastCompleted = Number(current.lastCompletedChapter ?? 0);
  const maxPlanned = Number(rebuilt.storyMap.maxChapter ?? 0);
  let narrativeAction = 'unchanged';

  // Chapter cards are plans, not evidence that a chapter was written. When every CURRENT
  // prose artifact disappears, a settled narrative projection has lost its only manuscript
  // anchor even if the chapter registry still contains future cards. Do not keep injecting
  // that retired state into the next writing context.
  if (lastCompleted > 0 && proseChapters.length === 0) {
    await writeJson(CURRENT_STATE,{
      schemaVersion:'2.1',
      lastCompletedChapter:0,
      characters:{},
      locations:{},
      items:{},
      knowledge:{},
      stale:false,
      updatedAt:nowIso(),
      sourceKnowledgeVersion:knowledgeVersion,
      resetReason:'orphaned_after_source_rebuild'
    });
    await writeJson(SUMMARIES,{schemaVersion:'2.1',rows:[],sourceKnowledgeVersion:knowledgeVersion,updatedAt:nowIso()});
    await writeJson(FACTS,{schemaVersion:'2.1',rows:[],sourceKnowledgeVersion:knowledgeVersion,updatedAt:nowIso()});
    await writeJson(HOOKS,{schemaVersion:'2.1',rows:[],sourceKnowledgeVersion:knowledgeVersion,updatedAt:nowIso()});
    await writeJson(CHAPTER_NODE_USAGE_FILE,{schemaVersion:'1.0',rows:[],updatedAt:nowIso(),resetReason:'orphaned_after_source_rebuild'});
    narrativeAction = 'reset_orphaned_projection';
  } else if (lastCompleted > 0 && maxPlanned > 0 && lastCompleted > maxPlanned) {
    await writeJson(CURRENT_STATE,{
      ...current,
      stale:true,
      staleReason:'completed_chapter_exceeds_current_registry',
      currentKnowledgeVersion:knowledgeVersion,
      currentMaxPlannedChapter:maxPlanned,
      updatedAt:current.updatedAt ?? null
    });
    narrativeAction = 'marked_stale_registry_regression';
  } else if (lastCompleted > 0 && current.sourceKnowledgeVersion !== knowledgeVersion) {
    await writeJson(CURRENT_STATE,{
      ...current,
      stale:true,
      staleReason:current.sourceKnowledgeVersion ? 'source_knowledge_changed' : 'projection_missing_source_version',
      currentKnowledgeVersion:knowledgeVersion,
      updatedAt:current.updatedAt ?? null
    });
    narrativeAction = 'marked_stale';
  } else if (lastCompleted === 0 && (current.sourceKnowledgeVersion !== knowledgeVersion || current.stale)) {
    await writeJson(CURRENT_STATE,{
      ...current,
      schemaVersion:'2.1',
      stale:false,
      staleReason:null,
      sourceKnowledgeVersion:knowledgeVersion,
      currentKnowledgeVersion:knowledgeVersion,
      updatedAt:current.updatedAt ?? null
    });
    narrativeAction = 'refreshed_empty_projection';
  }

  const activeTask = await invalidateActiveTaskForKnowledge(knowledgeVersion);
  const chapterRegistry = await reconcileChapterRegistryProjection(rebuilt.storyMap,knowledgeVersion);
  return {
    narrativeAction,
    proseChapters,
    maxPlannedChapter:maxPlanned,
    chapterRegistry,
    activeTask
  };
}

export function sourceSyncCoverage({sourceFiles=[],sourceIndex,storyIndex,knowledgeManifest}) {
  const expected=[...new Set(sourceFiles.map(storySourcePath))].sort((a,b)=>a.localeCompare(b,'vi'));
  const expectedSet=new Set(expected);
  const sourceRows=new Map((sourceIndex?.entries??[]).map((row)=>[row.path,row]));
  const storyRows=new Map((storyIndex?.files??[]).map((row)=>[row.path,row]));
  const manifestRows=new Map((knowledgeManifest?.files??[]).map((row)=>[row.path,row]));
  const missingFrom=(rows)=>expected.filter((source)=>!rows.has(source));
  const unexpectedIn=(rows)=>[...rows.keys()].filter((source)=>!expectedSet.has(source)).sort((a,b)=>a.localeCompare(b,'vi'));
  const hashMismatches=[];
  for (const source of expected) {
    const hashes={
      sourceIndex:sourceRows.get(source)?.hash??null,
      storyIndex:storyRows.get(source)?.hash??null,
      knowledgeManifest:manifestRows.get(source)?.hash??null,
    };
    const present=Object.values(hashes).filter(Boolean);
    if (present.length===3 && new Set(present).size>1) hashMismatches.push({path:source,...hashes});
  }
  const coverage={
    discoveredSourceFiles:expected.length,
    sourceIndexFiles:sourceRows.size,
    storyIndexFiles:storyRows.size,
    knowledgeManifestFiles:manifestRows.size,
    missingFromSourceIndex:missingFrom(sourceRows),
    missingFromStoryIndex:missingFrom(storyRows),
    missingFromKnowledgeManifest:missingFrom(manifestRows),
    unexpectedInSourceIndex:unexpectedIn(sourceRows),
    unexpectedInStoryIndex:unexpectedIn(storyRows),
    unexpectedInKnowledgeManifest:unexpectedIn(manifestRows),
    hashMismatches,
  };
  coverage.fullyCovered=[
    coverage.missingFromSourceIndex,
    coverage.missingFromStoryIndex,
    coverage.missingFromKnowledgeManifest,
    coverage.unexpectedInSourceIndex,
    coverage.unexpectedInStoryIndex,
    coverage.unexpectedInKnowledgeManifest,
    coverage.hashMismatches,
  ].every((rows)=>rows.length===0);
  return coverage;
}

async function syncStoryKnowledgeUnlocked({ force=true, reason='manual-sync' }={}) {
  const config=await loadConfig();
  const sourceFiles=await collectStorySourceFiles(config);
  const skillCatalog=await buildSkillCatalog({force,sourceFiles,projectId:config.projectId??null});
  const sourceIndex = await buildIndex({force,sourceFiles,skillCatalog});
  const rebuilt = await buildStoryIndex({force,sourceFiles,skillCatalog});
  // Preserve the caller-provided reason in the manifest even when buildStoryIndex had
  // to rebuild for another reason; this receipt is useful when debugging external git edits.
  if (rebuilt.knowledge.reason !== reason) {
    rebuilt.knowledge.reason = reason;
    await writeJson(KNOWLEDGE_MANIFEST,rebuilt.knowledge);
  }
  const coverage=sourceSyncCoverage({
    sourceFiles,
    sourceIndex,
    storyIndex:rebuilt.index,
    knowledgeManifest:rebuilt.knowledge,
  });
  if (!coverage.fullyCovered) {
    const error=new Error('Sync không phủ đủ source inventory vào mọi knowledge projection.');
    error.code='SOURCE_SYNC_COVERAGE_INCOMPLETE';
    error.details=coverage;
    throw error;
  }
  const runtimeReconciliation = await reconcileRuntimeAfterSourceSync(rebuilt);
  return {
    publicResult:{
      ok:true,
      knowledgeVersion:rebuilt.knowledge.version,
      previousVersion:rebuilt.knowledge.previousVersion,
      changedFiles:rebuilt.knowledge.changedFiles,
      sourceFileCount:rebuilt.knowledge.sourceFileCount,
      sourceIndexFileCount:sourceIndex.count,
      coverage,
      reused:rebuilt.reused,
      runtimeReconciliation
    },
    rebuilt
  };
}

export async function syncStoryKnowledge({ force=true, reason='manual-sync' }={}) {
  return withRuntimeLock('project-mutation',async()=>{
    const recoveredTransactions = await recoverPendingRuntimeTransactions();
    const { publicResult } = await syncStoryKnowledgeUnlocked({force,reason});
    return { ...publicResult, recoveredTransactions };
  });
}

export async function buildStoryIndex({ force=false, sourceFiles=null, skillCatalog=null }={}) {
  await ensureState();
  const registryFile = path.join(RUNTIME, 'plans', 'chapter-list', 'draft.json');
  const registry = fs.existsSync(registryFile) ? await readJson(registryFile) : null;
  const registryFingerprint = registry === null ? null : sha256(JSON.stringify(registry.rows ?? null));
  const config = await loadStoryConfig();
  const files = sourceFiles ?? await collectStorySourceFiles(config);
  const catalog = skillCatalog ?? await buildSkillCatalog({force,sourceFiles:files,projectId:config.projectId??null});
  const skillByPath = new Map((catalog.entries??[]).map((row)=>[row.entrypoint,row]));
  if (!force && fs.existsSync(STORY_INDEX) && fs.existsSync(STORY_MAP) && fs.existsSync(STORY_GRAPH_FILE)) {
    const existing = await readJson(STORY_INDEX);
    if (existing.chapterRegistryFingerprint === registryFingerprint && await indexStillFresh(existing,files,catalog)) {
      const knowledge = await updateKnowledgeManifest(existing,{reason:'fresh-index'});
      return { index:existing, storyMap:await readJson(STORY_MAP), knowledge, reused:true };
    }
  }
  const sections = [];
  const fileRows = [];
  const chapterCards = [];
  const outlineNodes = [];
  const foreshadowNodes = [];
  const factionNodes = [];
  const sourceEdits = [];
  const structureAnalyses = [];
  const readyChapterSources = [];
  for (const file of files) {
    const relative = storySourcePath(file);
    const catalogSkill = skillByPath.get(relative);
    if (catalogSkill) {
      const stat=await fsp.stat(file);
      const category=runtimeSkillCategory(catalogSkill.category??categoryFor(relative));
      const authority=authorityFor(category);
      const text=[
        `Skill: ${catalogSkill.name}`,
        catalogSkill.description ? `Description: ${catalogSkill.description}` : '',
        `Scope: ${catalogSkill.scope}`,
        `Category: ${category}`,
        catalogSkill.taskTypes?.length ? `Task types: ${catalogSkill.taskTypes.join(', ')}` : '',
        catalogSkill.keywords?.length ? `Keywords: ${catalogSkill.keywords.join(', ')}` : '',
        catalogSkill.triggerPhrases?.length ? `Triggers: ${catalogSkill.triggerPhrases.join(' | ')}` : '',
      ].filter(Boolean).join('\n');
      fileRows.push({
        path:relative,hash:catalogSkill.sourceHash,bytes:stat.size,mtimeMs:stat.mtimeMs,category,authority,
        retrievalMetadataBytes:catalogSkill.metadataBytes,retrievalMetadataMtimeMs:catalogSkill.metadataMtimeMs,
        skillCatalogOnly:true,
      });
      sections.push({
        id:`${relative}::skill-catalog::1`,path:relative,heading:catalogSkill.name,startLine:1,
        chars:text.length,hydrationChars:Number(catalogSkill.bodyBytes??text.length),hash:catalogSkill.sourceHash,
        category,authority,chapterRange:null,
        keywords:[...new Set([...(catalogSkill.keywords??[]),...tokenize(`${catalogSkill.name} ${catalogSkill.description} ${catalogSkill.entrypoint}`)])].slice(0,320),
        retrieval:{
          triggerPhrases:catalogSkill.triggerPhrases??[],negativeTriggers:catalogSkill.negativeTriggers??[],
          taskTypes:catalogSkill.taskTypes??[],writingFacets:catalogSkill.writingFacets??[],
        },
        skillCatalog:{
          skillId:catalogSkill.skillId,scope:catalogSkill.scope,version:catalogSkill.version,
          sourceHash:catalogSkill.sourceHash,priority:catalogSkill.priority,
        },
        skillCatalogOnly:true,text,
      });
      structureAnalyses.push(analyzeStructuredSource(relative, ''));
      continue;
    }
    const content = await fsp.readFile(file,'utf8');
    if (relative.startsWith('manuscript/ready/')) {
      readyChapterSources.push({ path: relative, content });
    }
    const hash = await fileHash(file);
    const stat = await fsp.stat(file);
    const retrievalMetadata = await userSkillRetrievalMetadata(file);
    const ideaMetadata = ideaRetrievalMetadata(relative,content);
    const category = retrievalMetadata?.category ?? categoryFor(relative);
    const authority = authorityFor(category);
    fileRows.push({
      path:relative, hash, bytes:stat.size, mtimeMs:stat.mtimeMs, category, authority,
      ...(retrievalMetadata ? { retrievalMetadataBytes:retrievalMetadata.bytes, retrievalMetadataMtimeMs:retrievalMetadata.mtimeMs } : {})
    });
    if (isStoryGraphSourcePath(relative)) {
      sourceEdits.push(parseStoryGraphSourceRecord(relative, content));
      continue;
    }
    const structure = analyzeStructuredSource(relative, content);
    structureAnalyses.push(structure);
    if (structure.status !== 'quarantined') {
      chapterCards.push(...parseChapterRows(relative, content));
      outlineNodes.push(...(structure.outlineNodes ?? []));
      foreshadowNodes.push(...(structure.foreshadowNodes ?? []));
      factionNodes.push(...(structure.factionNodes ?? []));
    }
    if (!isCurrentRetrievalSource(relative, content)) continue;
    const ideaRouteDocument = relative === 'ideas/000_IDEA_REGISTRY.md' || relative === 'ideas/README.md';
    const sourceSections = ideaMetadata
      ? [{ ...ideaRetrievalCapsule(relative,content,ideaMetadata), id:`${relative}::idea-capsule::1` }]
      : ideaRouteDocument
        ? [{ ...ideaRouteCapsule(relative,content), id:`${relative}::idea-route::1` }]
        : splitMarkdown(relative, content, config.storyRuntime.sectionMaxChars);
    for (const section of sourceSections) {
      sections.push({
        id:section.id, path:relative, heading:section.heading, startLine:section.startLine,
        chars:section.text.length, hash, category, authority, chapterRange:chapterRangeFromSection(relative, section.heading, section.text),
        ...(section.availableFromChapter ? {availableFromChapter:section.availableFromChapter} : {}),
        ...(section.availableUntilChapter ? {availableUntilChapter:section.availableUntilChapter} : {}),
        ...(section.povRevealFromChapter ? {povRevealFromChapter:section.povRevealFromChapter} : {}),
        ...(section.authorOnly===true ? {authorOnly:true} : {}),
        keywords:sectionKeywords(relative, section.heading, section.text, [
          ...(retrievalMetadata?.hints ?? []),
          ...(ideaMetadata?.hints ?? []),
        ]),
        ...(ideaMetadata ? { ideaRetrieval:{
          role:ideaMetadata.role,
          creativeScope:ideaMetadata.creativeScope,
          patternId:ideaMetadata.patternId,
          motifFamilies:ideaMetadata.motifFamilies,
          storyFunctions:ideaMetadata.storyFunctions,
          pressureAxes:ideaMetadata.pressureAxes,
          sourceWorks:ideaMetadata.sourceWorks,
          useWhen:ideaMetadata.useWhen,
          deepReadCommand:`npm run novel -- idea show --id ${ideaInlineField(content,'Idea ID')||'IDEA-xxxx'}`,
          compact:true,
        }} : {}),
        ...(retrievalMetadata ? { retrieval:{
          triggerPhrases:retrievalMetadata.triggerPhrases,
          negativeTriggers:retrievalMetadata.negativeTriggers,
          taskTypes:retrievalMetadata.taskTypes,
          writingFacets:retrievalMetadata.writingFacets
        }} : {}),
        text:section.text
      });
    }
  }
  const validReadyChapterSources = readyChapterSources.filter((row) =>
    structureAnalyses.some((analysis) => analysis.path === row.path && analysis.status !== 'quarantined'),
  );
  const derivedChapterNodes = approvedChapterOutlineNodes(validReadyChapterSources);
  for (const node of derivedChapterNodes) {
    structureAnalyses.find((analysis) => analysis.path === node.sourceFile)?.outlineNodes.push(node);
  }
  outlineNodes.push(...derivedChapterNodes);
  const index = { schemaVersion:'3.5', parserVersion:'source-structure-v4-current-authority', generatedAt:nowIso(), chapterRegistryFingerprint:registryFingerprint, files:fileRows, sections };
  const structure = await persistStructureHealth(structureAnalyses, chapterCards);
  const chapterUsage = await readChapterNodeUsage();
  const graphCards = chapterGraphCardsFromRegistry(
    structure.chapterCards,
    Array.isArray(registry?.rows) ? registry.rows : null,
  );
  const graph = await persistStoryGraph({
    analyses:structureAnalyses,
    outlineNodes,
    foreshadowNodes,
    factionNodes,
    chapterCards:graphCards,
    chapterUsageRows:chapterUsage.rows ?? [],
    sourceEdits,
  });
  const outlineGraph = await outlineGraphStatus();
  const selectedCards = structure.chapterCards.map((card)=>{
    const outlineNodeIds=Array.isArray(card.outlineNodeIds)?card.outlineNodeIds:[];
    const canonNodeIds=inheritedOutlineCanonNodeIds(graph,outlineNodeIds);
    return {
      ...card,
      outlineNodeIds,
      canonNodeIds,
      sourceRefs: sourceRefsForCanonNodeIds(graph,canonNodeIds),
    };
  });
  const selectedFiles = new Map();
  for (const card of selectedCards) {
    const group = selectedFiles.get(card.file) ?? [];
    group.push(card); selectedFiles.set(card.file, group);
  }
  const selectedChapterFiles = [...selectedFiles.entries()].map(([file,cards])=>({
    file, from:Math.min(...cards.map((x)=>x.chapter)), to:Math.max(...cards.map((x)=>x.chapter)), count:cards.length
  })).sort((a,b)=>a.from-b.from);
  const map = {
    schemaVersion:'3.0', generatedAt:nowIso(), maxChapter:selectedCards.length ? Math.max(...selectedCards.map((x)=>x.chapter)) : 0,
    chapterFiles:selectedChapterFiles, chapterCards:selectedCards, structureHealth:structure.report.counts,
    storyGraph:{
      file:rel(safeResolve('.novelos/state/graph/story-graph.json')),
      status:graph.status,
      counts:graph.counts,
      coverage:graph.coverage,
      issues:graph.issues,
    },
    outlineLinkedList:{
      status:outlineGraph.status,
      nodeCount:outlineGraph.nodeCount,
      readyNodeIds:outlineGraph.readyNodeIds,
      blockedNodeIds:outlineGraph.blockedNodeIds,
      headIds:outlineGraph.headIds,
      tailIds:outlineGraph.tailIds,
      lists:outlineGraph.lists,
      issues:outlineGraph.issues,
    }
  };
  await writeJson(STORY_MAP, map);
  await writeJson(STORY_INDEX, index);
  await writePublicWikiProjection({
    root: ROOT,
    runtimeRoot: config.runtimeRoot ?? '.novelos',
    websiteRoot: 'web',
    graph,
  });
  const knowledge = await updateKnowledgeManifest(index,{reason:force?'forced-rebuild':'source-change',persist:false});
  const dirtyLedger = fs.existsSync(STORY_GRAPH_DIRTY_FILE)
    ? await readJson(STORY_GRAPH_DIRTY_FILE)
    : {schemaVersion:'1.0',entries:[]};
  const updatedNodeIds = updatedDirtyNodeIdsForSourceEdits({sourceEdits,changedFiles:knowledge.changedFiles,graph});
  // A changed node-edit source counts as an update only for that node. Apply
  // this before new document changes so concurrent source edits stay dirty.
  const afterNodeUpdates = clearDirtyNodes(dirtyLedger,updatedNodeIds,nowIso());
  const dirty = knowledge.previousVersion
    ? markDirtyNodesForSourceChanges({
      ledger:afterNodeUpdates,
      graph,
      changedFiles:knowledge.changedFiles,
      sourceHashes:Object.fromEntries((index.files??[]).map((row)=>[row.path,row.hash])),
      markedAt:nowIso(),
    })
    : afterNodeUpdates;
  if (updatedNodeIds.length || (knowledge.previousVersion && knowledge.changedFiles?.length)) {
    await ensureDir(path.dirname(STORY_GRAPH_DIRTY_FILE));
    await writeJson(STORY_GRAPH_DIRTY_FILE,dirty);
  }
  // Commit the source fingerprint only after its dirty impact has been saved.
  // If that write fails, the next sync will still see the source delta.
  await writeJson(KNOWLEDGE_MANIFEST,knowledge);
  return { index, storyMap:map, knowledge, reused:false };
}

function detectTask(query, explicit='auto') {
  if (explicit && explicit !== 'auto') return explicit;
  const q = normalizeText(query);
  const skillMaintenance=/(?:^|[^a-z])skill(?:s)?(?:[^a-z]|$)/.test(q)
    || (/ky nang/.test(q) && /novelos|codex|agent|prompt|router|routing|retrieval|frontmatter|manifest|global|project|source|he thong/.test(q));
  if (skillMaintenance && /audit|kiem tra|review|sua|cap nhat|tao|viet|refactor|don|clean|dong bo|sync|he thong|system/.test(q)) return 'skill_update';
  if (/danh sach chuong|chapter list|chapter card/.test(q)) return 'chapter_list_edit';
  if (/dan y|outline|roadmap|arc|quyen|volume/.test(q)) return 'outline_edit';
  if (/nhan vat|character/.test(q)) return 'character_edit';
  if (/the luc|faction|dao vien|tien mon|ma mon/.test(q)) return 'faction_edit';
  if (/audit|mau thuan|xung dot|kiem tra|review.*canon|lech canon/.test(q)) return 'audit_conflict';
  if (/canon|quy tac|co che|he thong tu luyen/.test(q)) return 'canon_edit';
  if (/dung y|rat dung|khong dung y|khong thich|doc rat ai|van ai|tranh kieu|giu kieu|hoc cach viet|feedback/.test(q)) return 'writing_feedback';
  if (/rewrite|viet lai|chinh van|sua van|sua prose|bien tap|polish|chinh cau|chinh doan/.test(q)) return 'prose_revise';
  if (/viet|write|chuong/.test(q) && /chuong\s*\d+|viet tiep|viet moi|prose/.test(q)) return 'write_chapter';
  return 'research_lookup';
}

function detectRange(query, args={}) {
  const fromArg = Number(args.from ?? args.start ?? 0);
  const toArg = Number(args.to ?? args.end ?? 0);
  if (fromArg) return { from:fromArg, to:toArg || fromArg };
  const chapterArg = args.chapter ?? args.chapterId;
  if (chapterArg) {
    const n = Number(String(chapterArg).match(/\d+/)?.[0] ?? 0);
    if (n) return { from:n, to:n };
  }
  const q = normalizeText(query);
  let m = q.match(/(?:chuong|chapter)\s*(\d{1,4})\s*(?:[-–—]|den|toi)\s*(\d{1,4})/);
  if (m) return { from:Number(m[1]), to:Number(m[2]) };
  m = q.match(/(?:chuong|chapter)\s*(\d{1,4})/);
  if (m) return { from:Number(m[1]), to:Number(m[1]) };
  return null;
}

function taskPathBoost(taskType, section, retrievalTokens, writingFacets=[]) {
  const p = section.path;
  let score = writingPathBoost(section,writingFacets,taskType);
  const userRetrieval = section.retrieval ?? null;
  if (userRetrieval) {
    const queryTokenSet = new Set(retrievalTokens ?? []);
    const phraseMatches = (userRetrieval.triggerPhrases ?? []).filter((phrase)=>{
      const tokens=tokenize(phrase);
      return tokens.length>0 && tokens.every((token)=>queryTokenSet.has(token));
    }).length;
    const negativeMatches = (userRetrieval.negativeTriggers ?? []).filter((phrase)=>{
      const tokens=tokenize(phrase);
      return tokens.length>0 && tokens.every((token)=>queryTokenSet.has(token));
    }).length;
    if ((userRetrieval.taskTypes ?? []).includes(taskType)) score += 10;
    const facetMatches = (userRetrieval.writingFacets ?? []).filter((facet)=>writingFacets.includes(facet)).length;
    score += Math.min(12,phraseMatches*6) + Math.min(8,facetMatches*3) - Math.min(18,negativeMatches*9);
  }
  if (taskType === 'skill_update') {
    if (isSkillEntrypointPath(p)) score += 52;
    else if (p.endsWith('/README.md') && isSkillSystemSourcePath(p)) score += 24;
    else if (isSkillSystemSourcePath(p)) score += 10;
    if (p === 'AGENTS.md') score += 34;
    if (p === 'DEMO_STORY_MASTER_SOURCE_FIRST_PROMPT.md') score += 24;
  }
  if (taskType === 'write_chapter' || taskType === 'prose_revise') {
    if (p === '@novelos/skills/novel-writing/SKILL.md') score += 34;
    if (p === 'skills/novel-writing/SKILL.md') score += 12;
    if (p === 'characters/001_Lac_Tam_Son.md' && retrievalTokens.includes('tam') && retrievalTokens.includes('son')) score += 30;
    if (isSceneDescriptionResourcePath(p)) score += 16;
    if (isMotifResourcePath(p)) score += 10;
  }
  if (taskType === 'outline_edit' || taskType === 'chapter_list_edit') {
    if (p === OUTLINE_ENGINEERING_PATH) score += 34;
    if (p === PROJECT_OUTLINE_ADAPTER_PATH) score += 34;
    if (p === OUTLINE_STORY_FIRST_PATH) score += 80;
    if (p === PROJECT_WRITING_PROFILE_PATH && String(section.text ?? '').includes('TG-09')) score += 64;
    if (p.includes('@novelos/skills/outline-engineering/references/core-outline-principles.md')) score += 31;
    if (p.includes('@novelos/skills/outline-engineering/references/multi-level-outline-contract.md')) {
      score += taskType === 'chapter_list_edit' || retrievalTokens.some((token)=>['level','resolution','hierarchy','parent','child','phase','sequence','tang','cap'].includes(token)) ? 22 : 10;
    }
    if (p.includes('@novelos/skills/outline-engineering/references/reader-pull-motif-library.md')) score += 30;
    if (p.includes('@novelos/skills/outline-engineering/references/source-to-outline-workflow.md')) score += 26;
    if (p.includes('@novelos/skills/outline-engineering/references/outline-quality-gates.md')) score += 22;
    if (p.includes('@novelos/skills/outline-engineering/references/xianxia-reader-patterns.md')) score += 18;
    if (p.includes('comparative-casebook-void-rule-worlds.md')
        && retrievalTokens.some((token)=>['hu','vuc','tinh','lo','vuc-chu'].includes(token))) score += 34;
    if (p.includes('comparative-casebook-cultivation-civilizations.md')
        && retrievalTokens.some((token)=>['chan','dao','vien','tong','mon','gia','toc'].includes(token))) score += 30;
    if (p.includes('comparative-casebook-primordial-cosmologies.md')
        && retrievalTokens.some((token)=>['hon','nguyen','tien','chung','the','gioi','co','su'].includes(token))) score += 34;
    if (p.includes('development-editing-lessons.md')) score += 18;
    if (p.includes('planning.md')) score += 12;
    if (p.includes('chapter-list-generation.md') && taskType==='chapter_list_edit') score += 16;
  }
  if (taskType === 'audit_conflict' && p.includes('development-editing-lessons.md')) score += 12;
  if (['canon_edit','character_edit','faction_edit','audit_conflict','outline_edit','chapter_list_edit'].includes(taskType)
      && p === '@novelos/skills/project-source-management/SKILL.md') {
    score += ['canon_edit','character_edit','faction_edit'].includes(taskType) ? 28 : 14;
  }
  return score;
}

function buildRetrievalStats(sections, queryTokens) {
  const unique = [...new Set(queryTokens ?? [])];
  const df = new Map(unique.map((token)=>[token,0]));
  for (const section of sections ?? []) {
    const keys = new Set(section.keywords ?? []);
    const pathTokens = new Set(tokenize(`${section.path ?? ''} ${section.heading ?? ''}`));
    const body = normalizeText(section.text ?? '');
    for (const token of unique) {
      if (keys.has(token) || pathTokens.has(token) || body.includes(token)) df.set(token,(df.get(token)??0)+1);
    }
  }
  const total = Math.max(1,(sections ?? []).length);
  const idf = new Map();
  for (const token of unique) {
    const freq = Number(df.get(token) ?? 0);
    idf.set(token,Math.log(1 + (total - freq + 0.5) / (freq + 0.5)));
  }
  return { total, df, idf };
}

function scoreSection(section, queryTokens, profile, range, storyMap, retrievalStats=null) {
  let score = section.authority / 50;
  const categoryIndex = profile.categories.indexOf(section.category);
  if (categoryIndex >= 0) score += Math.max(1, 12 - categoryIndex * 1.15);
  else score -= 4;
  const keys = new Set(section.keywords);
  const pathTokens = new Set(tokenize(`${section.path} ${section.heading}`));
  const headingTokens = new Set(tokenize(section.heading ?? ''));
  const body = normalizeText(section.text ?? '');
  let matched = 0;
  for (const token of queryTokens) {
    const idf = Number(retrievalStats?.idf?.get(token) ?? 1);
    if (headingTokens.has(token)) { score += 8 + Math.min(5,idf*1.8); matched += 1; }
    else if (pathTokens.has(token)) { score += 6 + Math.min(4,idf*1.5); matched += 1; }
    else if (keys.has(token)) { score += 0.65 + Math.min(3.5,idf*1.15); matched += 1; }
    else if (body.includes(token)) { score += 0.25 + Math.min(2.2,idf*0.8); matched += 1; }
  }
  if (matched >= 2) score += Math.min(8,matched*1.15);
  if (range) {
    const intersects = (r) => r && r.to >= range.from && r.from <= range.to;
    if (section.chapterRange) score += intersects(section.chapterRange) ? 20 : -18;
    else if (section.category === 'chapter-list') {
      const mapped = storyMap.chapterFiles.find((x)=>x.file===section.path);
      score += mapped && intersects(mapped) ? 7 : -5;
    }
    if (section.category === 'outline' && /timeline|dan-y/i.test(normalizeText(section.path))) score += 6;
  }
  if (section.path === 'skills/SKILL.md') score += 1.5;
  if (section.path.includes('INDEX_TRA_CUU_SOURCE')) score += 2;
  return score;
}

function rowsForRange(storyMap, range, margin=0) {
  if (!range) return [];
  return storyMap.chapterCards.filter((x)=>x.chapter >= Math.max(1,range.from-margin) && x.chapter <= range.to+margin);
}

function taskMemoryScore(row, tokens, range) {
  const textTokens = new Set(tokenize(`${row.summary ?? ''} ${(row.affectedEntities ?? []).join(' ')} ${JSON.stringify(row.affectedChapterRanges ?? [])}`));
  let score = tokens.reduce((n,t)=>n+(textTokens.has(t)?2:0),0);
  if (range && (row.affectedChapterRanges ?? []).some((r)=>Number(r.to)>=range.from && Number(r.from)<=range.to)) score += 8;
  return score;
}

function decisionScore(row, tokens, range) {
  const textTokens = new Set(tokenize(`${row.text ?? ''} ${(row.entities ?? []).join(' ')} ${(row.scope ?? []).join(' ')}`));
  let score = tokens.reduce((n,t)=>n+(textTokens.has(t)?3:0),0);
  if (range && (row.ranges ?? []).some((r)=>Number(r.to)>=range.from && Number(r.from)<=range.to)) score += 8;
  return score;
}

function rowKnowledgeVersion(row) {
  return String(row?.settledKnowledgeVersion??row?.knowledgeVersion??row?.contextKnowledgeVersion??'').trim() || null;
}

export function memoryRowMatchesKnowledgeVersion(row,currentKnowledgeVersion) {
  const rowVersion=rowKnowledgeVersion(row);
  return Boolean(rowVersion && currentKnowledgeVersion && rowVersion===currentKnowledgeVersion);
}

async function taskMemoryRowFresh(row, currentKnowledgeVersion) {
  if (!memoryRowMatchesKnowledgeVersion(row,currentKnowledgeVersion)) return false;
  for (const changed of row.changedFiles ?? []) {
    const relative = String(changed.path ?? '').replaceAll('\\','/');
    if (!relative || relative.startsWith('.novelos/')) continue;
    let file;
    try { file = safeResolve(relative); } catch { return false; }
    if (!fs.existsSync(file)) return false;
    if (changed.hash) {
      const actual = await fileHash(file);
      if (actual !== changed.hash) return false;
    }
  }
  return true;
}

async function decisionRowFresh(row, currentKnowledgeVersion) {
  if (!memoryRowMatchesKnowledgeVersion(row,currentKnowledgeVersion)) return false;
  const sourceHashes = row.sourceHashes && typeof row.sourceHashes === 'object' ? row.sourceHashes : null;
  // Legacy decision rows không có fingerprint chỉ là memory phụ. Source hiện hành phải thắng,
  // vì vậy không inject chúng vào context sau migration/resync.
  if (!sourceHashes || !Object.keys(sourceHashes).length) return false;
  for (const [relativeRaw, expected] of Object.entries(sourceHashes)) {
    const relative = String(relativeRaw ?? '').replaceAll('\\','/');
    if (!relative || relative.startsWith('.novelos/')) continue;
    let file;
    try { file = safeResolve(relative); } catch { return false; }
    if (!fs.existsSync(file)) return false;
    if (expected && await fileHash(file) !== expected) return false;
  }
  return true;
}

async function loadMemoryContext(queryTokens, range, currentKnowledgeVersion) {
  await ensureState();
  const taskMemory = await readJson(TASK_MEMORY);
  const decisions = await readJson(DECISIONS);
  const taskRows = [];
  for (const row of taskMemory.rows ?? []) {
    if (row.status === 'retired' || row.status === 'historical') continue;
    if (!await taskMemoryRowFresh(row,currentKnowledgeVersion)) continue;
    taskRows.push(row);
  }
  const relevantTasks = taskRows.map((row)=>({row,score:taskMemoryScore(row,queryTokens,range)})).filter((x)=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,6).map((x)=>x.row);
  const decisionRows = [];
  for (const row of decisions.rows ?? []) {
    if (row.status === 'retired' || row.status === 'historical' || !String(row.text ?? '').trim()) continue;
    if (!await decisionRowFresh(row,currentKnowledgeVersion)) continue;
    decisionRows.push(row);
  }
  const relevantDecisions = decisionRows.map((row)=>({row,score:decisionScore(row,queryTokens,range)})).filter((x)=>x.score>0).sort((a,b)=>b.score-a.score).slice(0,8).map((x)=>x.row);
  return { relevantTasks, relevantDecisions };
}

async function narrativeContext(chapter, queryTokens) {
  const currentState = await readJson(CURRENT_STATE);
  const summaries = await readJson(SUMMARIES);
  const facts = await readJson(FACTS);
  const hooks = await readJson(HOOKS);
  const activeFacts = facts.rows.filter((x)=>Number(x.validFromChapter ?? 0)<=chapter && (x.validUntilChapter==null || Number(x.validUntilChapter)>=chapter));
  const scoredFacts = activeFacts.map((row)=>({row,score:queryTokens.reduce((n,t)=>n+(tokenize(`${row.subject} ${row.predicate} ${row.object}`).includes(t)?1:0),0)})).sort((a,b)=>b.score-a.score).slice(0,30).map((x)=>x.row);
  const recentSummaries = summaries.rows.filter((x)=>Number(x.chapter)<chapter).sort((a,b)=>b.chapter-a.chapter).slice(0,8).reverse();
  const openHooks = hooks.rows.filter((x)=>x.status!=='resolved').slice(-30);
  return { currentState, facts:scoredFacts, summaries:recentSummaries, hooks:openHooks };
}

async function findChapterFiles(chapter) {
  const config = await loadStoryConfig();
  const results = [];
  const patterns = [
    new RegExp(`(?:^|[_-])Chuong-${chapter}(?:-|\\.|_)`,'i'),
    new RegExp(`(?:^|[_-])Chuong-0*${chapter}(?:-|\\.|_)`,'i'),
    new RegExp(`chapter-0*${chapter}(?:-|\\.|_)`,'i')
  ];
  for (const rootName of config.chapterRoots ?? []) {
    const root = safeResolve(rootName);
    if (!fs.existsSync(root)) continue;
    for (const file of await walkFiles(root,{extensions:new Set(['.md','.txt'])})) {
      if (patterns.some((re)=>re.test(path.basename(file)))) results.push(file);
    }
  }
  return results.sort((a,b)=>rel(a).localeCompare(rel(b),'vi'));
}

async function targetProse(chapter, query='', { maxFiles=2, maxChars=18000 }={}) {
  const files = await findChapterFiles(chapter);
  if (!files.length) return [];
  const q = normalizeText(query);
  const wantsRaw = /(?:^|\b)(raw|ollama)(?:\b|$)/.test(q);
  const wantsDraft = /(?:^|\b)(draft|ban thao|tac gia)(?:\b|$)/.test(q);
  const wantsPublic = /(?:^|\b)(public|published|da dang|xuat ban)(?:\b|$)/.test(q);
  const rank = (file) => {
    const r = normalizeText(rel(file));
    let score = 0;
    if (r.includes('manuscript/drafts/')) score += 50;
    if (r.includes('manuscript/ready/')) score += 40;
    else if (r.includes('manuscript/raw/')) score += 30;
    else if (r.includes('web/data/chapters/')) score += 10;
    if (wantsRaw && r.includes('manuscript/raw/')) score += 100;
    if (wantsDraft && r.includes('manuscript/drafts/')) score += 100;
    if (wantsPublic && r.includes('manuscript/ready/')) score += 100;
    return score;
  };
  const ordered = [...files].sort((a,b)=>rank(b)-rank(a) || rel(a).localeCompare(rel(b),'vi')).slice(0,maxFiles);
  const out = [];
  for (const file of ordered) {
    const text = await fsp.readFile(file,'utf8');
    out.push({ chapter, path:rel(file), text:text.slice(0,maxChars), truncated:text.length>maxChars });
  }
  return out;
}

async function recentProse(chapter, count=2, tailChars=6000) {
  const out = [];
  for (let n=Math.max(1,chapter-count); n<chapter; n+=1) {
    const files = await preferredChapterProseFiles(n);
    for (const file of files) {
      const text = await fsp.readFile(file,'utf8');
      out.push({ chapter:n, path:rel(file), tail:text.slice(-tailChars) });
    }
  }
  return out;
}

function compactCards(cards) {
  return cards.map((x)=>`- Chương ${String(x.chapter).padStart(3,'0')} — ${x.title}\n  - Outline nodes: ${(x.outlineNodeIds??[]).join(', ') || 'NONE'}\n  - Allowed canon nodes: ${(x.canonNodeIds??[]).join(', ') || 'NONE'}\n  - POV: ${x.pov}\n  - Diễn biến: ${x.plot}\n  - Kết: ${x.ending}\n  - Ràng buộc: ${x.constraints}\n  - Source refs (provenance only): ${JSON.stringify(x.sourceRefs??{})}\n  - Source: ${x.file}:${x.line}`).join('\n');
}

function renderCards(taskType, cards) {
  if (!cards.length) return '';
  if (taskType === 'write_chapter') return compactCards(cards);
  if (taskType === 'chapter_list_edit') {
    const header = '| Chương | Node dàn ý | POV / giới hạn biết | Diễn biến chính | Nối / trạng thái cuối | Ràng buộc |\n|---|---|---|---|---|---|';
    const rows = cards.map((x)=>`| **${String(x.chapter).padStart(3,'0')} — ${x.title}** | ${(x.outlineNodeIds??[]).map((id)=>`\`${id}\``).join(', ')} | ${x.pov} | ${x.plot} | ${x.ending} | ${x.constraints} |`);
    return [header,...rows].join('\n');
  }
  const byFile = new Map();
  for (const card of cards) { const arr=byFile.get(card.file)??[]; arr.push(card); byFile.set(card.file,arr); }
  const lines = [];
  for (const [file, rows] of byFile) {
    rows.sort((a,b)=>a.chapter-b.chapter);
    lines.push(`- ${file}: Chương ${rows[0].chapter}–${rows.at(-1).chapter} (${rows.length} card trong phạm vi)`);
    const samples = rows.length <= 6 ? rows : [...rows.slice(0,3), ...rows.slice(-3)];
    for (const x of samples) lines.push(`  - ${String(x.chapter).padStart(3,'0')} — ${x.title}: ${x.plot} | Kết: ${x.ending}`);
  }
  return lines.join('\n');
}

function formatJsonBlock(title, value) {
  return `## ${title}\n\n\`\`\`json\n${JSON.stringify(value,null,2)}\n\`\`\`\n`;
}


function yamlScalar(value) {
  return JSON.stringify(String(value ?? ''));
}

function taskIntentMarkdown({taskId,taskType,query,range,exactCard,blocked,knowledgeVersion}) {
  let text = `# Task Intent — ${taskId}\n\n`;
  text += `- Task type: \`${taskType}\`\n`;
  text += `- Knowledge version: \`${knowledgeVersion}\`\n`;
  text += `- Range: ${range ? `${range.from}–${range.to}` : 'không cố định'}\n`;
  text += `- Goal: ${query}\n\n`;
  if (exactCard) {
    text += `## Chapter contract\n\n`;
    text += `- Chapter: ${exactCard.chapter}\n`;
    text += `- Title: ${exactCard.title ?? ''}\n`;
    text += `- Outline nodes: ${(exactCard.outlineNodeIds??[]).join(', ') || 'NONE'}\n`;
    text += `- Source refs: ${JSON.stringify(exactCard.sourceRefs??{})}\n`;
    text += `- POV / space: ${exactCard.pov ?? ''}\n`;
    text += `- Main movement: ${exactCard.plot ?? exactCard.summary ?? ''}\n`;
    text += `- Ending state: ${exactCard.ending ?? ''}\n`;
    text += `- Constraints: ${exactCard.constraints ?? ''}\n\n`;
  }
  if (blocked?.length) {
    text += `## Blocked\n\n${blocked.map((row)=>`- ${row}`).join('\n')}\n\n`;
  }
  text += `## Contract\n\n`;
  text += `1. Source CURRENT thắng mọi memory/projection cũ.\n`;
  text += `2. Không tự sửa canon ngoài phạm vi task.\n`;
  text += `3. Với write_chapter, character/world/canon chỉ được lấy từ outline-node envelope; delta phải prune candidate không dùng.\n`;
  text += `4. Nếu source thay đổi sau compose, task phải stale và prepare lại.\n`;
  text += `5. Thành công chỉ được công nhận sau tool/file result và settlement hợp lệ.\n`;
  return text;
}

function taskRuleStackYaml({taskId,taskType,knowledgeVersion,exactCard}) {
  const layers = [
    ['source-current',100,'canon/chapter-list/author intent CURRENT'],
    ['chapter-contract',98,exactCard ? `chapter ${exactCard.chapter}` : 'n/a'],
    ['chapter-node-envelope',97,exactCard ? 'previous settled usage -> current/next -> outline-bound sources' : 'n/a'],
    ['locked-decisions',94,'fresh decision ledger rows with source fingerprints'],
    ['continuity-state',92,'narrative state/facts/hooks when provenance is fresh'],
    ['project-writing-rules',88,'skills + writing-profile'],
    ['task-guidance',82,taskType],
    ['retrieved-reference',60,'supporting context; cannot override higher layers']
  ];
  const lines = [
    'schemaVersion: "1.0"',
    `taskId: ${yamlScalar(taskId)}`,
    `taskType: ${yamlScalar(taskType)}`,
    `knowledgeVersion: ${yamlScalar(knowledgeVersion)}`,
    'conflictPolicy: "higher-priority source wins; unresolved equal-priority conflict blocks mutation"',
    'layers:'
  ];
  for (const [id,priority,purpose] of layers) {
    lines.push(`  - id: ${yamlScalar(id)}`);
    lines.push(`    priority: ${priority}`);
    lines.push(`    purpose: ${yamlScalar(purpose)}`);
  }
  return `${lines.join('\n')}\n`;
}

function makeTaskId(taskType, query) {
  const stamp = new Date().toISOString().replace(/[-:TZ.]/g,'').slice(0,14);
  return `${stamp}-${taskType}-${sha256(query).slice(0,8)}`;
}

export function selectChapterRegistryCard(payload,chapter) {
  const row=(payload?.rows??[]).find((item)=>Number(item.chapter)===Number(chapter));
  if(!row) return {configured:true,card:null};
  return {
    configured:true,
    card:{
      chapter:Number(row.chapter), title:String(row.title??'').trim(), pov:String(row.pov??'').trim(),
      plot:String(row.summary??'').trim(), summary:String(row.summary??'').trim(), ending:String(row.ending??'').trim(),
      constraints:String(row.constraints??'').trim(),
      ...(Array.isArray(row.outlineNodeIds) ? {outlineNodeIds:row.outlineNodeIds.map(String)} : {}),
      canonNodeIds:Array.isArray(row.canonNodeIds)?row.canonNodeIds.map(String):[],
      sourceRefs:row.sourceRefs??{characters:[],world:[],canon:[]},
      file:'.novelos/plans/chapter-list/draft.json', line:1, sourceKind:'draft-chapter-registry', detailLevel:3
    }
  };
}

async function draftChapterRegistryCard(chapter) {
  const file=path.join(RUNTIME,'plans','chapter-list','draft.json');
  if(!fs.existsSync(file)) return { configured:false, card:null };
  try {
    return selectChapterRegistryCard(await readJson(file),chapter);
  } catch { return {configured:true,card:null}; }
}

export async function currentChapterCard(chapter, storyMap) {
  const registry = await draftChapterRegistryCard(chapter);
  if (registry.configured && !registry.card) return null;
  const sourceCard = storyMap.chapterCards.find((card)=>Number(card.chapter)===Number(chapter))
    ?? await approvedChapterCard(chapter);
  if (!registry.card) return sourceCard;
  return {
    ...(sourceCard??{}),
    ...registry.card,
    title:registry.card.title || sourceCard?.title || `Chương ${chapter}`,
    plot:registry.card.plot || sourceCard?.summary || sourceCard?.plot || '',
    summary:registry.card.summary || sourceCard?.summary || sourceCard?.plot || '',
    outlineNodeIds:registry.card.outlineNodeIds ?? sourceCard?.outlineNodeIds ?? [],
  };
}

export async function prepareStoryTask(args={}) {
  await ensureState();
  await syncStoryKnowledge({ force:Boolean(args.forceIndex), reason:'task-prepare-preflight' });
  const rebuilt = await buildStoryIndex({ force:false });
  const { index, storyMap, knowledge } = rebuilt;
  const query = String(args.query ?? args.goal ?? args.prompt ?? '').trim();
  if (!query) throw new Error('task prepare cần --query mô tả công việc.');
  const taskType = detectTask(query, args.task ?? args.taskType ?? 'auto');
  const range = detectRange(query,args);
  const config = await loadStoryConfig();
  const skillCatalog = await readJson(SKILL_CATALOG);
  const profile = { ...(config.storyRuntime.taskProfiles[taskType] ?? DEFAULT_PROFILES.research_lookup) };
  if (args.budget) profile.budgetChars = Number(args.budget);
  const queryTokens = tokenize(`${query} ${range ? `${range.from} ${range.to}` : ''}`);
  const emptyMemory={relevantTasks:[],relevantDecisions:[],freshness:{currentKnowledgeVersion:knowledge.version,discardedTasks:[],discardedDecisions:[]}};
  const memory = taskType==='skill_update' ? emptyMemory : await loadMemoryContext(queryTokens,range,knowledge.version);
  const blocked = [];
  const warnings = [];
  let narrative = null;
  let exactCard = null;
  let rewriteHistory = null;
  let chapterGraphEnvelope = null;
  let graphContextEnvelope = null;
  let taskGraph = null;
  let approvedOutlineGraph = null;
  const requireAiOutline = async (operation, outlineNodeIds) => {
    approvedOutlineGraph ??= await outlineGraphStatus();
    try {
      return requireApprovedOutlineNodes({ operation, outlineGraph:approvedOutlineGraph, outlineNodeIds });
    } catch (error) {
      blocked.push(error instanceof Error ? error.message : String(error));
      return [];
    }
  };
  let cards = rowsForRange(storyMap,range, taskType==='write_chapter'?1:0);
  if (taskType === 'write_chapter') {
    const chapter = range?.from ?? 0;
    if (!chapter || range?.to !== chapter) blocked.push('Không xác định được đúng một số chương để viết.');
    exactCard = await currentChapterCard(chapter, storyMap);
    if (!exactCard && chapter) {
      blocked.push(`AI_WORKFLOW_BLOCKED: Chapter ${chapter} requires a current chapter card bound to approved outline nodes.`);
    }
    if (exactCard) {
      exactCard.outlineNodeIds = await requireAiOutline(
        `AI chapter/scene/prose context for Chapter ${chapter}`,
        exactCard.outlineNodeIds,
      );
      const [graph,usage] = await Promise.all([storyGraphStatus(),readChapterNodeUsage()]);
      taskGraph=graph;
      const missingBindings = missingChapterGraphBindings(graph, chapter, exactCard.outlineNodeIds);
      if (missingBindings.length) blocked.push(`AI_WORKFLOW_BLOCKED: Chapter ${chapter} graph projection is incomplete: ${missingBindings.join(', ')}.`);
      chapterGraphEnvelope = deriveChapterWriteEnvelope({chapter,card:exactCard,graph,usage});
      if (!chapterGraphEnvelope.valid) blocked.push(...chapterGraphEnvelope.errors);
      if (chapterGraphEnvelope.warnings?.length) warnings.push(...chapterGraphEnvelope.warnings);
    }
    narrative = await narrativeContext(chapter,queryTokens);
    const chapterStateTimelineFile=path.join(RUNTIME,'state','timeline','chapter-state-timeline.json');
    if(fs.existsSync(chapterStateTimelineFile)){
      const chapterStateTimeline=await readJson(chapterStateTimelineFile);
      if(chapterStateTimeline.sourceKnowledgeVersion===knowledge.version){
        const sourceCharacterRefs=Array.isArray(exactCard?.sourceRefs?.characters)?exactCard.sourceRefs.characters:[];
        const relevantNames=[exactCard?.pov,...sourceCharacterRefs.map((row)=>typeof row==='string'?row:row?.name??row?.title)].filter(Boolean).map(String);
        narrative.chapterProjection=latestProjectionBeforeChapter(chapterStateTimeline.chapters,chapter,{relevantNames,limit:24,requireFresh:true});
        if(!narrative.chapterProjection) warnings.push('World State theo chương trước còn thiếu, đã cũ hoặc chưa có hình chiếu nhân vật phù hợp; không đưa bản chiếu chưa xác nhận vào AI context.');
      }else{
        warnings.push('Hình chiếu nhân vật theo chương đang cũ so với source hiện tại; bỏ khỏi context cho tới khi timeline được backfill.');
      }
    }
    if (narrative.currentState?.stale) blocked.push(`Narrative state đã stale sau khi source thay đổi (${narrative.currentState.staleReason ?? 'source changed'}). Hãy Resync/rebase state trước khi viết tiếp.`);
    const expected = Number(narrative.currentState.lastCompletedChapter ?? 0) + 1;
    if (!args.allowGap && chapter !== expected) warnings.push(`Continuity state đang ở Chương ${narrative.currentState.lastCompletedChapter ?? 0}; chương kế theo state là ${expected}. Tác giả vẫn có thể viết Chương ${chapter}; hãy kiểm tra continuity hoặc bootstrap/rebase nếu cần.`);
    cards = exactCard ? rowsForRange(storyMap,{from:Math.max(1,chapter-1),to:chapter+1},0) : [];
    if (blocked.length) {
      cards = exactCard ? [exactCard] : [];
      narrative = null;
      profile.topSections = 0;
      profile.budgetChars = Math.min(profile.budgetChars, 8000);
    }
  }
  if (taskType === 'prose_revise' && range && range.from === range.to) {
    exactCard = await currentChapterCard(range.from, storyMap);
    if (!exactCard) {
      blocked.push(`AI_WORKFLOW_BLOCKED: Chapter ${range.from} requires a current chapter card before AI prose revision.`);
    } else {
      exactCard.outlineNodeIds = await requireAiOutline(
        `AI prose revision context for Chapter ${range.from}`,
        exactCard.outlineNodeIds,
      );
      const missingBindings = missingChapterGraphBindings(await storyGraphStatus(), range.from, exactCard.outlineNodeIds);
      if (missingBindings.length) blocked.push(`AI_WORKFLOW_BLOCKED: Chapter ${range.from} graph projection is incomplete: ${missingBindings.join(', ')}.`);
    }
    const currentNarrative = await readJson(CURRENT_STATE);
    rewriteHistory = {
      ...(await narrativeHistoryStatus(range.from)),
      lastCompletedChapter:Number(currentNarrative.lastCompletedChapter ?? 0),
      settledTarget:Number(currentNarrative.lastCompletedChapter ?? 0) >= range.from,
    };
  }
  if (taskType === 'chapter_list_edit') {
    await requireAiOutline(
      'AI chapter map context',
      nodeIdList(args.outlineNodeIds??args.outlineNodes??args.outlineNodeId),
    );
  }
  const cardsText = renderCards(taskType,cards);
  const inferredWritingFacets = taskType==='skill_update' ? [] : inferWritingFacets({query,cards: exactCard ? [exactCard] : cards});
  const writingFacets = ['outline_edit','chapter_list_edit'].includes(taskType)
    ? [...new Set([...inferredWritingFacets,'story_first'])]
    : inferredWritingFacets;
  const writingRouteOptions={
    query:`${query} ${(exactCard?[exactCard]:cards).slice(0,3).map((card)=>`${card?.title??''} ${card?.plot??''} ${card?.ending??''} ${card?.constraints??''}`).join(' ')}`.trim(),
    primaryGenre:String(args.primaryGenre??args.genre??config.writingProfile?.primaryGenre??'').trim().toLowerCase(),
    secondaryGenres:argumentList(args.secondaryGenres??args.subgenres??config.writingProfile?.secondaryGenres).map((item)=>item.toLowerCase()),
    writingFacets,
    outputLanguage:String(args.outputLanguage??config.writingProfile?.language??'vi'),
  };
  const skillComposition=composeVietnameseSkillRoute({taskType,...writingRouteOptions});
  if (['write_chapter','prose_revise','chapter_list_edit','outline_edit'].includes(taskType)) {
    taskGraph=taskGraph??await storyGraphStatus();
    const explicitOutlineNodeIds=nodeIdList(args.outlineNodeIds??args.outlineNodes??args.outlineNodeId);
    const envelopeOutlineNodeIds=['write_chapter','prose_revise'].includes(taskType)
      ? (taskType==='write_chapter'
        ? (chapterGraphEnvelope?.candidateOutlineNodeIds??[])
        : nodeIdList(exactCard?.outlineNodeIds))
      : explicitOutlineNodeIds;
    const explicitAnchorNodeIds=nodeIdList(args.anchorNodeIds??args.anchorNodeId);
    const envelopeAnchorNodeIds=explicitAnchorNodeIds.length
      ? explicitAnchorNodeIds
      : ['write_chapter','prose_revise'].includes(taskType) && range?.from
        ? [chapterNodeId(range.from)]
        : envelopeOutlineNodeIds;
    const hardGraphContextRequired = Boolean(args.requireGraphContext)
      || ['write_chapter','prose_revise','chapter_list_edit'].includes(taskType);
    if (envelopeAnchorNodeIds.length || hardGraphContextRequired) {
      graphContextEnvelope=buildGraphContextEnvelope({
        graph:taskGraph,
        taskType,
        anchorNodeIds:envelopeAnchorNodeIds,
        outlineNodeIds:envelopeOutlineNodeIds,
        writingFacets,
        knowledgeVersion:knowledge.version,
      });
      if (hardGraphContextRequired && !graphContextEnvelope.valid) {
        blocked.push(...graphContextEnvelope.errors.map((x)=>`AI_WORKFLOW_BLOCKED: graph context invalid: ${x}`));
      }
    }
  }
  const cardSignals = ['write_chapter','prose_revise'].includes(taskType)
    ? cards.slice(0,3).map((x)=>`${x.title} ${x.pov} ${x.plot} ${x.ending} ${x.constraints}`).join(' ')
    : cards.slice(0,16).map((x)=>`${x.title} ${x.pov}`).join(' ');
  const cardCandidates = tokenize(cardSignals).filter((x)=>!/^\d+$/.test(x));
  const cardDf = new Map(cardCandidates.map((x)=>[x,0]));
  for (const section of index.sections) {
    const keys = new Set(section.keywords);
    for (const token of cardCandidates) if (keys.has(token)) cardDf.set(token,(cardDf.get(token)??0)+1);
  }
  const rareCardTokens = [...cardDf.entries()].sort((a,b)=>a[1]-b[1]).slice(0,['write_chapter','prose_revise'].includes(taskType)?22:14).map(([token])=>token);
  const anchorCardTokens = tokenize(cards.slice(0,3).map((x)=>`${x.title} ${x.pov}`).join(' '));
  const retrievalTokens = [...new Set([...queryTokens, ...anchorCardTokens, ...rareCardTokens, ...writingFacets])].slice(0,72);
  const skillDispatch=stageModeForTask(taskType);
  const rankedSkills=rankSkillCatalog(skillCatalog,{
    query,taskType,writingFacets,genres:skillComposition.genres,
    stage:skillDispatch.mode?skillDispatch.stage:'',requestedMode:skillDispatch.mode,projectId:config.projectId,
  });
  const rankedSkillByPath=new Map(rankedSkills.map((row)=>[row.entrypoint,row]));
  const writingMemory = blocked.length || taskType==='skill_update'
    ? {preferences:[],accepted:[],rejected:[],craftSignals:[],recentEvaluations:[]}
    : await loadWritingMemory({queryTokens:retrievalTokens,range,facets:writingFacets});
  const preferredCardFiles = new Set(cards.map((x)=>x.file));
  const graphSourcePaths = new Set([
    ...(chapterGraphEnvelope?.candidateSourceRefs?.characters ?? []),
    ...(chapterGraphEnvelope?.candidateSourceRefs?.world ?? []),
    ...(chapterGraphEnvelope?.candidateSourceRefs?.canon ?? []),
  ]);
  const graphOutlineFiles = new Set(chapterGraphEnvelope?.outlineSourceFiles ?? []);
  const graphContextSourcePaths = new Set(graphContextEnvelope?.sourcePaths??[]);
  const graphRequiredSourcePaths = new Set(graphContextEnvelope?.requiredSourcePaths??[]);
  const graphSemanticPhrases=[...new Set((graphContextEnvelope?.requiredSemanticEvidence??[]).flatMap((item)=>[
    item?.label,
    ...(Array.isArray(item?.data?.aliases)?item.data.aliases:[]),
  ]).flatMap((value)=>String(value??'').split(/[\/|]/)).map((value)=>normalizeText(value).replace(/[^a-z0-9\p{L}]+/gu,' ').trim()).filter((value)=>value.length>=4))];
  const semanticEvidenceSectionScore=(section)=>{
    if (!graphSemanticPhrases.length) return 0;
    const heading=normalizeText(section?.heading??'').replace(/[^a-z0-9\p{L}]+/gu,' ');
    const body=normalizeText(stripMarkdown(section?.text??'')).replace(/[^a-z0-9\p{L}]+/gu,' ');
    let score=0;
    for (const phrase of graphSemanticPhrases) {
      if (heading.includes(phrase)) score+=40;
      else if (body.includes(phrase)) score+=8;
    }
    return score;
  };
  const graphContextOutlineNodeIds = graphContextEnvelope?.outlineNodeIds??[];
  const graphGroundedTask = ['write_chapter','chapter_list_edit','outline_edit'].includes(taskType) && graphContextEnvelope?.valid;
  const additionalSourcePaths = new Set(argumentList(
    args.additionalSourcePaths??args.additionalSources,
  ).map((value)=>String(value).replaceAll('\\','/')));
  const authoringChapter = ['write_chapter','prose_revise'].includes(taskType) ? Number(range?.from??0) : 0;
  const targetedCasebookPaths = new Set();
  if (['outline_edit','chapter_list_edit'].includes(taskType)) {
    if (queryTokens.includes('hu') && queryTokens.some((token)=>['gioi','vuc','tinh','lo','linh'].includes(token))) {
      targetedCasebookPaths.add(VOID_CASEBOOK_PATH);
    }
    if (queryTokens.includes('chan') && queryTokens.some((token)=>['gioi','dao','vien','tong','mon','gia','toc'].includes(token))) {
      targetedCasebookPaths.add(CULTIVATION_CASEBOOK_PATH);
    }
    if ((queryTokens.includes('hon') && queryTokens.includes('nguyen'))
        || (queryTokens.includes('tien') && queryTokens.includes('chung'))) {
      targetedCasebookPaths.add(PRIMORDIAL_CASEBOOK_PATH);
    }
  }
  const graphAllowsSection = (section) => {
    if (taskType==='skill_update') return isSkillSystemSourcePath(section.path);
    if (config.storyRuntime.allowUserSkillsForStoryTasks === false
        && String(section.path ?? '').startsWith('@novelos/user-skills/')) return false;
    if (authoringChapter>0 && !sectionVisibleAtChapter(section,authoringChapter)) return false;
    if (!graphGroundedTask) return true;
    if (WRITING_CATEGORIES.has(section.category)) {
      if (isSkillEntrypointPath(section.path)) return true;
      if (['outline_edit','chapter_list_edit'].includes(taskType) && section.path===OUTLINE_STORY_FIRST_PATH) return true;
      if (['outline_edit','chapter_list_edit'].includes(taskType) && section.path===PROJECT_OUTLINE_ADAPTER_PATH) return true;
      if (['outline_edit','chapter_list_edit'].includes(taskType) && wantsLivingOutline(query)
          && [OUTLINE_ENGINEERING_PATH,LIVING_OUTLINE_PATH,PROJECT_LIVING_OUTLINE_PATH].includes(section.path)) return true;
      if (targetedCasebookPaths.size && section.path===CASEBOOK_PROTOCOL_PATH) return true;
      if (targetedCasebookPaths.has(section.path)) return true;
      if (['write_chapter','prose_revise','writing_feedback'].includes(taskType)
          && (isSceneDescriptionResourcePath(section.path)||isMotifResourcePath(section.path))) return true;
      if (['outline_edit','chapter_list_edit'].includes(taskType) && section.path===PROJECT_WRITING_PROFILE_PATH && String(section.text??'').includes('TG-09')) return true;
      return graphContextSourcePaths.has(section.path);
    }
    if (['governance','audit-rule'].includes(section.category)) return true;
    if (section.category === 'idea') {
      if (!['write_chapter','outline_edit','chapter_list_edit','audit_conflict','research_lookup'].includes(taskType)) return false;
      return ideaScopeAllowedForTask(taskType,section.ideaRetrieval??{});
    }
    if (['canon','character'].includes(section.category)) {
      return graphContextSourcePaths.has(section.path) || additionalSourcePaths.has(section.path);
    }
    if (section.category === 'outline') {
      if (!graphContextSourcePaths.has(section.path) && !additionalSourcePaths.has(section.path)) return false;
      if (additionalSourcePaths.has(section.path)) return true;
      return graphContextOutlineNodeIds.some((id)=>String(section.heading ?? '').includes(`OUTLINE-NODE:${id}`));
    }
    if (section.category === 'chapter-list') return preferredCardFiles.has(section.path);
    return false;
  };
  const retrievalStats = buildRetrievalStats(index.sections,retrievalTokens);
  const scored = index.sections.filter(graphAllowsSection).map((section)=>({
      section,
      score:scoreSection(section,retrievalTokens,profile,range,storyMap,retrievalStats)
        + taskPathBoost(taskType,section,retrievalTokens,writingFacets)
        + Math.max(0,Number(rankedSkillByPath.get(section.path)?.score??0)/2)
        + (preferredCardFiles.has(section.path)?14:0)
        + (graphSourcePaths.has(section.path)?28:0)
        + (graphOutlineFiles.has(section.path)?20:0)
        + (graphRequiredSourcePaths.has(section.path)?70:0)
        + (additionalSourcePaths.has(section.path)?60:0)
    }))
    .filter((x)=>{
      const pinnedOutlineContract = ['outline_edit','chapter_list_edit'].includes(taskType)
        && wantsLivingOutline(query)
        && [OUTLINE_ENGINEERING_PATH,LIVING_OUTLINE_PATH,PROJECT_OUTLINE_ADAPTER_PATH,PROJECT_LIVING_OUTLINE_PATH].includes(x.section.path);
      return (x.score>0 && (profile.categories.includes(x.section.category) || x.score>=10)) || pinnedOutlineContract;
    })
    .sort((a,b)=>b.score-a.score || b.section.authority-a.section.authority);
  const selected = [];
  const seen = new Set();
  const selectedSkillPaths = new Set();
  const categoryCounts = new Map();
  const capsByTask = {
    write_chapter:{'chapter-list':2,outline:2,canon:4,character:3,idea:2,'audit-rule':2,governance:1,'writing-rule':2,'writing-craft':4,'writing-genre':3,'writing-example':2,'writing-contrast':1,'writing-anti-pattern':2,'writing-rubric':2,style:2},
    prose_revise:{'chapter-list':2,outline:2,canon:3,character:3,prose:2,'audit-rule':2,'writing-rule':2,'writing-craft':3,'writing-genre':3,'writing-example':2,'writing-contrast':2,'writing-anti-pattern':2,'writing-rubric':3,style:3},
    outline_edit:{'chapter-list':6,outline:6,canon:5,character:4,idea:4,'audit-rule':3,governance:2,'writing-rule':5,'writing-craft':2,'writing-genre':2,'writing-rubric':1,style:1},
    chapter_list_edit:{'chapter-list':8,outline:6,canon:5,character:4,idea:4,'audit-rule':3,governance:2,'writing-rule':5,'writing-craft':2,'writing-genre':2,'writing-rubric':1,style:1},
    canon_edit:{canon:8,character:4,outline:4,'chapter-list':3,governance:2,'audit-rule':3},
    character_edit:{character:8,canon:6,outline:4,'chapter-list':3,governance:2,'writing-craft':1,style:2},
    faction_edit:{canon:8,character:4,outline:4,'chapter-list':3,governance:2},
    audit_conflict:{canon:7,outline:6,'chapter-list':7,character:5,idea:4,'audit-rule':4,'writing-rule':2,'writing-craft':2,'writing-genre':2,'writing-anti-pattern':2,'writing-rubric':3,style:2,governance:2},
    writing_feedback:{prose:2,character:2,'writing-craft':3,'writing-genre':2,'writing-example':2,'writing-contrast':2,'writing-anti-pattern':2,'writing-rubric':2,style:3},
    skill_update:{governance:8,'writing-rule':6,'writing-craft':6,'writing-rubric':4,'writing-genre':4,style:4,supporting:6},
    research_lookup:{canon:4,character:3,outline:3,'chapter-list':2,idea:5,governance:1,style:1,supporting:3}
  };
  const caps = capsByTask[taskType] ?? {};
  const floorsByTask = {
    write_chapter:{'chapter-list':1,outline:1,canon:2,character:1,idea:1},
    prose_revise:{'chapter-list':1,character:1,style:1},
    outline_edit:{outline:2,'chapter-list':2,canon:2,character:1,idea:2,'audit-rule':1,'writing-rule':1,'writing-craft':1,'writing-genre':1},
    chapter_list_edit:{'chapter-list':2,outline:2,canon:2,character:1,idea:2,'audit-rule':1,'writing-rule':1,'writing-craft':1,'writing-genre':1},
    canon_edit:{canon:3,outline:1,character:1,governance:1},
    character_edit:{character:3,canon:2,outline:1},
    faction_edit:{canon:3,character:1,outline:1},
    audit_conflict:{canon:2,outline:2,'chapter-list':2,character:1,idea:1,'audit-rule':2},
    research_lookup:{idea:2,canon:1}
  };
  const floors = floorsByTask[taskType] ?? {};
  let used = 0;
  const reserve = Math.min(14000, Math.floor(profile.budgetChars*0.30));
  const sectionBudget = Math.max(8000, profile.budgetChars-reserve);
  const selectionCost=(item)=>isSkillEntrypointPath(item?.section?.path)
    ? Number(item.section.hydrationChars??item.section.chars)
    : Number(item?.section?.chars??0);
  const addItem = (item, budgetLimit=sectionBudget) => {
    if (!item || selected.length>=profile.topSections || seen.has(item.section.id)) return false;
    const skillEntrypoint=isSkillEntrypointPath(item.section.path);
    if (skillEntrypoint && !selectedSkillPaths.has(item.section.path)
        && selectedSkillPaths.size>=Number(profile.maxSkillBodies??3)) return false;
    const count = categoryCounts.get(item.section.category) ?? 0;
    const cap = caps[item.section.category] ?? 4;
    if (count >= cap) return false;
    const cost=selectionCost(item);
    if (skillEntrypoint && used + cost > budgetLimit) return false;
    if (used + cost > budgetLimit && selected.length>=5) return false;
    selected.push(item); seen.add(item.section.id); used += cost;
    if (skillEntrypoint) selectedSkillPaths.add(item.section.path);
    categoryCounts.set(item.section.category,count+1);
    return true;
  };
  // Hydrate only skill bodies used by this model pass. All workflow stages are
  // still represented in routedSkills and by their runtime-owned artifacts.
  for (const skillPath of workflowSkillBodies(taskType,writingRouteOptions)) {
    addItem(scored.find((item)=>item.section.path===skillPath));
  }
  // Semantic owner evidence is not allowed to lose a lexical ranking contest.
  // Reserve one temporally-visible section from each required owner source first.
  for (const relative of [...graphRequiredSourcePaths].slice(0,8)) {
    const item=scored
      .filter((candidate)=>candidate.section.path===relative)
      .sort((a,b)=>semanticEvidenceSectionScore(b.section)-semanticEvidenceSectionScore(a.section)||b.score-a.score)[0];
    if (item) addItem(item);
  }
  if (taskType==='skill_update') {
    addItem(scored.find((item)=>item.section.path==='@novelos/skills/project-source-management/SKILL.md'));
    addItem(scored.find((item)=>item.section.path==='skills/SKILL.md'));
    const entrypointPaths=[...new Set(scored.filter((item)=>isSkillEntrypointPath(item.section.path)).map((item)=>item.section.path))];
    for (const relative of entrypointPaths) {
      const item=scored.find((candidate)=>candidate.section.path===relative);
      if (item) addItem(item);
    }
  }
  if (['outline_edit','chapter_list_edit'].includes(taskType)) {
    // These two sections are part of the output contract, not optional lexical
    // matches. Pin them before category floors so a graph-heavy context cannot
    // crowd story-first guidance out of the working set.
    addItem(scored.find((item)=>item.section.path===OUTLINE_STORY_FIRST_PATH));
    if (wantsLivingOutline(query)) {
      addItem(scored.find((item)=>item.section.path===OUTLINE_ENGINEERING_PATH));
      addItem(scored.find((item)=>item.section.path===PROJECT_OUTLINE_ADAPTER_PATH));
      addItem(scored.find((item)=>item.section.path===LIVING_OUTLINE_PATH));
      addItem(scored.find((item)=>item.section.path===PROJECT_LIVING_OUTLINE_PATH));
    } else {
      addItem(scored.find((item)=>item.section.path===PROJECT_OUTLINE_ADAPTER_PATH));
    }
    if (targetedCasebookPaths.size) addItem(scored.find((item)=>item.section.path===CASEBOOK_PROTOCOL_PATH));
    for (const casebookPath of targetedCasebookPaths) addItem(scored.find((item)=>item.section.path===casebookPath));
    addItem(scored.find((item)=>item.section.path===PROJECT_WRITING_PROFILE_PATH && String(item.section.text??'').includes('TG-09')));
  }
  for (const [category,minCount] of Object.entries(floors)) {
    for (const item of scored.filter((x)=>x.section.category===category).slice(0,minCount)) addItem(item);
  }
  if (['outline_edit','chapter_list_edit','audit_conflict','research_lookup'].includes(taskType)) {
    const bestSourcePattern = scored.find((x)=>x.section.category==='idea' && x.section.ideaRetrieval?.role==='SOURCE_PATTERN' && x.score>=10);
    if (bestSourcePattern) addItem(bestSourcePattern);
  }
  const writingReserve = Math.floor(sectionBudget * Number(profile.writingReserveRatio ?? 0));
  if (writingReserve > 0) {
    const craftStart = used;
    let craftCount = 0;
    for (const item of scored.filter((x)=>WRITING_CATEGORIES.has(x.section.category))) {
      if (craftCount >= Number(profile.writingTopSections ?? 4)) break;
      if (used - craftStart + item.section.chars > writingReserve && craftCount>=2) continue;
      if (addItem(item)) craftCount += 1;
    }
  }
  for (const item of scored) addItem(item);
  const proseContinuityCount = narrative?.currentState?.continuityMode==='prose-grounded-bootstrap'
    ? Math.max(Number(profile.recentProse ?? 2),3)
    : Number(profile.recentProse ?? 2);
  const prose = ['write_chapter','prose_revise','writing_feedback'].includes(taskType) && range && !blocked.length ? await recentProse(range.from,proseContinuityCount,6000) : [];
  const target = ['prose_revise','writing_feedback'].includes(taskType) && range && range.from===range.to && !blocked.length
    ? await targetProse(range.from,query,{maxFiles:2,maxChars:18000})
    : [];
  const fixedEstimate = (blocked.length ? 1200 : 7200) + cardsText.length + prose.reduce((n,x)=>n+x.tail.length,0) + target.reduce((n,x)=>n+x.text.length,0) + (blocked.length ? 0 : JSON.stringify(memory).length + JSON.stringify(writingMemory).length) + (narrative ? JSON.stringify(narrative).length : 0);
  while (selected.length > 6 && used + fixedEstimate > profile.budgetChars) {
    const removed = selected.pop();
    used -= selectionCost(removed);
  }
  for (const item of selected) {
    if (!isSkillEntrypointPath(item.section.path)) continue;
    const body=await fsp.readFile(resolveStorySourcePath(item.section.path,{mustExist:true}),'utf8');
    item.section={...item.section,text:body,chars:body.length,hydrated:true};
  }
  const selectedSkills=selected.filter((item)=>isSkillEntrypointPath(item.section.path)).map((item)=>{
    const ranked=rankedSkillByPath.get(item.section.path);
    return {
      skillId:item.section.skillCatalog?.skillId??ranked?.skillId??sha256(item.section.path).slice(0,24),
      scope:item.section.skillCatalog?.scope??ranked?.scope??'PROJECT',
      version:item.section.skillCatalog?.version??ranked?.version??1,
      sourceRef:item.section.path,
      sourceHash:item.section.hash,
      score:Number(item.score.toFixed(2)),
      reasons:ranked?.reasons?.length?ranked.reasons:['catalog-rank'],
      languages:ranked?.languages??[],
      genres:ranked?.genres??[],
      runtimeStages:ranked?.runtimeStages??[],
      allowedStages:ranked?.allowedStages??[],
      supportedModes:ranked?.supportedModes??[],
      capabilityClass:ranked?.capabilityClass??'SOURCE_SUPPORT',
      mutationScopes:ranked?.mutationScopes??[],
      requires:ranked?.requires??[],
      conflictsWith:ranked?.conflictsWith??[],
      canModifyProse:ranked?.canModifyProse===true,
      canModifyCanon:false,
      canCommitState:false,
    };
  });
  const creativeResourceLoadout={
    ideaScopes:creativeIdeaScopesForTask(taskType),
    ideas:selected.filter((item)=>item.section.category==='idea').map((item)=>({
      id:item.section.ideaRetrieval?.patternId||item.section.id,
      title:item.section.heading,
      creativeScope:item.section.ideaRetrieval?.creativeScope??'GENERAL',
      role:item.section.ideaRetrieval?.role??'PROJECT',
      sourceRef:item.section.path,
    })),
    styles:selected.filter((item)=>item.section.category==='style').map((item)=>({
      title:item.section.heading,
      sourceRef:item.section.path,
    })),
    motifs:selected.filter((item)=>isMotifResourcePath(item.section.path)).map((item)=>({
      title:item.section.heading,
      sourceRef:item.section.path,
    })),
    sceneDescriptionResources:selected.filter((item)=>isSceneDescriptionResourcePath(item.section.path)).map((item)=>({
      title:item.section.heading,
      sourceRef:item.section.path,
    })),
  };
  const catalogSkillByPath=new Map((skillCatalog?.entries??[]).map((row)=>[row.entrypoint,row]));
  const compositionByPath=new Map(skillComposition.capabilities.map((row)=>[row.sourceRef,row]));
  const routedSkills=workflowSkillEntrypoints(taskType,writingRouteOptions).map((sourceRef)=>{
    const catalogSkill=catalogSkillByPath.get(sourceRef);
    const composed=compositionByPath.get(sourceRef);
    return {
      skillId:catalogSkill?.skillId??sha256(sourceRef).slice(0,24),
      scope:catalogSkill?.scope??'SYSTEM',
      source:catalogSkill?.source??'novelos',
      version:catalogSkill?.version??null,
      sourceRef,
      sourceHash:catalogSkill?.sourceHash??null,
      available:catalogSkill?.status==='ACTIVE',
      status:catalogSkill?.status??'MISSING',
      loaded:selectedSkillPaths.has(sourceRef),
      reasons:composed?.stages?.length?composed.stages.map((stage)=>`workflow-stage:${stage}`):[`workflow-stage:${taskType}`],
      languages:catalogSkill?.languages??[],
      genres:catalogSkill?.genres??[],
      runtimeStages:catalogSkill?.runtimeStages??composed?.stages??[],
      allowedStages:catalogSkill?.allowedStages??(composed?.stages??[]).map((stage)=>stage.toUpperCase()),
      supportedModes:catalogSkill?.supportedModes??[],
      capabilityClass:catalogSkill?.capabilityClass??'SOURCE_SUPPORT',
      mutationScopes:catalogSkill?.mutationScopes??[],
      requires:catalogSkill?.requires??[],
      conflictsWith:catalogSkill?.conflictsWith??[],
      canModifyProse:catalogSkill?.canModifyProse===true,
      canModifyCanon:false,
      canCommitState:false,
    };
  });
  const taskId = makeTaskId(taskType,query);
  const taskDir = path.join(TASK_ROOT,taskId);
  await ensureDir(taskDir);
  const sourceHashes = {};
  for (const item of selected) sourceHashes[item.section.path] = item.section.hash;
  for (const card of cards) if (!sourceHashes[card.file]) sourceHashes[card.file] = (index.files.find((x)=>x.path===card.file)?.hash ?? null);
  for (const item of target) if (!sourceHashes[item.path]) sourceHashes[item.path] = (index.files.find((x)=>x.path===item.path)?.hash ?? null);
  for (const item of prose) if (!sourceHashes[item.path]) sourceHashes[item.path] = (index.files.find((x)=>x.path===item.path)?.hash ?? null);
  if (chapterGraphEnvelope?.valid) {
    for (const relative of [...graphSourcePaths,...graphOutlineFiles]) {
      if (sourceHashes[relative]) continue;
      const file=safeResolve(relative);
      if (fs.existsSync(file)) sourceHashes[relative]=await fileHash(file);
    }
  }
  if (graphContextEnvelope?.valid) {
    for (const relative of graphContextEnvelope.sourcePaths??[]) {
      if (sourceHashes[relative]) continue;
      const file=safeResolve(relative);
      if (fs.existsSync(file)) sourceHashes[relative]=await fileHash(file);
    }
  }
  for (const genre of skillComposition.genres) {
    const sourceRef=`@novelos/skills/genre-${genre}-vi/lexicon.yml`;
    try {
      const file=resolveStorySourcePath(sourceRef,{mustExist:true});
      sourceHashes[sourceRef]=await fileHash(file);
    } catch {
      // Missing lexical data is surfaced by lexicalContext.diagnostics below;
      // task preparation remains usable for projects without a genre pack.
    }
  }
  const contextSourceHash=sha256(Object.entries(sourceHashes)
    .sort(([left],[right])=>left.localeCompare(right,'vi'))
    .map(([relative,hash])=>`${relative}:${hash??''}`).join('\n'));
  const writingArtifacts = blocked.length ? null : await createWritingArtifacts({
    taskDir,taskId,taskType,range,exactCard,facets:writingFacets,
    freshness:{sourceHash:contextSourceHash,knowledgeVersion:knowledge.version},
  });
  const cardCharacters=[
    exactCard?.pov,
    ...(Array.isArray(exactCard?.sourceRefs?.characters)?exactCard.sourceRefs.characters:[]).map((row)=>
      typeof row==='string'?row:row?.id??row?.name??row?.title),
  ].filter(Boolean).map(String);
  const projectGlossary=args.projectGlossary??config.writingProfile?.projectGlossary??{};
  const lexicalContext=await loadVietnameseLexicalContext({
    appRoot:GLOBAL_SKILLS_ROOT?path.dirname(GLOBAL_SKILLS_ROOT):null,
    skillsRoot:GLOBAL_SKILLS_ROOT,
    genres:skillComposition.genres,
    projectGlossary,
  });
  const writingContext=buildVietnameseWritingContext({
    project:config.projectId??null,
    query,
    primaryGenre:writingRouteOptions.primaryGenre,
    secondaryGenres:writingRouteOptions.secondaryGenres,
    styleProfile:argumentList(args.styleProfile??args.writingStyle??config.writingProfile?.styleProfile),
    register:String(args.register??config.writingProfile?.register??'neutral'),
    characters:[...new Set([...cardCharacters,...argumentList(args.characters)])],
    sceneGoal:String(args.sceneGoal??exactCard?.plot??exactCard?.summary??''),
    sceneConflict:String(args.sceneConflict??exactCard?.conflict??''),
    sceneOutcome:String(args.sceneOutcome??exactCard?.ending??''),
    location:String(args.location??exactCard?.location??''),
    time:String(args.time??exactCard?.time??''),
    canonConstraints:argumentList(args.canonConstraints??exactCard?.constraints),
    forbiddenChanges:[
      'canon','event_order','pov_knowledge','scene_outcome',
      ...argumentList(args.forbiddenChanges),
    ],
    projectGlossary,
    lexicalContext,
    profileSettings:config.writingProfile??{},
    recentProseSamples:prose.map((item)=>String(item.tail??'').slice(-1200)),
    writingMemory,
    revisionMode:normalizeRevisionMode(args.revisionMode),
  });
  const creativeContext=createCreativeContextPackage({
    taskId,
    projectId:config.projectId,
    storyId:config.projectId,
    chapterId:range?.from,
    knowledgeVersion:knowledge.version,
    provenanceRefs:Object.entries(sourceHashes).map(([source,hash])=>({source,hash})),
    language:'vi',
    styleProfile:writingContext.styleProfile[0]??'VI_MODERN_LITERARY',
    styleIntensity:Number(config.writingProfile?.styleIntensity??0.5),
    pov:{characterId:exactCard?.pov??null},
    knowledgeState:narrative?.currentState??{},
    lockedConstraints:writingContext.canonConstraints,
    terminology:lexicalContext.entries??[],
    projectVoice:writingContext.profileSettings??config.writingProfile??{},
    selectedRoute:graphContextEnvelope?.outlineNodeIds??null,
    localIntent:{query,sceneGoal:writingContext.sceneGoal,sceneConflict:writingContext.sceneConflict,sceneOutcome:writingContext.sceneOutcome},
    unresolvedThreads:narrative?.hooks??[],
  });
  const skillInvocations=planSkillInvocations(routedSkills,{
    projectId:config.projectId,knowledgeVersion:knowledge.version,
  });
  const contextMeta = {
    schemaVersion:'3.1', taskId, taskType, query, range, status:blocked.length?'blocked':warnings.length?'warning':'ready', blocked, warnings,
    knowledgeVersion:knowledge.version, sourceHash:contextSourceHash, knowledgeChangedFiles:knowledge.changedFiles,
    writingFacets, writingArtifacts, writingContext, creativeContext, skillComposition, skillDispatch, skillInvocations, creativeResourceLoadout,
    budgetChars:profile.budgetChars, selectedChars:used, fixedContextChars:fixedEstimate, approximateTokens:Math.ceil((used + fixedEstimate)/3),
    sourceHashes, routedSkills, selectedSkills, targetProse:target.map((x)=>({path:x.path,chapter:x.chapter,truncated:x.truncated,chars:x.text.length})), selectedSections:selected.map((x)=>({
      id:x.section.id,path:x.section.path,heading:x.section.heading,startLine:x.section.startLine,category:x.section.category,
      score:Number(x.score.toFixed(2)),chars:x.section.chars,
      availableFromChapter:x.section.availableFromChapter??null,
      availableUntilChapter:x.section.availableUntilChapter??null,
      povRevealFromChapter:x.section.povRevealFromChapter??null,
      authorOnly:x.section.authorOnly===true,
    })),
    rewriteHistory,
    chapterGraphEnvelope,
    graphContextEnvelope,
    contextSourcePolicy:{
      priority:'LINKED_PARENT_CONTEXT_FIRST',
      additionalSourcePaths:[...additionalSourcePaths],
      additionalDiscovery:'ON_DEMAND_PROJECT_KNOWLEDGE_OR_WEB',
      canonRole:'CONSISTENCY_CONSTRAINT_NOT_SCRIPT',
      externalResearchRole:'REFERENCE_ONLY_NOT_CANON',
      referencePersistence:'ACTUALLY_USED_STRUCTURED_LINKS',
    },
    createdAt:nowIso()
  };
  let md = `# Codex Story OS — Context Package\n\n`;
  md += `- Task ID: \`${taskId}\`\n- Task type: \`${taskType}\`\n- Query: ${query}\n- Range: ${range ? `${range.from}–${range.to}` : 'không cố định'}\n- Status: **${contextMeta.status.toUpperCase()}**\n- Knowledge version: \`${knowledge.version}\`\n- Writing facets: ${writingFacets.length?writingFacets.join(', '):'n/a'}\n- Context budget: ${profile.budgetChars.toLocaleString('vi-VN')} ký tự\n\n`;
  md += `## Operating contract\n\n- Repo source là truth; context này chỉ là working set được tái dựng.\n- Không suy từ chat history khi source/context có thể kiểm chứng.\n- Không mở tràn lan toàn repo; mở thêm source chỉ khi có dependency cụ thể.\n- Writing Intelligence là kỹ năng/gu, không có quyền ghi đè canon.\n- Sau khi sửa/viết, tạo \`delta.json\` rồi chạy \`task settle\`.\n- Outline/card/scene plan/review là planning aids: thiếu hoặc chưa READY chỉ tạo warning, không phải quyền cho phép sáng tác.\n\n`;
  md += `- Với L2 trở đi, chapter list, scene và prose: đọc canon liên kết từ node cha/chapter card trước. Chỉ mở thêm project source khi có nhu cầu cụ thể; nguồn bổ sung không tự được gắn vào output nếu không thực sự dùng.\n- Canon là ràng buộc nhất quán, không phải kịch bản bắt buộc. Có thể dùng kiến thức NovelOS hoặc nghiên cứu Internet để tìm cơ chế và ý tưởng; nghiên cứu ngoài chỉ là tư liệu tham khảo, không tự trở thành canon.\n- Chỉ ghi canonNodeIds/nodeUsage cho canon thực sự ảnh hưởng đến artifact. Mảng rỗng hợp lệ; mọi ID đã ghi phải resolve trong graph context hiện hành.\n\n`;
  if (['outline_edit','chapter_list_edit'].includes(taskType)) {
    md += `- Với dàn ý: kể mạch truyện dành cho tác giả trước; ID/status/owner/reveal/capability chỉ nằm trong continuity sidecar ngắn. schema là dữ liệu vận chuyển, không phải bố cục trình bày. Audit chạy hậu trường và chỉ surface lỗi làm đổi tình tiết hoặc cần tác giả quyết định.\n\n`;
  }
  if (blocked.length) md += `## BLOCKED — technical/data-safety\n\n${blocked.map((x)=>`- ${x}`).join('\n')}\n\nChỉ dừng khi dữ liệu không thể được xử lý an toàn; không dùng workflow readiness làm quyền cho phép sáng tác.\n\n`;
  if (warnings.length) md += `## WORKFLOW WARNINGS — non-blocking\n\n${warnings.map((x)=>`- ${x}`).join('\n')}\n\nCác cảnh báo này là tín hiệu chất lượng/readiness. Tác giả vẫn có thể tiếp tục viết, chapterize hoặc đi off-plan.\n\n`;
  if (['write_chapter','prose_revise','writing_feedback'].includes(taskType)) {
    md += formatJsonBlock('Creative Context Package — immutable runtime contract',creativeContext);
    md += formatJsonBlock('Vietnamese writing context — single Context Package',writingContext);
    md += formatJsonBlock('Composed writing capabilities — runtime-owned routing',skillComposition);
    md += formatJsonBlock('Creative resource loadout — scoped, optional, non-canon',creativeResourceLoadout);
    md += `Mọi capability trên dùng cùng context này. Chúng chỉ tác động Writer/Critic/Reviser; không capability nào có quyền sửa canon, tạo Delta hoặc commit Settle.\n\n`;
  }
  if (rewriteHistory) {
    md += `## Rewrite / rewind gate\n\n`;
    md += `- Chương đích: ${rewriteHistory.chapter}\n`;
    md += `- Đã settle narrative tới: ${rewriteHistory.lastCompletedChapter}\n`;
    md += `- Pre-chapter snapshot: ${rewriteHistory.beforeAvailable ? 'có' : 'không'}\n`;
    md += `- Post-chapter snapshot: ${rewriteHistory.afterAvailable ? 'có' : 'không'}\n`;
    md += `- Mặc định revise chỉ sửa prose. Nếu thay đổi sự kiện/fact/hook của một chương đã settle, đặt \`rewrite.mode = "continuity"\` và cung cấp \`narrative\`; NovelOS sẽ rewind về pre-chapter snapshot trong cùng transaction rồi invalidate state các chương sau.\n\n`;
  }
  if (cards.length) md += `## Chapter map / affected cards\n\n${cardsText}\n\n`;
  if (chapterGraphEnvelope) {
    md += formatJsonBlock('Chapter graph envelope',chapterGraphEnvelope);
    md += `Chapter card là **candidate envelope**, không phải usage cuối. Khi viết xong, \`narrative.nodeUsage\` chỉ được giữ các outline node và source refs thực sự xuất hiện/được dùng trong prose. Mọi character/world/canon ref phải thuộc ít nhất một outline node thực sự được giữ; ref chỉ được nạp vì một candidate node nhưng prose không dùng phải bị bỏ khi settle.\n\n`;
  }
  if (graphContextEnvelope) {
    md += formatJsonBlock('Graph context envelope',graphContextEnvelope);
    if (graphContextEnvelope.requiredSemanticEvidence?.length) {
      md += formatJsonBlock('Required semantic evidence — AUTHOR TRUTH / POV-GATED',graphContextEnvelope.requiredSemanticEvidence);
      md += `Các fact semantic trên là **sự thật tầng tác giả để tránh viết sai ontology**. Chúng không tự nâng quyền tri của POV. Khi nhân vật/sinh linh chưa biết bản chất, prose phải dùng đúng nhãn quan sát/suy đoán họ có thể tự đặt theo đặc điểm thấy được; không biến observer label thành canonical alias và không để narrator xác nhận chân tướng trước mốc nhận thức.\n\n`;
    }
    md += `Phong cách viết được resolve qua singleton node và edge \`style_includes\`; đây là chỉ dẫn cách viết, không có quyền ghi đè canon.\n\n`;
  }
  if (!blocked.length && memory.relevantDecisions.length) md += formatJsonBlock('Relevant locked decisions',memory.relevantDecisions);
  if (!blocked.length && memory.relevantTasks.length) md += formatJsonBlock('Relevant development memory',memory.relevantTasks);
  if (!blocked.length && writingMemory.preferences.length) md += formatJsonBlock('Author writing preferences',writingMemory.preferences);
  if (!blocked.length && writingMemory.accepted.length) md += formatJsonBlock('Accepted writing patterns',writingMemory.accepted);
  if (!blocked.length && writingMemory.rejected.length) md += formatJsonBlock('Rejected writing patterns',writingMemory.rejected);
  if (!blocked.length && writingMemory.craftSignals.length) md += formatJsonBlock('Writing craft signals — advisory, not canon',writingMemory.craftSignals);
  if (narrative) {
    md += formatJsonBlock('Narrative current state',narrative.currentState);
    if (narrative.chapterProjection) {
      md += formatJsonBlock(`Character projection tại Chương ${narrative.chapterProjection.chapter} — dữ liệu dẫn xuất, không phải canon`,narrative.chapterProjection);
      md += `Projection trên được lấy từ node Chương mới nhất trước chương đích; hãy dùng để kiểm continuity của nhân vật, và không biến suy luận chưa được source xác nhận thành sự kiện canon.\n\n`;
    }
    if (narrative.currentState?.continuityMode==='prose-grounded-bootstrap') {
      md += `Narrative structured state trước Chương ${Number(narrative.currentState.structuredStateCoverageFromChapter??1)} đã được thay bằng **prose-grounded bootstrap**. Không được suy rằng facts/hooks trống nghĩa là sự kiện cũ không tồn tại; continuity lịch sử phải đọc từ prose CURRENT được bind bên dưới và canon/graph CURRENT.\n\n`;
    }
    if (narrative.summaries.length) md += formatJsonBlock('Recent chapter summaries',narrative.summaries);
    if (narrative.facts.length) md += formatJsonBlock('Active temporal facts',narrative.facts);
    if (narrative.hooks.length) md += formatJsonBlock('Open hooks',narrative.hooks);
  }
  if (target.length) {
    md += `## Target prose under review\n\nĐây là prose đích được bind trực tiếp theo số chương; không phụ thuộc lexical/semantic retrieval.\n\n`;
    for (const item of target) md += `### ${item.path}${item.truncated?' (truncated)':''}\n\n${item.text}\n\n`;
  }
  if (prose.length) {
    md += `## Recent prose continuity\n\n`;
    for (const item of prose) md += `### ${item.path}\n\n${item.tail}\n\n`;
  }
  const ideaSelected = selected.filter((x)=>x.section.category==='idea');
  const truthSelected = selected.filter((x)=>x.section.category!=='idea' && !WRITING_CATEGORIES.has(x.section.category));
  const writingSelected = selected.filter((x)=>WRITING_CATEGORIES.has(x.section.category));
  if (truthSelected.length) {
    md += taskType==='skill_update'
      ? `## Retrieved skill-system context\n\nCác entrypoint dưới đây là inventory có provenance. Chỉ mở sâu reference liên quan tới finding đang sửa; không nạp canon/chapter/prose cho task bảo trì skill.\n\n`
      : `## Retrieved story truth / planning context\n\n`;
    for (const item of truthSelected) {
      const epistemic=sectionEpistemicLabel(item.section,authoringChapter);
      md += `### ${item.section.path} — ${item.section.heading}\n\n> score=${item.score.toFixed(2)} · category=${item.section.category} · line≈${item.section.startLine}${epistemic.length?` · ${epistemic.join(' · ')}`:''}\n\n${item.section.text}\n\n`;
    }
  }
  if (ideaSelected.length) {
    md += `## Retrieved ideas / source patterns — NON-CANON\n\nCác mục này chỉ là creative/craft candidates. Không được dùng để ghi đè owner CURRENT và không tự ADOPT. Retrieval đã lọc top-k; chỉ mở thêm item khi thật sự cần dependency cụ thể.\n\n`;
    for (const item of ideaSelected) {
      const meta=item.section.ideaRetrieval??{};
      const label=meta.role==='SOURCE_PATTERN' ? `source-pattern ${meta.patternId||''}`.trim() : 'project-idea';
      md += `### ${item.section.path} — ${item.section.heading}\n\n> score=${item.score.toFixed(2)} · ${label} · line≈${item.section.startLine}${meta.motifFamilies?` · family=${meta.motifFamilies}`:''}\n\n${item.section.text}\n\n`;
    }
  }
  if (writingSelected.length) {
    md += `## Retrieved Writing Intelligence\n\nDùng như kỹ thuật/few-shot/rubric; không copy câu mẫu và không để craft rule lấn canon.\n\n`;
    for (const item of writingSelected) md += `### ${item.section.path} — ${item.section.heading}\n\n> score=${item.score.toFixed(2)} · category=${item.section.category} · line≈${item.section.startLine}\n\n${item.section.text}\n\n`;
  }
  if (writingArtifacts) {
    md += `## Writing pipeline artifacts\n\n- Scene plan template: \`${writingArtifacts.scenePlanTemplate}\`\n- Critic report template: \`${writingArtifacts.criticReportTemplate}\`\n- Writing eval template: \`${writingArtifacts.writingEvalTemplate}\`\n\nVới prose: **${AI_WRITE_CHAPTER_PIPELINE_LABEL}**. Topology này cố định; task profile chỉ quyết định stage điều kiện nào được kích hoạt, không tạo đường pipeline mới. Các capability tiếng Việt chạy bên trong Writer, Critic hoặc Reviser, không phải stage độc lập. Critic phải tìm lỗi trước, không tự khen draft.\n\n`;
  }
  md += `## Completion checks — non-blocking craft workflow\n\n1. Hoàn thành đúng task, không tự mở rộng hard canon ngoài phạm vi.\n2. Nên tự audit continuity/canon/style theo task type; thiếu audit tạo warning chứ không tước quyền viết.\n3. Với prose, scene-plan/critic/writing-eval là workflow khuyến nghị. Có thể bỏ qua hoặc tiếp tục khi FAIL, nhưng phải giữ cảnh báo để tác giả biết rủi ro.\n4. Với \`write_chapter\`, nếu có graph/outline thì đọc lại prose cuối và điền \`narrative.nodeUsage\` bằng node **thực sự đã dùng**, không copy candidate envelope. Freeform/off-plan có thể để outline usage rỗng và vẫn trích provenance canon trực tiếp khi có.\n5. Ghi \`${rel(path.join(taskDir,'delta.json'))}\` khi muốn settle thay đổi vào NovelOS.\n6. Có thể chạy \`npm run novel -- task settle --task-id ${taskId}\`; settle không biến workflow recommendation thành hard gate.\n`;
  if (['write_chapter','prose_revise','chapter_list_edit'].includes(taskType)) {
    md += `\n## Mandatory AI workflow override\n\nThis section overrides any older advisory wording above for the current AI task. Direct author editing remains unrestricted outside this task. AI chapter maps, scene/beat plans, chapter prose, and prose revisions require exact CURRENT + APPROVED outline provenance and valid graph context. AI prose requires real Critic DIAGNOSE, with Reviser only for material findings. Zero or more actual rewrites are allowed; retain finalCritic and V0..Vn snapshots with no invented rewrites. Save only to RAW/pending review. AI must not continue in freeform/off-plan mode, write APPROVED directly, or publish.\n`;
  }
  const deltaTemplate = {
    schemaVersion:'3.2', taskId, taskType,
    target:{type:range?'CHAPTER':'TASK',id:range?`chapter-${range.from}`:taskId},
    sourceProseVersion:contextSourceHash,knowledgeVersion:knowledge.version,
    provenanceRefs:Object.entries(sourceHashes).map(([source,hash])=>({source,hash})),
    summary:'', changedFiles:[], affectedEntities:[], affectedChapterRanges:range?[range]:[],
    decisions:[], writingFeedback:[{ text:'', scope:'reusable', tags:[] }],
    rewrite: taskType==='prose_revise' && range && range.from===range.to ? { mode:'prose_only', revisionMode:writingContext.revisionMode, chapter:range.from, reason:'' } : null,
    narrative: taskType==='write_chapter' && range ? {
      chapter:range.from,
      summary:'',
      nodeUsage:{outlineNodeIds:[],canonNodeIds:[],evidence:[]},
      currentStatePatch:{},
      facts:[],
      hookOps:[]
    } : null
  };
  const intentFile = path.join(taskDir,'intent.md');
  const ruleStackFile = path.join(taskDir,'rule-stack.yaml');
  const traceFile = path.join(taskDir,'trace.json');
  contextMeta.intentFile = rel(intentFile);
  contextMeta.ruleStackFile = rel(ruleStackFile);
  contextMeta.traceFile = rel(traceFile);
  contextMeta.contextChars = md.length;
  contextMeta.approximateTokens = Math.ceil(md.length / 3);
  await atomicWrite(intentFile,taskIntentMarkdown({taskId,taskType,query,range,exactCard,blocked,knowledgeVersion:knowledge.version}));
  await atomicWrite(ruleStackFile,taskRuleStackYaml({taskId,taskType,knowledgeVersion:knowledge.version,exactCard}));
  await atomicWrite(path.join(taskDir,'context.md'),md);
  await writeJson(path.join(taskDir,'context.json'),contextMeta);
  await writeJson(traceFile,{...contextMeta,retrievalQueryTokens:retrievalTokens, retrievalStats:{documents:retrievalStats.total,documentFrequency:Object.fromEntries(retrievalStats.df)}, memory, writingMemory, storyMapSnapshot:{maxChapter:storyMap.maxChapter,chapterFiles:storyMap.chapterFiles}});
  await writeJson(path.join(taskDir,'delta.template.json'),deltaTemplate);
  await writeJson(ACTIVE_TASK,{ taskId, taskType, context:rel(path.join(taskDir,'context.md')), status:contextMeta.status, updatedAt:nowIso() });
  return { ok:blocked.length===0, ...contextMeta, contextFile:rel(path.join(taskDir,'context.md')), deltaTemplate:rel(path.join(taskDir,'delta.template.json')) };
}

function deepMerge(target, patch) {
  if (Array.isArray(patch)) return [...patch];
  if (!patch || typeof patch!=='object') return patch;
  const out = target && typeof target==='object' && !Array.isArray(target) ? { ...target } : {};
  for (const [key,value] of Object.entries(patch)) out[key] = deepMerge(out[key],value);
  return out;
}

export function assessKnowledgeVersionFreshness({
  contextKnowledgeVersion,
  currentKnowledgeVersion,
  currentChangedFiles=[],
  declaredChangedFiles=[],
}={}) {
  const contextVersion=String(contextKnowledgeVersion??'').trim();
  const currentVersion=String(currentKnowledgeVersion??'').trim();
  if (contextVersion && currentVersion && contextVersion===currentVersion) {
    return { fresh:true, rebaseAllowed:false, undeclaredChanges:[] };
  }
  const declared=new Set((declaredChangedFiles??[]).map((value)=>String(value??'').replaceAll('\\','/')));
  const undeclaredChanges=[...new Set((currentChangedFiles??[])
    .map((row)=>String(typeof row==='string'?row:row?.path??'').replaceAll('\\','/'))
    .filter(Boolean)
    .filter((file)=>!declared.has(file)))].sort((a,b)=>a.localeCompare(b,'vi'));
  return {
    fresh:false,
    rebaseAllowed:Boolean(contextVersion && currentVersion && declared.size && !undeclaredChanges.length),
    undeclaredChanges,
  };
}

async function verifyContextFresh(taskDir) {
  const meta = await readJson(path.join(taskDir,'context.json'));
  const stale = [];
  for (const [source,expected] of Object.entries(meta.sourceHashes ?? {})) {
    if (!expected) continue;
    let file;
    try { file = resolveStorySourcePath(source); }
    catch { stale.push({source,reason:'unresolvable'}); continue; }
    if (!fs.existsSync(file)) { stale.push({source,reason:'missing'}); continue; }
    const actual = await fileHash(file);
    if (actual!==expected) stale.push({source,reason:'changed',expected,actual});
  }
  return { meta, stale };
}

async function applyNarrativeDelta(narrative,{knowledgeVersion=null}={}) {
  if (!narrative) return null;
  const current = await readJson(CURRENT_STATE);
  const chapter = Number(narrative.chapter ?? 0);
  if (!chapter) throw new Error('narrative.chapter bắt buộc cho write_chapter.');
  const expected = Number(current.lastCompletedChapter ?? 0)+1;
  if (chapter!==expected) throw new Error(`Không thể settle Chương ${chapter}; state đang chờ Chương ${expected}.`);
  if (!String(narrative.summary ?? '').trim()) throw new Error('narrative.summary bắt buộc khi settle chương.');
  const next = deepMerge(current,narrative.currentStatePatch ?? {});
  next.schemaVersion = '2.1';
  next.lastCompletedChapter = chapter;
  next.updatedAt = nowIso();
  next.stale = false;
  next.staleReason = null;
  next.rewritePendingFromChapter = null;
  next.rewoundAt = null;
  next.rewoundReason = null;
  next.rewoundByTask = null;
  if (knowledgeVersion) {
    next.sourceKnowledgeVersion = knowledgeVersion;
    next.currentKnowledgeVersion = knowledgeVersion;
  }
  await writeJson(CURRENT_STATE,next);

  const summaries = await readJson(SUMMARIES);
  summaries.schemaVersion = '2.1';
  summaries.sourceKnowledgeVersion = knowledgeVersion ?? summaries.sourceKnowledgeVersion ?? null;
  summaries.updatedAt = nowIso();
  summaries.rows = summaries.rows.filter((x)=>Number(x.chapter)!==chapter);
  summaries.rows.push({ chapter, summary:String(narrative.summary).trim(), updatedAt:nowIso() });
  summaries.rows.sort((a,b)=>a.chapter-b.chapter);
  await writeJson(SUMMARIES,summaries);

  const facts = await readJson(FACTS);
  facts.schemaVersion = '2.1';
  facts.sourceKnowledgeVersion = knowledgeVersion ?? facts.sourceKnowledgeVersion ?? null;
  facts.updatedAt = nowIso();
  for (const incoming of narrative.facts ?? []) {
    if (!incoming.subject || !incoming.predicate) continue;
    for (const old of facts.rows) {
      if (old.subject===incoming.subject && old.predicate===incoming.predicate && old.validUntilChapter==null) old.validUntilChapter=chapter-1;
    }
    const evidence=Array.isArray(incoming.evidence)?incoming.evidence.filter((row)=>String(row?.sourcePath??'').startsWith('manuscript/') && String(row?.excerpt??'').trim()):[];
    facts.rows.push({
      ...incoming,
      validFromChapter:Number(incoming.validFromChapter ?? chapter),
      validUntilChapter:incoming.validUntilChapter ?? null,
      sourceChapter:chapter,
      provenance:evidence.length ? {
        status:'evidenced',chapter,sourcePaths:[...new Set(evidence.map((row)=>row.sourcePath))],evidence,
      } : {status:'inference',chapter},
    });
  }
  await writeJson(FACTS,facts);

  const hooks = await readJson(HOOKS);
  hooks.schemaVersion = '2.1';
  hooks.sourceKnowledgeVersion = knowledgeVersion ?? hooks.sourceKnowledgeVersion ?? null;
  hooks.updatedAt = nowIso();
  for (const op of narrative.hookOps ?? []) {
    if (op.op==='open') hooks.rows.push({ id:op.id ?? `H-${chapter}-${hooks.rows.length+1}`, text:op.text ?? '', status:'open', openedChapter:chapter, updatedChapter:chapter });
    else {
      const hook = hooks.rows.find((x)=>x.id===op.id); if (!hook) continue;
      if (op.text) hook.text=op.text; hook.status = op.op==='resolve'?'resolved':(op.status ?? hook.status ?? 'open'); hook.updatedChapter=chapter;
      if (op.op==='resolve') hook.resolvedChapter=chapter;
    }
  }
  await writeJson(HOOKS,hooks);
  return { chapter, stateFile:rel(CURRENT_STATE), knowledgeVersion };
}

function settlementRuntimeFiles(taskDir,{narrativeChapter=null}={}) {
  return [
    TASK_MEMORY,
    DECISIONS,
    ...narrativeRuntimeFiles(),
    ...narrativeChapterSnapshotFiles(narrativeChapter),
    KNOWLEDGE_MANIFEST,
    SOURCE_INDEX,
    STORY_INDEX,
    STORY_MAP,
    STORY_GRAPH_FILE,
    ACTIVE_TASK,
    path.join(RUNTIME,'plans','chapter-list','draft.json'),
    path.join(RUNTIME,'state','writing','preferences.json'),
    path.join(RUNTIME,'state','writing','accepted-patterns.json'),
    path.join(RUNTIME,'state','writing','rejected-patterns.json'),
    path.join(RUNTIME,'state','writing','evaluation-history.json'),
    path.join(RUNTIME,'state','writing','craft-signals.json'),
    path.join(RUNTIME,'state','structure','health.json'),
    path.join(RUNTIME,'state','structure','quarantine.json'),
    CHAPTER_NODE_USAGE_FILE,
    path.join(taskDir,'settled.json')
  ];
}

export async function settleStoryTask(args={}) {
  await ensureState();
  const taskId = args.taskId ?? args.id;
  if (!taskId) throw new Error('task settle cần --task-id.');
  const taskDir = path.join(TASK_ROOT,taskId);
  if (!fs.existsSync(taskDir)) throw new Error(`Không tìm thấy task ${taskId}.`);
  const deltaFile = safeResolve(args.delta ?? rel(path.join(taskDir,'delta.json')));
  if (!fs.existsSync(deltaFile)) throw new Error(`Thiếu delta: ${rel(deltaFile)}. Copy delta.template.json thành delta.json và điền kết quả task.`);

  return withRuntimeLock('project-mutation',async()=>{
    const recoveredTransactions = await recoverPendingRuntimeTransactions();
    const delta = await readJson(deltaFile);
    if (delta.taskId !== taskId) throw new Error(`delta.taskId không khớp ${taskId}.`);
    const changed = new Set((delta.changedFiles ?? []).map((x)=>String(x).replaceAll('\\','/')));
    let { meta, stale } = await verifyContextFresh(taskDir);
    if (meta.creativeContext) {
      validateNarrativeDeltaContract(delta,{
        sourceProseVersion:meta.sourceHash,
        knowledgeVersion:meta.knowledgeVersion,
      });
    }
    const current = await buildStoryIndex({force:true});
    const versionFreshness=assessKnowledgeVersionFreshness({
      contextKnowledgeVersion:meta.knowledgeVersion,
      currentKnowledgeVersion:current.knowledge.version,
      currentChangedFiles:current.knowledge.changedFiles,
      declaredChangedFiles:[...changed],
    });
    const staleOutsideWrites = stale.filter((x)=>!changed.has(x.source));
    if (staleOutsideWrites.length) throw new Error(`Context đã stale do source ngoài changedFiles thay đổi: ${staleOutsideWrites.map((x)=>x.source).join(', ')}. Chạy task prepare lại.`);
    if (!versionFreshness.fresh && !versionFreshness.rebaseAllowed) {
      throw new Error(`Context knowledgeVersion đã stale (${meta.knowledgeVersion ?? 'missing'} → ${current.knowledge.version ?? 'missing'}). Source ngoài task đã đổi: ${versionFreshness.undeclaredChanges.join(', ') || 'không xác định'}. Chạy task prepare lại.`);
    }
    if (versionFreshness.rebaseAllowed) {
      const rebasedHashes={...meta.sourceHashes};
      for (const row of stale) {
        if (changed.has(row.source) && row.actual) rebasedHashes[row.source]=row.actual;
      }
      meta={
        ...meta,
        sourceHashes:rebasedHashes,
        sourceHash:sha256(Object.entries(rebasedHashes).sort(([left],[right])=>left.localeCompare(right,'vi')).map(([relative,hash])=>`${relative}:${hash??''}`).join('\n')),
        knowledgeVersion:current.knowledge.version,
        knowledgeChangedFiles:current.knowledge.changedFiles,
        rebasedAt:nowIso(),
        rebasedFromKnowledgeVersion:meta.knowledgeVersion ?? null,
        rebaseReason:'declared_task_outputs',
      };
      await writeJson(path.join(taskDir,'context.json'),meta);
    }
    const changedFiles = [];
    for (const fileName of changed) {
      const file = resolveStorySourcePath(fileName);
      if (!fs.existsSync(file)) {
        changedFiles.push({ path:fileName, hash:null, change:'removed' });
        continue;
      }
      changedFiles.push({ path:fileName, hash:await fileHash(file), change:'modified' });
    }
    const config = await loadStoryConfig();
    if (meta.taskType === 'write_chapter' && !delta.narrative) throw new Error('write_chapter bắt buộc có narrative delta để continuity state tiến sang chương kế.');
    if (meta.taskType === 'write_chapter' && !delta.narrative?.nodeUsage) {
      throw new Error('write_chapter bắt buộc khai narrative.nodeUsage để prune candidate node/source refs thành usage thực tế.');
    }
    let chapterNodeValidation = null;
    if (meta.taskType === 'write_chapter') {
      if (!meta.chapterGraphEnvelope) throw new Error('Task write_chapter cũ không có chapter graph envelope; hãy prepare lại task.');
      const [graph,usage] = await Promise.all([storyGraphStatus(),readChapterNodeUsage()]);
      const envelope = deriveChapterWriteEnvelope({
        chapter:Number(delta.narrative.chapter),
        card:{outlineNodeIds:meta.chapterGraphEnvelope.plannedOutlineNodeIds ?? []},
        graph,
        usage,
      });
      chapterNodeValidation = validateChapterNodeUsage({
        chapter:Number(delta.narrative.chapter),
        nodeUsage:delta.narrative.nodeUsage,
        envelope,
        graph,
      });
      if (!chapterNodeValidation.valid) {
        throw new Error(`Chapter node usage không hợp lệ: ${chapterNodeValidation.errors.join(' | ')}`);
      }
    }
    const rewriteMode = String(delta.rewrite?.mode ?? 'prose_only');
    const continuityRewrite = meta.taskType === 'prose_revise' && rewriteMode === 'continuity';
    if (meta.taskType === 'prose_revise' && delta.narrative && !continuityRewrite) {
      throw new Error('prose_revise có narrative delta phải đặt rewrite.mode="continuity" để NovelOS rewind state an toàn.');
    }
    if (continuityRewrite) {
      const chapter = Number(delta.rewrite?.chapter ?? delta.narrative?.chapter ?? 0);
      if (!chapter || !delta.narrative || Number(delta.narrative.chapter) !== chapter) {
        throw new Error('Continuity rewrite cần rewrite.chapter và narrative.chapter trùng nhau.');
      }
      if (!meta.range || meta.range.from !== chapter || meta.range.to !== chapter) {
        throw new Error('Continuity rewrite chỉ hỗ trợ đúng một chương đã bind trong task context.');
      }
      const history = await narrativeHistoryStatus(chapter);
      if (!history.beforeAvailable) {
        throw new Error(`Chương ${chapter} chưa có pre-chapter snapshot; không thể rewind an toàn. Chỉ prose-only revise được phép.`);
      }
    }
    const narrativeChapter = Number(delta.narrative?.chapter ?? 0) || null;

    return withRuntimeTransaction(`settle-${taskId}`,settlementRuntimeFiles(taskDir,{narrativeChapter}),async({transactionId})=>{
      const memory = await readJson(TASK_MEMORY);
      const taskMemoryRow={
        taskId,
        taskType:delta.taskType ?? meta.taskType,
        summary:String(delta.summary ?? '').trim(),
        affectedEntities:delta.affectedEntities ?? [],
        affectedChapterRanges:delta.affectedChapterRanges ?? [],
        changedFiles,
        contextKnowledgeVersion:meta.knowledgeVersion ?? null,
        settledKnowledgeVersion:null,
        completedAt:nowIso()
      };
      memory.rows.push(taskMemoryRow);
      memory.rows = memory.rows.slice(-1500);
      await writeJson(TASK_MEMORY,memory);

      const touchedDecisionIds=[];
      if ((delta.decisions ?? []).length) {
        const ledger = await readJson(DECISIONS);
        for (const incoming of delta.decisions) {
          const id = incoming.id ?? `D-${sha256(`${incoming.text}-${nowIso()}`).slice(0,10)}`;
          const old = ledger.rows.find((x)=>x.id===id);
          const sources = (incoming.sources ?? delta.changedFiles ?? [])
            .map((item)=>typeof item === 'string' ? item : item?.path)
            .filter(Boolean)
            .map((item)=>String(item).replaceAll('\\','/'));
          const sourceHashes = {};
          for (const relative of sources) {
            if (relative.startsWith('.novelos/')) continue;
            let sourceFile;
            try { sourceFile = resolveStorySourcePath(relative); } catch { continue; }
            if (fs.existsSync(sourceFile)) sourceHashes[relative] = await fileHash(sourceFile);
          }
          const supersedesRaw=incoming.supersedes ?? old?.supersedes ?? [];
          const supersedes=[...new Set(
            (Array.isArray(supersedesRaw)?supersedesRaw:[supersedesRaw])
              .map((value)=>String(value??'').trim())
              .filter(Boolean)
          )].filter((value)=>value!==id);
          const row = {
            id,
            text:incoming.text ?? '',
            status:incoming.status ?? 'locked',
            scope:incoming.scope ?? [],
            entities:incoming.entities ?? [],
            ranges:incoming.ranges ?? delta.affectedChapterRanges ?? [],
            sources,
            sourceHashes,
            taskId,
            knowledgeVersion:meta.knowledgeVersion ?? null,
            contextKnowledgeVersion:meta.knowledgeVersion ?? null,
            settledKnowledgeVersion:null,
            supersedes,
            supersededBy:incoming.supersededBy ?? old?.supersededBy ?? null,
            updatedAt:nowIso()
          };
          if (old) Object.assign(old,row); else ledger.rows.push(row);
          touchedDecisionIds.push(id);
          for (const supersededId of row.supersedes ?? []) {
            const superseded=ledger.rows.find((item)=>item.id===supersededId && item.id!==id);
            if (!superseded) continue;
            superseded.status='superseded';
            superseded.supersededBy=id;
            superseded.updatedAt=nowIso();
          }
        }
        await writeJson(DECISIONS,ledger);
      }

      const writing = await settleWritingMemory({taskId,taskType:meta.taskType,delta,taskDir,range:meta.range,config});
      let rewriteRewind = null;
      let chapterNodeUsage = null;
      if (meta.taskType === 'write_chapter' && chapterNodeValidation?.valid) {
        chapterNodeUsage = await persistChapterNodeUsage({
          row:chapterNodeValidation.row,
          taskId,
          contextKnowledgeVersion:meta.knowledgeVersion ?? null,
          settledKnowledgeVersion:null,
        });
      }
      if (meta.taskType === 'write_chapter' && delta.narrative) {
        await snapshotNarrativeChapter(delta.narrative.chapter,'before',{
          knowledgeVersion:meta.knowledgeVersion ?? null,
          taskId,
          reason:'before_chapter_settlement'
        });
      } else if (continuityRewrite) {
        rewriteRewind = await rewindNarrativeToBeforeChapter(delta.narrative.chapter,{
          taskId,
          reason:delta.rewrite?.reason || 'continuity_rewrite'
        });
        await pruneChapterNodeUsageFrom(Number(delta.narrative.chapter)+1);
      }
      await buildIndex({force:true});
      const rebuilt = await buildStoryIndex({force:true});
      if (chapterNodeUsage) {
        chapterNodeUsage = await updateChapterNodeUsageKnowledge(chapterNodeUsage.chapter,rebuilt.knowledge.version);
      }
      const narrative = await applyNarrativeDelta(delta.narrative,{knowledgeVersion:rebuilt.knowledge.version});
      // Narrative state/facts/hooks/summaries are graph data too. Reproject after applying the delta
      // so the graph does not lag one settlement behind the prose.
      const finalRebuilt = delta.narrative ? await buildStoryIndex({force:true}) : rebuilt;
      taskMemoryRow.settledKnowledgeVersion=finalRebuilt.knowledge.version;
      await writeJson(TASK_MEMORY,memory);
      if (touchedDecisionIds.length) {
        const ledger=await readJson(DECISIONS);
        for (const row of ledger.rows??[]) {
          if (!touchedDecisionIds.includes(row.id)) continue;
          row.knowledgeVersion=finalRebuilt.knowledge.version;
          row.settledKnowledgeVersion=finalRebuilt.knowledge.version;
        }
        await writeJson(DECISIONS,ledger);
      }
      if (delta.narrative) {
        await snapshotNarrativeChapter(delta.narrative.chapter,'after',{
          knowledgeVersion:finalRebuilt.knowledge.version,
          taskId,
          reason:continuityRewrite?'after_continuity_rewrite':'after_chapter_settlement'
        });
      }
      await reconcileRuntimeAfterSourceSync(finalRebuilt);
      await writeJson(path.join(taskDir,'settled.json'),{
        schemaVersion:'3.2',
        taskId,
        transactionId,
        completedAt:nowIso(),
        contextKnowledgeVersion:meta.knowledgeVersion ?? null,
        settledKnowledgeVersion:finalRebuilt.knowledge.version,
        changedFiles,
        narrative,
        chapterNodeUsage,
        rewrite:continuityRewrite ? { mode:'continuity', rewind:rewriteRewind, chapter:delta.narrative?.chapter ?? null } : (delta.rewrite ?? null),
        writing,
        maxChapter:finalRebuilt.storyMap.maxChapter
      });
      await writeJson(ACTIVE_TASK,{
        taskId,
        taskType:meta.taskType,
        status:'settled',
        transactionId,
        knowledgeVersion:finalRebuilt.knowledge.version,
        updatedAt:nowIso()
      });
      return {
        ok:true,
        taskId,
        transactionId,
        recoveredTransactions,
        taskType:meta.taskType,
        changedFiles,
        narrative,
        chapterNodeUsage,
        rewrite:continuityRewrite ? { mode:'continuity', rewind:rewriteRewind, chapter:delta.narrative?.chapter ?? null } : (delta.rewrite ?? null),
        writing,
        developmentMemoryRows:memory.rows.length,
        maxChapter:finalRebuilt.storyMap.maxChapter,
        knowledgeVersion:finalRebuilt.knowledge.version
      };
    });
  });
}


export async function migrateInkosArtifacts({ apply=false }={}) {
  const candidates = [
    'books',
    '.inkos',
    'inkos',
    'INKOS_SETUP.md',
    'Modelfile.inkos',
    'inkos.json',
    'setup-inkos.ps1',
    '.agents/skills/thien-dao-inkos'
  ];
  const found = [];
  for (const relative of candidates) {
    const absolute = safeResolve(relative);
    if (!fs.existsSync(absolute)) continue;
    const stat = await fsp.lstat(absolute);
    found.push({ path:relative, type:stat.isDirectory()?'directory':'file' });
  }
  if (!apply) {
    return {
      ok:true, apply:false, found,
      note:'Dry-run. Chạy `npm run novel:migrate` hoặc `npm run novel -- migrate --apply` để xóa artifact InkOS cục bộ.'
    };
  }
  const removed = [];
  for (const item of found) {
    const absolute = safeResolve(item.path);
    await fsp.rm(absolute,{recursive:true,force:true});
    removed.push(item);
  }
  await buildIndex({force:true});
  await buildStoryIndex({force:true});
  return { ok:true, apply:true, removed, preserved:['canon','characters','writing-profile','skills','web/data','publishing','.novelos/state'] };
}


export async function storyNarrativeHistory(args={}) {
  const from = Number(args.from ?? args.chapter ?? 1) || 1;
  const to = args.to ? Number(args.to) : (args.chapter ? from : null);
  return narrativeHistoryReport({from,to});
}


export async function bootstrapNarrativeStateFromProse(args={}) {
  const approved=Boolean(args.approved);
  if (!approved) {
    const error=new Error('state bootstrap-prose cần --approved. NovelOS sẽ loại structured narrative projection cũ khỏi CURRENT và dùng prose CURRENT làm continuity anchor.');
    error.code='AUTHOR_APPROVAL_REQUIRED';
    throw error;
  }
  const sync=await syncStoryKnowledge({force:true,reason:'narrative-prose-bootstrap-preflight'});
  const rebuilt=await buildStoryIndex({force:false});
  const config=await loadStoryConfig();
  const proseChapters=await currentProseChapters(config);
  let contiguousThrough=0;
  for (let chapter=1;;chapter+=1) {
    if (!proseChapters.includes(chapter)) break;
    contiguousThrough=chapter;
  }
  if (!contiguousThrough) throw new Error('Không có chuỗi prose CURRENT liên tục bắt đầu từ Chương 1; không thể bootstrap narrative.');
  const requested=Number(args.through ?? args.chapter ?? contiguousThrough);
  if (!Number.isInteger(requested) || requested<1) throw new Error('--through phải là số chương dương.');
  if (requested>contiguousThrough) {
    throw new Error(`Không thể bootstrap tới Chương ${requested}; prose CURRENT chỉ liên tục tới Chương ${contiguousThrough}.`);
  }
  const maxPlanned=Number(rebuilt.storyMap.maxChapter??0);
  if (maxPlanned && requested>maxPlanned) {
    throw new Error(`Không thể bootstrap tới Chương ${requested}; registry CURRENT chỉ tới Chương ${maxPlanned}.`);
  }
  const proseRows=await currentProseFilesThrough(requested);
  const graph=await storyGraphStatus();
  const reason=String(args.reason??'author_approved_prose_grounded_bootstrap');
  const transactionResult=await withRuntimeLock('project-mutation',async()=>{
    const recoveredTransactions=await recoverPendingRuntimeTransactions();
    const result=await withRuntimeTransaction(
      'narrative-prose-bootstrap',
      [...narrativeRuntimeFiles(),CHAPTER_NODE_USAGE_FILE],
      async()=>{
        const boot=await bootstrapNarrativeProjectionFromProse({
          knowledgeVersion:rebuilt.knowledge.version,
          throughChapter:requested,
          reason,
          approved:true,
          proseFiles:proseRows.map((row)=>row.path),
        });
        await pruneChapterNodeUsageFrom(1);
        for (let chapter=1;chapter<=requested;chapter+=1) {
          const usage=await readChapterNodeUsage();
          const card=rebuilt.storyMap.chapterCards.find((row)=>Number(row.chapter)===chapter)??null;
          const envelope=deriveChapterWriteEnvelope({chapter,card,graph,usage});
          if (!envelope.valid) throw new Error(`Không thể bootstrap chapter-node usage Chương ${chapter}: ${envelope.errors.join(' | ')}`);
          const validation=validateChapterNodeUsage({
            chapter,
            nodeUsage:{outlineNodeIds:envelope.candidateOutlineNodeIds??[],canonNodeIds:[]},
            envelope,allowUnevidenced:true,
            graph,
          });
          if (!validation.valid) throw new Error(`Chapter-node usage bootstrap Chương ${chapter} không hợp lệ: ${validation.errors.join(' | ')}`);
          const chapterProseSources=proseRows.filter((row)=>row.chapter===chapter).map((row)=>row.path);
          await persistChapterNodeUsage({
            row:{
              ...validation.row,
              bootstrapMode:'prose-grounded-bootstrap',
              proseSource:chapterProseSources[0]??null,
              proseSources:chapterProseSources,
            },
            taskId:null,
            contextKnowledgeVersion:rebuilt.knowledge.version,
            settledKnowledgeVersion:rebuilt.knowledge.version,
          });
        }
        return boot;
      }
    );
    return {...result,recoveredTransactions};
  });
  const rematerialized=await buildStoryIndex({force:true});
  return {
    ...transactionResult,
    sync,
    rematerializedKnowledgeVersion:rematerialized.knowledge.version,
    contiguousProseThrough:contiguousThrough,
    selectedProse:proseRows,
  };
}


export async function freshStartNarrativeState(args={}) {
  const approved=Boolean(args.approved);
  if (!approved) {
    const error=new Error('state fresh-start cần --approved. NovelOS sẽ đưa narrative CURRENT về Chương 0 sau khi prose CURRENT đã được xóa có chủ ý.');
    error.code='AUTHOR_APPROVAL_REQUIRED';
    throw error;
  }
  const sync=await syncStoryKnowledge({force:true,reason:'narrative-fresh-start-preflight'});
  const rebuilt=await buildStoryIndex({force:false});
  const config=await loadStoryConfig();
  const proseChapters=await currentProseChapters(config);
  if (proseChapters.length) {
    const shown=proseChapters.slice(0,20).join(', ');
    const suffix=proseChapters.length>20 ? ` … (+${proseChapters.length-20})` : '';
    const error=new Error(`Không thể fresh-start khi vẫn còn prose CURRENT ở Chương ${shown}${suffix}. Hãy xóa/chuyển prose source có chủ ý trước; NovelOS không tự xóa bản thảo.`);
    error.code='FRESH_START_PROSE_PRESENT';
    error.chapters=proseChapters;
    throw error;
  }
  const reason=String(args.reason??'author_approved_fresh_start');
  const transactionResult=await withRuntimeLock('project-mutation',async()=>{
    const recoveredTransactions=await recoverPendingRuntimeTransactions();
    const result=await withRuntimeTransaction(
      'narrative-fresh-start',
      [...narrativeRuntimeFiles(),CHAPTER_NODE_USAGE_FILE],
      async()=>{
        const reset=await resetNarrativeProjectionToFreshStart({
          knowledgeVersion:rebuilt.knowledge.version,
          reason,
          approved:true,
        });
        await pruneChapterNodeUsageFrom(1);
        return reset;
      }
    );
    return {...result,recoveredTransactions};
  });
  const rematerialized=await buildStoryIndex({force:true});
  return {
    ...transactionResult,
    sync,
    rematerializedKnowledgeVersion:rematerialized.knowledge.version,
    currentProseChapters:[],
  };
}


export async function rebaseNarrativeState(args={}) {
  const approved = Boolean(args.approved);
  if (!approved) {
    const error = new Error('state rebase cần --approved. NovelOS không tự xác nhận canon mới tương thích với narrative state cũ.');
    error.code = 'AUTHOR_APPROVAL_REQUIRED';
    throw error;
  }
  const sync = await syncStoryKnowledge({force:true,reason:'narrative-rebase-preflight'});
  const rebuilt = await buildStoryIndex({force:false});
  const current = await readJson(CURRENT_STATE);
  const lastCompleted = Number(current.lastCompletedChapter ?? 0);
  const maxPlanned = Number(rebuilt.storyMap.maxChapter ?? 0);
  if (lastCompleted > maxPlanned) {
    throw new Error(`Không thể rebase: narrative đã tới Chương ${lastCompleted} nhưng registry CURRENT chỉ tới ${maxPlanned}.`);
  }
  const prose = await currentProseChapters(await loadStoryConfig());
  if (lastCompleted > 0 && !prose.some((row)=>Number(row)===lastCompleted)) {
    throw new Error(`Không thể rebase: không tìm thấy prose CURRENT cho Chương ${lastCompleted}.`);
  }
  return withRuntimeLock('project-mutation',async()=>{
    const recoveredTransactions = await recoverPendingRuntimeTransactions();
    const result = await withRuntimeTransaction('narrative-rebase',narrativeRuntimeFiles(),async()=>acknowledgeNarrativeRebase({
      knowledgeVersion:rebuilt.knowledge.version,
      reason:String(args.reason ?? 'author_acknowledged_source_change'),
      approved:true
    }));
    return { ...result, recoveredTransactions, previousKnowledgeVersion:current.sourceKnowledgeVersion ?? null, sync };
  });
}

export async function storyTaskStatus() {
  await ensureState();
  const { index, storyMap } = await buildStoryIndex();
  const taskMemory = await readJson(TASK_MEMORY);
  const decisions = await readJson(DECISIONS);
  const state = await readJson(CURRENT_STATE);
  const summaries = await readJson(SUMMARIES);
  const facts = await readJson(FACTS);
  const hooks = await readJson(HOOKS);
  const chapterNodeUsage = await readChapterNodeUsage();
  const active = fs.existsSync(ACTIVE_TASK) ? await readJson(ACTIVE_TASK) : null;
  const writing = await writingStatus();
  const structureHealth = await sourceStructureStatus();
  return {
    schemaVersion:'3.0', sourceFiles:index.files.length, sourceSections:index.sections.length, chapterCards:storyMap.chapterCards.length,
    maxChapter:storyMap.maxChapter, lastCompletedChapter:state.lastCompletedChapter, chapterSummaries:summaries.rows.length,
    chapterNodeUsageRows:chapterNodeUsage.rows.length,
    activeFacts:facts.rows.filter((x)=>x.validUntilChapter==null).length, openHooks:hooks.rows.filter((x)=>x.status!=='resolved').length,
    developmentTasks:taskMemory.rows.length, activeDecisions:decisions.rows.filter((x)=>x.status!=='retired').length, writing, structureHealth, activeTask:active
  };
}


function snippetAround(text, queryTokens, maxChars=420) {
  const clean = String(text ?? '').replace(/\s+/g,' ').trim();
  if (!clean) return '';
  const normalized = normalizeText(clean);
  let at = -1;
  for (const token of queryTokens ?? []) {
    const found = normalized.indexOf(normalizeText(token));
    if (found >= 0 && (at < 0 || found < at)) at = found;
  }
  if (at < 0) return clean.slice(0,maxChars);
  const start = Math.max(0,at-Math.floor(maxChars*0.35));
  const end = Math.min(clean.length,start+maxChars);
  return `${start>0?'…':''}${clean.slice(start,end)}${end<clean.length?'…':''}`;
}

export async function searchStoryKnowledge(query,{limit=30,categories=null,pathPrefix=null}={}) {
  const rebuilt = await buildStoryIndex({force:false});
  const q = String(query ?? '').trim();
  const tokens = tokenize(q).slice(0,32);
  if (!tokens.length) return {
    schemaVersion:'1.0',
    query:q,
    knowledgeVersion:rebuilt.knowledge.version,
    fileCount:rebuilt.index.files.length,
    sectionCount:rebuilt.index.sections.length,
    results:[]
  };
  const allowed = Array.isArray(categories) && categories.length ? new Set(categories) : null;
  const prefix = String(pathPrefix ?? '').replaceAll('\\','/').replace(/^\/+/,'');
  const stats = buildRetrievalStats(rebuilt.index.sections,tokens);
  const phrase = normalizeText(q);
  const results = [];
  for (const section of rebuilt.index.sections) {
    if (allowed && !allowed.has(section.category)) continue;
    if (prefix && !section.path.startsWith(prefix)) continue;
    const keys = new Set(section.keywords ?? []);
    const headingTokens = new Set(tokenize(section.heading ?? ''));
    const pathTokens = new Set(tokenize(section.path ?? ''));
    const normalizedText = normalizeText(section.text ?? '');
    let score = section.authority / 70;
    let matched = 0;
    for (const token of tokens) {
      const idf = Number(stats.idf.get(token) ?? 1);
      if (headingTokens.has(token)) { score += 7 + idf*2.1; matched += 1; }
      else if (pathTokens.has(token)) { score += 5 + idf*1.8; matched += 1; }
      else if (keys.has(token)) { score += 0.6 + idf*1.25; matched += 1; }
      else if (normalizedText.includes(token)) { score += 0.25 + idf*0.8; matched += 1; }
    }
    if (phrase.length >= 4 && normalizedText.includes(phrase)) score += 12;
    if (!matched && !(phrase.length>=4 && normalizedText.includes(phrase))) continue;
    score += Math.min(8,matched*1.2);
    results.push({
      id:section.id,
      path:section.path,
      heading:section.heading,
      startLine:section.startLine,
      category:section.category,
      authority:section.authority,
      score:Number(score.toFixed(3)),
      snippet:snippetAround(section.text,tokens),
      hash:section.hash
    });
  }
  results.sort((a,b)=>b.score-a.score || b.authority-a.authority || a.path.localeCompare(b.path,'vi'));
  return {
    schemaVersion:'1.0',
    query:q,
    knowledgeVersion:rebuilt.knowledge.version,
    fileCount:rebuilt.index.files.length,
    sectionCount:rebuilt.index.sections.length,
    results:results.slice(0,Math.max(1,Math.min(100,Number(limit)||30)))
  };
}

function finding(severity,code,message,details={}) {
  return { severity, code, message, details };
}

export async function storyDoctor({fix=false}={}) {
  let syncResult = null;
  if (fix) syncResult = await syncStoryKnowledge({force:true,reason:'doctor-fix'});
  const rebuilt = await buildStoryIndex({force:false});
  const config = await loadStoryConfig();
  const findings = [];
  const knowledgeVersion = rebuilt.knowledge.version;
  const sourceIndex = fs.existsSync(SOURCE_INDEX) ? await readJson(SOURCE_INDEX) : {entries:[]};
  const sourceFiles=await collectStorySourceFiles(config);
  const coverage=sourceSyncCoverage({
    sourceFiles,
    sourceIndex,
    storyIndex:rebuilt.index,
    knowledgeManifest:rebuilt.knowledge,
  });
  if (!coverage.fullyCovered) findings.push(finding('critical','SOURCE_SYNC_COVERAGE_INCOMPLETE','Source inventory chưa hội tụ đầy đủ vào mọi knowledge projection.',coverage));
  const excluded = [
    ...(sourceIndex.entries ?? []).map((row)=>row.path),
    ...(rebuilt.index.files ?? []).map((row)=>row.path)
  ].filter((relative)=>sourcePathIsExcluded(relative,config));
  if (excluded.length) findings.push(finding('critical','LEGACY_SOURCE_INDEXED','Nguồn đã exclude vẫn lọt vào retrieval index.',{paths:[...new Set(excluded)]}));

  const sourceCards = (rebuilt.storyMap.chapterCards ?? []).map(chapterRegistryRow).filter((row)=>row.chapter>0 && row.title).sort((a,b)=>a.chapter-b.chapter);
  const sourceFingerprint = chapterRegistryFingerprint(sourceCards);
  const registryRoot = path.join(RUNTIME,'plans','chapter-list');
  const draftFile = path.join(registryRoot,'draft.json');
  const draft = fs.existsSync(draftFile) ? await readJson(draftFile) : null;
  if (!draft && sourceCards.length) {
    findings.push(finding('warning','CHAPTER_DRAFT_MISSING','Source có chapter card nhưng Draft danh sách chương chưa được seed.',{sourceRows:sourceCards.length}));
  } else if (draft) {
    const draftSource = String(draft.sourceFingerprint ?? '');
    if (draftSource !== sourceFingerprint) {
      const draftRowsFp = chapterRegistryFingerprint(draft.rows ?? []);
      const dirty = Boolean(draftSource) && draftRowsFp !== draftSource;
      findings.push(finding(dirty?'warning':'critical','CHAPTER_DRAFT_SOURCE_DIVERGED',
        dirty ? 'Draft danh sách chương có chỉnh sửa của tác giả và source đã đổi; cần merge/review.' : 'Draft danh sách chương chưa hội tụ với source CURRENT.',
        {draftSourceFingerprint:draftSource,currentSourceFingerprint:sourceFingerprint,draftDirty:dirty}));
    }
  }
  const current = await readJson(CURRENT_STATE);
  const lastCompleted = Number(current.lastCompletedChapter ?? 0);
  if (current.stale) findings.push(finding('critical','NARRATIVE_STATE_STALE','Narrative state đang stale; không được viết chương kế cho tới khi rebase/resolve.',{
    reason:current.staleReason ?? null,
    lastCompletedChapter:lastCompleted
  }));
  if (lastCompleted>0 && current.sourceKnowledgeVersion !== knowledgeVersion) {
    findings.push(finding('critical','NARRATIVE_VERSION_MISMATCH','Narrative state không mang knowledgeVersion hiện tại.',{
      stateVersion:current.sourceKnowledgeVersion ?? null,
      knowledgeVersion
    }));
  }
  if (rebuilt.storyMap.maxChapter>0 && lastCompleted>rebuilt.storyMap.maxChapter) {
    findings.push(finding('critical','NARRATIVE_BEYOND_REGISTRY','Narrative state đã tiến xa hơn chapter registry CURRENT.',{
      lastCompletedChapter:lastCompleted,
      maxPlannedChapter:rebuilt.storyMap.maxChapter
    }));
  }

  const [chapterUsage,graph] = await Promise.all([readChapterNodeUsage(),storyGraphStatus()]);
  if ((graph.coverage?.ungraphedSourceFiles ?? []).length) {
    findings.push(finding('critical','UNGRAPHED_STORY_DATA','Có source CURRENT chưa có node trong story graph.',{
      paths:(graph.coverage?.ungraphedSourceFiles ?? []).slice(0,100),
      count:(graph.coverage?.ungraphedSourceFiles ?? []).length
    }));
  }
  if ((graph.coverage?.pendingSemanticMigrations ?? []).length) {
    findings.push(finding('warning','GRAPH_SEMANTIC_DETAIL_PENDING','Mọi source đã có node cấp file, nhưng còn dữ liệu cần tách thành semantic child nodes để graph đạt độ chi tiết đầy đủ.',{
      count:(graph.coverage?.pendingSemanticMigrations ?? []).length,
      sample:(graph.coverage?.pendingSemanticMigrations ?? []).slice(0,30)
    }));
  }
  const graphCritical=(graph.issues ?? []).filter((row)=>row.severity==='critical');
  if (graphCritical.length) {
    findings.push(finding('critical','STORY_GRAPH_INVALID','Story graph có edge/node invariant bị vi phạm.',{
      count:graphCritical.length,
      sample:graphCritical.slice(0,30)
    }));
  }
  const usageAhead=(chapterUsage.rows ?? []).filter((row)=>Number(row.chapter)>lastCompleted);
  if (usageAhead.length) {
    findings.push(finding('critical','CHAPTER_NODE_USAGE_AHEAD','Narrative graph có chapter-node usage vượt quá lastCompletedChapter.',{
      chapters:usageAhead.map((row)=>Number(row.chapter)).sort((a,b)=>a-b)
    }));
  }
  if (lastCompleted>0) {
    const missingUsage=[];
    const invalidUsage=[];
    for (let chapter=1; chapter<=lastCompleted; chapter+=1) {
      const row=(chapterUsage.rows ?? []).find((item)=>Number(item.chapter)===chapter);
      if (!row) {
        missingUsage.push(chapter);
        continue;
      }
      const envelope=deriveChapterWriteEnvelope({chapter,card:{outlineNodeIds:row.outlineNodeIds ?? []},graph,usage:chapterUsage});
      const validation=validateChapterNodeUsage({chapter,nodeUsage:{outlineNodeIds:row.outlineNodeIds,canonNodeIds:row.canonNodeIds ?? []},envelope,graph,allowUnevidenced:true});
      if (!validation.valid) invalidUsage.push({chapter,errors:validation.errors});
    }
    if (missingUsage.length) {
      findings.push(finding('critical','CHAPTER_NODE_USAGE_GAP','Chương đã settle nhưng thiếu narrative graph usage; không thể xác định outline node cho chương kế.',{
        chapters:missingUsage
      }));
    }
    if (invalidUsage.length) {
      findings.push(finding('critical','CHAPTER_NODE_USAGE_INVALID','Chapter-node usage vi phạm current/next hoặc source provenance invariant.',{
        rows:invalidUsage.slice(0,20),
        count:invalidUsage.length
      }));
    }
  }

  const proseChapters = await currentProseChapters(config);
  const proseAhead = proseChapters.filter((chapter)=>chapter>lastCompleted);
  if (proseAhead.length) {
    findings.push(finding('warning','PROSE_AHEAD_OF_NARRATIVE','Có prose của chương chưa được settle vào narrative state. Điều này hợp lệ trong lúc review/rewrite nhưng phải được xử lý trước khi viết vượt tiếp.',{
      chapters:proseAhead.slice(0,40),
      count:proseAhead.length,
      lastCompletedChapter:lastCompleted
    }));
  }
  if (current.continuityMode==='prose-grounded-bootstrap') {
    const through=Number(current.bootstrapThroughChapter??0);
    const proseSet=new Set(await currentProseChapters(config));
    const missingBootstrapProse=[];
    for (let chapter=1;chapter<=through;chapter+=1) if (!proseSet.has(chapter)) missingBootstrapProse.push(chapter);
    if (!through || through!==lastCompleted || missingBootstrapProse.length) {
      findings.push(finding('critical','PROSE_BOOTSTRAP_ANCHOR_INVALID','Prose-grounded narrative bootstrap không còn khớp prose CURRENT.',{
        bootstrapThroughChapter:through,
        lastCompletedChapter:lastCompleted,
        missingProseChapters:missingBootstrapProse,
      }));
    }
  }
  if (lastCompleted>0) {
    const historyCoverageFrom=Math.max(1,Number(current.historyCoverageFromChapter??1));
    const history = await narrativeHistoryReport({from:historyCoverageFrom,to:lastCompleted});
    const missing = [];
    for (let chapter=historyCoverageFrom; chapter<=lastCompleted; chapter+=1) {
      const row = history.rows.find((x)=>Number(x.chapter)===chapter && x.valid!==false);
      if (!row?.beforeFile || !row?.afterFile) missing.push(chapter);
    }
    if (missing.length) {
      findings.push(finding('warning','NARRATIVE_HISTORY_GAP','Một số chương đã settle chưa có đủ pre/post snapshot để continuity rewrite an toàn.',{
        chapters:missing.slice(0,40),
        count:missing.length
      }));
    }
  }

  if (fs.existsSync(ACTIVE_TASK)) {
    const activeTask = await readJson(ACTIVE_TASK);
    const taskId = String(activeTask.taskId ?? '');
    const contextFile = taskId ? path.join(TASK_ROOT,taskId,'context.json') : null;
    if (contextFile && fs.existsSync(contextFile)) {
      const context = await readJson(contextFile);
      if (context.knowledgeVersion !== knowledgeVersion && !['settled','stale'].includes(activeTask.status)) {
        findings.push(finding('critical','ACTIVE_TASK_STALE','Task đang active dùng context knowledgeVersion cũ.',{
          taskId,
          taskVersion:context.knowledgeVersion ?? null,
          knowledgeVersion
        }));
      }
    }
  }

  const transactions = await runtimeTransactionStatus();
  if (transactions.pending.length) findings.push(finding('critical','PENDING_RUNTIME_TRANSACTION','Có transaction runtime chưa commit/rollback.',{
    transactions:transactions.pending.map((row)=>({id:row.id,name:row.name,startedAt:row.startedAt,pid:row.pid}))
  }));

  const critical = findings.filter((row)=>row.severity==='critical').length;
  const warnings = findings.filter((row)=>row.severity==='warning').length;
  return {
    schemaVersion:'1.0',
    generatedAt:nowIso(),
    ok:critical===0,
    status:critical?'error':warnings?'warning':'healthy',
    knowledgeVersion,
    sourceFiles:rebuilt.index.files.length,
    sourceSections:rebuilt.index.sections.length,
    chapterCards:sourceCards.length,
    maxChapter:rebuilt.storyMap.maxChapter,
    lastCompletedChapter:lastCompleted,
    coverage,
    findings,
    counts:{critical,warnings,total:findings.length},
    fixApplied:Boolean(fix),
    syncResult
  };
}

export async function showStoryTask(args={}) {
  const taskId = args.taskId ?? args.id;
  if (!taskId) {
    if (!fs.existsSync(ACTIVE_TASK)) return null;
    return readJson(ACTIVE_TASK);
  }
  const taskDir = path.join(TASK_ROOT,taskId);
  if (!fs.existsSync(taskDir)) return null;
  const context = await readJson(path.join(taskDir,'context.json'));
  const settled = fs.existsSync(path.join(taskDir,'settled.json')) ? await readJson(path.join(taskDir,'settled.json')) : null;
  return { context, settled, contextFile:rel(path.join(taskDir,'context.md')) };
}
