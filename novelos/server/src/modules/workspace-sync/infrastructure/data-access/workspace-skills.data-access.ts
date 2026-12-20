import { ConflictException, Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { workspaceSyncDatabaseError } from '@server/root/modules/workspace-sync/workspace-sync-error.util';

export type WorkspaceSkillRow = {
  id: string;
  project_id: string;
  sync_id: string;
  sync_revision: number;
  sync_deleted_at: string | null;
  slug: string;
  name: string;
  description: string;
  category: string;
  status: string;
  version: number;
  instruction_md: string;
  sync_content_md: string | null;
  retrieval_json: Record<string, unknown>;
  source_ref: string | null;
  source_hash: string | null;
};

type WorkspaceSkillMetadataRow = Omit<
  WorkspaceSkillRow,
  'instruction_md' | 'sync_content_md' | 'retrieval_json'
>;

type WorkspaceSkillBodyRow = Pick<
  WorkspaceSkillRow,
  'id' | 'instruction_md' | 'sync_content_md' | 'retrieval_json'
>;

type WorkspaceSkillSyncRpcResult = {
  data: Record<string, unknown>;
  error: { message?: string | null; code?: string | null } | null;
};

@Injectable()
export class WorkspaceSkillsDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async list(projectId: string): Promise<WorkspaceSkillRow[]> {
    const client = this.supabase.createServiceRoleClient();
    const metadata: WorkspaceSkillMetadataRow[] = [];
    for (let offset = 0; ; offset += 500) {
      const result = await client
        .from('story_skills')
        .select(
          'id,project_id,sync_id,sync_revision,sync_deleted_at,slug,name,description,category,status,version,source_ref,source_hash',
        )
        .eq('project_id', projectId)
        .in('status', ['ACTIVE', 'ARCHIVED'])
        .order('version', { ascending: false })
        .order('id', { ascending: true })
        .range(offset, offset + 499);
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      const page = (result.data ?? []) as WorkspaceSkillMetadataRow[];
      metadata.push(...page);
      if (page.length < 500) break;
    }

    const seen = new Set<string>();
    const selected = metadata.filter(
      (row) => !seen.has(row.sync_id) && Boolean(seen.add(row.sync_id)),
    );
    const bodies = new Map<string, WorkspaceSkillBodyRow>();
    for (let offset = 0; offset < selected.length; offset += 100) {
      const ids = selected.slice(offset, offset + 100).map((row) => row.id);
      const result = await client
        .from('story_skills')
        .select('id,instruction_md,sync_content_md,retrieval_json')
        .in('id', ids);
      if (result.error) throw workspaceSyncDatabaseError(result.error);
      for (const row of (result.data ?? []) as WorkspaceSkillBodyRow[]) {
        bodies.set(row.id, row);
      }
    }
    return selected.flatMap((row) => {
      const body = bodies.get(row.id);
      return body ? [{ ...row, ...body }] : [];
    });
  }

  async sync(input: {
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
    const skill = parseSkillSyncInput(input);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = (await client.rpc(
      'sync_project_skill_from_author',
      {
        p_project_id: input.projectId,
        p_author_id: input.authorId,
        p_sync_id: input.syncId,
        p_expected_revision: input.expectedRevision ?? null,
        p_slug: skill.slug,
        p_description: skill.description,
        p_instruction_md: skill.instructionMd,
        p_sync_content_md: input.contentMd,
        p_category: skill.category,
        p_tags: skill.tags,
        p_retrieval_json: input.contentJson ?? {},
        p_source_ref: input.sourceRef,
        p_source_hash: skill.sourceHash,
      },
    )) as WorkspaceSkillSyncRpcResult;
    if (error) throw workspaceSyncDatabaseError(error);
    return data;
  }

  async archive(projectId: string, syncId: string, expectedRevision?: number) {
    const client = this.supabase.createServiceRoleClient();
    let update = client
      .from('story_skills')
      .update({ status: 'ARCHIVED', sync_deleted_at: new Date().toISOString() })
      .eq('project_id', projectId)
      .eq('sync_id', syncId)
      .eq('status', 'ACTIVE');
    if (expectedRevision !== undefined)
      update = update.eq('sync_revision', expectedRevision);
    const { data, error } = await update
      .select('id,sync_revision')
      .maybeSingle<{ id: string; sync_revision: number }>();
    if (error) throw workspaceSyncDatabaseError(error);
    if (!data) throwSyncConflict();
    return { deleted: true, syncId, revision: data.sync_revision };
  }
}

function parseSkillSyncInput(input: {
  title: string;
  sourceRef: string;
  contentMd: string;
  contentJson: Record<string, unknown> | null;
}) {
  const pathMatch = /^skills\/([a-z0-9]+(?:-[a-z0-9]+)*)\/SKILL\.md$/u.exec(
    input.sourceRef.replaceAll('\\', '/'),
  );
  const frontmatterMatch = /^---\s*\n([\s\S]*?)\n---\s*(?:\n|$)/u.exec(
    input.contentMd.replace(/\r\n?/gu, '\n'),
  );
  const name = frontmatterMatch?.[1]
    .match(/^name:\s*["']?([^\n"']+)["']?\s*$/mu)?.[1]
    ?.trim();
  const description = frontmatterMatch?.[1]
    .match(/^description:\s*["']?([^\n"']+)["']?\s*$/mu)?.[1]
    ?.trim();
  const indexing = input.contentJson?.indexing;
  if (
    !pathMatch ||
    !name ||
    pathMatch[1] !== name ||
    input.title !== name ||
    !description ||
    !indexing ||
    typeof indexing !== 'object'
  ) {
    throwInvalidBundle('Workspace skill bundle is invalid');
  }
  const index = indexing as Record<string, unknown>;
  const category = typeof index.category === 'string' ? index.category : '';
  if (!category || input.contentJson?.name !== name)
    throwInvalidBundle('Workspace skill index does not match SKILL.md');
  const instructionMd = input.contentMd
    .replace(/^---\s*\n[\s\S]*?\n---\s*/u, '')
    .trim();
  const tags = [
    ...new Set([
      ...stringArray(index.keywords),
      ...stringArray(index.writingFacets),
    ]),
  ];
  return {
    slug: name,
    description,
    instructionMd,
    category,
    tags,
    sourceHash: createHash('sha256')
      .update(`${instructionMd}\n${JSON.stringify(input.contentJson)}`)
      .digest('hex'),
  };
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is string =>
          typeof item === 'string' && Boolean(item.trim()),
      )
    : [];
}

function throwInvalidBundle(message: string): never {
  throw new ConflictException({ code: 'INVALID_SKILL_BUNDLE', message });
}

function throwSyncConflict(): never {
  throw new ConflictException({
    code: 'SYNC_CONFLICT',
    message: 'Cloud data changed after the sync preview',
  });
}
