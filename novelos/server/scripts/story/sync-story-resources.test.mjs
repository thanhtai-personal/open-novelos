import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { CHAPTER_SKILL_SLUGS, inventoryStoryResources, selectGlobalSkillsForSync, missingGlobalSkillSources, parseGlobalSkillSelection, runResourceSync } from './sync-story-resources.mjs';

test('sync inventory reads GLOBAL skills without importing project source skills', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-story-skills-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appRoot = path.join(root, 'workspace', 'novelos');
  const projectRoot = path.join(root, 'workspace', 'current-project');
  writeSkill(path.join(appRoot, 'skills', 'project-source-management', 'SKILL.md'), 'novelos-project-source-management');
  writeSkill(path.join(projectRoot, 'skills', 'SKILL.md'), 'current-project-rules');
  writeSkill(path.join(projectRoot, 'skills', 'outline-engineering', 'SKILL.md'), 'current-project-outline');
  const inventory = inventoryStoryResources({ appRoot, projectRoot });
  assert.deepEqual(inventory.skills.map(({ domain, scope, sourceRef }) => ({ domain, scope, sourceRef })), [
    { domain: 'STORY', scope: 'GLOBAL', sourceRef: '@novelos/skills/project-source-management/SKILL.md' },
  ]);
});

test('loads skill.index.json into cloud retrieval metadata and source versioning', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-story-skill-index-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appRoot = path.join(root, 'novelos');
  const projectRoot = path.join(root, 'story-project');
  const skillRoot = path.join(appRoot, 'skills', 'genre-xianxia-vi');
  writeSkill(path.join(skillRoot, 'SKILL.md'), 'genre-xianxia-vi');
  writeSkillIndex(skillRoot, ['xianxia']);
  const first = inventoryStoryResources({ appRoot, projectRoot }).skills[0];
  assert.equal(first.category, 'writing-genre');
  assert.equal(first.priority, 86);
  assert.deepEqual(first.retrievalJson.indexing.languages, ['vi']);
  assert.deepEqual(first.retrievalJson.indexing.genres, ['xianxia']);
  assert.equal(first.sourceRef, '@novelos/skills/genre-xianxia-vi/SKILL.md');
  writeSkillIndex(skillRoot, ['xianxia', 'wuxia']);
  const second = inventoryStoryResources({ appRoot, projectRoot }).skills[0];
  assert.notEqual(second.sourceHash, first.sourceHash);
  assert.deepEqual(second.retrievalJson.indexing.genres, ['xianxia', 'wuxia']);
});

test('versions skill reference files alongside the main skill', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-story-skill-references-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appRoot = path.join(root, 'novelos');
  const projectRoot = path.join(root, 'story-project');
  const skillRoot = path.join(appRoot, 'skills', 'novel-writing');
  writeSkill(path.join(skillRoot, 'SKILL.md'), 'novelos-novel-writing');
  const referencePath = path.join(skillRoot, 'references', 'craft', 'scene.md');
  writeMarkdown(referencePath, '# Scene craft\nFirst version');
  const first = inventoryStoryResources({ appRoot, projectRoot }).skills[0];
  assert.deepEqual(first.referenceFiles, { 'references/craft/scene.md': '# Scene craft\nFirst version\n' });
  writeMarkdown(referencePath, '# Scene craft\nSecond version');
  const second = inventoryStoryResources({ appRoot, projectRoot }).skills[0];
  assert.notEqual(second.sourceHash, first.sourceHash);
  assert.equal(second.referenceFiles['references/craft/scene.md'], '# Scene craft\nSecond version\n');
});

test('syncs explicitly declared root-level genre reference assets with the GLOBAL skill version', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-genre-companion-files-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appRoot = path.join(root, 'novelos');
  const projectRoot = path.join(root, 'story-project');
  const skillRoot = path.join(appRoot, 'skills', 'genre-xianxia-vi');
  writeSkill(path.join(skillRoot, 'SKILL.md'), 'genre-xianxia-vi');
  fs.writeFileSync(path.join(skillRoot, 'skill.index.json'), JSON.stringify({
    schemaVersion: '1.1',
    name: 'genre-xianxia-vi',
    indexing: {
      category: 'writing-genre',
      referenceFiles: ['lexicon.yml', 'examples.md'],
    },
  }));
  writeMarkdown(path.join(skillRoot, 'lexicon.yml'), 'terms:\n  - tu luyện');
  writeMarkdown(path.join(skillRoot, 'examples.md'), '# Better\n\nUse natural Vietnamese.');
  const first = inventoryStoryResources({ appRoot, projectRoot }).skills[0];
  assert.deepEqual(first.referenceFiles, {
    'examples.md': '# Better\n\nUse natural Vietnamese.\n',
    'lexicon.yml': 'terms:\n  - tu luyện\n',
  });
  const firstHash = first.sourceHash;
  writeMarkdown(path.join(skillRoot, 'lexicon.yml'), 'terms:\n  - tu luyện\n  - linh lực');
  const second = inventoryStoryResources({ appRoot, projectRoot }).skills[0];
  assert.notEqual(second.sourceHash, firstHash);
  assert.match(second.referenceFiles['lexicon.yml'], /linh lực/u);
});

test('rejects missing or nested declared root-level skill reference assets', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-invalid-genre-reference-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appRoot = path.join(root, 'novelos');
  const projectRoot = path.join(root, 'story-project');
  const skillRoot = path.join(appRoot, 'skills', 'genre-xianxia-vi');
  writeSkill(path.join(skillRoot, 'SKILL.md'), 'genre-xianxia-vi');
  fs.writeFileSync(path.join(skillRoot, 'skill.index.json'), JSON.stringify({
    name: 'genre-xianxia-vi',
    indexing: { category: 'writing-genre', referenceFiles: ['../private.yml'] },
  }));
  assert.throws(
    () => inventoryStoryResources({ appRoot, projectRoot }),
    /INVALID_SKILL_REFERENCE_FILE/u,
  );
});

test('graph skill sync selects only three existing reviewed global owners', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-graph-skill-sync-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appRoot = path.join(root, 'novelos');
  const projectRoot = path.join(root, 'story-project');
  for (const name of [
    'novelos-graph-node-modeling',
    'novelos-graph-edge-modeling',
    'novelos-graph-integrity-audit',
  ]) {
    const skillDirectory = path.join(appRoot, 'skills', name);
    writeSkill(path.join(skillDirectory, 'SKILL.md'), name);
    fs.writeFileSync(path.join(skillDirectory, 'skill.index.json'), JSON.stringify({
      name, version: 1, indexing: { category: 'CONTINUITY' },
    }));
  }
  writeSkill(path.join(projectRoot, 'skills', 'project-only', 'SKILL.md'), 'project-only');
  const inventory = inventoryStoryResources({ appRoot, projectRoot });
  const selected = selectGlobalSkillsForSync(inventory, [
    'novelos-graph-node-modeling',
    'novelos-graph-edge-modeling',
    'novelos-graph-integrity-audit',
  ]);
  assert.equal(selected.length, 3);
  assert.ok(selected.every((row) => row.scope === 'GLOBAL' && row.domain === 'STORY'));
  assert.throws(
    () => selectGlobalSkillsForSync(inventory, ['project-only']),
    /SYNC_GLOBAL_SKILL_NOT_FOUND/u,
  );
  const dryRun = await runResourceSync({ appRoot, graphSkillsOnly: true, dryRun: true });
  assert.deepEqual(dryRun.skills.map((row) => row.name).sort(),
    selected.map((row) => row.name).sort());
  assert.equal(dryRun.graphSkillsOnly, true);
  assert.equal(dryRun.dryRun, true);
});

test('repairs only required GLOBAL chapter skills without touching project data', async (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-chapter-skill-sync-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appRoot = path.join(root, 'novelos');
  for (const name of CHAPTER_SKILL_SLUGS) {
    writeSkill(path.join(appRoot, 'skills', name, 'SKILL.md'), name);
  }
  const result = await runResourceSync({ appRoot, chapterSkillsOnly: true, dryRun: true });
  assert.equal(result.chapterSkillsOnly, true);
  assert.deepEqual(result.skills.map((row) => row.name).sort(), [...CHAPTER_SKILL_SLUGS].sort());
  assert.ok(result.skills.every((row) =>
    row.scope === 'GLOBAL' && row.sourceRef.startsWith('@novelos/skills/')));
  await assert.rejects(
    runResourceSync({ appRoot, chapterSkillsOnly: true, dryRun: false }),
    /SYNC_GLOBAL_SKILLS_PROJECT_ID_REQUIRED/u,
  );
  await assert.rejects(
    runResourceSync({ appRoot, chapterSkillsOnly: true, graphSkillsOnly: true, dryRun: true }),
    /SYNC_GLOBAL_SKILL_MODE_CONFLICT/u,
  );
});

test('selects named GLOBAL skills without syncing unrelated resources', async (t) => {
  assert.deepEqual(parseGlobalSkillSelection(['--global-skills=novelos-reverse-story-engineering']), ['novelos-reverse-story-engineering']);
  assert.throws(() => parseGlobalSkillSelection(['--global-skills']), /SYNC_GLOBAL_SKILL_SELECTION_INVALID/u);
  assert.throws(() => parseGlobalSkillSelection(['--global-skills=']), /SYNC_GLOBAL_SKILL_SELECTION_INVALID/u);
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-selected-skill-sync-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appRoot = path.join(root, 'novelos');
  for (const name of ['novelos-novel-writing', 'novelos-reverse-story-engineering']) {
    writeSkill(path.join(appRoot, 'skills', name, 'SKILL.md'), name);
  }
  const selected = await runResourceSync({
    appRoot,
    globalSkillSlugs: ['novelos-reverse-story-engineering'],
    dryRun: true,
  });
  assert.deepEqual(selected.skills.map((skill) => skill.name), [
    'novelos-reverse-story-engineering',
  ]);
  assert.equal(selected.dryRun, true);
  await assert.rejects(
    runResourceSync({ appRoot, globalSkillSlugs: ['missing-skill'], dryRun: true }),
    /SYNC_GLOBAL_SKILL_NOT_FOUND/u,
  );
  await assert.rejects(
    runResourceSync({ appRoot, globalSkillSlugs: ['novelos-reverse-story-engineering'], dryRun: false }),
    /SYNC_GLOBAL_SKILLS_PROJECT_ID_REQUIRED/u,
  );
  await assert.rejects(
    runResourceSync({ appRoot, globalSkillSlugs: ['novelos-reverse-story-engineering'], chapterSkillsOnly: true, dryRun: true }),
    /SYNC_GLOBAL_SKILL_MODE_CONFLICT/u,
  );
});

test('inventories global and project motifs in separate scopes', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-story-motifs-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appRoot = path.join(root, 'novelos');
  const projectRoot = path.join(root, 'demo-story');
  writeMarkdown(path.join(appRoot, 'skills', 'global-motif-bank.md'), '# Motifs\n\n## A. Global\n\n### 1. Global motif\n\nA reusable global motif with enough descriptive content to be indexed.');
  writeMarkdown(path.join(projectRoot, 'skills', 'thien-dao-motif-bank.md'), '# Project motifs\n\n## A. Demo Story\n\n### 1. Project motif\n\nA Demo Story specific motif with enough descriptive content to be indexed.');
  const motifs = inventoryStoryResources({ appRoot, projectRoot }).motifs;
  assert.deepEqual(motifs.map(({ scope, sourceRef }) => ({ scope, sourceRef })), [
    { scope: 'GLOBAL', sourceRef: '@novelos/skills/global-motif-bank.md' },
    { scope: 'PROJECT', sourceRef: 'skills/thien-dao-motif-bank.md' },
  ]);
});

test('inventories style resources, separates project gold samples and indexes their front matter', (t) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'novelos-story-style-library-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const appRoot = path.join(root, 'novelos');
  const projectRoot = path.join(root, 'story-project');
  writeMarkdown(path.join(projectRoot, 'writing-profile', 'voice', 'restrained.md'), '# Tiết chế\n\n**Resource kind:** `STYLE_PROFILE`\n**Applicable contexts:** `dialogue, interiority`\n\nGiữ câu văn kín và chắc.');
  writeMarkdown(path.join(appRoot, 'skills', 'novel-writing', 'references', 'craft', 'immortal-sect-scenery.md'), '# Tiên môn sơn cảnh\n\n**Applicable contexts:** `sect, mountain, establishing-shot`\n\nDùng địa hình và dấu vết sinh hoạt để dựng cảnh.');
  writeMarkdown(path.join(projectRoot, 'writing-profile', 'examples', 'gold', 'V-COM-001.md'), [
    '---',
    'id: V-COM-001',
    'scene_class: "combat"',
    'scene_type: "spell_duel_counterplay"',
    'search_terms: ["đấu pháp trong rừng", "công thủ pháp thuật"]',
    'facets: [combat, counterplay, forest]',
    'use_when: [combat, duel]',
    '---',
    '',
    '# Đấu pháp trong rừng',
    '',
    'Một đoạn mẫu dùng địa hình để buộc hai bên đổi cách công thủ.',
  ].join('\n'));
  writeMarkdown(path.join(projectRoot, 'ideas', 'items', 'IDEA-0001_scene-turn.md'), '# IDEA-0001 — Cú chuyển trong cảnh\n\n**Idea ID:** `IDEA-0001`\n**Status:** `CANDIDATE`\n**Type:** `SCENE`\n**Creative scope:** `SCENE`\n\n## Tóm tắt\n\nMột lựa chọn nhỏ làm đổi thế đối thoại.');
  const inventory = inventoryStoryResources({ appRoot, projectRoot });
  assert.equal(inventory.ideas[0].creativeScope, 'SCENE');
  const sample = inventory.styles.find((row) => row.sourceRef === 'writing-profile/examples/gold/V-COM-001.md');
  assert.ok(sample);
  assert.equal(sample.resourceKind, 'SCENE_DESCRIPTION');
  assert.equal(sample.taxonomyKey, 'scene.combat.general');
  assert.deepEqual(sample.indexTerms, ['đấu pháp trong rừng', 'công thủ pháp thuật', 'combat', 'spell_duel_counterplay']);
  assert.deepEqual(sample.facetKeys, ['combat', 'counterplay', 'forest']);
  assert.deepEqual(sample.applicableContexts, ['combat', 'duel']);
  assert.ok(inventory.styles.some((row) =>
    row.resourceKind === 'STYLE_PROFILE' && row.sourceRef === 'writing-profile/voice/restrained.md'));
});
test('flags absent, DEPRECATED, and stale-hash GLOBAL chapter skills without trusting list page 1', () => {
  const expectedSkills = [
    { slug: 'novelos-scene-beat-planning', sourceHash: 'a' },
    { slug: 'novelos-fiction-critic', sourceHash: 'b' },
    { slug: 'novelos-writing-evaluation-memory', sourceHash: 'c' },
  ];
  const activeRows = [
    { slug: 'novelos-scene-beat-planning', status: 'ACTIVE', source_hash: 'a' },
    { slug: 'novelos-fiction-critic', status: 'DEPRECATED', source_hash: 'b' },
    { slug: 'novelos-writing-evaluation-memory', status: 'ACTIVE', source_hash: 'stale' },
  ];
  assert.deepEqual(missingGlobalSkillSources(expectedSkills, activeRows), [
    'novelos-fiction-critic', 'novelos-writing-evaluation-memory',
  ]);
  assert.deepEqual(missingGlobalSkillSources(expectedSkills, [
    { slug: 'novelos-scene-beat-planning', status: 'ACTIVE', source_hash: 'a' },
    { slug: 'novelos-fiction-critic', status: 'ACTIVE', source_hash: 'b' },
    { slug: 'novelos-writing-evaluation-memory', status: 'ACTIVE', source_hash: 'c' },
  ]), []);
});

function writeSkill(filePath, name) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `---\nname: ${name}\ndescription: Story workflow skill.\n---\n\n# ${name}\n`);
}

function writeSkillIndex(skillRoot, genres) {
  fs.writeFileSync(path.join(skillRoot, 'skill.index.json'), `${JSON.stringify({
    schemaVersion: '1.1', name: 'genre-xianxia-vi', version: 1, status: 'ACTIVE',
    indexing: { category: 'writing-genre', priority: 86, languages: ['vi'], genres, runtimeStages: ['writer', 'critic', 'reviser'], requires: ['novelos-vietnamese-prose-core'], conflictsWith: [], canModifyProse: true, canModifyCanon: false, canCommitState: false },
  }, null, 2)}\n`);
}

function writeMarkdown(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${content}\n`);
}
