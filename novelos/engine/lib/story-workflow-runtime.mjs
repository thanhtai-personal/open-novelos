import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  RUNTIME, ROOT, atomicWrite, ensureDir, loadConfig, nowIso, rel, writeJson,
} from '@novelos/root/engine/lib/core.mjs';
import { aiStructured, resolveAiTaskConfig } from '@novelos/root/engine/lib/ai-provider-runtime.mjs';
import { emitProgress } from '@novelos/root/engine/lib/progress-runtime.mjs';
import { showIdea } from '@novelos/root/engine/lib/idea-runtime.mjs';
import { syncStoryKnowledge } from '@novelos/root/engine/lib/story-runtime.mjs';
import { AUTHOR_COLLABORATION_CONTRACT } from '@novelos/root/shared/author-collaboration-contract.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = process.env.NOVEL_OS_APP_ROOT
  ? path.resolve(process.env.NOVEL_OS_APP_ROOT)
  : path.resolve(HERE, '../..');
const PROMPT_ROOT = path.join(APP_ROOT, 'prompts', 'story-workflow');

const BLUEPRINT_SCHEMA = {
  type: 'object',
  required: ['title','logline','genre','tone','scale','corePromise','protagonist','centralDesire','centralOpposition','stakes','themeQuestion','endingDirection','worldPillars','characterPillars','nonNegotiables','openQuestions'],
  properties: {
    title: { type: 'string' },
    logline: { type: 'string' },
    genre: { type: 'string' },
    tone: { type: 'string' },
    scale: { type: 'string' },
    corePromise: { type: 'string' },
    protagonist: { type: 'string' },
    centralDesire: { type: 'string' },
    centralOpposition: { type: 'string' },
    stakes: { type: 'string' },
    themeQuestion: { type: 'string' },
    endingDirection: { type: 'string' },
    worldPillars: { type: 'array', minItems: 2, maxItems: 8, items: { type: 'string' } },
    characterPillars: { type: 'array', minItems: 2, maxItems: 8, items: { type: 'string' } },
    nonNegotiables: { type: 'array', maxItems: 12, items: { type: 'string' } },
    openQuestions: { type: 'array', maxItems: 12, items: { type: 'string' } },
  },
};

const L1_SCHEMA = {
  type: 'object',
  required: ['title','storyPromise','startState','endState','readerJourney','movements'],
  properties: {
    title: { type: 'string' },
    storyPromise: { type: 'string' },
    startState: { type: 'string' },
    endState: { type: 'string' },
    readerJourney: { type: 'string' },
    movements: {
      type: 'array', minItems: 1,
      items: {
        type: 'object',
        required: ['title','story','decisiveChoice','consequence','carryover'],
        properties: {
          title: { type: 'string' },
          story: { type: 'string' },
          decisiveChoice: { type: 'string' },
          consequence: { type: 'string' },
          carryover: { type: 'string' },
        },
      },
    },
  },
};

const L2_SCHEMA = {
  type: 'object',
  required: ['phases'],
  properties: {
    phases: {
      type: 'array', minItems: 1,
      items: {
        type: 'object',
        required: ['title','story','decisiveChoice','consequence','carryover'],
        properties: {
          title: { type: 'string' },
          story: { type: 'string' },
          decisiveChoice: { type: 'string' },
          consequence: { type: 'string' },
          carryover: { type: 'string' },
        },
      },
    },
  },
};

const L3_SCHEMA = {
  type: 'object',
  required: ['phases'],
  properties: {
    phases: {
      type: 'array', minItems: 1,
      items: {
        type: 'object',
        required: ['phaseIndex','arcs'],
        properties: {
          phaseIndex: { type: 'integer', minimum: 1 },
          arcs: {
            type: 'array', minItems: 1,
            items: {
              type: 'object',
              required: ['title','story','decisiveChoice','consequence','carryover'],
              properties: {
                title: { type: 'string' },
                story: { type: 'string' },
                decisiveChoice: { type: 'string' },
                consequence: { type: 'string' },
                carryover: { type: 'string' },
              },
            },
          },
        },
      },
    },
  },
};

function workflowContract() {
  return `Bạn là Story Development Runtime của NovelOS.
Mọi đầu ra ngôn ngữ tự nhiên phải là tiếng Việt tự nhiên, có dấu.

${AUTHOR_COLLABORATION_CONTRACT}

Quyền hạn và thứ tự:
- Idea là creative source, không phải canon.
- Mỗi tầng sau CHỈ mở rộng tầng trước; không âm thầm đổi premise/lời hứa truyện.
- Không tự canon hóa output. Toàn bộ artifact do workflow này sinh ra mang trạng thái DRAFT_REVIEW.
- AI phải dừng sau mỗi semantic level và chỉ tạo level kế tiếp từ parent current/APPROVED.
- Nếu tác giả đã cấp quyền approve theo phiên, AI được dùng quyền đó để approve level hiện tại
  rồi đọc lại current; quyền này không cho phép dùng artifact provisional làm parent.
- Không chia chương trước Level 3 và không viết prose trong workflow outline-from-idea.
- Nếu idea thiếu dữ kiện, giữ quyết định ở openQuestions/open decisions thay vì bịa thành hard canon.
- Tránh văn hệ thống, quest-board, checkpoint, game hóa và lore phình không phục vụ tình tiết.
- Schema là dữ liệu vận chuyển cho model, không phải bố cục trình bày cho tác giả.
- Mỗi đơn vị kể chuyện trước bằng người, hành động, đối kháng và hình ảnh cụ thể;
  sau đó chỉ chốt lựa chọn quyết định, cái giá/hậu quả và đà sang chặng sau.
- Canon/reveal/capability/status audit chạy hậu trường. Không in bảng PASS hoặc
  ma trận field trừ khi có conflict thật sự cần tác giả quyết định.
`;
}

async function readPrompt(name) {
  return fsp.readFile(path.join(PROMPT_ROOT, name), 'utf8');
}

function taskConfig(config, task, args = {}) {
  return resolveAiTaskConfig(config, task, {
    ...(args.provider ? { provider: String(args.provider) } : {}),
    ...(args.apiKey ? { apiKey: String(args.apiKey) } : {}),
    ...(args.model ? { model: String(args.model) } : {}),
  });
}

function emitAiUsages(stage, result, meta = {}) {
  const rows = Array.isArray(result?.usages) ? result.usages : result?.usage ? [result.usage] : [];
  for (let index = 0; index < rows.length; index += 1) {
    const usage = rows[index];
    if (!usage) continue;
    emitProgress(stage, '', {
      kind: 'usage',
      model: usage.model,
      numCtx: usage.contextWindowTokens,
      usage: {
        ...usage,
        id: `${process.env.NOVEL_OS_AI_JOB_ID ?? 'direct'}-${stage}-${Date.now()}-${index + 1}`,
        at: nowIso(),
        stage,
        ...meta,
      },
    });
  }
}

function cleanId(value) {
  return String(value ?? '')
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/giu, 'd').toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 42) || 'NODE';
}

function esc(value) {
  return String(value ?? '').replace(/\r?\n+/g, ' ').trim();
}

function bulletRows(rows) {
  return (rows ?? []).map((row) => `- ${esc(row)}`).join('\n') || '- Chưa khóa.';
}

function renderStoryUnit(row, headingLevel = 3) {
  const hashes = '#'.repeat(Math.max(1, Number(headingLevel) || 3));
  return `${hashes} Chuyện diễn ra

${esc(row.story)}

${hashes} Lựa chọn và hậu quả

**Lựa chọn quyết định:** ${esc(row.decisiveChoice)}

**Cái giá / hậu quả:** ${esc(row.consequence)}

**Móc nối sang chặng sau:** ${esc(row.carryover)}`;
}

function renderNovelosData(fields) {
  const rows = Object.entries(fields)
    .filter(([, value]) => value !== undefined && value !== null && String(value).trim())
    .map(([label, value]) => `**${label}:** ${esc(value)}`)
    .join('\n\n');
  return `<details>
<summary>Dữ liệu NovelOS</summary>

${rows}

</details>`;
}


function assertSchemaValue(value, schema, label = 'output') {
  if (!schema || typeof schema !== 'object') return;
  const type = schema.type;
  if (type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${label} phải là object.`);
    for (const key of schema.required ?? []) {
      if (!(key in value)) throw new Error(`${label}.${key} là trường bắt buộc.`);
    }
    for (const [key, childSchema] of Object.entries(schema.properties ?? {})) {
      if (key in value) assertSchemaValue(value[key], childSchema, `${label}.${key}`);
    }
    return;
  }
  if (type === 'array') {
    if (!Array.isArray(value)) throw new Error(`${label} phải là array.`);
    if (Number.isFinite(schema.minItems) && value.length < schema.minItems) throw new Error(`${label} cần ít nhất ${schema.minItems} phần tử.`);
    if (Number.isFinite(schema.maxItems) && value.length > schema.maxItems) throw new Error(`${label} chỉ được tối đa ${schema.maxItems} phần tử.`);
    if (schema.items) value.forEach((row, index) => assertSchemaValue(row, schema.items, `${label}[${index}]`));
    return;
  }
  if (type === 'string') {
    if (typeof value !== 'string' || !value.trim()) throw new Error(`${label} phải là chuỗi không rỗng.`);
    if (Array.isArray(schema.enum) && !schema.enum.includes(value)) throw new Error(`${label} không thuộc enum cho phép.`);
    return;
  }
  if (type === 'integer') {
    if (!Number.isInteger(value)) throw new Error(`${label} phải là số nguyên.`);
    if (Number.isFinite(schema.minimum) && value < schema.minimum) throw new Error(`${label} nhỏ hơn minimum ${schema.minimum}.`);
    if (Number.isFinite(schema.maximum) && value > schema.maximum) throw new Error(`${label} lớn hơn maximum ${schema.maximum}.`);
    return;
  }
  if (type === 'number' && (typeof value !== 'number' || !Number.isFinite(value))) throw new Error(`${label} phải là số.`);
  if (type === 'boolean' && typeof value !== 'boolean') throw new Error(`${label} phải là boolean.`);
}

function targetFiles() {
  const dir = path.join(ROOT, 'canon', '05-dan-y');
  return {
    dir,
    blueprint: path.join(dir, '000_STORY_BLUEPRINT_AI_DRAFT.md'),
    l1: path.join(dir, '010_OUTLINE_LEVEL_1_AI_DRAFT.md'),
    l2: path.join(dir, '020_OUTLINE_LEVEL_2_AI_DRAFT.md'),
    l3: path.join(dir, '030_OUTLINE_LEVEL_3_AI_DRAFT.md'),
  };
}

function assertNoExistingDraftTargets(files) {
  const existing = [files.blueprint, files.l1, files.l2, files.l3].filter((file) => fs.existsSync(file));
  if (existing.length) {
    throw new Error(`Workflow không ghi đè dàn ý AI draft đã có: ${existing.map(rel).join(', ')}. Hãy review/archive các file này trước khi chạy lại.`);
  }
}

function attachIds(l1, l2, l3) {
  const l1Id = `AUTO-L1-${cleanId(l1.title)}`;
  const phases = (l2.phases ?? []).map((phase, index) => ({
    ...phase,
    index: index + 1,
    id: `AUTO-L2-${String(index + 1).padStart(2, '0')}-${cleanId(phase.title)}`,
    parentId: l1Id,
  }));
  const byIndex = new Map(phases.map((phase) => [phase.index, phase]));
  const phaseArcs = (l3.phases ?? []).map((row) => {
    const phase = byIndex.get(Number(row.phaseIndex));
    if (!phase) return null;
    return {
      phase,
      arcs: (row.arcs ?? []).map((arc, arcIndex) => ({
        ...arc,
        index: arcIndex + 1,
        id: `AUTO-L3-${String(phase.index).padStart(2, '0')}-${String(arcIndex + 1).padStart(2, '0')}-${cleanId(arc.title)}`,
        parentId: phase.id,
      })),
    };
  }).filter(Boolean);
  return { l1Id, phases, phaseArcs };
}

function renderBlueprint(idea, blueprint, runId) {
  return `# STORY BLUEPRINT — AI DRAFT

**Status:** \`DRAFT_REVIEW\`
**Generated by:** \`NovelOS Story Workflow\`
**Workflow run:** \`${runId}\`
**Idea source:** \`${idea.id}\`
**Rule:** artifact này chưa phải canon; AI phải chờ approve trước khi dùng nó làm parent.

## Premise / logline

${blueprint.logline}

## Lời hứa độc giả

${blueprint.corePromise}

## Thể loại / tone / quy mô

- **Thể loại:** ${blueprint.genre}
- **Tone:** ${blueprint.tone}
- **Quy mô:** ${blueprint.scale}

## Trục nhân vật và xung đột

- **Nhân vật trung tâm:** ${blueprint.protagonist}
- **Mong muốn trung tâm:** ${blueprint.centralDesire}
- **Lực đối nghịch:** ${blueprint.centralOpposition}
- **Stakes:** ${blueprint.stakes}
- **Câu hỏi chủ đề:** ${blueprint.themeQuestion}
- **Hướng kết:** ${blueprint.endingDirection}

## Trụ thế giới

${bulletRows(blueprint.worldPillars)}

## Trụ nhân vật

${bulletRows(blueprint.characterPillars)}

## Không được đánh mất khi mở rộng

${bulletRows(blueprint.nonNegotiables)}

## Quyết định còn mở

${bulletRows(blueprint.openQuestions)}
`;
}

function renderL1(l1, ids, runId) {
  const movements = (l1.movements ?? []).map((row, index) => `### ${index + 1}. ${row.title}

${renderStoryUnit(row, 4)}`).join('\n\n---\n\n');

  return `# OUTLINE LEVEL I — BẢN TÁC GIẢ REVIEW

> DRAFT_REVIEW — bản kể provisional để audit, chưa phải canon và chưa phải chapter list;
> AI phải chờ Level I được approve trước khi tạo Level II.

## [OUTLINE-NODE:${ids.l1Id}] ${l1.title}

### Lời hứa và đường dây chính

${esc(l1.storyPromise)}

### Những chặng lớn

${movements}

${renderNovelosData({
  Type: 'spine', Status: 'DRAFT_REVIEW', Parent: 'NONE', Previous: 'NONE', Next: 'NONE',
  Summary: l1.storyPromise, 'Start state': l1.startState, 'End state': l1.endState,
  'Reader journey': l1.readerJourney, 'Workflow run': runId,
  'Review state': 'AUTHOR_REVIEW_PENDING', 'Review policy': 'APPROVED_PARENT_REQUIRED',
  'Ready for chapterization': 'false',
})}
`;
}

function renderL2(ids, runId) {
  const blocks = ids.phases.map((phase, index) => {
    const prev = ids.phases[index - 1]?.id ?? 'NONE';
    const next = ids.phases[index + 1]?.id ?? 'NONE';
    return `## [OUTLINE-NODE:${phase.id}] ${phase.title}

${renderStoryUnit(phase)}

${renderNovelosData({
  Type: 'phase', Status: 'DRAFT_REVIEW', Parent: phase.parentId,
  Previous: prev, Next: next, 'Workflow run': runId,
  'Review state': 'AUTHOR_REVIEW_PENDING', 'Review policy': 'APPROVED_PARENT_REQUIRED',
  'Ready for chapterization': 'false',
})}`;
  }).join('\n\n---\n\n');
  return `# OUTLINE LEVEL II — BẢN TÁC GIẢ REVIEW

> DRAFT_REVIEW — Level II kể các phase theo nhân quả; AI phải chờ approve
> Level II trước khi tạo Level III.

${blocks}
`;
}

function renderL3(ids, runId) {
  const blocks = [];
  for (const group of ids.phaseArcs) {
    blocks.push(`# Phase ${group.phase.index} · ${group.phase.title}`);
    group.arcs.forEach((arc, index) => {
      const prev = group.arcs[index - 1]?.id ?? 'NONE';
      const next = group.arcs[index + 1]?.id ?? 'NONE';
      blocks.push(`## [OUTLINE-NODE:${arc.id}] ${arc.title}

${renderStoryUnit(arc)}

${renderNovelosData({
  Type: 'arc', Status: 'DRAFT_REVIEW', Parent: arc.parentId,
  Previous: prev, Next: next, 'Workflow run': runId,
  'Review state': 'AUTHOR_REVIEW_PENDING', 'Review policy': 'APPROVED_PARENT_REQUIRED',
  'Ready for chapterization': 'false',
})}`);
    });
  }
  return `# OUTLINE LEVEL III — BẢN TÁC GIẢ REVIEW

> DRAFT_REVIEW — chỉ chapterize sau khi Level III được approve và được xác nhận chapter-ready.

${blocks.join('\n\n---\n\n')}
`;
}

export function renderStoryWorkflowOutlineDrafts({ l1, l2, l3, runId = 'manual-review' }) {
  assertSchemaValue(l1, L1_SCHEMA, 'level-1');
  assertSchemaValue(l2, L2_SCHEMA, 'level-2');
  assertSchemaValue(l3, L3_SCHEMA, 'level-3');
  const ids = attachIds(l1, l2, l3);
  const phaseIndices = (l3.phases ?? []).map((row) => Number(row.phaseIndex));
  const uniquePhaseIndices = new Set(phaseIndices);
  const expectedPhaseIndices = ids.phases.map((phase) => phase.index);
  if (phaseIndices.length !== expectedPhaseIndices.length
      || uniquePhaseIndices.size !== expectedPhaseIndices.length
      || !expectedPhaseIndices.every((index) => uniquePhaseIndices.has(index))) {
    throw new Error(`Level 3 không phủ đúng Level 2: nhận [${phaseIndices.join(', ')}], cần [${expectedPhaseIndices.join(', ')}].`);
  }
  return {
    l1: renderL1(l1, ids, runId),
    l2: renderL2(ids, runId),
    l3: renderL3(ids, runId),
  };
}

async function saveRun(runId, name, value) {
  const dir = path.join(RUNTIME, 'runtime', 'story-workflows', runId);
  await ensureDir(dir);
  const file = path.join(dir, name);
  if (typeof value === 'string') await atomicWrite(file, value.endsWith('\n') ? value : `${value}\n`);
  else await writeJson(file, value);
  return rel(file);
}

async function runStage({ cfg, stage, promptFile, schema, userContent }) {
  const stagePrompt = await readPrompt(promptFile);
  emitProgress(stage, `AI đang chạy ${stage}.`, { model: cfg.model, numCtx: cfg.numCtx });
  const result = await aiStructured({
    cfg,
    schema,
    temperature: cfg.temperature ?? 0.35,
    language: 'vi',
    messages: [
      { role: 'system', content: `${workflowContract()}\n\n${stagePrompt}` },
      { role: 'user', content: userContent },
    ],
  });
  emitAiUsages(stage, result);
  assertSchemaValue(result.value, schema, stage);
  return result.value;
}

export async function developOutlineFromIdeaWithAi(args = {}) {
  const config = await loadConfig();
  const outlineCfg = taskConfig(config, 'outline', args);
  const arcCfg = taskConfig(config, 'arc', args);
  const ideaId = String(args.ideaId ?? 'IDEA-0001').trim();
  const instruction = String(args.instruction ?? args.query ?? '').trim();
  const files = targetFiles();
  assertNoExistingDraftTargets(files);

  emitProgress('idea', `Đọc ${ideaId} và chuẩn bị workflow Ý tưởng → L1 → L2 → L3.`, { model: outlineCfg.model, numCtx: outlineCfg.numCtx });
  const idea = await showIdea({ id: ideaId });
  if (!idea || idea.archived) throw new Error(`Idea ${ideaId} không khả dụng cho workflow.`);
  const runId = `story-workflow-${Date.now()}`;
  await saveRun(runId, '00-idea.json', idea);

  const ideaPayload = JSON.stringify({
    id: idea.id, title: idea.title, type: idea.type, scope: idea.scope, priority: idea.priority,
    summary: idea.summary, storyValue: idea.storyValue, constraints: idea.constraints, notes: idea.notes,
  }, null, 2);

  const blueprint = await runStage({
    cfg: outlineCfg, stage: 'blueprint', promptFile: '00-idea-to-blueprint.md', schema: BLUEPRINT_SCHEMA,
    userContent: `IDEA SOURCE:\n${ideaPayload}\n\nCHỈ THỊ THÊM CỦA TÁC GIẢ:\n${instruction || 'Không có.'}`,
  });
  await saveRun(runId, '10-blueprint.json', blueprint);

  const l1 = await runStage({
    cfg: outlineCfg, stage: 'level-1', promptFile: '10-blueprint-to-level1.md', schema: L1_SCHEMA,
    userContent: `IDEA:\n${ideaPayload}\n\nSTORY BLUEPRINT:\n${JSON.stringify(blueprint, null, 2)}\n\nCHỈ THỊ TÁC GIẢ:\n${instruction || 'Không có.'}`,
  });
  await saveRun(runId, '20-level-1.json', l1);

  // This local bootstrap intentionally stops at L1. The next semantic level
  // must be created in a later operation after NovelOS reports L1 APPROVED.
  const l1Id = `AUTO-L1-${cleanId(l1.title)}`;
  const renderedBlueprint = renderBlueprint(idea, blueprint, runId);
  const renderedL1 = renderL1(l1, { l1Id }, runId);
  await saveRun(runId, '50-rendered-files.json', {
    blueprint: rel(files.blueprint),
    l1: rel(files.l1),
  });
  emitProgress('save', 'Ghi Story Blueprint và dàn ý L1 ở trạng thái DRAFT_REVIEW.', {
    model: outlineCfg.model,
    numCtx: outlineCfg.numCtx,
  });
  await ensureDir(files.dir);
  await atomicWrite(files.blueprint, renderedBlueprint);
  await atomicWrite(files.l1, renderedL1);
  const l1Sync = await syncStoryKnowledge({ force: true, reason: 'story-workflow-outline-from-idea-l1' });
  const l1Result = {
    ok: true,
    runId,
    ideaId,
    status: 'DRAFT_REVIEW',
    stepsCompleted: ['blueprint', 'level-1'],
    files: { blueprint: rel(files.blueprint), level1: rel(files.l1) },
    counts: { level1: 1 },
    knowledgeVersion: l1Sync.knowledgeVersion,
    reviewPolicy: 'APPROVED_PARENT_REQUIRED',
    mustPauseForIntermediateReview: true,
    next: 'Approve Level 1, refresh CURRENT, then create Level 2 as a distinct node. If AI has an author-granted approval permission, it must approve first and still refresh before continuing.',
  };
  await saveRun(runId, 'result.json', l1Result);
  emitProgress('completed', 'Hoàn tất đề xuất L1. AI dừng để chờ approve trước Level 2.', {
    model: outlineCfg.model,
    numCtx: outlineCfg.numCtx,
  });
  return l1Result;

  const l2 = await runStage({
    cfg: outlineCfg, stage: 'level-2', promptFile: '20-level1-to-level2.md', schema: L2_SCHEMA,
    userContent: `STORY BLUEPRINT:\n${JSON.stringify(blueprint, null, 2)}\n\nLEVEL 1:\n${JSON.stringify(l1, null, 2)}\n\nMỗi phase phải nối nhân quả và không được chỉ là nhãn cảnh giới/thời gian.`,
  });
  await saveRun(runId, '30-level-2.json', l2);

  const l2WithIds = {
    ...l2,
    phases: (l2.phases ?? []).map((phase, index) => ({
      ...phase,
      phaseIndex: index + 1,
      phaseId: `AUTO-L2-${String(index + 1).padStart(2, '0')}-${cleanId(phase.title)}`,
    })),
  };
  const l3 = await runStage({
    cfg: arcCfg, stage: 'level-3', promptFile: '30-level2-to-level3.md', schema: L3_SCHEMA,
    userContent: `STORY BLUEPRINT:\n${JSON.stringify(blueprint, null, 2)}\n\nLEVEL 1:\n${JSON.stringify(l1, null, 2)}\n\nLEVEL 2:\n${JSON.stringify(l2WithIds, null, 2)}\n\nTrả đủ một entry phases cho từng phaseIndex của Level 2. Số arc theo nhu cầu nhân quả tự nhiên, không quota.`,
  });
  await saveRun(runId, '40-level-3.json', l3);

  const ids = attachIds(l1, l2, l3);
  const receivedPhaseIndices = (l3.phases ?? []).map((row) => Number(row.phaseIndex));
  const uniquePhaseIndices = new Set(receivedPhaseIndices);
  const expectedPhaseIndices = ids.phases.map((phase) => phase.index);
  const exactCoverage = receivedPhaseIndices.length === expectedPhaseIndices.length
    && uniquePhaseIndices.size === expectedPhaseIndices.length
    && expectedPhaseIndices.every((index) => uniquePhaseIndices.has(index));
  if (!exactCoverage || ids.phaseArcs.length !== ids.phases.length) {
    throw new Error(`AI Level 3 không phủ đúng Level 2: nhận [${receivedPhaseIndices.join(', ')}], cần [${expectedPhaseIndices.join(', ')}]. Source chưa được ghi; có thể chạy lại an toàn.`);
  }

  const outlineDrafts = renderStoryWorkflowOutlineDrafts({ l1, l2, l3, runId });
  const rendered = { blueprint: renderBlueprint(idea, blueprint, runId), ...outlineDrafts };
  await saveRun(runId, '50-rendered-files.json', {
    blueprint: rel(files.blueprint), l1: rel(files.l1), l2: rel(files.l2), l3: rel(files.l3),
  });

  emitProgress('save', 'Ghi Story Blueprint và dàn ý L1/L2/L3 ở trạng thái DRAFT_REVIEW.', { model: arcCfg.model, numCtx: arcCfg.numCtx });
  await ensureDir(files.dir);
  await atomicWrite(files.blueprint, rendered.blueprint);
  await atomicWrite(files.l1, rendered.l1);
  await atomicWrite(files.l2, rendered.l2);
  await atomicWrite(files.l3, rendered.l3);

  const sync = await syncStoryKnowledge({ force: true, reason: 'story-workflow-outline-from-idea' });
  const result = {
    ok: true,
    runId,
    ideaId,
    status: 'DRAFT_REVIEW',
    stepsCompleted: ['blueprint', 'level-1', 'level-2', 'level-3'],
    files: {
      blueprint: rel(files.blueprint),
      level1: rel(files.l1),
      level2: rel(files.l2),
      level3: rel(files.l3),
    },
    counts: {
      level1: 1,
      level2: ids.phases.length,
      level3: ids.phaseArcs.reduce((sum, group) => sum + group.arcs.length, 0),
    },
    knowledgeVersion: sync.knowledgeVersion,
    reviewPolicy: 'APPROVED_PARENT_REQUIRED',
    mustPauseForIntermediateReview: true,
    outlineTraversalPolicy: 'INCREMENTAL_DEPTH_FIRST_BATCH',
    outlineBatchPolicy: {
      startResolutionLevel: 3,
      minNodesPerBatch: 1,
      maxNodesPerBatch: 2,
      chapterizeReadyBranchImmediately: true,
    },
    next: 'Approve level hiện tại trước khi tạo level kế tiếp; mỗi level dùng một node riêng.',
  };
  await saveRun(runId, 'result.json', result);
  emitProgress('completed', `Hoàn tất dàn ý AI: 1 L1 · ${result.counts.level2} L2 · ${result.counts.level3} L3.`, { model: arcCfg.model, numCtx: arcCfg.numCtx });
  return result;
}
