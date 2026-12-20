import assert from 'node:assert/strict';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, '../..');
const workspaceRoot = path.resolve(appRoot, '..');
const read = (relative) => fs.readFileSync(path.join(appRoot, relative), 'utf8');
const projectRoot = await fsp.mkdtemp(path.join(os.tmpdir(), 'novelos-story-first-'));
await fsp.mkdir(path.join(projectRoot, '.novelos', 'config'), { recursive: true });
await fsp.mkdir(path.join(projectRoot, 'writing-profile'), { recursive: true });
await fsp.writeFile(path.join(projectRoot, '.novelos', 'config', 'novel-os.json'), `${JSON.stringify({
  schemaVersion: '3.0',
  projectId: 'story-first-regression',
  projectName: 'Story First Regression',
  defaultLanguage: 'vi',
  authorityRoots: ['writing-profile'],
  chapterRoots: [],
  runtimeRoot: '.novelos',
  storyRuntime: {
    taskProfiles: {
      outline_edit: {
        budgetChars: 52000,
        topSections: 17,
        recentProse: 0,
        writingReserveRatio: 0.12,
        writingTopSections: 3,
      },
    },
  },
  storyGraph: { sourceRoots: ['writing-profile'] },
}, null, 2)}\n`, 'utf8');
await fsp.writeFile(path.join(projectRoot, 'writing-profile', 'Ho_So_Tieu_Chi_Sang_Tac.md'), `# Hồ sơ sáng tác

## 6. Trải nghiệm thế giới

- TG-09 — Story-first / chống quá kỹ thuật hóa: CONFIRMED.
- TG-10 — Cảnh giới cao ưu tiên hình ảnh, phản ứng và hậu quả: CONFIRMED.
`, 'utf8');
process.env.NOVEL_OS_APP_ROOT = appRoot;
process.env.NOVEL_OS_ROOT = projectRoot;

const outlineSkill = read('skills/outline-engineering/SKILL.md');
const storyFirstGuard = read('skills/outline-engineering/references/story-first-overtechnicalization.md');
const workflowRuntime = read('engine/lib/story-workflow-runtime.mjs');
const outlineRuntime = read('engine/lib/ollama-runtime.mjs');
const storyRuntime = read('engine/lib/story-runtime.mjs');
const currentTask = fs.readFileSync(path.join(workspaceRoot, 'current-task.md'), 'utf8');

assert.match(
  outlineSkill,
  /Luôn nạp `references\/story-first-overtechnicalization\.md`/u,
  'Outline skill phải luôn nạp guard story-first, không chờ query vô tình retrieve đúng section.',
);
assert.match(
  storyFirstGuard,
  /## Hợp đồng đầu ra dành cho tác giả/u,
  'Guard phải định nghĩa riêng output tác giả đọc và dữ liệu continuity hậu trường.',
);
assert.match(
  storyRuntime,
  /story-first-overtechnicalization\.md/u,
  'Outline retrieval phải pin guard chống kỹ thuật hóa.',
);
assert.match(
  storyRuntime,
  /schema là dữ liệu vận chuyển, không phải bố cục trình bày/u,
  'Context runtime phải luôn mang hợp đồng story-facing dù retrieval bị giới hạn.',
);
assert.match(
  currentTask,
  /THÂN DÀN Ý DÀNH CHO TÁC GIẢ/u,
  'Prompt tác vụ phải nói rõ lớp story-facing.',
);
assert.match(
  currentTask,
  /không phải danh sách trường bắt buộc phải xuất/u,
  'Các checklist audit phải được hạ xuống reasoning nội bộ.',
);
assert.ok(currentTask.split(/\r?\n/u).length <= 250, 'Prompt outline không được phình lại thành checklist monolith.');
assert.doesNotMatch(currentTask, /# XIV\. RECOMMENDED NEXT ACTION/u, 'Prompt không được ép 14 mục báo cáo kỹ thuật.');

for (const prompt of [
  'prompts/story-workflow/10-blueprint-to-level1.md',
  'prompts/story-workflow/20-level1-to-level2.md',
  'prompts/story-workflow/30-level2-to-level3.md',
]) {
  const source = read(prompt);
  assert.doesNotMatch(source, /\b(?:5[–-]9|6[–-]12|2[–-]5)\b/u, `${prompt} còn ép quota số lượng.`);
  assert.match(source, /không quota/u, `${prompt} phải nói rõ số đơn vị đi theo nhân quả, không theo quota.`);
}

for (const quota of [
  /minItems:\s*5,\s*maxItems:\s*9/u,
  /minItems:\s*6,\s*maxItems:\s*12/u,
  /minItems:\s*2,\s*maxItems:\s*5/u,
]) {
  assert.doesNotMatch(workflowRuntime, quota, 'Workflow schema không được ép số movement/phase/arc để lấp form.');
}
assert.match(
  workflowRuntime,
  /required:\s*\['title','story','decisiveChoice','consequence','carryover'\]/u,
  'Schema mỗi đơn vị phải ưu tiên chuyện, lựa chọn, hậu quả và đà nối.',
);
assert.match(
  outlineRuntime,
  /'suggestedId','title','story'/u,
  'Next-outline schema phải có story paragraph làm trường chính.',
);
assert.doesNotMatch(
  outlineRuntime,
  /required:\s*\[\s*\n\s*'suggestedId','title','arcRole'/u,
  'Next-outline proposal không được bắt điền toàn bộ ma trận kỹ thuật.',
);

const { renderStoryWorkflowOutlineDrafts } = await import('../../engine/lib/story-workflow-runtime.mjs');
const rendered = renderStoryWorkflowOutlineDrafts({
  runId: 'story-first-regression',
  l1: {
    title: 'Đường dây thử nghiệm',
    storyPromise: 'Một người giữ được điều mình yêu quý bằng một lựa chọn phải trả giá.',
    startState: 'Còn đường lui.',
    endState: 'Tự tay cắt đường lui.',
    readerJourney: 'Từ tò mò tới day dứt.',
    movements: [{
      title: 'Qua cửa đá',
      story: 'An bước vào cửa đá giữa lúc người giữ cửa đốt tấm bản đồ duy nhất, buộc nàng chọn cứu bạn hay đuổi theo sự thật.',
      decisiveChoice: 'An quay lại cứu bạn.',
      consequence: 'Dấu vết về quê nhà cháy mất.',
      carryover: 'Người giữ cửa mang nửa tấm bản đồ còn lại sang chặng sau.',
    }],
  },
  l2: { phases: [{
    title: 'Cửa đá cháy',
    story: 'An lần theo mùi tro tới khe núi, nhưng người giữ cửa dùng chính bạn nàng làm vật trao đổi.',
    decisiveChoice: 'Nàng bỏ cuộc truy đuổi để kéo bạn khỏi vực.',
    consequence: 'Kẻ địch thoát đi và biết nàng sợ mất ai.',
    carryover: 'Hắn dùng điểm yếu ấy để bày cục kế tiếp.',
  }] },
  l3: { phases: [{ phaseIndex: 1, arcs: [{
    title: 'Nửa tấm bản đồ',
    story: 'Trong mưa tro, An bám qua vách đá trong khi kẻ giữ cửa vừa tháo dây cầu vừa ép người bạn bị thương phải gọi nàng quay lại.',
    decisiveChoice: 'An chém đứt lối sang bờ đối diện để cứu bạn.',
    consequence: 'Nàng mất đường tắt và tự nhốt mình cùng truy binh.',
    carryover: 'Một ký hiệu còn sót trên tro chỉ về ngôi miếu dưới vực.',
  }] }] },
});

for (const [level, artifact] of Object.entries(rendered)) {
  assert.match(artifact, /Chuyện diễn ra/u, `${level} thiếu lớp kể chuyện.`);
  assert.match(artifact, /Lựa chọn quyết định/u, `${level} thiếu lựa chọn có lực.`);
  assert.match(artifact, /Cái giá \/ hậu quả/u, `${level} thiếu hậu quả.`);
  assert.match(artifact, /Dữ liệu NovelOS/u, `${level} thiếu sidecar continuity.`);
  assert.ok(
    artifact.indexOf('Chuyện diễn ra') < artifact.indexOf('Dữ liệu NovelOS'),
    `${level} đang đặt metadata trước câu chuyện.`,
  );
}

const { parseOutlineNodesFromSource } = await import('../../engine/lib/story-graph-runtime.mjs');
const parsed = parseOutlineNodesFromSource('canon/05-dan-y/story-first-regression.md', rendered.l2);
assert.equal(parsed.length, 1, 'Renderer story-first vẫn phải tạo outline node mà Story Graph đọc được.');
assert.equal(parsed[0].summary, 'An lần theo mùi tro tới khe núi, nhưng người giữ cửa dùng chính bạn nàng làm vật trao đổi.');
assert.equal(parsed[0].climax, 'Nàng bỏ cuộc truy đuổi để kéo bạn khỏi vực.');
assert.equal(parsed[0].endState, 'Kẻ địch thoát đi và biết nàng sợ mất ai.');
assert.equal(parsed[0].continuityOut, 'Hắn dùng điểm yếu ấy để bày cục kế tiếp.');

const { prepareStoryTask } = await import('../../engine/lib/story-runtime.mjs');
try {
  const prepared = await prepareStoryTask({
    task: 'outline_edit',
    query: 'Xây dựng dàn ý dài hạn từ source hiện hành.',
  });
  assert.equal(prepared.ok, true, `Không dựng được outline context: ${(prepared.blocked ?? []).join(' | ')}`);
  const preparedJson = JSON.parse(await fsp.readFile(path.join(projectRoot, path.dirname(prepared.contextFile), 'context.json'), 'utf8'));
  const preparedMarkdown = await fsp.readFile(path.join(projectRoot, prepared.contextFile), 'utf8');
  assert.ok(preparedJson.writingFacets.includes('story_first'), 'Outline context phải mang facet story_first mặc định.');
  assert.match(preparedMarkdown, /schema là dữ liệu vận chuyển, không phải bố cục trình bày/u);
  assert.ok(
    preparedJson.selectedSections.some((section) => section.path.endsWith('/story-first-overtechnicalization.md')),
    'Một query outline chung vẫn phải nhận đúng guard story-first.',
  );
  assert.ok(
    preparedJson.selectedSections.some((section) => section.path === 'writing-profile/Ho_So_Tieu_Chi_Sang_Tac.md' && section.heading === '6. Trải nghiệm thế giới'),
    'Outline Demo Story phải nhận preference TG-09/TG-10 đã CONFIRMED.',
  );
} finally {
  await fsp.rm(projectRoot, { recursive: true, force: true });
}

console.log('outline-story-first-contract: PASS');
