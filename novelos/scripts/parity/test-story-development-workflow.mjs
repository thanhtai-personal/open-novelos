import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '../..');
const read = (rel) => fs.readFileSync(path.join(appRoot, rel), 'utf8');

const promptFiles = [
  '00-idea-to-blueprint.md',
  '10-blueprint-to-level1.md',
  '20-level1-to-level2.md',
  '30-level2-to-level3.md',
  '40-level3-to-chapter-list.md',
  '50-chapter-to-scene-beat.md',
  '60-scene-beat-to-prose.md',
];
for (const file of promptFiles) {
  const full = path.join(appRoot, 'prompts', 'story-workflow', file);
  assert.equal(fs.existsSync(full), true, `Thiếu workflow prompt: ${file}`);
  assert.ok(fs.readFileSync(full, 'utf8').trim().length > 80, `Workflow prompt quá ngắn: ${file}`);
}

const runtime = read('engine/lib/story-workflow-runtime.mjs');
for (const file of promptFiles.slice(0, 4)) assert.match(runtime, new RegExp(file.replaceAll('.', '\\.')));
assert.match(runtime, /DRAFT_REVIEW/);
assert.match(runtime, /AUTHOR_REVIEW_PENDING/);
assert.match(runtime, /APPROVED_PARENT_REQUIRED/);
assert.match(runtime, /mustPauseForIntermediateReview:\s*true/);
assert.match(runtime, /INCREMENTAL_DEPTH_FIRST_BATCH/);
assert.match(runtime, /maxNodesPerBatch:\s*2/);
assert.doesNotMatch(runtime, /Tác giả review L1 → L2 → L3 trước khi chạy chapter-list generate/);
assert.doesNotMatch(runtime, /Chờ tác giả review/);
assert.match(runtime, /workflow không ghi đè/i);
assert.match(runtime, /exactCoverage/);

const downstream = read('engine/lib/ollama-runtime.mjs');
for (const file of promptFiles.slice(4)) assert.match(downstream, new RegExp(file.replaceAll('.', '\\.')));
assert.match(downstream, /requireApprovedOutlineNodes/);
assert.doesNotMatch(downstream, /no-outline\/freeform mode/);
assert.doesNotMatch(downstream, /freeform card tạm thời/);
assert.match(downstream, /unboundRows/);
assert.match(downstream, /maxAiCriticReviserPasses/);
assert.match(downstream, /proseReviewCycles\.push/);
assert.doesNotMatch(downstream, /canonNodeIds:\{type:'array',minItems:1/u);
assert.doesNotMatch(downstream, /if \(!canonNodeIds\.length\) throw new Error\('AI kh/u);
assert.doesNotMatch(downstream, /row\.canonNodeIds=inheritedOutlineCanonNodeIds/u);
assert.match(downstream, /canonNodeIds chỉ ghi canon thực sự dùng/u);

for (const file of promptFiles.slice(2)) {
  const prompt = read(`prompts/story-workflow/${file}`);
  assert.match(prompt, /canon liên kết|linked canon|ngữ cảnh liên kết/iu);
  assert.match(prompt, /thực sự (?:đã )?dùng/iu);
  assert.match(prompt, /không.*(?:canon|chính sử)/iu);
}

const contextRuntime = read('engine/lib/story-runtime.mjs');
assert.match(contextRuntime, /requireApprovedOutlineNodes/);
assert.match(contextRuntime, /AI chapter\/scene\/prose context/);
assert.match(contextRuntime, /requires a current chapter card bound to approved outline nodes/);
assert.match(contextRuntime, /hardGraphContextRequired/);
assert.match(contextRuntime, /LINKED_PARENT_CONTEXT_FIRST/);
assert.match(contextRuntime, /additionalSourcePaths/);

const directProviderRuntime = read('web/src/modules/authoring/infrastructure/authoring-ai.server.ts');
assert.match(directProviderRuntime, /--require-graph-context/);
assert.match(directProviderRuntime, /requires a current chapter card before AI scene planning/);
assert.match(directProviderRuntime, /maxAiCriticReviserPasses/);
assert.match(directProviderRuntime, /proseReviewCycles\.push/);
assert.match(directProviderRuntime, /finalCritic/);

const actions = read('web/src/modules/studio/domain/ai-jobs.types.ts');
const validators = read('web/src/modules/studio/infrastructure/ai-jobs.functions.ts');
const server = read('web/src/modules/studio/infrastructure/ai-jobs.server.ts');
for (const source of [actions, validators, server]) assert.match(source, /story-workflow-outline/);

const guide = read('web/src/modules/studio/domain/story-workflow.ts');
for (const id of ['idea', 'blueprint', 'level1', 'level2', 'level3', 'chapters', 'scene', 'prose']) {
  assert.match(guide, new RegExp(`id: "${id}"`));
}
assert.match(read('web/src/routes/guide.tsx'), /StoryWorkflowGuidePage/);
assert.match(read('web/src/modules/studio/presentation/components/WorkspaceIdeasPanel.tsx'), /AI tạo Cloud \+ đề xuất L1/u);

for (const instructionPath of ['docs/GPTs/Instruction.md', 'docs/GPTs/templates/Instruction.template.md']) {
  const instruction = read(instructionPath);
  assert.ok(instruction.length <= 8000, `${instructionPath} vượt giới hạn 8000 ký tự của GPT Builder.`);
  assert.match(instruction, /incremental depth-first/u);
  assert.match(instruction, /Có grant thì approve đúng level hiện tại trước/u);
}

console.log('story-development-workflow: PASS');
