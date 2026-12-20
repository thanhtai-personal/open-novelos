import { ConflictException, Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { workspaceSyncDatabaseError } from '@server/root/modules/workspace-sync/workspace-sync-error.util';

type IdeaRow = {
  id: string;
  sync_id: string;
  sync_revision: number;
  sync_deleted_at: string | null;
  source_key: string | null;
  title: string;
  summary: string;
  content_md: string;
  status: string;
  creative_scope: string;
  source_ref: string | null;
  metadata_json: Record<string, unknown>;
};

type MotifRow = {
  id: string;
  project_id: string | null;
  sync_id: string;
  sync_revision: number;
  sync_deleted_at: string | null;
  source_key: string | null;
  name: string;
  summary: string;
  description_md: string;
  category: string;
  status: string;
  source_ref: string | null;
};

@Injectable()
export class WorkspaceResourcesDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async listIdeas(projectId: string): Promise<IdeaRow[]> {
    const client = this.supabase.createServiceRoleClient();
    const rows: IdeaRow[] = [];
    for (let offset = 0; ; offset += 500) {
      const result = await client
        .from('story_ideas')
        .select(
          'id,sync_id,sync_revision,sync_deleted_at,source_key,title,summary,content_md,status,creative_scope,source_ref,metadata_json',
        )
        .eq('project_id', projectId)
        .range(offset, offset + 499);
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      const page = (result.data ?? []) as IdeaRow[];
      rows.push(...page);
      if (page.length < 500) break;
    }
    return rows;
  }

  async listMotifs(projectId: string): Promise<MotifRow[]> {
    const client = this.supabase.createServiceRoleClient();
    const rows: MotifRow[] = [];
    for (let offset = 0; ; offset += 500) {
      const result = await client
        .from('story_motifs')
        .select(
          'id,project_id,sync_id,sync_revision,sync_deleted_at,source_key,name,summary,description_md,category,status,source_ref',
        )
        .eq('project_id', projectId)
        .range(offset, offset + 499);
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      const page = (result.data ?? []) as MotifRow[];
      rows.push(...page);
      if (page.length < 500) break;
    }
    return rows;
  }

  async syncIdea(input: {
    projectId: string;
    authorId: string;
    syncId: string;
    title: string;
    sourceRef: string;
    status: string;
    contentMd: string;
    contentJson: Record<string, unknown> | null;
    expectedRevision?: number;
  }) {
    const client = this.supabase.createServiceRoleClient();
    let existing = await client
      .from('story_ideas')
      .select('id,sync_revision')
      .eq('project_id', input.projectId)
      .eq('sync_id', input.syncId)
      .maybeSingle<{ id: string; sync_revision: number }>();
    if (existing.error) throw workspaceSyncDatabaseError(existing.error);
    const metadata = input.contentJson ?? {};
    const sourceKey = canonicalSourceKey(metadata, input.sourceRef);
    let matchedCanonicalIdentity = false;
    if (!existing.data) {
      existing = await client
        .from('story_ideas')
        .select('id,sync_revision')
        .eq('project_id', input.projectId)
        .eq('source_key', sourceKey)
        .maybeSingle<{ id: string; sync_revision: number }>();
      if (existing.error) throw workspaceSyncDatabaseError(existing.error);
      matchedCanonicalIdentity = Boolean(existing.data);
    }
    // A stable author-controlled ID may adopt a row created by the resource importer.
    // Transport matches still require the preview revision as before.
    if (!matchedCanonicalIdentity || input.expectedRevision !== undefined) {
      assertRevision(existing.data?.sync_revision, input.expectedRevision);
    }

    const mutation = ideaMutation(input, metadata, sourceKey);
    if (existing.data) {
      let update = client
        .from('story_ideas')
        .update(mutation)
        .eq('id', existing.data.id);
      if (input.expectedRevision !== undefined) {
        update = update.eq('sync_revision', input.expectedRevision);
      }
      const updated = await update.select('id,sync_revision').maybeSingle();
      if (updated.error) throw workspaceSyncDatabaseError(updated.error);
      if (!updated.data) throwSyncConflict();
      return updated.data as Record<string, unknown>;
    }

    const inserted = await client
      .from('story_ideas')
      .insert({
        project_id: input.projectId,
        ...mutation,
        created_by_type: 'AUTHOR',
        created_by_id: input.authorId,
      })
      .select('id,sync_revision')
      .single();
    if (inserted.error) throw workspaceSyncDatabaseError(inserted.error);
    return inserted.data as Record<string, unknown>;
  }

  async syncMotif(input: {
    projectId: string;
    authorId: string;
    syncId: string;
    title: string;
    sourceRef: string;
    status: string;
    contentMd: string;
    contentJson: Record<string, unknown> | null;
    expectedRevision?: number;
  }) {
    const client = this.supabase.createServiceRoleClient();
    let existing = await client
      .from('story_motifs')
      .select('id,sync_revision')
      .eq('project_id', input.projectId)
      .eq('sync_id', input.syncId)
      .maybeSingle<{ id: string; sync_revision: number }>();
    if (existing.error) throw workspaceSyncDatabaseError(existing.error);
    const category =
      typeof input.contentJson?.category === 'string'
        ? input.contentJson.category
        : 'GENERAL';
    const sourceKey = canonicalSourceKey(
      input.contentJson ?? {},
      input.sourceRef,
    );
    const motifFields = motifMetadata(input.contentJson ?? {});
    let matchedCanonicalIdentity = false;
    if (!existing.data) {
      existing = await client
        .from('story_motifs')
        .select('id,sync_revision')
        .eq('project_id', input.projectId)
        .eq('source_key', sourceKey)
        .maybeSingle<{ id: string; sync_revision: number }>();
      if (existing.error) throw workspaceSyncDatabaseError(existing.error);
      matchedCanonicalIdentity = Boolean(existing.data);
    }
    if (!matchedCanonicalIdentity || input.expectedRevision !== undefined) {
      assertRevision(existing.data?.sync_revision, input.expectedRevision);
    }

    if (existing.data) {
      let update = client
        .from('story_motifs')
        .update({
          sync_id: input.syncId,
          source_key: sourceKey,
          name: input.title,
          summary: summaryFromContent(input.contentMd),
          description_md: input.contentMd,
          category,
          ...motifFields,
          status: normalizeMotifStatus(input.status),
          source_ref: input.sourceRef,
          sync_deleted_at: null,
        })
        .eq('id', existing.data.id);
      if (input.expectedRevision !== undefined) {
        update = update.eq('sync_revision', input.expectedRevision);
      }
      const updated = await update.select('id,sync_revision').maybeSingle();
      if (updated.error) throw workspaceSyncDatabaseError(updated.error);
      if (!updated.data) throwSyncConflict();
      return updated.data as Record<string, unknown>;
    }

    const inserted = await client
      .from('story_motifs')
      .insert({
        project_id: input.projectId,
        sync_id: input.syncId,
        source_key: sourceKey,
        name: input.title,
        summary: summaryFromContent(input.contentMd),
        description_md: input.contentMd,
        category,
        ...motifFields,
        status: normalizeMotifStatus(input.status),
        source_ref: input.sourceRef,
      })
      .select('id,sync_revision')
      .single();
    if (inserted.error) throw workspaceSyncDatabaseError(inserted.error);
    return inserted.data as Record<string, unknown>;
  }
}

function canonicalSourceKey(
  metadata: Record<string, unknown>,
  sourceRef: string,
): string {
  const value = metadata.canonicalId;
  return typeof value === 'string' && value.trim() ? value.trim() : sourceRef;
}

function ideaMutation(
  input: {
    syncId: string;
    title: string;
    sourceRef: string;
    status: string;
    contentMd: string;
  },
  metadata: Record<string, unknown>,
  sourceKey: string,
) {
  return {
    sync_id: input.syncId,
    source_key: sourceKey,
    title: input.title,
    summary:
      stringMetadata(metadata, 'summary') ||
      summaryFromContent(input.contentMd),
    content_md: input.contentMd,
    status: normalizeIdeaStatus(input.status),
    creative_scope: normalizeIdeaCreativeScope(metadata.creativeScope),
    priority: priorityMetadata(metadata.priority),
    tags: stringArrayMetadata(metadata.tags),
    characters: stringArrayMetadata(metadata.characters),
    locations: stringArrayMetadata(metadata.locations),
    arc_refs: stringArrayMetadata(metadata.arcRefs),
    theme_refs: stringArrayMetadata(metadata.themeRefs),
    source: 'MARKDOWN_LIBRARY',
    origin: stringMetadata(metadata, 'origin') || 'AUTHOR_SYNC',
    source_ref: input.sourceRef,
    metadata_json: { ...metadata, syncChannel: 'AUTHOR_WORKSPACE' },
    sync_deleted_at: null,
  };
}

function motifMetadata(metadata: Record<string, unknown>) {
  return {
    tags: stringArrayMetadata(metadata.tags),
    applicable_contexts: stringArrayMetadata(metadata.applicableContexts),
    avoid_contexts: stringArrayMetadata(metadata.avoidContexts),
    compatible_motifs: stringArrayMetadata(metadata.compatibleMotifs),
    conflicting_motifs: stringArrayMetadata(metadata.conflictingMotifs),
    repetition_family: stringMetadata(metadata, 'repetitionFamily') || null,
  };
}

function stringMetadata(
  metadata: Record<string, unknown>,
  key: string,
): string {
  const value = metadata[key];
  return typeof value === 'string' ? value.trim() : '';
}

function stringArrayMetadata(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is string =>
          typeof item === 'string' && Boolean(item.trim()),
      )
    : [];
}

function priorityMetadata(value: unknown): string {
  const priority = typeof value === 'string' ? value.toUpperCase() : '';
  return ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].includes(priority)
    ? priority
    : 'MEDIUM';
}

function assertRevision(actual: number | undefined, expected?: number): void {
  // An omitted revision is a create-only precondition, never an overwrite opt-out.
  if (actual === expected) return;
  throwSyncConflict();
}

function throwSyncConflict(): never {
  throw new ConflictException({
    code: 'SYNC_CONFLICT',
    message: 'Cloud data changed after the sync preview',
  });
}

function summaryFromContent(content: string): string {
  return (
    content
      .replace(/^---[\s\S]*?\n---\s*/u, '')
      .replace(/^#+\s+/gmu, '')
      .split(/\n\s*\n/u)
      .map((part) => part.trim())
      .find(Boolean)
      ?.slice(0, 1000) ?? ''
  );
}

function normalizeIdeaStatus(status: string): string {
  const value = status.toUpperCase();
  return [
    'INBOX',
    'ACTIVE',
    'CONSIDERED',
    'USED',
    'REJECTED',
    'ARCHIVED',
  ].includes(value)
    ? value
    : 'INBOX';
}

function normalizeIdeaCreativeScope(value: unknown): string {
  const scope = typeof value === 'string' ? value.toUpperCase() : '';
  return ['GENERAL', 'WORLD_INITIAL', 'MOTIF', 'SCENE'].includes(scope)
    ? scope
    : 'GENERAL';
}

function normalizeMotifStatus(status: string): string {
  const value = status.toUpperCase();
  return ['ACTIVE', 'DRAFT', 'DEPRECATED', 'ARCHIVED'].includes(value)
    ? value
    : 'ACTIVE';
}
