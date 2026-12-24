import {
  AUTHOR_HUB_ACTIONS,
  AUTHOR_HUB_ACTION_GROUPS,
} from '@server/root/modules/author-mcp/author-mcp-author-hub-prompts';

describe('Author Hub versioned prompt registry', () => {
  it('assigns all nine actions exactly once to the visible groups', () => {
    expect(AUTHOR_HUB_ACTION_GROUPS.map((group) => group.label)).toEqual([
      'Sáng tác',
      'Kiểm tra & hoàn thiện',
      'Quyền hạn AI',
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
    const action = AUTHOR_HUB_ACTIONS.find(
      (item) => item.id === 'audit-story-graph',
    );
    expect(action?.version).toBe(8);
    expect(action?.label).toBe('Kiểm tra & hoàn thiện Story Graph');
    expect(action?.description).toContain(
      'Hoàn thiện cạnh nối của node hiện có',
    );
    for (const required of [
      '## Mục tiêu',
      'Hoàn thiện Story Graph',
      'CURRENT/APPROVED',
      'getStoryProgress',
      'getActiveOutline',
      'getStoryEntity',
      'searchStoryGraph',
      'getStoryDocument',
      'auditGraph=true',
      'searchStorySkills',
      'getStorySkill',
      'novelos-graph-integrity-audit',
      'node đã tồn tại',
      'refinesFrom',
      'parentId',
      'data.next',
      'references[]',
      'canon/nhân vật',
      'tài nguyên thực sự được dùng',
      'NEED_ADD',
      'NEED_REPAIR',
      'ALREADY_CORRECT',
      'Thành phẩm là cạnh đã ghi và đọc lại được',
      'completeStoryGraphLinks',
      'dryRun',
      'Không rebuild Graph',
      'cặp node → đích',
      'đúng nguồn/đích/loại/chiều',
      'không tạo node/ID/cạnh giả',
      'Đọc lại Graph',
      'ADDED/REPAIRED/UNVERIFIED',
      'PARTIAL',
      'BLOCKED',
      'nêu một lần thao tác còn thiếu rồi dừng',
    ]) {
      expect(action?.prompt).toContain(required);
    }
    for (const safeguard of [
      'không phải báo cáo lỗi',
      'phân trang tới hết',
      'không gắn tài nguyên chỉ vì tên gần giống',
      'không kế thừa toàn bộ cạnh của node cha',
      'cạnh cần sửa nội dung owner thì qua proposal',
      'không lặp lại kiểm toán hay chuyển sang PR',
      'không xóa cạnh hay node',
      'Thành phẩm là cạnh đã ghi và đọc lại được, không phải báo cáo lỗi',
    ]) {
      expect(action?.prompt.toLowerCase()).toContain(safeguard.toLowerCase());
    }
    expect(
      AUTHOR_HUB_ACTION_GROUPS.find((group) => group.id === 'continuity')
        ?.actionIds[0],
    ).toBe('audit-story-graph');
  });

  it('derives World Timeline only from current chapter prose with versioned Character Projections', () => {
    const action = AUTHOR_HUB_ACTIONS.find(
      (item) => item.id === 'build-world-timeline',
    );
    expect(action?.version).toBe(10);
    expect(action?.label).toBe('Xây World Timeline đến chương đã viết');
    for (const required of [
      'getStoryProgress',
      'listStoryChapters',
      'getStoryDocument',
      'xuyên suốt mọi trang',
      'editor Active → current Public → RAW mới nhất',
      'Không chọn EDIT/APPROVED theo số phiên bản',
      'RAW',
      'chương có chính văn mới nhất',
      'checkpoint settled `CHAPTER_STATE_TIMELINE`',
      'chapterVersionId',
      'worldDelta',
      'giữ dữ liệu provisional',
      'PROVISIONAL_CHAPTER_STATE_TIMELINE',
      'inspect_character_projections',
      'trạng thái SAU chương',
      'mỗi Character Projection là trạng thái sau chương của một nhân vật',
      'Character Profile ID',
      'Chapter Point duy nhất',
      'settleChapterWorldState',
      'rebuild_character_projections',
    ]) {
      expect(action?.prompt).toContain(required);
    }
    expect(action?.prompt).toContain(
      'Không tạo projection cho nhân vật không liên quan',
    );
    expect(action?.prompt).toContain(
      'materialize thành node `character-projection` trong ACTIVE Graph',
    );
    expect(action?.prompt).toContain(
      'Không ghi đè checkpoint settled đã tồn tại',
    );
  });

  it('uses zero, single and multiple gap policies without mass mutations', () => {
    const prompt = AUTHOR_HUB_ACTIONS.find(
      (item) => item.id === 'build-world-timeline',
    )?.prompt;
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
      7, 16, 8, 6, 8, 10, 6, 5, 1,
    ]);
  });

  it('sets genre-aware creative standards while preserving permission-only actions', () => {
    for (const id of [
      'idea-to-story',
      'continue-chapter',
      'rewrite-vietnamese',
    ]) {
      const action = AUTHOR_HUB_ACTIONS.find((item) => item.id === id);
      expect(action?.prompt).toContain('## Chuẩn sáng tác');
      expect(action?.prompt).toContain('thể loại PROJECT');
      expect(action?.prompt).toContain(
        'Không giả vờ đã đọc, chạy, kiểm tra, lưu hay duyệt',
      );
      expect(action?.prompt).toContain(
        'Cấu trúc hợp lệ hay Critic PASS không chứng minh văn hay',
      );
    }
    expect(
      AUTHOR_HUB_ACTIONS.find((item) => item.id === 'audit-outline')?.prompt,
    ).toContain('Phản biện độc lập');
    for (const id of [
      'grant-approve',
      'grant-soft-delete',
      'grant-rule-waiver',
      'audit-story-graph',
      'build-world-timeline',
    ]) {
      expect(
        AUTHOR_HUB_ACTIONS.find((item) => item.id === id)?.prompt,
      ).not.toContain('## Chuẩn sáng tác');
    }
  });

  it('keeps approval and soft-delete grants separate, scoped and non-destructive', () => {
    const approve = AUTHOR_HUB_ACTIONS.find(
      (action) => action.id === 'grant-approve',
    );
    const remove = AUTHOR_HUB_ACTIONS.find(
      (action) => action.id === 'grant-soft-delete',
    );
    expect(approve?.label).toBe('Cấp quyền duyệt');
    expect(remove?.label).toBe('Cấp quyền xóa');
    expect(approve?.prompt).toContain('grant_review_approval_permission');
    expect(approve?.prompt).toContain(
      'Phạm vi chỉ quyền duyệt trên project này',
    );
    expect(approve?.prompt).not.toContain('grant_author_action_permission');
    expect(approve?.prompt).toContain(
      'không tự gọi `approveReview` cho review nào chỉ vì vừa cấp quyền',
    );
    expect(approve?.prompt).toContain('chỉ thị cấp ngay quyền duyệt');
    expect(remove?.prompt).toContain('grant_author_action_permission');
    expect(remove?.prompt).toContain('permission `story.soft_delete`');
    expect(remove?.prompt).not.toContain('grant_review_approval_permission');
    expect(remove?.prompt).toContain('không gọi `softDeleteStoryRecord`');
    for (const item of [approve, remove]) {
      expect(item?.prompt).toContain('list_author_projects');
      expect(item?.prompt).toContain('cuộc trò chuyện này');
      expect(item?.prompt).toContain('thời hạn do server trả về');
      expect(item?.prompt).toContain('đây là chỉ thị cấp ngay');
      expect(item?.prompt).toContain('Không hỏi xác nhận lần hai trong chat');
      expect(item?.prompt).toContain('Gọi `grant_');
      expect(item?.prompt).not.toContain('rồi dừng chờ trả lời');
      expect(item?.prompt).toContain('projectId đã xác minh');
      expect(item?.prompt).toContain('xác nhận của host');
    }
  });

  it('requires chapter continuation to preserve graph-backed Scrum and world-state evidence', () => {
    const action = AUTHOR_HUB_ACTIONS.find(
      (item) => item.id === 'continue-chapter',
    );
    expect(action).toBeDefined();
    expect(action?.version).toBe(16);
    for (const prerequisite of [
      'prepareStoryContext',
      'gồm context, tiến độ và chương trước',
      'outlineLineage',
      'liên kết ACTIVE Story Graph',
      'đọc nguồn thật',
      'getStoryDocument',
      'toàn văn chương N−1',
      'khoảng 10 chương gần nhất',
      'bộ nhớ dài',
      'đọc sâu thêm',
      'nén context',
      'không bỏ thông tin chưa settle',
      'World Timeline và trạng thái nhân vật gần nhất ≤ N−1',
      'World State settled hay provisional',
      'Active',
      'version_number',
      'RAW',
      'authorDirection',
      'chapter card/CHAPTER_OUTLINE đã APPROVED',
      'aiWorkflow.requiredSteps',
      'Critic',
      'Reviser',
      'worldDelta',
      'createChapterDraft',
    ]) {
      expect(action?.prompt).toContain(prerequisite);
    }
    for (const verticalScrumRequirement of [
      'Thiếu cấu trúc có API hợp lệ để bổ sung là việc phải làm, không phải lý do dừng',
      'CHAPTER_OUTLINE',
      'chapter card và outline cha APPROVED',
      'prepareOutlineContext',
      'validateOutlineCandidate',
      'createOutlineProposal',
      'completeStoryGraphLinks',
      'Cạnh thiếu có nguồn đã xác minh',
      'bổ sung bằng `completeStoryGraphLinks` hoặc proposal',
      'Chỉ dừng và trả quyết định cho tác giả khi gặp hard gate thật',
      'Trước Writer, đọc nguồn thật',
      'các gate, cảnh báo và nguồn/version trả về',
      'hard gate',
      'novelos-author-workflow',
      'novelos-outline-workflow',
      'novelos-chapter-continuity',
      'đọc skill định tuyến trước mỗi stage',
    ]) {
      expect(action?.prompt).toContain(verticalScrumRequirement);
    }
    expect(action?.description).toContain('tự hoàn thiện');
    for (const qualityGate of [
      '## Quy trình NovelOS bắt buộc',
      'Critic (DIAGNOSE)',
      'chỉ khi có lỗi thực chất',
      'Writing Eval',
      'Vietnamese Final (POLISH)',
      'Critic (DIAGNOSE) → Reviser',
      'Mặc định qualityMode=FULL',
      'đọc lại bằng `getStoryDocument` để xác minh version và nội dung',
      'getStoryDocument',
      'Không giả vờ đã đọc, chạy, kiểm tra, lưu hay duyệt',
      'version RAW đã lưu',
    ]) {
      expect(action?.prompt).toContain(qualityGate);
    }
    for (const requirement of [
      'Scene Planner → Writer',
      'đọc skill GLOBAL/PROJECT được định tuyến bằng `getStorySkill` ngay trước khi dùng',
      'mặc định ngôi thứ nhất, giới hạn theo tri thức/cảm nhận của nhân vật',
      'Không kéo dài, không thêm tuyến phụ',
      'Phản biện có căn cứ khi hướng đi yếu',
      'giọng PROJECT',
      'không thay bằng trí nhớ chung, không đọc tràn thư viện skill',
    ]) {
      expect(action?.prompt).toContain(requirement);
    }
    for (const phrase of [
      'trade-off nghệ thuật',
      'bản sửa phải tốt hơn bản gốc mới được nhận',
      'Reviser (chỉ khi có lỗi thực chất',
      'giữ trade-off nghệ thuật có lý do',
      'rủi ro còn mở và quyết định cần tác giả',
      'hard gate thật: thiếu quyền hoặc approval của tác giả',
      'không ép PASS',
      'che lỗi canon/POV/continuity',
      'Writing Eval → Vietnamese Final (POLISH)',
      'phải báo rõ là chưa thực hiện',
      'Cấu trúc hợp lệ hay Critic PASS không chứng minh văn hay',
    ]) {
      expect(action?.prompt).toContain(phrase);
    }
    expect(action?.prompt).toContain(
      'Không bao giờ approve RAW, tạo EDIT/PUBLIC hay publish',
    );
    expect(action?.prompt).toContain(
      'Chỉ tự duyệt khi tác giả đã giao việc tự duyệt',
    );
    expect(action?.prompt).toContain('review.approve');
    expect(action?.prompt).toContain(
      'giữ nguyên version ID và `baseVersionId` qua các trang',
    );
    expect(action?.prompt).toContain(
      'Graph stale/không khả dụng thì ghi NOT_VERIFIED',
    );
    for (const step of [
      'thể loại PROJECT',
      'trạng thái nhân vật gần nhất ≤ N−1',
      'tuyến mở/phục bút cần giữ, trả hay hoãn',
      'Chỉ khi còn khoảng trống cụ thể mới tìm idea/motif',
      '`searchIdeas`/`searchMotifs`',
    ]) {
      expect(action?.prompt).toContain(step);
    }
    const positions = [
      'thể loại PROJECT',
      'trạng thái nhân vật gần nhất ≤ N−1',
      'tuyến mở/phục bút cần giữ, trả hay hoãn',
      'Chỉ khi còn khoảng trống cụ thể mới tìm idea/motif',
      '`searchIdeas`/`searchMotifs`',
    ].map((step) => action?.prompt.indexOf(step) ?? -1);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it('supports Vietnamese rewrites of saved chapters without mutating EDIT/PUBLIC', () => {
    const action = AUTHOR_HUB_ACTIONS.find(
      (item) => item.id === 'rewrite-vietnamese',
    );
    expect(action?.label).toBe('Chỉnh lại chương với kỹ năng tiếng Việt');
    expect(action?.version).toBe(8);
    expect(action?.prompt).toContain(
      'Không bao giờ approve RAW, tạo EDIT/PUBLIC hay publish',
    );
    expect(action?.prompt).toContain('So sánh bản gốc với ứng viên');
    expect(action?.prompt).toContain('giữ bản gốc và không tạo RAW');
    expect(action?.prompt).toContain('khi ứng viên thực sự tốt hơn');

    for (const prerequisite of [
      'chương tác giả chỉ định',
      'getStoryDocument',
      'editor Active → current Public → RAW mới nhất',
      'Không chọn EDIT/APPROVED theo số',
      'RAW',
      'novelos-vietnamese-native-prose',
      'novelos-prose-editing-rewrite',
      'REWRITE',
      'Critic',
      'Reviser',
      'Giữ nguyên canon, sự kiện, động cơ, POV',
      'createRevision',
      'Chỉ lưu RAW mới bằng `createRevision` (đúng base version)',
      'Không bao giờ approve RAW, tạo EDIT/PUBLIC hay publish',
    ]) {
      expect(action?.prompt).toContain(prerequisite);
    }
  });

  it('provides a task-specific completion contract for all nine actions', () => {
    const expected: Record<string, string> = {
      'idea-to-story': 'Toàn văn Chương 1; version RAW đã lưu',
      'continue-chapter': 'Toàn văn chương; version RAW đã lưu',
      'rewrite-vietnamese': 'Toàn văn sau biên tập (hoặc lý do giữ bản gốc)',
      'audit-outline': 'Danh sách P0/P1/P2, phạm vi đã đọc',
      'audit-story-graph': 'số cạnh ALREADY_CORRECT/ADDED/REPAIRED/UNVERIFIED',
      'build-world-timeline':
        'số Character Projection current/missing/stale/unresolved',
      'grant-approve': '# NovelOS — Cấp quyền duyệt',
      'grant-soft-delete': '# NovelOS — Cấp quyền xóa',
      'grant-rule-waiver': '# NovelOS — Cấp quyền Bỏ qua luật',
    };
    for (const action of AUTHOR_HUB_ACTIONS) {
      expect(action.prompt).toContain('## Báo cáo');
      expect(action.prompt).toContain(expected[action.id]);
    }
  });
});

describe('Author Hub chapter source selection', () => {
  it('treats chapter lists as owner indexes and resolves prose within the owner version group', () => {
    for (const id of [
      'continue-chapter',
      'rewrite-vietnamese',
      'build-world-timeline',
    ]) {
      const prompt = AUTHOR_HUB_ACTIONS.find(
        (action) => action.id === id,
      )?.prompt;
      expect(prompt).toContain('CHAPTER owner');
      expect(prompt).toContain('documentId');
      expect(prompt).toContain('chapterNumber');
      expect(prompt).toContain('bỏ qua');
      expect(prompt).toContain('version');
      expect(prompt).toContain(
        'getStoryDocument(documentId, chapterId, chapterBranch=CURRENT)',
      );
      expect(prompt).toContain('editor Active → current Public → RAW');
      expect(prompt).not.toContain('ACTIVE PUBLIC → latest EDIT → RAW');
    }
  });
});

describe('Author Hub copy-ready prompt formatting', () => {
  it('puts a role, verified knowledge-loading step and Markdown sections in each action', () => {
    for (const action of AUTHOR_HUB_ACTIONS) {
      expect(action.prompt.startsWith('# NovelOS — ')).toBe(true);
      for (const heading of ['## Mục tiêu', '## Các bước', '## Báo cáo'])
        expect(action.prompt).toContain(heading);
      expect(action.prompt).toMatch(/^# NovelOS — .+\n\n## Mục tiêu/);
      expect(action.prompt).toContain('\n\n');
      expect(action.prompt).not.toContain('undefined');
    }
    for (const id of [
      'idea-to-story',
      'continue-chapter',
      'rewrite-vietnamese',
      'audit-outline',
      'audit-story-graph',
      'build-world-timeline',
    ]) {
      expect(AUTHOR_HUB_ACTIONS.find((a) => a.id === id)?.prompt).toContain(
        '## Quy trình NovelOS bắt buộc',
      );
    }
    for (const id of [
      'idea-to-story',
      'continue-chapter',
      'rewrite-vietnamese',
    ]) {
      expect(AUTHOR_HUB_ACTIONS.find((a) => a.id === id)?.prompt).toContain(
        '## Chuẩn sáng tác',
      );
    }
    for (const id of [
      'idea-to-story',
      'continue-chapter',
      'audit-outline',
      'audit-story-graph',
      'build-world-timeline',
      'grant-approve',
      'grant-soft-delete',
      'grant-rule-waiver',
    ]) {
      expect(AUTHOR_HUB_ACTIONS.find((a) => a.id === id)?.prompt).toContain(
        '## Giới hạn',
      );
    }
  });

  it('keeps fiction knowledge loading separate from permission grants', () => {
    for (const id of [
      'idea-to-story',
      'continue-chapter',
      'rewrite-vietnamese',
    ]) {
      const prompt = AUTHOR_HUB_ACTIONS.find((a) => a.id === id)?.prompt;
      expect(prompt).toContain('## Chuẩn sáng tác');
      expect(prompt).toContain('getStorySkill');
    }
    for (const id of [
      'grant-approve',
      'grant-soft-delete',
      'grant-rule-waiver',
    ]) {
      const prompt = AUTHOR_HUB_ACTIONS.find((a) => a.id === id)?.prompt;
      expect(prompt).toContain('list_author_projects');
      expect(prompt).not.toContain('## Chuẩn sáng tác');
      expect(prompt).not.toContain('## Quy trình NovelOS bắt buộc');
    }
  });
});

describe('Author Hub live NovelOS workflow compliance', () => {
  it('makes server-returned AI workflow steps authoritative for all creative tasks', () => {
    for (const id of [
      'idea-to-story',
      'continue-chapter',
      'rewrite-vietnamese',
    ]) {
      const prompt = AUTHOR_HUB_ACTIONS.find(
        (action) => action.id === id,
      )?.prompt;
      expect(prompt).toContain('## Quy trình NovelOS bắt buộc');
      expect(prompt).toContain('prepareStoryContext');
      expect(prompt).toContain('aiWorkflow.requiredSteps');
      expect(prompt).toContain('qua `authorDirection`');
      expect(prompt).toContain('RAW');
      expect(prompt).toContain('EDIT/PUBLIC');
      expect(prompt).toContain('phải báo rõ là chưa thực hiện');
    }
  });

  it('reads the author-selected Active chapter version before applying a fallback', () => {
    for (const id of ['rewrite-vietnamese', 'build-world-timeline']) {
      const prompt = AUTHOR_HUB_ACTIONS.find(
        (action) => action.id === id,
      )?.prompt;
      expect(prompt).toContain('editor Active → current Public → RAW');
      expect(prompt).toContain('`version_number` cao nhất');
      expect(prompt).not.toContain('ACTIVE PUBLIC → latest EDIT → RAW');
    }
    const rewrite = AUTHOR_HUB_ACTIONS.find(
      (a) => a.id === 'rewrite-vietnamese',
    )?.prompt;
    expect(rewrite).toContain('chapterBranch=CURRENT');
  });

  it('does not instruct permission-only buttons to load the creative workflow', () => {
    for (const id of [
      'grant-approve',
      'grant-soft-delete',
      'grant-rule-waiver',
    ]) {
      const prompt = AUTHOR_HUB_ACTIONS.find(
        (action) => action.id === id,
      )?.prompt;
      expect(prompt).not.toContain('aiWorkflow.requiredSteps');
      expect(prompt).not.toContain('## Quy trình NovelOS bắt buộc');
    }
  });
});

describe('Author Hub chapter context Graph preflight', () => {
  it('prepares graph-linked chapter sources before prose, without bypassing author rights', () => {
    const chapterStart = AUTHOR_HUB_ACTIONS.find(
      (action) => action.id === 'idea-to-story',
    )?.prompt;
    const chapterContinue = AUTHOR_HUB_ACTIONS.find(
      (action) => action.id === 'continue-chapter',
    )?.prompt;
    expect(chapterStart).toBeDefined();
    expect(chapterContinue).toBeDefined();
    expect(chapterStart!.indexOf('Dựng dàn ý cuốn chiếu')).toBeGreaterThan(
      chapterStart!.indexOf('Sau khi có ý tưởng'),
    );
    expect(
      chapterStart!.indexOf('Viết Chương 1 bằng `prepareChapterWrite`'),
    ).toBeGreaterThan(chapterStart!.indexOf('Dựng dàn ý cuốn chiếu'));
    const preflight = chapterContinue!.indexOf(
      'Kiểm tra liên kết ACTIVE Story Graph',
    );
    const writer = chapterContinue!.indexOf('Scene Planner → Writer');
    expect(preflight).toBeGreaterThan(
      chapterContinue!.indexOf('Trước Writer, đọc nguồn thật'),
    );
    expect(writer).toBeGreaterThan(preflight);
    for (const prompt of [chapterStart!, chapterContinue!]) {
      for (const requirement of [
        'CHAPTER owner',
        'proposal → validation → review',
        'review.approve',
        'authorDirection',
        'getStoryDocument',
        'canon',
        'nhân vật',
        'aiWorkflow.requiredSteps',
        'prepareChapterWrite',
        'outlineLineage APPROVED',
        'getStorySkill',
        'searchStorySkills',
        'chapterBranch=CURRENT',
        'baseVersionId',
        'version_number',
        'Không bao giờ approve RAW',
        'tạo EDIT/PUBLIC hay publish',
        'hard gate',
        'nguồn/version trả về',
        'đọc skill định tuyến trước mỗi stage',
      ])
        expect(prompt).toContain(requirement);
      expect(prompt.toLowerCase()).toContain('không tạo');
      expect(prompt).toContain('không đọc tràn thư viện skill');
      expect(prompt).toContain('đọc lại bằng `getStoryDocument`');
      expect(prompt).toContain(
        'Chỉ dừng và trả quyết định cho tác giả khi gặp hard gate thật',
      );
      expect(prompt).toContain('xác minh version và nội dung');
    }
  });
  it('does not add the chapter-writing Graph gate to unrelated prompts', () => {
    for (const action of AUTHOR_HUB_ACTIONS) {
      if (action.id !== 'continue-chapter') {
        expect(action.prompt).not.toContain(
          'Kiểm tra liên kết ACTIVE Story Graph',
        );
      }
    }
  });
});
