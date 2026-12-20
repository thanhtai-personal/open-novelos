import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';
import {
  classifyStoryPath,
  isMainModule,
  mapIdeaStatus,
  parseCommonArgs,
  requireStoryProjectRoot,
} from './story-sync-utils.mjs';
import {
  filterGptVisibleMarkdown,
  parseDocumentContent,
  parseEntityData,
  parseSourceSemantics,
} from './story-markdown-structure.mjs';
import {
  markdownSection,
  parseIdeaResource,
  parseMotifResources,
} from './story-resource-parser.mjs';

test('detects the executed module using platform-native paths', () => {
  const argvEntry = process.argv[1];
  assert.equal(isMainModule(pathToFileURL(argvEntry).href, argvEntry), true);
});

test('does not use shared STORY_PROJECT_* environment values as project defaults', () => {
  const previous = {
    root: process.env.STORY_PROJECT_ROOT,
    slug: process.env.STORY_PROJECT_SLUG,
    name: process.env.STORY_PROJECT_NAME,
  };
  process.env.STORY_PROJECT_ROOT = '/should/not/be-used';
  process.env.STORY_PROJECT_SLUG = 'shared-env-project';
  process.env.STORY_PROJECT_NAME = 'Shared env project';

  const options = parseCommonArgs([], '/path/to/missing-project-registry.json');

  assert.equal(options.projectRoot, null);
  assert.equal(options.projectSlug, null);
  assert.equal(options.projectName, null);

  for (const [key, value] of Object.entries({
    STORY_PROJECT_ROOT: previous.root,
    STORY_PROJECT_SLUG: previous.slug,
    STORY_PROJECT_NAME: previous.name,
  })) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

test('keeps all project parameters null until a project is explicitly selected', () => {
  const options = parseCommonArgs([]);

  assert.equal(options.projectId, null);
  assert.equal(options.projectRoot, null);
  assert.equal(options.projectSlug, null);
  assert.equal(options.projectName, null);
});

test('uses the local project registry only for an explicit Demo Story selection', () => {
  const options = parseCommonArgs(['--project-id', 'demo-story']);

  assert.equal(options.projectId, 'demo-story');
  assert.equal(options.projectSlug, 'demo-story');
  assert.equal(options.projectName, 'Demo Story');
  assert.match(options.projectRoot, /[\\/]demo-story$/u);
});

test('keeps explicit CLI project values ahead of registry metadata', () => {
  const options = parseCommonArgs([
    '--project-id',
    'demo-story',
    '--project-root',
    '/tmp/custom-project',
    '--project-slug',
    'custom-project',
    '--project-name',
    'Custom project',
  ]);

  assert.equal(options.projectRoot, path.resolve('/tmp/custom-project'));
  assert.equal(options.projectSlug, 'custom-project');
  assert.equal(options.projectName, 'Custom project');
});

test('fails early when no project root is configured', () => {
  assert.throws(
    () => requireStoryProjectRoot(parseCommonArgs([], '/path/to/missing-project-registry.json')),
    /STORY_PROJECT_CONFIG_REQUIRED/u,
  );
});

test('keeps individual character owners as CHARACTER entities', () => {
  assert.equal(
    classifyStoryPath(
      'characters/001_Lac_Tam_Son.md',
      '# Lạc Tam Sơn\n\n## Thân phận\nNhân vật chính.',
    )?.type,
    'CHARACTER',
  );
  assert.equal(
    classifyStoryPath(
      'characters/example/001_Owner.md',
      '# Owner\n\n**Loại node:** `character`',
    )?.type,
    'CHARACTER',
  );
});

test('routes registries and projections to reference documents', () => {
  for (const [sourceRef, content] of [
    [
      'characters/003_Gia_Toc_Ho_Lac.md',
      '# Gia Tộc Họ Lạc\n\n**Loại node:** `character-collection`',
    ],
    [
      'characters/hong-hoang/001_Danh_Sach_Nhan_Vat_Hong_Hoang.md',
      '# Danh Sách Nhân Vật',
    ],
    ['characters/example/024_Quan_He_A_B.md', '# Quan hệ A B'],
  ]) {
    const result = classifyStoryPath(sourceRef, content);
    assert.equal(result?.kind, 'DOCUMENT');
    assert.equal(result?.type, 'CHARACTER_REFERENCE');
  }
});

test('treats explicit unresolved status as draft even when body mentions CURRENT', () => {
  const semantics = parseSourceSemantics(`# World option
**Trạng thái:** CURRENT WORLD OPTION / ROUTE CHƯA KHÓA

Một câu guard nhắc tới CURRENT owner khác.
`);
  assert.equal(semantics.lifecycleStatus, 'DRAFT');
  assert.equal(semantics.isCurrent, false);
});

test('keeps CURRENT reference material approved but non-authoritative', () => {
  const semantics = parseSourceSemantics(`# Registry
**Trạng thái:** CURRENT REFERENCE CAST — timeline-gated
**Quyền sở hữu semantic:** registry / projection
`);
  assert.equal(semantics.lifecycleStatus, 'APPROVED');
  assert.equal(semantics.authority, 'REFERENCE');
});

test('keeps notes/reference statuses out of active canon authority', () => {
  const notes = parseSourceSemantics(`# Hậu kỳ
**Trạng thái:** NOTES HẬU KỲ / NEEDS REMAP THEO KẾT PHẦN 1 V2
`);
  assert.equal(notes.lifecycleStatus, 'APPROVED');
  assert.equal(notes.authority, 'REFERENCE');

  const profile = parseSourceSemantics(`# Hồ sơ sáng tác
**Trạng thái:** RECORDED — ĐÃ ĐIỀN PHẦN LỚN; CÒN OPTION CHỜ TÁC GIẢ XÁC NHẬN
`);
  assert.equal(profile.lifecycleStatus, 'DRAFT');
});

test('marks canon routing files and character projections as references', () => {
  const canon = classifyStoryPath(
    'canon/02-tuyen-lac-tam-son/README_NHIEM_VU_CAP_NHAT_CANON.md',
    '# Nhiệm vụ cập nhật canon',
  );
  assert.equal(canon?.type, 'CANON');
  assert.equal(canon?.authority, 'REFERENCE');

  const projection = classifyStoryPath(
    'characters/dao-mon/tay-du/004_Tran_Nguyen_Tu_Tuyen_Tay_Du.md',
    `# Trấn Nguyên Tử Tuyến Tây Du
**Loại node:** \`character-projection\`
**Trạng thái:** \`REFERENCE\`
**Quyền sở hữu semantic:** projection; owner: characters/dao-mon/dia-tien/001_Tran_Nguyen_Tu_Dia_Tien_Chi_To.md
`,
  );
  assert.equal(projection?.kind, 'DOCUMENT');
  assert.equal(projection?.type, 'CHARACTER_REFERENCE');
  assert.equal(projection?.authority, 'REFERENCE');
});

test('keeps writing examples as reference material, not project rules', () => {
  const result = classifyStoryPath(
    'writing-profile/examples/gold/video-derived/V-COM-001.md',
    '# Ví dụ cảnh chiến đấu',
  );
  assert.equal(result?.type, 'STYLE_GUIDE');
  assert.equal(result?.authority, 'REFERENCE');
});

test('routes strong non-character semantics to entity tables', () => {
  assert.equal(
    classifyStoryPath(
      'characters/dao-mon/tay-du/001_Dau_Suat_Cung.md',
      '# Đâu Suất Cung\n\n## Sơ lược\nĐạo tràng công khai tại Thiên Đình.',
    )?.type,
    'LOCATION',
  );
  assert.equal(
    classifyStoryPath(
      'characters/dao-mon/tay-du/002_Lo_Bat_Quai.md',
      '# Lò Bát Quái\n\n## Sơ lược\nThiên Đạo Khí / pháp bảo luyện hóa đặc biệt.',
    )?.type,
    'ARTIFACT',
  );
  assert.equal(
    classifyStoryPath(
      'characters/dao-mon/002_Phe_Thien_Co.md',
      '# Phe Thiên Cơ\n\n## Bản chất\nNhững người và chi mạch ẩn.\n## Mục tiêu\nTheo dõi biến số.',
    )?.type,
    'FACTION',
  );
});

test('routes timelines and retires explicitly archived source', () => {
  assert.equal(
    classifyStoryPath(
      'canon/05-dan-y/000_TIMELINE_TONG_TOAN_TRUYEN.md',
      '# Timeline tổng toàn truyện',
    )?.type,
    'TIMELINE',
  );
  assert.equal(
    parseSourceSemantics(
      '# Bug Base — DEPRECATED\n\n**Status:** `DEPRECATED — không còn là source review gate`',
    ).lifecycleStatus,
    'SUPERSEDED',
  );
});

test('skips character templates', () => {
  assert.equal(
    classifyStoryPath(
      'characters/000_Template_Nhan_Vat.md',
      '# Template nhân vật',
    ),
    null,
  );
});

test('extracts structured entity fields without author-only details', () => {
  const content = `# Lạc Tam Sơn

**Vai trò:** nhân vật chính
**Cảnh giới:** Luyện Khí

<!-- NOVELOS-CONTEXT: authorOnly=true; availableFromChapter=326 -->
**Bí mật:** Ngọc Giao chết tại Đại Tế.
<!-- NOVELOS-CONTEXT: availableFromChapter=1 -->
## Quan hệ
- Ngô Ngọc Giao — đồng môn.
`;
  const data = parseEntityData(
    content,
    { type: 'CHARACTER' },
    'characters/001_Lac_Tam_Son.md',
    'Lạc Tam Sơn',
  );
  assert.equal(data.role, 'nhân vật chính');
  assert.equal(data.cultivationRealm, 'Luyện Khí');
  assert.equal(data.fields['Bí mật'], undefined);
  assert.equal(data._author.fields['Bí mật'], 'Ngọc Giao chết tại Đại Tế.');
  assert.equal(data._epistemic.restrictedSegments.length, 1);
  assert.doesNotMatch(filterGptVisibleMarkdown(content), /Ngọc Giao chết/u);
});

test('parses outline nodes and marks level-one current spine as primary', () => {
  const content = `# OUTLINE LEVEL I CURRENT
**Status:** CURRENT
**Resolution:** spine

## [OUTLINE-NODE:DEMO-L1] Một thời tuổi trẻ
**Type:** spine
**Status:** CURRENT_REVIEW
**Parent:** NONE
**Summary:** Tóm tắt.
`;
  const structured = parseDocumentContent(
    content,
    { type: 'ARC_OUTLINE' },
    'canon/05-dan-y/010_OUTLINE_LEVEL_1_TRUOC_DAI_TE_CURRENT.md',
    'OUTLINE LEVEL I CURRENT',
  );
  assert.equal(structured.outline.level, 1);
  assert.equal(structured.outline.isPrimary, true);
  assert.equal(structured.outline.nodes[0].id, 'DEMO-L1');
});

test('maps idea lifecycle and parses Tóm tắt section', () => {
  assert.equal(mapIdeaStatus('ADOPTED'), 'USED');
  assert.equal(mapIdeaStatus('CANDIDATE'), 'CONSIDERED');
  const content = `# IDEA-0001 — Test
**Idea ID:** \`IDEA-0001\`
**Status:** \`ADOPTED\`
**Type:** \`ARC\`
**Priority:** \`HIGH\`
**Tags:** \`hook, pressure\`
**Owner links:** \`canon/05-dan-y/010.md\`

## Tóm tắt

Một ý tưởng có nội dung thật.

## Giá trị truyện
Payoff.
`;
  assert.equal(
    markdownSection(content, 'Tóm tắt'),
    'Một ý tưởng có nội dung thật.',
  );
  const idea = parseIdeaResource(content, 'ideas/items/IDEA-0001.md');
  assert.equal(idea.status, 'USED');
  assert.equal(idea.sourceStatus, 'ADOPTED');
  assert.equal(idea.canonicalId, 'IDEA-0001');
  assert.equal(idea.priority, 'HIGH');
  assert.deepEqual(idea.tags, ['hook', 'pressure']);
  assert.equal(idea.metadata.workflowStatus, 'USED');
  assert.equal(idea.metadata.sourceStatus, 'ADOPTED');
  assert.equal(idea.summary, 'Một ý tưởng có nội dung thật.');
  assert.deepEqual(idea.arcRefs, ['canon/05-dan-y/010.md']);
});

test('derives motif category from source section hierarchy', () => {
  const content = `## E. Motif bi kịch và phase shift
### E1. Phá hủy nơi độc giả đã sống cùng
**Pull:** mất mát có lịch sử.

**Dùng tốt khi:**
- nơi chốn đã có ký ức.

**Guard:** không phá chỉ để sốc.
**Compatible motifs:** \`motif-b, motif-c\`
**Conflicting motifs:** \`motif-x\`
**Repetition family:** \`destroyed-home\`
`;
  const motifs = parseMotifResources(
    content,
    '@novelos/skills/outline-engineering/references/reader-pull-motif-library.md',
  );
  assert.equal(motifs.length, 1);
  assert.equal(motifs[0].category, 'TRAGEDY');
  assert.equal(motifs[0].summary, 'mất mát có lịch sử.');
  assert.deepEqual(motifs[0].applicableContexts, ['nơi chốn đã có ký ức.']);
  assert.deepEqual(motifs[0].compatibleMotifs, ['motif-b', 'motif-c']);
  assert.deepEqual(motifs[0].conflictingMotifs, ['motif-x']);
  assert.equal(motifs[0].repetitionFamily, 'destroyed-home');
});

test('parses explicit motif taxonomy, index terms, and facets', () => {
  const content = `## F. Faction
### F9. Community sanctions
**Taxonomy:** motif.faction.community
**Index terms:** small community, norm enforcement, reputation
**Facets:** faction:community, governance:informal

A small community enforces norms without a formal court.
`;
  const motifs = parseMotifResources(
    content,
    '@novelos/skills/outline-engineering/references/xianxia-lived-history-motif-bank.md',
  );

  assert.equal(motifs[0].taxonomyKey, 'motif.faction.community');
  assert.deepEqual(motifs[0].indexTerms, [
    'small community',
    'norm enforcement',
    'reputation',
  ]);
  assert.deepEqual(motifs[0].facetKeys, [
    'faction:community',
    'governance:informal',
  ]);
});
