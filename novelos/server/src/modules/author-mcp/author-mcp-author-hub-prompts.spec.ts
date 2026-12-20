import { AUTHOR_HUB_ACTIONS, AUTHOR_HUB_ACTION_GROUPS } from '@server/root/modules/author-mcp/author-mcp-author-hub-prompts';

describe('Author Hub versioned prompt registry', () => {
  it('assigns all eight actions exactly once to the visible groups', () => {
    expect(AUTHOR_HUB_ACTION_GROUPS.map((group) => group.label)).toEqual([
      'Sáng tác', 'Kiểm tra & hoàn thiện', 'Quyền hạn AI',
    ]);
    const ids = AUTHOR_HUB_ACTION_GROUPS.flatMap((group) => group.actionIds);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(
      AUTHOR_HUB_ACTIONS.map((action) => action.id).sort(),
    );
  });

  it('preserves existing IDs and separates permission actions in their original order', () => {
    expect(AUTHOR_HUB_ACTIONS.map((action) => action.id)).toEqual([
      'idea-to-story',
      'continue-chapter',
      'rewrite-vietnamese',
      'audit-outline',
      'audit-story-graph',
      'build-world-timeline',
      'grant-approve',
      'grant-soft-delete',
      'grant-rule-waiver',
    ]);
  });

  it('requires creating and verifying real links on existing Story Graph nodes', () => {
    const action = AUTHOR_HUB_ACTIONS.find((item) => item.id === 'audit-story-graph');
    expect(action?.version).toBe(7);
    expect(action?.label).toBe('Kiểm tra & hoàn thiện Story Graph');
    expect(action?.description).toContain('Hoàn thiện cạnh nối của node hiện có');
    for (const required of [
      'MỤC TIÊU THỰC THI', 'HOÀN THIỆN STORY GRAPH',
      'CURRENT/APPROVED', 'getStoryProgress', 'getActiveOutline',
      'searchStoryKnowledge', 'searchStoryGraph', 'getStoryDocument',
      'auditGraph=true', 'searchStorySkills', 'getStorySkill',
      'novelos-graph-integrity-audit', 'GIỮ NGUYÊN', 'refinesFrom',
      'parentId', 'data.next', 'references[]', 'canon/nhân vật',
      'motif/idea/skill', 'NEED_ADD', 'NEED_REPAIR', 'ALREADY_CORRECT',
      'BẮT BUỘC THỰC HIỆN PHẦN SỬA', 'completeStoryGraphLinks', 'dryRun', 'KHÔNG REBUILD GRAPH',
      'source node', 'target node', 'không tạo ID/edge giả',
      'HẬU KIỂM', 'ADDED/REPAIRED/UNVERIFIED',
      'PARTIAL', 'BLOCKED', 'không chạy vòng lặp báo cáo',
    ]) {
      expect(action?.prompt).toContain(required);
    }
    for (const safeguard of [
      'KHÔNG yêu cầu chỉ kiểm toán',
      'không lấy kết quả trang đầu',
      'không tự gắn tài nguyên',
      'không coi knowledgeVersion khác nhau tự động là lỗi',
      'không ghi thẳng Graph',
      'KHÔNG chuyển sang PR/GitHub như kết quả thay thế',
      'không tạo node mới',
      'báo cáo tìm lỗi không phải là hoàn thiện Story Graph',
    ]) {
      expect(action?.prompt.toLowerCase()).toContain(safeguard.toLowerCase());
    }
    expect(
      AUTHOR_HUB_ACTION_GROUPS.find((group) => group.id === 'continuity')?.actionIds[0],
    ).toBe('audit-story-graph');
  });

  it('derives World Timeline only from current chapter prose with versioned Character Projections', () => {
    const action = AUTHOR_HUB_ACTIONS.find((item) => item.id === 'build-world-timeline');
    expect(action?.version).toBe(9);
    expect(action?.label).toBe('Xây World Timeline đến chương đã viết');
    for (const required of [
      'getStoryProgress', 'listStoryChapters', 'getStoryDocument', 'nextContentOffset',
      'ACTIVE PUBLIC', 'latest EDIT', 'RAW', 'latest written', 'latest settled',
      'chapterVersionId', 'worldDelta', 'provisionalWorldState',
      'PROVISIONAL_CHAPTER_STATE_TIMELINE', 'inspect_character_projections',
      'projection_at_chapter', 'projection_of_character',
      'Character Profile ID', 'searchStoryGraph', 'settleChapterWorldState',
      'rebuild_character_projections',
    ]) {
      expect(action?.prompt).toContain(required);
    }
    expect(action?.prompt).toContain('Không tạo hình chiếu');
    expect(action?.prompt).toContain('không đồng nghĩa node/cạnh đã materialize');
    expect(action?.prompt).toContain('không biến RAW/EDIT thành settled');
  });

  it('uses zero, single and multiple gap policies without mass mutations', () => {
    const prompt = AUTHOR_HUB_ACTIONS.find((item) => item.id === 'build-world-timeline')?.prompt;
    expect(prompt).toContain('Nếu không có lỗ hổng:');
    expect(prompt).toContain('Nếu có đúng một lỗ hổng:');
    expect(prompt).toContain('Nếu có từ hai lỗ hổng độc lập trở lên:');
    expect(prompt).toContain('KHÔNG tự sửa hàng loạt');
    expect(prompt).toContain('dryRun');
    expect(prompt).toContain('đọc lại owner/projection/Graph');
    expect(prompt).toContain('trình tác giả duyệt từng task');
    expect(prompt).toContain('không tự approve hoặc publish');
    expect(prompt).toContain('không thay đổi dữ liệu');
  });

  it('requires unique IDs and positive integer prompt versions', () => {
    const ids = AUTHOR_HUB_ACTIONS.map((action) => action.id);
    expect(new Set(ids).size).toBe(ids.length);

    for (const action of AUTHOR_HUB_ACTIONS) {
      expect(Number.isInteger(action.version)).toBe(true);
      expect(action.version).toBeGreaterThan(0);
      expect(action.label.trim()).not.toBe('');
      expect(action.description.trim()).not.toBe('');
      expect(action.prompt.trim()).not.toBe('');
    }
  });

  it('tracks versioned Author Hub prompt contracts', () => {
    expect(AUTHOR_HUB_ACTIONS.map((action) => action.version)).toEqual([
      6, 13, 7, 6, 7, 8, 6, 5, 1,
    ]);
  });

  it('sets genre-aware creative standards while preserving permission-only actions', () => {
    for (const id of ['idea-to-story', 'continue-chapter', 'rewrite-vietnamese']) {
      const action = AUTHOR_HUB_ACTIONS.find((item) => item.id === id);
      expect(action?.prompt).toContain('VAI TRÒ SÁNG TÁC');
      expect(action?.prompt).toContain('PROJECT CURRENT');
      expect(action?.prompt).toContain('TRUNG THỰC VÀ CHỦ ĐỘNG');
      expect(action?.prompt).toContain('KHÔNG CHẠY THEO PASS');
    }
    expect(AUTHOR_HUB_ACTIONS.find((item) => item.id === 'audit-outline')?.prompt)
      .toContain('ĐÁNH GIÁ ĐỘC LẬP');
    for (const id of ['grant-approve', 'grant-soft-delete', 'audit-story-graph', 'build-world-timeline']) {
      expect(AUTHOR_HUB_ACTIONS.find((item) => item.id === id)?.prompt)
        .not.toContain('VAI TRÒ SÁNG TÁC');
    }
  });

  it('keeps approval and soft-delete grants separate, scoped and non-destructive', () => {
    const approve = AUTHOR_HUB_ACTIONS.find((action) => action.id === 'grant-approve');
    const remove = AUTHOR_HUB_ACTIONS.find((action) => action.id === 'grant-soft-delete');
    expect(approve?.label).toBe('Cấp quyền Approve');
    expect(remove?.label).toBe('Cấp quyền Soft Delete');
    expect(approve?.prompt).toContain('grant_review_approval_permission');
    expect(approve?.prompt).toContain('permission review.approve');
    expect(approve?.prompt).not.toContain('grant_author_action_permission');
    expect(approve?.prompt).toContain('Không tự approveReview chỉ vì vừa bấm nút cấp quyền');
    expect(approve?.prompt).toContain('không hỏi cấp lại');
    expect(remove?.prompt).toContain('grant_author_action_permission');
    expect(remove?.prompt).toContain('permission story.soft_delete');
    expect(remove?.prompt).not.toContain('grant_review_approval_permission');
    expect(remove?.prompt).toContain('Không tự gọi softDeleteStoryRecord');
    for (const item of [approve, remove]) {
      expect(item?.prompt).toContain('list_author_projects');
      expect(item?.prompt).toContain('phiên ChatGPT hiện tại');
      expect(item?.prompt).toContain('có thời hạn theo server');
      expect(item?.prompt).toContain('Việc bấm nút là chỉ thị cấp quyền rõ ràng');
      expect(item?.prompt).toContain('Không hỏi xác nhận lần hai trong chat');
      expect(item?.prompt).toContain('Gọi ngay');
      expect(item?.prompt).not.toContain('rồi dừng chờ trả lời');
      expect(item?.prompt).toContain('projectId đã xác minh');
      expect(item?.prompt).toContain('host confirmation');
    }
  });

  it('requires chapter continuation to preserve graph-backed Scrum and world-state evidence', () => {
    const action = AUTHOR_HUB_ACTIONS.find((item) => item.id === 'continue-chapter');
    expect(action).toBeDefined();
    expect(action?.version).toBe(12);
    for (const prerequisite of [
      'prepareStoryContext', 'getStoryProgress', 'outlineLineage',
      'searchStoryGraph', 'searchStoryKnowledge', 'getStoryDocument',
      'previousChapterSource', 'previousChapterWorldState', 'provisionalWorldState',
      'Active', 'version_number', 'RAW', 'authorDirection',
      'Scrum', 'web', 'Critic', 'Reviser', 'worldDelta', 'createChapterDraft',
    ]) {
      expect(action?.prompt).toContain(prerequisite);
    }
    for (const verticalScrumRequirement of [
      'SCRUM DỌC — THIẾU CẤU TRÚC LÀ BACKLOG',
      'CHAPTER_OUTLINE', 'Chapter Point/chapter card',
      'prepareOutlineContext', 'validateOutlineCandidate', 'createOutlineProposal',
      'completeStoryGraphLinks', 'node Story Graph', 'materialize node',
      'không được kết thúc tác vụ bằng câu “chưa đủ điều kiện viết”',
      'dừng Writer tạm thời để hoàn thiện backlog rồi chạy lại gate',
      'TỰ KHÉP GATE TRONG CÙNG VÒNG SCRUM', 'hard gate',
      'novelos-author-workflow', 'novelos-outline-workflow', 'novelos-chapter-continuity',
      'aiWorkflow.requiredSkillChecks/skillRouting',
    ]) {
      expect(action?.prompt).toContain(verticalScrumRequirement);
    }
    expect(action?.description).toContain('tự hoàn thiện');
    for (const qualityGate of [
      'CỔNG KIỂM CHỨNG BẮT BUỘC', 'Critic DIAGNOSE thực tế', 'findings kèm bằng chứng',
      'Writing Eval', 'Vietnamese Final POLISH', 'finalCritic',
      'proseReview', 'getStoryProgress', 'getStoryDocument',
      'qualityStatus=SELF_REPORTED_REVIEW', 'RAW đang chờ hậu kiểm',
    ]) {
      expect(action?.prompt).toContain(qualityGate);
    }
    for (const requirement of [
      'TRỌNG TÂM MIÊU TẢ NGAY TRONG WRITER',
      'description-atmosphere',
      'foreground–midground–background',
      'không tả kỹ mọi đồ vật',
      'selective_detail',
      'PROJECT voice/authorDirection',
      'tuyệt đối không áp mặc định lên GLOBAL skill',
    ]) {
      expect(action?.prompt).toContain(requirement);
    }
    for (const phrase of [
      'TRADE-OFF QUAN TRỌNG TRONG GPT PLUGIN',
      'KEEP_ORIGINAL', 'candidateComparisons', 'acceptedTradeoffs',
      'READY_WITH_TRADEOFFS', 'INTEGRITY_BLOCKED', 'finalCritic.pass=false',
      'finalCritic.issueKinds', 'writingEvaluation.dimensions', 'CLIENT_SELF_REPORTED',
      'KHÔNG đồng nhất số bug giảm với văn hay hơn',
    ]) {
      expect(action?.prompt).toContain(phrase);
    }
    expect(action?.prompt).toContain('Không approve RAW, reject hoặc publish');
    expect(action?.prompt).toContain('không hỏi tác giả duyệt lại');
    expect(action?.prompt).toContain('review.approve');
    expect(action?.prompt).toContain('expectedBaseVersionId');
    expect(action?.prompt).toContain('không tự coi là canon hoặc chặn lưu RAW chỉ vì thiếu world state');
    for (const step of [
      'node gần nhất không vượt quá N−1', 'phục bút chưa trả',
      'searchIdeas/searchMotifs', 'truyện hiện có cùng chủ đề',
      'genre-xianxia-vi',
    ]) {
      expect(action?.prompt).toContain(step);
    }
    const positions = [
      'node gần nhất không vượt quá N−1', 'phục bút chưa trả',
      'searchIdeas/searchMotifs', 'truyện hiện có cùng chủ đề',
      'genre-xianxia-vi',
    ].map((step) => action?.prompt.indexOf(step) ?? -1);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('supports Vietnamese rewrites of saved chapters without mutating EDIT/PUBLIC', () => {
    const action = AUTHOR_HUB_ACTIONS.find((item) => item.id === 'rewrite-vietnamese');
    expect(action?.label).toBe('Chỉnh lại chương với kỹ năng tiếng Việt');
    expect(action?.version).toBe(6);
    expect(action?.prompt).toContain('không tự approve hoặc publish');
    expect(action?.prompt).toContain('candidateComparisons');
    expect(action?.prompt).toContain('KEEP_ORIGINAL');
    expect(action?.prompt).toContain('acceptedTradeoffs');

    for (const prerequisite of [
      'chương được chỉ định', 'getStoryDocument', 'ACTIVE PUBLIC',
      'latest EDIT', 'RAW', 'novelos-vietnamese-native-prose',
      'novelos-prose-editing-rewrite', 'REWRITE', 'Critic', 'Reviser',
      'continuity rewrite', 'createRevision', 'không ghi đè EDIT/PUBLIC',
      'không tự approve hoặc publish',
    ]) {
      expect(action?.prompt).toContain(prerequisite);
    }
  });

  it('provides a task-specific completion contract for all eight actions', () => {
    const expected: Record<string, string> = {
      'idea-to-story': 'HỢP ĐỒNG HOÀN THÀNH — Ý TƯỞNG',
      'continue-chapter': 'HỢP ĐỒNG HOÀN THÀNH — MỘT CHƯƠNG',
      'rewrite-vietnamese': 'HỢP ĐỒNG HOÀN THÀNH — BIÊN TẬP',
      'audit-outline': 'HỢP ĐỒNG HOÀN THÀNH — PHẢN BIỆN DÀN Ý',
      'audit-story-graph': 'HỢP ĐỒNG HOÀN THÀNH — KIỂM TOÁN ĐỒ THỊ',
      'build-world-timeline': 'HỢP ĐỒNG HOÀN THÀNH — WORLD TIMELINE',
      'grant-approve': 'HỢP ĐỒNG HOÀN THÀNH — QUYỀN APPROVE',
      'grant-soft-delete': 'HỢP ĐỒNG HOÀN THÀNH — QUYỀN SOFT DELETE',
    };
    for (const action of AUTHOR_HUB_ACTIONS) {
      expect(action.prompt).toContain(expected[action.id]);
    }
  });
});

describe('Author Hub chapter source selection', () => {
  it('treats chapter lists as owner indexes and resolves prose within the owner version group', () => {
    for (const id of ['continue-chapter', 'rewrite-vietnamese', 'build-world-timeline']) {
      const prompt = AUTHOR_HUB_ACTIONS.find((action) => action.id === id)?.prompt;
      expect(prompt).toContain('CHAPTER owner');
      expect(prompt).toContain('documentId');
      expect(prompt).toContain('chapterNumber');
      expect(prompt).toContain('bỏ qua');
      expect(prompt).toContain('version');
      expect(prompt).toContain('getStoryDocument(documentId, chapterId, chapterBranch=CURRENT)');
      expect(prompt).toContain('editor Active → current Public → RAW');
      expect(prompt).not.toContain('ACTIVE PUBLIC → latest EDIT → RAW');
    }
  });
});

describe('Author Hub copy-ready prompt formatting', () => {
  it('puts a role, verified knowledge-loading step and Markdown sections in each action', () => {
    for (const action of AUTHOR_HUB_ACTIONS) {
      expect(action.prompt.startsWith('# NovelOS Author Hub — ')).toBe(true);
      for (const heading of [
        '## 1. Vai trò chuyên môn',
        '## 2. Nạp kiến thức và xác minh ngữ cảnh',
        '## 4. Nhiệm vụ, quy trình và giới hạn',
        '## 5. Tiêu chí hoàn thành và cách báo cáo',
      ]) expect(action.prompt).toContain(heading);
      expect(action.prompt).toContain('\n\n');
      expect(action.prompt).not.toContain('undefined');
    }
  });

  it('keeps fiction knowledge loading separate from permission grants', () => {
    for (const id of ['idea-to-story', 'continue-chapter', 'rewrite-vietnamese']) {
      const prompt = AUTHOR_HUB_ACTIONS.find((a) => a.id === id)?.prompt;
      expect(prompt).toContain('## 3. Nguyên tắc chất lượng');
      expect(prompt).toContain('getStorySkill');
    }
    for (const id of ['grant-approve', 'grant-soft-delete']) {
      const prompt = AUTHOR_HUB_ACTIONS.find((a) => a.id === id)?.prompt;
      expect(prompt).toContain('list_author_projects');
      expect(prompt).not.toContain('## 3. Nguyên tắc chất lượng');
      expect(prompt).not.toContain('VAI TRÒ SÁNG TÁC');
    }
  });
});


describe('Author Hub live NovelOS workflow compliance', () => {
  it('makes server-returned AI workflow steps authoritative for all creative tasks', () => {
    for (const id of ['idea-to-story', 'continue-chapter', 'rewrite-vietnamese']) {
      const prompt = AUTHOR_HUB_ACTIONS.find((action) => action.id === id)?.prompt;
      expect(prompt).toContain('## 3a. Cổng thực thi NovelOS theo trạng thái live');
      expect(prompt).toContain('prepareStoryContext');
      expect(prompt).toContain('aiWorkflow.requiredSteps');
      expect(prompt).toContain('authorDirection.skippedSteps');
      expect(prompt).toContain('RAW');
      expect(prompt).toContain('EDIT/PUBLIC');
      expect(prompt).toContain('NOT_VERIFIED');
    }
  });

  it('reads the author-selected Active chapter version before applying a fallback', () => {
    for (const id of ['rewrite-vietnamese', 'build-world-timeline']) {
      const prompt = AUTHOR_HUB_ACTIONS.find((action) => action.id === id)?.prompt;
      expect(prompt).toContain('bản Active do tác giả chọn trong editor');
      expect(prompt).toContain('version_number cao nhất');
      expect(prompt).not.toContain('ACTIVE PUBLIC → latest EDIT → RAW');
    }
    const rewrite = AUTHOR_HUB_ACTIONS.find((a) => a.id === 'rewrite-vietnamese')?.prompt;
    expect(rewrite).toContain('chapterBranch=CURRENT');
  });

  it('does not instruct permission-only buttons to load the creative workflow', () => {
    for (const id of ['grant-approve', 'grant-soft-delete']) {
      const prompt = AUTHOR_HUB_ACTIONS.find((action) => action.id === id)?.prompt;
      expect(prompt).not.toContain('aiWorkflow.requiredSteps');
      expect(prompt).not.toContain('## 3a. Cổng thực thi NovelOS');
    }
  });
});

describe('Author Hub chapter context Graph preflight', () => {
  it('prepares graph-linked chapter sources before prose, without bypassing author rights', () => {
    const chapterStart = AUTHOR_HUB_ACTIONS.find((action) => action.id === 'idea-to-story')?.prompt;
    const chapterContinue = AUTHOR_HUB_ACTIONS.find((action) => action.id === 'continue-chapter')?.prompt;
    expect(chapterStart).toBeDefined();
    expect(chapterContinue).toBeDefined();
    expect(chapterStart!.indexOf('5a) CỔNG BẮT BUỘC TRƯỚC WRITER')).toBeGreaterThan(
      chapterStart!.indexOf('Sau khi tác giả trả lời'),
    );
    const preflight = chapterContinue!.indexOf('5a) CỔNG BẮT BUỘC TRƯỚC WRITER');
    const writer = chapterContinue!.indexOf('6) Lập kế hoạch vừa đủ, viết chính văn');
    expect(preflight).toBeGreaterThan(chapterContinue!.indexOf('5) Rà phục bút'));
    expect(writer).toBeGreaterThan(preflight);
    for (const prompt of [chapterStart!, chapterContinue!]) {
      for (const requirement of [
      'chapter card', 'ACTIVE Story Graph', 'nguồn chủ quản',
      'searchStoryGraph', 'searchStoryKnowledge', 'getStoryDocument',
      'getStoryEntity', 'canon', 'nhân vật', 'địa điểm',
      'ownerId', 'stableId', 'sourceVersionId', 'refinesFrom',
      'references[]', 'usedResources', 'relatedIds',
      'PENDING_REVIEW', 'APPROVED', 'GRAPH_STALE', 'GRAPH_UNAVAILABLE',
      'NOT_VERIFIED', 'authorDirection.skippedSteps',
      ]) expect(prompt).toContain(requirement);
      expect(prompt).toContain('không tạo edge/ID giả');
      expect(prompt).toContain('không yêu cầu nối mọi câu văn');
      expect(prompt).toContain('đọc lại Graph');
      expect(prompt).toContain('dừng trước Writer');
      expect(prompt).toContain('nguồn liên kết đã thực sự được kiểm chứng');
    }
  });
  it('does not add the chapter-writing Graph gate to unrelated prompts', () => {
    for (const action of AUTHOR_HUB_ACTIONS) {
      if (!['idea-to-story', 'continue-chapter'].includes(action.id)) {
        expect(action.prompt).not.toContain('5a) CỔNG BẮT BUỘC TRƯỚC WRITER');
      }
    }
  });
});
