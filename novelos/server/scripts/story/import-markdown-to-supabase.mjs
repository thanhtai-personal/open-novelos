#!/usr/bin/env node

import fs from 'node:fs';
import path from 'node:path';
import {
  classifyStoryPath,
  createSupabaseClient,
  ensureProject,
  headingTitle,
  isMainModule,
  loadStoryScriptEnv,
  parseCommonArgs,
  requireStoryProjectRoot,
  sha256,
  slugify,
  toSourceRef,
  walkMarkdown,
} from './story-sync-utils.mjs';
import {
  parseDocumentContent,
  parseEntityData,
} from './story-markdown-structure.mjs';
import {
  attachImportSourceHash,
  buildImportMetadata,
  countImportStatuses,
  dryRunImportReport,
  importVersionStatus,
} from './story-import-shape.mjs';

export function inventoryStorySources(options) {
  requireStoryProjectRoot(options);
  const roots = ['canon', 'characters', 'worlds', 'writing-profile', 'manuscript'];
  return roots
    .flatMap((folder) => walkMarkdown(path.join(options.projectRoot, folder)))
    .flatMap((absolutePath) => {
      const sourceRef = toSourceRef(options.projectRoot, absolutePath);
      const content = fs.readFileSync(absolutePath, 'utf8');
      const classification = classifyStoryPath(sourceRef, content);
      if (!classification || /\/README\.md$/i.test(`/${sourceRef}`)) return [];

      const sourceHash = sha256(content);
      const title = headingTitle(content, path.basename(sourceRef, '.md'));
      const slug = slugify(sourceRef.replace(/\.md$/i, ''));
      const structured =
        classification.kind === 'ENTITY'
          ? parseEntityData(content, classification, sourceRef, title)
          : parseDocumentContent(content, classification, sourceRef, title);
      attachImportSourceHash(structured, classification.kind, sourceHash);

      return [
        {
          absolutePath,
          sourceRef,
          classification,
          content,
          sourceHash,
          title,
          slug,
          structured,
          metadata: buildImportMetadata(
            sourceRef,
            sourceHash,
            classification,
            structured,
          ),
        },
      ];
    });
}

async function importDocument(client, project, item) {
  const existing = await client
    .from('story_documents')
    .select('id,current_active_version_id,metadata_json')
    .eq('project_id', project.id)
    .eq('document_type', item.classification.type)
    .eq('slug', item.slug)
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message);

  let document = existing.data;
  if (!document) {
    const inserted = await client
      .from('story_documents')
      .insert({
        project_id: project.id,
        document_type: item.classification.type,
        slug: item.slug,
        title: item.title,
        metadata_json: item.metadata,
      })
      .select('id,current_active_version_id,metadata_json')
      .single();
    if (inserted.error) throw new Error(inserted.error.message);
    document = inserted.data;
  }

  if (await hasDocumentSourceHash(client, document.id, item.sourceHash)) {
    return 'skipped';
  }

  const versionNumber = await nextVersionNumber(
    client,
    'story_document_versions',
    'document_id',
    document.id,
  );
  const status = importVersionStatus(
    item.classification.status,
    document.current_active_version_id,
  );
  const version = await client
    .from('story_document_versions')
    .insert({
      document_id: document.id,
      version_number: versionNumber,
      status,
      content_md: item.content,
      content_json: item.structured,
      base_version_id: document.current_active_version_id,
      knowledge_version: project.active_knowledge_version,
      created_by_type: 'IMPORT',
      created_by_id: 'markdown-import',
      change_summary: `Imported structured source from ${item.sourceRef}`,
    })
    .select('id')
    .single();
  if (version.error) throw new Error(version.error.message);

  const update = await client
    .from('story_documents')
    .update({
      title: item.title,
      ...(status === 'APPROVED'
        ? { current_active_version_id: version.data.id }
        : status === 'SUPERSEDED' && document.current_active_version_id
          ? { current_active_version_id: null }
          : {}),
      metadata_json: item.metadata,
    })
    .eq('id', document.id);
  if (update.error) throw new Error(update.error.message);

  if (status === 'PENDING_REVIEW') {
    await createReview(client, project.id, item, document.id, version.data.id);
  }
  if (status === 'APPROVED') return 'activated';
  if (status === 'SUPERSEDED' && document.current_active_version_id) return 'deactivated';
  return status.toLowerCase();
}

async function importEntity(client, project, item) {
  const existing = await client
    .from('story_entities')
    .select('id,active_version_id,metadata_json')
    .eq('project_id', project.id)
    .eq('entity_type', item.classification.type)
    .eq('slug', item.slug)
    .maybeSingle();
  if (existing.error) throw new Error(existing.error.message);

  let entity = existing.data;
  if (!entity) {
    const inserted = await client
      .from('story_entities')
      .insert({
        project_id: project.id,
        entity_type: item.classification.type,
        canonical_name: item.structured.name || item.title,
        slug: item.slug,
        metadata_json: item.metadata,
      })
      .select('id,active_version_id,metadata_json')
      .single();
    if (inserted.error) throw new Error(inserted.error.message);
    entity = inserted.data;
  }

  if (await hasEntitySourceHash(client, entity.id, item.sourceHash)) {
    return 'skipped';
  }

  const versionNumber = await nextVersionNumber(
    client,
    'story_entity_versions',
    'entity_id',
    entity.id,
  );
  const status = importVersionStatus(
    item.classification.status,
    entity.active_version_id,
  );
  const version = await client
    .from('story_entity_versions')
    .insert({
      entity_id: entity.id,
      version_number: versionNumber,
      status,
      content_md: item.content,
      data_json: item.structured,
      base_version_id: entity.active_version_id,
      knowledge_version: project.active_knowledge_version,
      created_by_type: 'IMPORT',
      created_by_id: 'markdown-import',
      change_summary: `Imported structured source from ${item.sourceRef}`,
    })
    .select('id')
    .single();
  if (version.error) throw new Error(version.error.message);

  const update = await client
    .from('story_entities')
    .update({
      canonical_name: item.structured.name || item.title,
      ...(status === 'APPROVED'
        ? { active_version_id: version.data.id }
        : status === 'SUPERSEDED' && entity.active_version_id
          ? { active_version_id: null }
          : {}),
      metadata_json: item.metadata,
    })
    .eq('id', entity.id);
  if (update.error) throw new Error(update.error.message);

  if (status === 'PENDING_REVIEW') {
    await createReview(client, project.id, item, entity.id, version.data.id);
  }
  if (status === 'APPROVED') return 'activated';
  if (status === 'SUPERSEDED' && entity.active_version_id) return 'deactivated';
  return status.toLowerCase();
}

export async function runImport(options) {
  const items = inventoryStorySources(options);
  if (options.dryRun) return dryRunImportReport(options, items);

  const client = await createSupabaseClient();
  const project = await ensureProject(client, options);
  const report = [];
  let activeChanges = 0;

  for (const item of items) {
    try {
      const status =
        item.classification.kind === 'ENTITY'
          ? await importEntity(client, project, item)
          : await importDocument(client, project, item);
      if (['activated', 'deactivated'].includes(status)) activeChanges += 1;
      report.push({ sourceRef: item.sourceRef, status });
    } catch (error) {
      report.push({
        sourceRef: item.sourceRef,
        status: 'failed',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  if (activeChanges > 0) {
    const issued = await client.rpc('issue_story_knowledge_version', {
      p_project_id: project.id,
      p_reason: `markdown-import:${activeChanges}`,
    });
    if (issued.error) throw new Error(issued.error.message);
  }

  return {
    dryRun: false,
    projectId: project.id,
    counts: countImportStatuses(report),
    items: report,
  };
}

async function hasDocumentSourceHash(client, documentId, sourceHash) {
  const result = await client
    .from('story_document_versions')
    .select('content_json,status')
    .eq('document_id', documentId)
    .order('version_number', { ascending: false })
    .limit(10);
  if (result.error) throw new Error(result.error.message);
  return (result.data || []).some(
    (row) =>
      row.content_json?.source?.hash === sourceHash &&
      row.status !== 'REJECTED',
  );
}

async function hasEntitySourceHash(client, entityId, sourceHash) {
  const result = await client
    .from('story_entity_versions')
    .select('data_json,status')
    .eq('entity_id', entityId)
    .order('version_number', { ascending: false })
    .limit(10);
  if (result.error) throw new Error(result.error.message);
  return (result.data || []).some(
    (row) =>
      row.data_json?._source?.hash === sourceHash &&
      row.status !== 'REJECTED',
  );
}

async function nextVersionNumber(client, table, foreignKey, targetId) {
  const latest = await client
    .from(table)
    .select('version_number')
    .eq(foreignKey, targetId)
    .order('version_number', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest.error) throw new Error(latest.error.message);
  return Number(latest.data?.version_number || 0) + 1;
}

async function createReview(client, projectId, item, targetId, versionId) {
  const targetType = item.classification.kind === 'ENTITY' ? 'ENTITY' : 'DOCUMENT';
  const review = await client.from('review_items').insert({
    project_id: projectId,
    target_type: targetType,
    target_id: targetId,
    target_version_id: versionId,
    review_type: reviewType(item),
    status: 'PENDING_REVIEW',
    title: item.title,
    summary: `Structured Markdown source changed: ${item.sourceRef}`,
    created_by_type: 'IMPORT',
    created_by_id: 'markdown-import',
  });
  if (review.error) throw new Error(review.error.message);
}

function reviewType(item) {
  if (item.classification.kind === 'ENTITY') {
    if (item.classification.type === 'CHARACTER') return 'CHARACTER_PROPOSAL';
    return 'WORLD_PROPOSAL';
  }
  if (item.classification.type.includes('OUTLINE')) return 'OUTLINE_PROPOSAL';
  if (item.classification.type === 'CHAPTER') return 'CHAPTER_DRAFT';
  return 'CANON_PROPOSAL';
}

if (isMainModule(import.meta.url)) {
  loadStoryScriptEnv();
  const options = parseCommonArgs(process.argv.slice(2));
  runImport(options)
    .then((report) => {
      console.log(JSON.stringify(report, null, 2));
      if (report.counts.failed) process.exitCode = 1;
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.message : String(error));
      process.exitCode = 1;
    });
}
