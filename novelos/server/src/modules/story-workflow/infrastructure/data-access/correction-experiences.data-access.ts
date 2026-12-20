import { Injectable } from '@nestjs/common';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { CorrectionCaptureStatus } from '@server/root/modules/story-workflow/dto/capture-correction-experience.dto';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';

export type UpsertCorrectionExperienceInput = {
  projectId: string;
  authorUserId: string;
  requestId: string;
  taskType: string;
  documentKind: string;
  sourceRef: string | null;
  provider: string | null;
  model: string | null;
  authorPrompt: string;
  analysis: Record<string, unknown> | null;
  changeSet: Array<Record<string, unknown>> | null;
  captureStatus: CorrectionCaptureStatus;
  isTruncated: boolean;
  failureCode: string | null;
};

type CorrectionExperienceResultRow = {
  id: string;
  request_id: string;
  capture_status: CorrectionCaptureStatus;
  updated_at: string;
  skipped?: boolean;
  reason?: string;
};

@Injectable()
export class CorrectionExperiencesDataAccess {
  constructor(private readonly supabase: SupabaseService) {}

  async upsert(input: UpsertCorrectionExperienceInput) {
    const client = this.supabase.createServiceRoleClient();
    const result = (await client.rpc('capture_story_correction_experience', {
      p_project_id: input.projectId,
      p_author_user_id: input.authorUserId,
      p_request_id: input.requestId,
      p_task_type: input.taskType,
      p_document_kind: input.documentKind,
      p_source_ref: input.sourceRef,
      p_provider: input.provider,
      p_model: input.model,
      p_author_prompt: input.authorPrompt,
      p_analysis_json: input.analysis,
      p_change_set_json: input.changeSet,
      p_capture_status: input.captureStatus,
      p_is_truncated: input.isTruncated,
      p_failure_code: input.failureCode,
    })) as unknown as {
      data: CorrectionExperienceResultRow | null;
      error: { message?: string | null } | null;
    };
    if (result.error || !result.data) {
      throw mapStoryDatabaseError({
        message: result.error?.message ?? 'Correction capture failed',
      });
    }
    if (result.data.skipped) {
      return {
        id: null,
        requestId: result.data.request_id,
        captureStatus: result.data.capture_status,
        updatedAt: result.data.updated_at,
        skipped: true,
        reason: result.data.reason ?? 'AUTHOR_OPTED_OUT',
      };
    }
    return {
      id: result.data.id,
      requestId: result.data.request_id,
      captureStatus: result.data.capture_status,
      updatedAt: result.data.updated_at,
      skipped: false,
    };
  }
}
