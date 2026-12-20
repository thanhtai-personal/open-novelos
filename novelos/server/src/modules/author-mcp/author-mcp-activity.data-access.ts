import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';

export const AUTHOR_ACTIVITY_KINDS = [
  'OUTLINE',
  'CHAPTER_DRAFT',
  'CHAPTER_REVISION',
  'REVIEW',
  'WORLD_STATE',
] as const;

export const AUTHOR_ACTIVITY_STORED_STATUSES = [
  'RUNNING',
  'COMPLETED',
  'FAILED',
  'CANCELLED',
] as const;

export type AuthorActivityKind = (typeof AUTHOR_ACTIVITY_KINDS)[number];
export type AuthorActivityStoredStatus =
  (typeof AUTHOR_ACTIVITY_STORED_STATUSES)[number];
export type AuthorActivityStatus = AuthorActivityStoredStatus | 'INTERRUPTED';

export type AuthorActivityRun = {
  id: string;
  projectId: string;
  authorUserId: string;
  kind: AuthorActivityKind;
  status: AuthorActivityStatus;
  storedStatus: AuthorActivityStoredStatus;
  title: string;
  targetType: string | null;
  targetId: string | null;
  resultType: string | null;
  resultId: string | null;
  errorCode: string | null;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

type AuthorActivityRow = {
  id: string;
  project_id: string;
  author_user_id: string;
  kind: AuthorActivityKind;
  status: AuthorActivityStoredStatus;
  title: string;
  target_type: string | null;
  target_id: string | null;
  result_type: string | null;
  result_id: string | null;
  error_code: string | null;
  created_at: string;
  updated_at: string;
  completed_at: string | null;
};

const ACTIVITY_FIELDS =
  'id,project_id,author_user_id,kind,status,title,target_type,target_id,result_type,result_id,error_code,created_at,updated_at,completed_at';
const INTERRUPTED_AFTER_MS = 30 * 60 * 1000;

type ActivityError = { message: string; code?: string };

export function projectAuthorActivityRow(
  row: AuthorActivityRow,
  now = new Date(),
): AuthorActivityRun {
  const interrupted =
    row.status === 'RUNNING' &&
    now.getTime() - new Date(row.updated_at).getTime() > INTERRUPTED_AFTER_MS;
  return {
    id: row.id,
    projectId: row.project_id,
    authorUserId: row.author_user_id,
    kind: row.kind,
    status: interrupted ? 'INTERRUPTED' : row.status,
    storedStatus: row.status,
    title: row.title,
    targetType: row.target_type,
    targetId: row.target_id,
    resultType: row.result_type,
    resultId: row.result_id,
    errorCode: row.error_code,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  };
}

@Injectable()
export class AuthorMcpActivityDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async start(params: {
    projectId: string;
    authorUserId: string;
    kind: AuthorActivityKind;
    title: string;
    targetType?: string;
    targetId?: string;
  }): Promise<AuthorActivityRun> {
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('author_mcp_activity_runs')
      .insert({
        project_id: params.projectId,
        author_user_id: params.authorUserId,
        kind: params.kind,
        status: 'RUNNING',
        title: params.title,
        ...(params.targetType ? { target_type: params.targetType } : {}),
        ...(params.targetId ? { target_id: params.targetId } : {}),
      })
      .select(ACTIVITY_FIELDS)
      .single<AuthorActivityRow>();
    if (error) throw mapStoryDatabaseError(error);
    return projectAuthorActivityRow(data);
  }

  complete(params: {
    id: string;
    projectId: string;
    authorUserId: string;
    resultType?: string;
    resultId?: string;
  }): Promise<AuthorActivityRun> {
    return this.transition({
      ...params,
      status: 'COMPLETED',
      patch: {
        ...(params.resultType ? { result_type: params.resultType } : {}),
        ...(params.resultId ? { result_id: params.resultId } : {}),
      },
    });
  }

  fail(params: {
    id: string;
    projectId: string;
    authorUserId: string;
    errorCode: string;
  }): Promise<AuthorActivityRun> {
    return this.transition({
      ...params,
      status: 'FAILED',
      patch: { error_code: params.errorCode },
    });
  }

  cancel(params: {
    id: string;
    projectId: string;
    authorUserId: string;
  }): Promise<AuthorActivityRun> {
    return this.transition({ ...params, status: 'CANCELLED', patch: {} });
  }

  async listForProject(params: {
    projectId: string;
    authorUserId: string;
    limit?: number;
  }): Promise<AuthorActivityRun[]> {
    const limit = Math.max(1, Math.min(params.limit ?? 8, 30));
    const { data, error } = await this.supabase
      .createServiceRoleClient()
      .from('author_mcp_activity_runs')
      .select(ACTIVITY_FIELDS)
      .eq('project_id', params.projectId)
      .eq('author_user_id', params.authorUserId)
      .order('updated_at', { ascending: false })
      .limit(limit);
    if (error) throw mapStoryDatabaseError(error);
    return ((data ?? []) as AuthorActivityRow[]).map((item) =>
      projectAuthorActivityRow(item),
    );
  }

  private async transition(params: {
    id: string;
    projectId: string;
    authorUserId: string;
    status: Exclude<AuthorActivityStoredStatus, 'RUNNING'>;
    patch: Record<string, string>;
  }): Promise<AuthorActivityRun> {
    const client = this.supabase.createServiceRoleClient();
    const { data, error } = await client
      .from('author_mcp_activity_runs')
      .update({
        ...params.patch,
        status: params.status,
        completed_at: new Date().toISOString(),
      })
      .eq('id', params.id)
      .eq('project_id', params.projectId)
      .eq('author_user_id', params.authorUserId)
      .eq('status', 'RUNNING')
      .select(ACTIVITY_FIELDS)
      .maybeSingle<AuthorActivityRow>();
    if (error) throw mapStoryDatabaseError(error as ActivityError);
    if (data) return projectAuthorActivityRow(data);

    const existing = await client
      .from('author_mcp_activity_runs')
      .select(ACTIVITY_FIELDS)
      .eq('id', params.id)
      .eq('project_id', params.projectId)
      .eq('author_user_id', params.authorUserId)
      .maybeSingle<AuthorActivityRow>();
    if (existing.error) throw mapStoryDatabaseError(existing.error);
    if (!existing.data) {
      throw new NotFoundException({ code: 'AUTHOR_ACTIVITY_NOT_FOUND' });
    }
    if (existing.data.status !== params.status) {
      throw new ConflictException({ code: 'AUTHOR_ACTIVITY_ALREADY_FINISHED' });
    }
    return projectAuthorActivityRow(existing.data);
  }
}
