#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import {
  createSupabaseClient,
  ensureProject,
  frontmatter,
  headingTitle,
  isMainModule,
  loadStoryScriptEnv,
  parseCommonArgs,
  sha256,
  slugify,
  STORY_SCRIPT_DIR,
  stripFrontmatter,
  toSourceRef,
  walkMarkdown,
} from './story-sync-utils.mjs';
import {
  parseIdeaResource,
  parseMotifResources,
  parseStyleResource,
} from './story-resource-parser.mjs';

function skillCategory(slug) {
  if (slug.includes('outline')) return 'CHAPTER_OUTLINE';
  if (slug.includes('writing')) return 'CHAPTER_WRITING';
  if (slug.includes('strategy')) return 'IDEATION';
  return 'STYLE';
}

function novelOsAppRoot(options) {
  return path.resolve(
    options.appRoot ||
      process.env.NOVEL_OS_APP_ROOT ||
      path.resolve(STORY_SCRIPT_DIR, '../../..'),
  );
}

function readSkillIndex(absolutePath, slug) {
  const indexPath = path.join(path.dirname(absolutePath), 'skill.index.json');
  if (!fs.existsSync(indexPath)) {
    const category = skillCategory(slug);
    return {
      category, priority: 0, raw: '',
      retrievalJson: { schemaVersion: '1.0', name: slug, indexing: { category } },
      updatedAt: fs.statSync(absolutePath).mtime,
    };
  }

  const raw = fs.readFileSync(indexPath, 'utf8');
  let retrievalJson;
  try {
    retrievalJson = JSON.parse(raw);
  } catch (error) {
    throw new Error(`INVALID_SKILL_INDEX_JSON: ${indexPath}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (!retrievalJson || typeof retrievalJson !== 'object' || retrievalJson.name !== slug || !retrievalJson.indexing || typeof retrievalJson.indexing !== 'object') {
    throw new Error(`INVALID_SKILL_INDEX_CONTRACT: ${indexPath}`);
  }
  const category = typeof retrievalJson.indexing.category === 'string' ? retrievalJson.indexing.category : skillCategory(slug);
  const indexedPriority = Number(retrievalJson.indexing.priority);
  return { category, priority: Number.isFinite(indexedPriority) ? indexedPriority : 0, raw, retrievalJson, updatedAt: fs.statSync(indexPath).mtime };
}

function inventorySkills(options) {
  // PROJECT skills live in story_skills and are versioned through the API.
  const appRoot = novelOsAppRoot(options);
  const globalRoot = path.join(appRoot, 'skills');
  return walkMarkdown(globalRoot)
    .filter((file) => path.basename(file) === 'SKILL.md')
    .map((absolutePath) => {
      const content = fs.readFileSync(absolutePath, 'utf8');
      const metadata = frontmatter(content);
      const sourceRef = `@novelos/${toSourceRef(appRoot, absolutePath)}`;
      const slug = slugify(metadata.name || path.basename(path.dirname(absolutePath)));
      const index = readSkillIndex(absolutePath, slug);
      const skillRoot = path.dirname(absolutePath);
      const referenceRoot = path.join(skillRoot, 'references');
      const markdownReferences = walkMarkdown(referenceRoot)
        .filter((file) => path.extname(file).toLowerCase() === '.md')
        .map((file) => [`references/${toSourceRef(referenceRoot, file)}`, fs.readFileSync(file, 'utf8')]);
      const companionReferences = (index.retrievalJson.indexing.referenceFiles ?? []).map((name) => {
        if (
          typeof name !== 'string' ||
          !/^[a-z0-9][a-z0-9._-]*\.(?:md|ya?ml)$/iu.test(name) ||
          name.toLowerCase() === 'skill.md'
        ) {
          throw new Error(`INVALID_SKILL_REFERENCE_FILE: ${slug}/${String(name)}`);
        }
        const file = path.join(skillRoot, name);
        if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
          throw new Error(`MISSING_SKILL_REFERENCE_FILE: ${slug}/${name}`);
        }
        return [name, fs.readFileSync(file, 'utf8')];
      });
      const referenceFiles = Object.fromEntries(
        [...markdownReferences, ...companionReferences]
          .sort(([left], [right]) => left.localeCompare(right)),
      );
      const sourceUpdatedAt = new Date(Math.max(
        fs.statSync(absolutePath).mtimeMs,
        index.updatedAt.getTime(),
        ...Object.keys(referenceFiles).map((relative) => fs.statSync(path.join(skillRoot, relative)).mtimeMs),
      ));
      return {
        scope: 'GLOBAL', sourceRef, sourceHash: sha256(`${content}\n--- skill.index.json ---\n${index.raw}${Object.keys(referenceFiles).length ? `\n--- references ---\n${JSON.stringify(referenceFiles)}` : ''}`),
        sourceUpdatedAt: sourceUpdatedAt.toISOString(), slug,
        name: metadata.name || headingTitle(content, slug), description: metadata.description || '',
        domain: 'STORY', category: index.category, instructionMd: stripFrontmatter(content),
        referenceFiles, retrievalJson: index.retrievalJson, tags: [index.category.toLowerCase(), slug], priority: index.priority,
      };
    });
}

function inventoryIdeas(options) {
  return walkMarkdown(path.join(options.projectRoot, 'ideas/items')).map((absolutePath) => {
    const content = fs.readFileSync(absolutePath, 'utf8');
    const sourceRef = toSourceRef(options.projectRoot, absolutePath);
    return {
      ...parseIdeaResource(content, sourceRef), sourceRef, sourceHash: sha256(content),
      sourceUpdatedAt: fs.statSync(absolutePath).mtime.toISOString(),
    };
  });
}

function inventoryMotifs(options) {
  const appRoot = novelOsAppRoot(options);
  const roots = [
    { root: path.join(appRoot, 'skills'), scope: 'GLOBAL' },
    ...(options.projectRoot ? [{ root: path.join(options.projectRoot, 'skills'), scope: 'PROJECT' }] : []),
  ];
  return roots.flatMap(({ root, scope }) =>
    walkMarkdown(root)
      .filter((file) => /motif/iu.test(path.basename(file)))
      .flatMap((absolutePath) => {
        const content = fs.readFileSync(absolutePath, 'utf8');
        const sourceRef = scope === 'PROJECT'
          ? toSourceRef(options.projectRoot, absolutePath)
          : `@novelos/${toSourceRef(appRoot, absolutePath)}`;
        const sourceUpdatedAt = fs.statSync(absolutePath).mtime.toISOString();
        return parseMotifResources(content, sourceRef).map((entry) => ({
          ...entry, scope, sourceRef,
          sourceHash: sha256(`${entry.name}\n${entry.descriptionMd}`), sourceUpdatedAt,
        }));
      }),
  );
}

function inventoryStyles(options) {
  const appRoot = novelOsAppRoot(options);
  const globalCraftRoot = path.join(appRoot, 'skills', 'novel-writing', 'references');
  const globalFiles = walkMarkdown(globalCraftRoot).filter((file) => {
    const relative = toSourceRef(globalCraftRoot, file);
    return relative.startsWith('craft/') || relative === 'xianxia-scene-description.md';
  });
  const projectWritingProfileRoot = options.projectRoot
    ? path.join(options.projectRoot, 'writing-profile')
    : null;
  const projectFiles = projectWritingProfileRoot ? walkMarkdown(projectWritingProfileRoot) : [];
  return [
    ...globalFiles.map((absolutePath) => ({ absolutePath, sourceRef: `@novelos/${toSourceRef(appRoot, absolutePath)}`, projectScope: false, resourceKind: 'SCENE_DESCRIPTION' })),
    ...projectFiles.map((absolutePath) => {
      const relative = toSourceRef(projectWritingProfileRoot, absolutePath);
      // Gold and contrast examples are reusable craft references, never the
      // project's primary narrator voice. Keep actual voice/profile documents
      // in STYLE_PROFILE so they remain separately selectable.
      const isSample = relative.startsWith('examples/');
      return {
        absolutePath,
        sourceRef: toSourceRef(options.projectRoot, absolutePath),
        projectScope: true,
        resourceKind: isSample ? 'SCENE_DESCRIPTION' : 'STYLE_PROFILE',
      };
    }),
  ].map((row) => {
    const content = fs.readFileSync(row.absolutePath, 'utf8');
    return {
      ...parseStyleResource(content, row.sourceRef, row.resourceKind),
      scope: row.projectScope ? 'PROJECT' : 'GLOBAL', sourceRef: row.sourceRef,
      // Include the classification so a reclassified file is re-synced even
      // when its content is unchanged.
      sourceHash: sha256(`${row.resourceKind}\n${content}`), sourceUpdatedAt: fs.statSync(row.absolutePath).mtime.toISOString(),
    };
  });
}

export function inventoryStoryResources(options) {
  return { skills: inventorySkills(options), ideas: inventoryIdeas(options), motifs: inventoryMotifs(options), styles: inventoryStyles(options) };
}

// GLOBAL resources only (skills, motifs, scene-craft styles shipped with the
// NovelOS app). Needs no story project, so deploys can run it unattended.
export function inventoryGlobalResources(options) {
  const globalOptions = { ...options, projectRoot: null };
  return {
    skills: inventorySkills(globalOptions),
    motifs: inventoryMotifs(globalOptions).filter((row) => row.scope === 'GLOBAL'),
    styles: inventoryStyles(globalOptions).filter((row) => row.scope === 'GLOBAL'),
  };
}

export async function runGlobalResourceSync(options) {
  const inventory = inventoryGlobalResources(options);
  if (options.dryRun) {
    return {
      dryRun: true, globalOnly: true,
      counts: Object.fromEntries(Object.entries(inventory).map(([key, rows]) => [key, rows.length])),
    };
  }
  const client = await createSupabaseClient();
  const report = { skills: [], motifs: [], styles: [] };
  const failures = [];
  // One failing resource must not stop every resource after it from syncing.
  const attempt = async (rows, sourceRef, sync) => {
    try {
      rows.push({ sourceRef, status: await sync() });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      rows.push({ sourceRef, status: 'failed', error: message });
      failures.push({ sourceRef, error: message });
    }
  };
  for (const skill of inventory.skills) await attempt(report.skills, skill.sourceRef, () => syncSkill(client, skill));
  for (const motif of inventory.motifs) await attempt(report.motifs, motif.sourceRef, () => syncMotif(client, null, motif));
  for (const style of inventory.styles) await attempt(report.styles, style.sourceRef, () => syncStyle(client, null, style));
  const summary = Object.fromEntries(Object.entries(report).map(([key, rows]) => [
    key,
    {
      total: rows.length,
      synced: rows.filter((row) => row.status === 'synced').length,
      failed: rows.filter((row) => row.status === 'failed').length,
    },
  ]));
  if (failures.length) summary.failures = failures;
  return { dryRun: false, globalOnly: true, summary, report };
}

async function syncSkill(client, skill) {
  const query = client.from('story_skills').select('id,version,source_hash,status')
    .eq('slug', skill.slug).is('project_id', null).is('owner_user_id', null);
  const latest = await query.order('version', { ascending: false }).limit(1).maybeSingle();
  if (latest.error) throw new Error(latest.error.message);
  // A matching hash is not enough: a deprecated or archived latest version
  // must not make required GLOBAL chapter skills appear "successfully synced".
  if (latest.data?.source_hash === skill.sourceHash && latest.data.status === 'ACTIVE') return 'skipped';

  // (project_id, slug, version) is unique with NULLS NOT DISTINCT, so AUTHOR
  // rows (project_id null, owner set) share the version space with GLOBAL.
  const highest = await client.from('story_skills').select('version')
    .eq('slug', skill.slug).is('project_id', null)
    .order('version', { ascending: false }).limit(1).maybeSingle();
  if (highest.error) throw new Error(highest.error.message);
  const version = Math.max(Number(latest.data?.version || 0), Number(highest.data?.version || 0)) + 1;
  // Insert before deprecating: a failed insert must never leave the GLOBAL
  // skill with no ACTIVE version.
  const inserted = await client.from('story_skills').insert({
    project_id: null, owner_user_id: null,
    slug: skill.slug, name: skill.name, description: skill.description, domain: skill.domain, category: skill.category,
    status: 'ACTIVE', version, instruction_md: skill.instructionMd, reference_files_json: skill.referenceFiles,
    retrieval_json: skill.retrievalJson, tags: skill.tags,
    priority: skill.priority || 10, source_ref: skill.sourceRef,
    source_hash: skill.sourceHash, source_updated_at: skill.sourceUpdatedAt,
  });
  if (inserted.error) throw new Error(`${skill.slug}: ${inserted.error.message}`);
  if (latest.data && latest.data.status !== 'DEPRECATED') {
    const deprecated = await client.from('story_skills').update({ status: 'DEPRECATED' }).eq('id', latest.data.id);
    if (deprecated.error) throw new Error(deprecated.error.message);
  }
  return 'synced';
}

async function syncIdea(client, project, idea) {
  const existing = await client.from('story_ideas').select('id,source_hash').eq('project_id', project.id).eq('source_key', idea.sourceKey).maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data?.source_hash === idea.sourceHash) return 'skipped';
  const upserted = await client.from('story_ideas').upsert({
    project_id: project.id, source_key: idea.sourceKey, title: idea.title, summary: idea.summary, content_md: idea.contentMd,
    status: idea.status, creative_scope: idea.creativeScope, priority: idea.priority, tags: idea.tags, characters: idea.characters,
    locations: idea.locations, arc_refs: idea.arcRefs, theme_refs: idea.themeRefs, source: 'MARKDOWN_LIBRARY', origin: idea.origin,
    created_by_type: 'IMPORT', created_by_id: 'resource-sync', source_ref: idea.sourceRef, source_hash: idea.sourceHash,
    source_updated_at: idea.sourceUpdatedAt, metadata_json: idea.metadata,
  }, { onConflict: 'project_id,source_key' });
  if (upserted.error) throw new Error(upserted.error.message);
  return 'synced';
}

async function syncMotif(client, project, motif) {
  let query = client.from('story_motifs').select('id,source_hash').eq('source_key', motif.sourceKey);
  query = motif.scope === 'PROJECT'
    ? query.eq('project_id', project.id)
    : query.is('project_id', null).is('owner_user_id', null);
  const existing = await query.maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data?.source_hash === motif.sourceHash) return 'skipped';

  const upserted = await client.from('story_motifs').upsert({
    project_id: motif.scope === 'PROJECT' ? project.id : null, owner_user_id: null,
    source_key: motif.sourceKey, name: motif.name, summary: motif.summary, description_md: motif.descriptionMd,
    category: motif.category, status: 'ACTIVE', tags: motif.tags, applicable_contexts: motif.applicableContexts,
    avoid_contexts: motif.avoidContexts, compatible_motifs: motif.compatibleMotifs, conflicting_motifs: motif.conflictingMotifs,
    ...(motif.taxonomyKey ? { taxonomy_key: motif.taxonomyKey } : {}),
    index_terms: motif.indexTerms, facet_keys: motif.facetKeys,
    repetition_family: motif.repetitionFamily, source_ref: motif.sourceRef, source_hash: motif.sourceHash,
    source_updated_at: motif.sourceUpdatedAt, sync_deleted_at: null,
  }, { onConflict: 'owner_user_id,project_id,source_key' });
  if (upserted.error) throw new Error(upserted.error.message);
  return 'synced';
}

async function syncStyle(client, project, style) {
  let query = client.from('story_styles').select('id,source_hash').eq('source_key', style.sourceKey);
  query = style.scope === 'PROJECT'
    ? query.eq('project_id', project.id)
    : query.is('project_id', null).is('owner_user_id', null);
  const existing = await query.maybeSingle();
  if (existing.error) throw new Error(existing.error.message);
  if (existing.data?.source_hash === style.sourceHash) return 'skipped';

  const upserted = await client.from('story_styles').upsert({
    project_id: style.scope === 'PROJECT' ? project.id : null, owner_user_id: null,
    source_key: style.sourceKey, name: style.name, summary: style.summary, instruction_md: style.instructionMd,
    resource_kind: style.resourceKind, status: style.status, tags: style.tags, applicable_contexts: style.applicableContexts,
    avoid_contexts: style.avoidContexts, genre_refs: style.genreRefs, priority: style.priority + (style.scope === 'PROJECT' ? 20 : 10),
    ...(style.taxonomyKey ? { taxonomy_key: style.taxonomyKey } : {}),
    index_terms: style.indexTerms ?? [], facet_keys: style.facetKeys ?? [],
    source_ref: style.sourceRef, source_hash: style.sourceHash, source_updated_at: style.sourceUpdatedAt, sync_deleted_at: null,
  }, { onConflict: 'owner_user_id,project_id,source_key' });
  if (upserted.error) throw new Error(upserted.error.message);
  return 'synced';
}

const GRAPH_SKILL_SLUGS = Object.freeze([
  'novelos-graph-node-modeling',
  'novelos-graph-edge-modeling',
  'novelos-graph-integrity-audit',
]);

// Targeted Cloud repair for the required chapter creative stages. This does not
// import or mutate canon, outlines, graph nodes, or existing manuscripts.
export const CHAPTER_SKILL_SLUGS = Object.freeze([
  'novelos-scene-beat-planning',
  'novelos-novel-writing',
  'novelos-fiction-critic',
  'novelos-prose-editing-rewrite',
  'novelos-writing-evaluation-memory',
  'novelos-vietnamese-native-prose',
]);

export function selectGlobalSkillsForSync(inventory, requestedSlugs) {
  const slugs = [...new Set(requestedSlugs)];
  if (slugs.length === 0) throw new Error('SYNC_SKILL_SELECTION_EMPTY');
  const selected = inventory.skills.filter(
    (skill) => skill.scope === 'GLOBAL' && slugs.includes(skill.slug),
  );
  const missing = slugs.filter((slug) => !selected.some((skill) => skill.slug === slug));
  if (missing.length) throw new Error(`SYNC_GLOBAL_SKILL_NOT_FOUND: ${missing.join(', ')}`);
  return selected;
}

export function missingGlobalSkillSources(expectedSkills, activeRows) {
  return expectedSkills
    .filter((skill) => !activeRows.some((row) =>
      row.slug === skill.slug && row.status === 'ACTIVE'
      && row.source_hash === skill.sourceHash))
    .map((skill) => skill.slug);
}

export function parseGlobalSkillSelection(argv) {
  const flags = argv.filter((arg) => arg === '--global-skills' || arg.startsWith('--global-skills='));
  if (!flags.length) return undefined;
  if (flags.length !== 1 || !flags[0].startsWith('--global-skills=')) {
    throw new Error('SYNC_GLOBAL_SKILL_SELECTION_INVALID');
  }
  const slugs = flags[0].slice('--global-skills='.length).split(',').map((slug) => slug.trim());
  if (slugs.some((slug) => !/^[a-z0-9]+(?:-[a-z0-9]+)*$/u.test(slug))) {
    throw new Error('SYNC_GLOBAL_SKILL_SELECTION_INVALID');
  }
  return slugs;
}

export async function runResourceSync(options) {
  const hasGlobalSelection = options.globalSkillSlugs !== undefined;
  if (options.graphSkillsOnly || options.chapterSkillsOnly || hasGlobalSelection) {
    if ([options.graphSkillsOnly, options.chapterSkillsOnly, hasGlobalSelection].filter(Boolean).length > 1) {
      throw new Error('SYNC_GLOBAL_SKILL_MODE_CONFLICT');
    }
    const selectedSlugs = options.graphSkillsOnly
      ? GRAPH_SKILL_SLUGS : options.chapterSkillsOnly
        ? CHAPTER_SKILL_SLUGS : options.globalSkillSlugs;
    const skills = selectGlobalSkillsForSync(
      { skills: inventorySkills(options) },
      selectedSlugs,
    );
    if (options.dryRun) {
      return {
        dryRun: true, graphSkillsOnly: Boolean(options.graphSkillsOnly),
        chapterSkillsOnly: Boolean(options.chapterSkillsOnly),
        skills: skills.map(({ name, scope, sourceRef, sourceHash }) =>
          ({ name, scope, sourceRef, sourceHash })),
      };
    }
    // Always target a real project in the selected Cloud database; never
    // accidentally create a project during GLOBAL skill repair.
    if (!options.projectId) {
      throw new Error('SYNC_GLOBAL_SKILLS_PROJECT_ID_REQUIRED');
    }
    const client = await createSupabaseClient();
    const project = await ensureProject(client, options);
    const report = [];
    for (const skill of skills) {
      report.push({ name: skill.name, sourceRef: skill.sourceRef,
        status: await syncSkill(client, skill) });
    }
    // Read back exact ACTIVE GLOBAL slugs. Never use listSkills page 1 as a
    // completeness check; this catches partial writes and missing source sync.
    const verification = await client.from('story_skills')
      .select('slug,status,source_hash')
      .is('project_id', null).is('owner_user_id', null)
      .eq('domain', 'STORY').eq('status', 'ACTIVE')
      .in('slug', selectedSlugs);
    if (verification.error) throw new Error(verification.error.message);
    const missing = missingGlobalSkillSources(skills, verification.data ?? []);
    if (missing.length) throw new Error(`SYNC_GLOBAL_SKILLS_VERIFY_FAILED: ${missing.join(', ')}`);
    return {
      dryRun: false, graphSkillsOnly: Boolean(options.graphSkillsOnly),
      chapterSkillsOnly: Boolean(options.chapterSkillsOnly),
      projectId: project.id, skills: report,
      verified: true, missingGlobalSkills: [],
    };
  }

  const inventory = inventoryStoryResources(options);

  if (options.dryRun) return resourceDryRunReport(options, inventory);

  const client = await createSupabaseClient();
  const project = await ensureProject(client, options);
  const report = { skills: [], ideas: [], motifs: [], styles: [] };
  for (const skill of inventory.skills) report.skills.push({ sourceRef: skill.sourceRef, status: await syncSkill(client, skill) });
  for (const idea of inventory.ideas) report.ideas.push({ sourceRef: idea.sourceRef, status: await syncIdea(client, project, idea) });
  for (const motif of inventory.motifs) report.motifs.push({ sourceRef: motif.sourceRef, scope: motif.scope, status: await syncMotif(client, project, motif) });
  for (const style of inventory.styles) report.styles.push({ sourceRef: style.sourceRef, status: await syncStyle(client, project, style) });
  return { dryRun: false, projectId: project.id, report };
}

function resourceDryRunReport(options, inventory) {
  return {
    dryRun: true, projectRoot: options.projectRoot,
    counts: Object.fromEntries(Object.entries(inventory).map(([key, rows]) => [key, rows.length])),
    ideaStatuses: countValues(inventory.ideas, (idea) => idea.status),
    motifCategories: countValues(inventory.motifs, (motif) => motif.category),
    motifScopes: countValues(inventory.motifs, (motif) => motif.scope),
    storySkills: inventory.skills.filter((row) => row.domain === 'STORY').map((row) => row.sourceRef),
    blockedSkills: inventory.skills.filter((row) => row.domain !== 'STORY').map((row) => ({ sourceRef: row.sourceRef, domain: row.domain })),
  };
}

function countValues(items, selector) {
  return items.reduce((counts, item) => {
    const key = selector(item);
    counts[key] = (counts[key] || 0) + 1;
    return counts;
  }, {});
}

if (isMainModule(import.meta.url)) {
  loadStoryScriptEnv();
  const globalSkillSlugs = parseGlobalSkillSelection(process.argv.slice(2));
  const run = process.argv.includes('--global-only') ? runGlobalResourceSync : runResourceSync;
  run({ ...parseCommonArgs(process.argv.slice(2)),
    graphSkillsOnly: process.argv.includes('--graph-skills-only'),
    chapterSkillsOnly: process.argv.includes('--chapter-skills-only'),
    ...(globalSkillSlugs === undefined ? {} : { globalSkillSlugs }) })
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      if (report.summary?.failures?.length) process.exitCode = 1;
    })
    .catch((error) => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1; });
}
