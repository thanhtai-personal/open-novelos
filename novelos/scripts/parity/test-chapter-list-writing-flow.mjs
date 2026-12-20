import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const read = (relative) => fs.readFileSync(new URL(`../../${relative}`, import.meta.url), 'utf8');

test('editor dùng Draft registry khi có nhưng không phụ thuộc activeRows', () => {
  const controller = read('web/src/modules/authoring/presentation/hooks/useAuthorEditorController.ts');
  assert.match(controller, /registryQuery\.data\?\.draftRows/);
  assert.doesNotMatch(controller, /activeRows|activeChapters|row\.enabled/);
});

test('chapter list không còn checkbox Cho viết hay gate Ready active', () => {
  const table = read('web/src/modules/studio/presentation/components/chapter-list/organisms/ChapterListTable.tsx');
  const header = read('web/src/modules/studio/presentation/components/chapter-list/molecules/ChapterListHeader.tsx');
  assert.doesNotMatch(table, /Cho viết|activeRows|chưa mở khóa|kích hoạt Ready/);
  assert.match(table, /controller\.openWriter\(row\.chapter\)/);
  assert.match(header, /Danh sách chương không có trạng thái Đang dùng/);
});

test('authoring backend cho phép freeform khi Draft chapter list chưa có row', () => {
  const server = read('web/src/modules/authoring/infrastructure/authoring-core.server.ts');
  const policy = read('web/src/modules/authoring/queries/authoring-query-policy.mjs');
  const editor = read('web/src/modules/authoring/presentation/pages/AuthorEditorTab.tsx');
  assert.match(server, /draftChapterRegistryRowServer/);
  assert.doesNotMatch(server, /activeChapterRegistryRowServer|Ready danh sách đang dùng/);
  assert.match(server, /planning aid/);
  assert.doesNotMatch(server, /chưa có trong Draft danh sách chương/);
  assert.match(policy, /return selected/);
  assert.match(editor, /Dàn ý và danh sách chương chỉ là công cụ hỗ trợ/);
});

test('hướng dẫn giữ quyền viết trực tiếp của tác giả và yêu cầu AI duyệt từng cấp', () => {
  const faq = read('web/src/modules/help-assistant/domain/help-faq.mjs');
  const guide = read('web/src/modules/studio/presentation/pages/StoryWorkflowGuidePage.tsx');
  const workflow = read('web/src/modules/studio/domain/story-workflow.ts');
  const routing = read('web/src/modules/studio/domain/ai-routing.ts');
  const chapterHeader = read('web/src/modules/studio/presentation/components/chapter-list/molecules/ChapterListHeader.tsx');
  assert.match(faq, /Authors are free to write directly/);
  assert.match(faq, /L2 requires an approved CURRENT L1/);
  assert.match(guide, /Duyệt L1 trước khi AI tạo L2/);
  assert.match(guide, /Tác giả vẫn có thể mở Soạn thảo và viết trực tiếp/);
  assert.match(workflow, /Approve L2 before AI creates L3/);
  assert.match(routing, /Optional context for a chapter/);
  assert.match(chapterHeader, /tác giả vẫn có thể mở trình soạn thảo và viết tự do/);
});

test('AI Scene/Beat cần chapter card; tác giả vẫn được tự lập kế hoạch', () => {
  const server = read('web/src/modules/authoring/infrastructure/authoring-ai.server.ts');
  const scenePlan = read('web/src/modules/authoring/infrastructure/scene-plan.server.ts');
  assert.match(server, /if \(!registryCard\)/);
  assert.match(server, /requires a current chapter card before AI scene planning/);
  assert.match(server, /const card = registryCard/);
  assert.match(server, /require-graph-context/);
  assert.doesNotMatch(server, /Scene\/Beat plan của chương đã hoàn tất/);
  assert.match(server, /thiếu plan không phải lỗi và không được chặn thao tác/);
  const chat = server.slice(0, server.indexOf('export async function generateChapterScenePlanServer'));
  assert.match(chat, /--require-graph-context/);
  assert.match(scenePlan, /const seeded = card\s*\?/);
  assert.doesNotMatch(scenePlan, /if \(!card\) throw new Error/);
});

test('mọi thao tác phiên bản prose đều thử local-first sync lên Cloud', () => {
  const actionHook = read('web/src/modules/authoring/presentation/hooks/useChapterVersionActions.ts');
  const drawerHook = read('web/src/modules/authoring/presentation/hooks/useChapterVersionsDrawer.ts');
  const versions = read('web/src/modules/authoring/infrastructure/content-versions.server.ts');
  assert.match(actionHook, /syncLocalSaveToCloud\(remoteProjectId, \[result\.readyPath\]\)/);
  assert.match(actionHook, /removedDraftPaths/);
  assert.match(drawerHook, /syncLocalSaveToCloud\(remoteProjectId, \[result\.readyPath\]\)/);
  assert.match(versions, /removedDraftPaths/);
});

test('legacy write action không dựng lại gate ready_to_write ở client', () => {
  const actions = read('web/src/modules/studio/presentation/hooks/useStudioActions.ts');
  const writeNext = actions.slice(actions.indexOf('const writeNext'), actions.indexOf('const approveNextChapter'));
  assert.doesNotMatch(writeNext, /authorPhase\s*!==\s*["']ready_to_write["']/);
  assert.match(writeNext, /studioService\.writeNextChapter/);
  assert.match(writeNext, /syncActionResult/);
});

test('các flow kế hoạch và chốt chương đồng bộ output Local lên Cloud', () => {
  const actions = read('web/src/modules/studio/presentation/hooks/useStudioActions.ts');
  for (const name of ['prepareNextPlan', 'approveNextPlan', 'writeNext', 'approveNextChapter']) {
    const start = actions.indexOf(`const ${name}`);
    const end = actions.indexOf('\n  const ', start + 1);
    const slice = actions.slice(start, end < 0 ? actions.length : end);
    assert.match(slice, /syncActionResult/ , name);
    assert.match(slice, /withBusy\("sync"/, name);
  }
  const plan = actions.slice(actions.indexOf('const prepareNextPlan'), actions.indexOf('  const approveNextPlan'));
  const write = actions.slice(actions.indexOf('const writeNext'), actions.indexOf('  const approveNextChapter'));
  assert.match(plan, /syncActionResult\([^\n]+, true\)/);
  assert.match(write, /syncActionResult\([^\n]+, true\)/);
  assert.match(actions, /syncAiGeneratedLocalSaveToCloud/);
});

test('hoàn tất AI chapter job và xác nhận review dàn ý đều có sync Local-first', () => {
  const writingJobs = read('web/src/modules/studio/presentation/hooks/useAuthorWritingJobs.ts');
  const chapterList = read('web/src/modules/studio/presentation/hooks/useChapterListController.ts');
  const chapterListSync = read('web/src/modules/studio/presentation/hooks/chapter-list-cloud-sync.ts');
  const outlineAi = read('web/src/modules/studio/presentation/hooks/useOutlineAiActions.ts');
  assert.match(writingJobs, /syncLocalSaveToCloud\(remoteProjectId, sourceRefs\)/);
  assert.match(chapterList, /syncChapterListDraftToCloud\(/);
  assert.match(chapterListSync, /syncAiGeneratedLocalSaveToCloud\(remoteProjectId, \[CHAPTER_LIST_DRAFT_PATH\]\)/);
  assert.match(chapterList, /syncLocalStoryGraphToCloud\(/);
  assert.match(outlineAi, /job\.action === "outline-next-approve"/);
  assert.match(outlineAi, /syncAiGeneratedLocalStoryGraphToCloud\(/);
  assert.match(outlineAi, /localSaveOutcomeMessage\(cloud, t\)/);
});

test('story graph sync luôn dùng Cloud project id khi Local và Cloud có id khác nhau', () => {
  const outline = read('web/src/modules/studio/presentation/hooks/useOutlineAiActions.ts');
  const outlineTab = read('web/src/modules/studio/presentation/components/tabs/OutlineTab.tsx');
  const drawer = read('web/src/modules/studio/presentation/components/StoryGraphNodeDrawer.tsx');
  const graphController = read('web/src/modules/studio/presentation/hooks/useStoryGraphEditorController.ts');
  const chapterGraph = read('web/src/modules/studio/presentation/components/chapter-list/organisms/ChapterGraphPanel.tsx');
  const chapterTab = read('web/src/modules/studio/presentation/components/tabs/ChapterListTab.tsx');
  const foreshadow = read('web/src/modules/studio/presentation/components/tabs/ForeshadowingTab.tsx');
  assert.match(outline, /remoteProjectId/);
  assert.match(outline, /syncAiGeneratedLocalStoryGraphToCloud\(remoteProjectId\)/);
  assert.match(outlineTab, /remoteProjectId:\s*studio\.data\?\.cloudSync\.remoteProjectId/);
  assert.match(graphController, /remoteProjectId\?: string \| null/);
  assert.match(graphController, /syncLocalStoryGraphToCloud\(remoteProjectId\)/);
  assert.match(drawer, /remoteProjectId\?: string \| null/);
  assert.match(drawer, /remoteProjectId, node/);
  assert.match(chapterGraph, /remoteProjectId\?: string \| null/);
  assert.match(chapterGraph, /remoteProjectId=\{remoteProjectId\}/);
  assert.match(chapterTab, /remoteProjectId=\{studio\.data\?\.cloudSync\.remoteProjectId\}/);
  assert.match(foreshadow, /remoteProjectId=\{data\.cloudSync\.remoteProjectId\}/);
});

test('story graph không fallback sang Cloud project gần nhất khi màn hình hiện tại chưa liên kết', () => {
  const syncService = read('web/src/modules/workspace-sync/services/local-save-cloud-sync.service.ts');
  const graphSync = syncService.slice(
    syncService.indexOf('export async function syncLocalStoryGraphToCloud'),
    syncService.indexOf('\n}\n\nfunction matchesSourceRef', syncService.indexOf('export async function syncLocalStoryGraphToCloud')),
  );
  assert.match(graphSync, /if \(!remoteProjectId\) return \{ status: "UNLINKED" \};/);
  assert.match(graphSync, /syncLocalSaveToCloud\(\s*remoteProjectId,/);
});

test('hoàn tác knowledge revision cũng đồng bộ đúng path lên Cloud', () => {
  const controller = read('web/src/modules/studio/presentation/hooks/useKnowledgeEditorController.ts');
  const rollback = controller.slice(controller.indexOf('  async function rollback()'), controller.indexOf('\n  const templates ='));
  assert.match(rollback, /syncLocalSaveToCloud\(studio\.data\?\.cloudSync\.remoteProjectId, \[result\.path\]\)/);
  assert.match(rollback, /localSaveOutcomeMessage\(outcome, t\)/);
});

test('knowledge save vẫn thử Cloud khi cập nhật chỉ mục thất bại', () => {
  const controller = read('web/src/modules/studio/presentation/hooks/useKnowledgeEditorController.ts');
  const save = controller.slice(controller.indexOf('  async function save()'), controller.indexOf('\n  async function rollback()'));
  assert.match(save, /let indexError = ""/);
  assert.match(save, /syncLocalSaveToCloud\(studio\.data\?\.cloudSync\.remoteProjectId, \[result\.path\]\)/);
  assert.doesNotMatch(save, /Cập nhật chỉ mục thất bại:[\s\S]*?return;/u);
});

test('cancel, rollback và recover chapter-list đều sync snapshot Draft sau khi khôi phục', () => {
  const controller = read('web/src/modules/studio/presentation/hooks/useChapterListController.ts');
  for (const name of ['cancelAi', 'rollbackAi', 'recoverAi']) {
    const start = controller.indexOf(`  const ${name}`);
    const end = controller.indexOf('\n  const ', start + 1);
    const slice = controller.slice(start, end < 0 ? controller.length : end);
    assert.match(slice, /syncChapterListDraftToCloud\(studio\.data\?\.cloudSync\.remoteProjectId\)/, name);
  }
});

test('hoàn tác AI revision của prose cũng sync lại bản Local hiện tại', () => {
  const controller = read('web/src/modules/authoring/presentation/hooks/useAuthorAiDraftActions.ts');
  const undo = controller.slice(controller.indexOf('  async function undo()'), controller.indexOf('\n  return {'));
  assert.match(undo, /rollbackAiRevision/);
  assert.match(undo, /syncLocalSaveToCloud/);
});

test('mở chương trắng là read path và không tự tạo draft chỉ có tiêu đề', () => {
  const server = read('web/src/modules/authoring/infrastructure/authoring-core.server.ts');
  assert.doesNotMatch(
    server,
    /draftFile = safeWorkspacePath\(state\.root, `\$\{draftDir\}\/\$\{fileName\}`\);\s*await writeTextAtomic\(draftFile/,
  );
  assert.match(server, /const draftExists = fs\.existsSync\(draftFile\)/);
  assert.match(server, /modifiedAt: draftExists \? stat\?\.mtime\.toISOString\(\) \?\? null : null/);
});

test('chapter-list registry không còn API kích hoạt Ready list', () => {
  const api = read('web/src/modules/studio/api/chapter-registry.api.ts');
  const service = read('web/src/modules/studio/services/chapter-registry.service.ts');
  assert.doesNotMatch(api, /activateChapterRegistryReady/);
  assert.doesNotMatch(service, /activateReady/);
});

test('mở chương mới lưu và refetch registry trước khi chuyển sang editor', () => {
  const controller = read('web/src/modules/studio/presentation/hooks/useChapterListController.ts');
  const openWriter = controller.slice(controller.indexOf('const openWriter'), controller.indexOf('const generateAi'));
  assert.match(openWriter, /saveDraft\(projectId, rows\)/);
  assert.match(openWriter, /refetchRegistry\(\)/);
  assert.ok(openWriter.indexOf('refetchRegistry()') < openWriter.indexOf('studio.setTab("editor")'));
});

test('Nạp từ source sync story-map trước khi dựng lại Draft registry', () => {
  const controller = read('web/src/modules/studio/presentation/hooks/useChapterListController.ts');
  const reloadSource = controller.slice(controller.indexOf('const reloadSource'), controller.indexOf('const showRowsFrom'));
  assert.match(reloadSource, /await studio\.sync\(\)/);
  assert.match(reloadSource, /reloadFromSource\(projectId\)/);
  assert.ok(reloadSource.indexOf('studio.sync()') < reloadSource.indexOf('reloadFromSource(projectId)'));
});

test('engine và Studio dùng cùng schema khi tính fingerprint danh sách chương', () => {
  const runtime = read('engine/lib/story-runtime.mjs');
  const registryRow = runtime.slice(
    runtime.indexOf('function chapterRegistryRow'),
    runtime.indexOf('function chapterRegistryFingerprint'),
  );
  assert.match(registryRow, /sourcePath:/);
  assert.match(registryRow, /outlineNodeIds/);
  assert.doesNotMatch(registryRow, /canonNodeIds|sourceRefs/);
  assert.match(runtime, /chapterRegistryFingerprint:registryFingerprint/);
  assert.match(runtime, /chapterGraphCardsFromRegistry\(/);
  assert.match(runtime, /existing\.chapterRegistryFingerprint === registryFingerprint/);
  assert.match(runtime, /sourceChanged && sourceRows\.length &&/);
  assert.match(runtime, /exactCard = await currentChapterCard\(/);
  const registryServer = read('web/src/modules/studio/infrastructure/chapter-registry.server.ts');
  assert.match(registryServer, /if \(!source\.length\) \{/);
  assert.doesNotMatch(registryServer, /if \(!source\.length\) \{\s*draft = await writePayload\(ctx\.draftFile, \[\]/);
  const ollama = read('engine/lib/ollama-runtime.mjs');
  assert.match(ollama, /const card=await currentChapterCard\(chapter,storyMap\)/);
});

test('Resync xóa narrative đã chốt khi project không còn prose CURRENT để neo', () => {
  const runtime = read('engine/lib/story-runtime.mjs');
  const reconcile = runtime.slice(
    runtime.indexOf('async function reconcileRuntimeAfterSourceSync'),
    runtime.indexOf('async function syncStoryKnowledgeUnlocked'),
  );
  assert.match(reconcile, /lastCompleted > 0 && proseChapters\.length === 0/);
  assert.match(reconcile, /lastCompletedChapter:0/);
  assert.match(reconcile, /reset_orphaned_projection/);
});

test('settlement ghi nhận source đã xóa thay vì chặn changedFiles không còn tồn tại', () => {
  const runtime = read('engine/lib/story-runtime.mjs');
  const settle = runtime.slice(
    runtime.indexOf('export async function settleStoryTask'),
    runtime.indexOf('export async function storyStatus'),
  );
  assert.match(settle, /change:'removed'/);
  assert.doesNotMatch(settle, /if \(!fs\.existsSync\(file\)\) throw new Error\(`changedFiles không tồn tại:/);
});

test('settlement resolve changedFiles và decision source qua alias global NovelOS', () => {
  const runtime = read('engine/lib/story-runtime.mjs');
  const settle = runtime.slice(
    runtime.indexOf('export async function settleStoryTask'),
    runtime.indexOf('export async function storyStatus'),
  );
  assert.match(settle, /const file = resolveStorySourcePath\(fileName\)/);
  assert.match(settle, /sourceFile = resolveStorySourcePath\(relative\)/);
});

test('delta template chỉ rõ writingFeedback dùng trường text để có thể học', () => {
  const runtime = read('engine/lib/story-runtime.mjs');
  const template = runtime.slice(
    runtime.indexOf('const deltaTemplate ='),
    runtime.indexOf("const intentFile = path.join(taskDir,'intent.md')"),
  );
  assert.match(template, /writingFeedback:\[\{ text:'', scope:'reusable', tags:\[\] \}\]/);
});

test('toolbar chỉ hiện nút xác nhận review khi còn outline chưa được review', () => {
  const toolbar = read('web/src/modules/studio/presentation/components/chapter-list/organisms/ChapterListAiToolbar.tsx');
  assert.match(
    toolbar,
    /const unreviewedCount = outlineChapterizationPlan\.eligibleNodeIds\.length\s*\+ outlineChapterizationPlan\.unreviewedReadyNodeIds\.length;/,
  );
  assert.match(toolbar, /!activeJob && unreviewedCount > 0/);
});

test('các flow derived AI có GPT fallback và đồng bộ Local-first lên đúng Cloud project', () => {
  const timeline = read('web/src/modules/studio/presentation/hooks/useTimelineSync.ts');
  const canon = read('web/src/modules/studio/presentation/hooks/useCanonCharacterSync.ts');
  const timelineTab = read('web/src/modules/studio/presentation/components/tabs/TimelineTab.tsx');
  const canonTab = read('web/src/modules/studio/presentation/components/tabs/CanonTab.tsx');
  assert.match(timeline, /aiReady/);
  assert.match(timeline, /buildGptFallbackPrompt/);
  assert.match(timeline, /syncAiGeneratedLocalSaveToCloud\(remoteProjectId/);
  assert.match(timeline, /state\/timeline\/timeline\.json/);
  assert.match(canon, /aiReady/);
  assert.match(canon, /buildGptFallbackPrompt/);
  assert.match(canon, /syncAiGeneratedLocalSaveToCloud\(remoteProjectId/);
  assert.match(canon, /state\/characters\/characters\.json/);
  const projectData = read('web/src/modules/workspace-sync/domain/project-data-record.mjs');
  const localFiles = read('web/src/modules/workspace-sync/infrastructure/local-workspace-files.ts');
  const server = read('server/src/modules/workspace-sync/workspace-sync-record.util.ts');
  for (const subtype of ['CHARACTER_STATE', 'TIMELINE_STATE', 'CHAPTER_STATE_TIMELINE']) assert.match(projectData, new RegExp(subtype));
  for (const path of ['state/characters', 'state/timeline']) assert.match(localFiles, new RegExp(path));
  assert.match(server, /CHARACTER_STATE/);
  assert.match(server, /TIMELINE_STATE/);
  assert.match(timelineTab, /fallbackPrompt/);
  assert.match(canonTab, /fallbackPrompt/);
});

test('AI sync giữ hoặc dọn dirty overlay theo đúng nội dung đã consume', () => {
  const syncService = read('web/src/modules/workspace-sync/services/local-save-cloud-sync.service.ts');
  const timeline = read('web/src/modules/studio/presentation/hooks/useTimelineSync.ts');
  const canon = read('web/src/modules/studio/presentation/hooks/useCanonCharacterSync.ts');
  const scenePlan = read('web/src/modules/authoring/presentation/hooks/useScenePlanEditor.ts');
  const outline = read('web/src/modules/studio/presentation/hooks/useOutlineAiActions.ts');
  assert.match(syncService, /syncAiGeneratedLocalSaveToCloud/);
  assert.match(syncService, /readLocalContentsForAiResolution/);
  assert.match(syncService, /readSourceDirty\(restored\.workspace!, sourceRef\)/);
  assert.match(syncService, /trackDirtySources: false/);
  assert.match(syncService, /aiResolvedDirtySources/);
  assert.match(timeline, /syncAiGeneratedLocalSaveToCloud/);
  assert.match(canon, /syncAiGeneratedLocalSaveToCloud/);
  assert.match(scenePlan, /syncAiGeneratedLocalSaveToCloud/);
  assert.match(outline, /syncAiGeneratedLocalStoryGraphToCloud/);
});

test('cấu hình AI lưu source trước credential Cloud và phân biệt lỗi hai nơi', () => {
  const settings = read('web/src/modules/authoring/presentation/hooks/useAiProviderSettings.ts');
  const sourceSave = settings.indexOf('authoringService.saveAiSettings(projectId, draft)');
  const cloudCredentialSave = settings.indexOf('aiCreditsService.saveProjectCredential(cloudProjectId, provider, apiKey)');
  assert.ok(sourceSave >= 0 && cloudCredentialSave >= 0 && sourceSave < cloudCredentialSave);
  assert.match(settings, /Lưu Local thất bại:/);
  assert.match(settings, /Lưu Cloud thất bại:/);
});

test('workflow phát triển ý tưởng vẫn tạo GPT prompt khi AI job dừng sau khi enqueue', () => {
  const ideas = read('web/src/modules/studio/presentation/hooks/useWorkspaceIdeas.ts');
  const failedBranch = ideas.slice(ideas.indexOf('if (next.status === "completed")'), ideas.indexOf('}, 1800)'));
  assert.match(failedBranch, /setFallbackPrompt\(buildGptFallbackPrompt/);
  assert.match(failedBranch, /next\.projectId/);
  assert.match(ideas, /buildGptFallbackPrompt/);
});

test('workflow ý tưởng truyền đúng ideaId tới engine thay vì dùng IDEA-0001 cố định', () => {
  const ideas = read('web/src/modules/studio/presentation/hooks/useWorkspaceIdeas.ts');
  const service = read('web/src/modules/studio/services/ai-jobs.service.ts');
  const functions = read('web/src/modules/studio/infrastructure/ai-jobs.functions.ts');
  const server = read('web/src/modules/studio/infrastructure/ai-jobs.server.ts');
  const call = ideas.slice(ideas.indexOf('const job = await aiJobsService.start('), ideas.indexOf('setWorkflowJob(job)', ideas.indexOf('const job = await aiJobsService.start(')));
  assert.match(call, /editing\.id/);
  assert.match(service, /outlineSessionId\?: string, ideaId\?: string/);
  assert.match(service, /ideaId/);
  assert.match(functions, /ideaId: z\.string\(\)\.min\(1\)\.max\(160\)\.optional\(\)/);
  assert.match(functions, /data\.ideaId/);
  assert.match(server, /ideaId\?\.trim\(\) \|\| "IDEA-0001"/);
  assert.match(server, /job\.ideaId \?\? undefined/);
});

test('editor AI trả GPT fallback prompt khi không có worker hoặc provider lỗi', () => {
  const actions = read('web/src/modules/authoring/presentation/hooks/useAuthorAiDraftActions.ts');
  const controller = read('web/src/modules/authoring/presentation/hooks/useAuthorEditorController.ts');
  const tab = read('web/src/modules/authoring/presentation/pages/AuthorEditorTab.tsx');
  const chat = read('web/src/modules/authoring/presentation/components/AuthorAiChat.tsx');
  assert.match(actions, /buildGptFallbackPrompt/);
  assert.match(actions, /aiReady: boolean/);
  assert.match(actions, /selectedModel\.provider === "ollama" && !aiReady/);
  assert.match(actions, /fallbackPrompt, setFallbackPrompt/);
  assert.match(controller, /aiReady: studio\.aiReady/);
  assert.match(tab, /fallbackPrompt=\{author\.ai\.fallbackPrompt\}/);
  assert.match(chat, /GptFallbackPrompt/);
  assert.match(chat, /onCloseFallbackPrompt/);
});
