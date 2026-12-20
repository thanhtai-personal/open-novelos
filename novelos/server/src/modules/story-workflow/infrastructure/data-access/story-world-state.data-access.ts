import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';

type ProjectDataDocumentRow = {
  id: string;
  sync_id: string;
  sync_revision: number;
  document_type: string;
  title: string;
  current_active_version_id: string | null;
};

type ProjectDataVersionRow = {
  id: string;
  status: string;
  content_md: string;
  content_json: Record<string, unknown> | null;
  knowledge_version: number;
};

export type StoryProjectDataRecord = {
  subtype: string;
  syncId: string;
  revision: number;
  documentId: string;
  versionId: string;
  status: string;
  contentMd: string;
  contentJson: Record<string, unknown> | null;
  knowledgeVersion: number;
};

@Injectable()
export class StoryWorldStateDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async get(
    projectId: string,
    subtype: string,
  ): Promise<StoryProjectDataRecord | null> {
    const client = this.supabase.createServiceRoleClient();
    const documentType = `NOVEL_OS_DATA:${subtype}`;
    const documentResult = await client
      .from('story_documents')
      .select(
        'id,sync_id,sync_revision,document_type,title,current_active_version_id',
      )
      .eq('project_id', projectId)
      .eq('document_type', documentType)
      .is('sync_deleted_at', null)
      .maybeSingle<ProjectDataDocumentRow>();
    if (documentResult.error) throw mapStoryDatabaseError(documentResult.error);
    const document = documentResult.data;
    if (!document?.current_active_version_id) return null;

    const versionResult = await client
      .from('story_document_versions')
      .select('id,status,content_md,content_json,knowledge_version')
      .eq('id', document.current_active_version_id)
      .maybeSingle<ProjectDataVersionRow>();
    if (versionResult.error) throw mapStoryDatabaseError(versionResult.error);
    const version = versionResult.data;
    if (!version) return null;
    return {
      subtype,
      syncId: document.sync_id,
      revision: document.sync_revision,
      documentId: document.id,
      versionId: version.id,
      status: version.status,
      contentMd: version.content_md,
      contentJson: version.content_json,
      knowledgeVersion: version.knowledge_version,
    };
  }

  async upsert(input: {
    projectId: string;
    authorId: string;
    subtype:
      | 'TIMELINE_STATE'
      | 'CHAPTER_STATE_TIMELINE'
      | 'PROVISIONAL_CHAPTER_STATE_TIMELINE'
      | 'CHARACTER_STATE';
    title: string;
    sourceRef: string;
    contentMd: string;
    contentJson: Record<string, unknown>;
  }) {
    const current = await this.get(input.projectId, input.subtype);
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client.rpc(
      'sync_story_document_from_author',
      {
        p_project_id: input.projectId,
        p_author_id: input.authorId,
        p_sync_id: current?.syncId ?? randomUUID(),
        p_document_type: `NOVEL_OS_DATA:${input.subtype}`,
        p_slug: `novelos-${input.subtype.toLowerCase().replaceAll('_', '-')}`,
        p_title: input.title,
        p_source_ref: input.sourceRef,
        p_source_status: 'APPROVED',
        p_content_md: input.contentMd,
        p_content_json: input.contentJson,
        p_expected_revision: current?.revision ?? null,
      },
    );
    if (error) throw mapStoryDatabaseError(error);
    return data as Record<string, unknown>;
  }
}
