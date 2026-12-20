import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import type { AdminCorrectionExperienceQueryDto } from '@server/root/modules/admin/dto/admin-correction-experience-query.dto';
import {
  AdminCorrectionLearningDataAccess,
  type AdminCorrectionExperienceRow,
} from '@server/root/modules/admin/infrastructure/data-access/admin-correction-learning.data-access';

@Injectable()
export class AdminCorrectionLearningService {
  constructor(
    private readonly auth: AuthService,
    private readonly data: AdminCorrectionLearningDataAccess,
  ) {}

  async list(request: Request, filters: AdminCorrectionExperienceQueryDto) {
    await this.auth.requireAdmin(request);
    const result = await this.data.listExperiences(filters);
    return {
      ...result,
      items: result.items.map(mapExperienceSummary),
    };
  }

  async detail(request: Request, experienceId: string) {
    await this.auth.requireAdmin(request);
    return mapExperienceDetail(await this.data.getExperience(experienceId));
  }
}

function issueTypes(analysis: Record<string, unknown> | null) {
  const value = analysis?.issueTypes;
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}

function mapExperienceSummary(row: AdminCorrectionExperienceRow) {
  return {
    id: row.id,
    projectId: row.project_id,
    authorUserId: row.author_user_id,
    requestId: row.request_id,
    taskType: row.task_type,
    documentKind: row.document_kind,
    sourceRef: row.source_ref,
    provider: row.provider,
    model: row.model,
    issueTypes: issueTypes(row.analysis_json),
    captureStatus: row.capture_status,
    isTruncated: row.is_truncated,
    failureCode: row.failure_code,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapExperienceDetail(row: AdminCorrectionExperienceRow) {
  return {
    ...mapExperienceSummary(row),
    authorPrompt: row.author_prompt ?? '',
    analysis: row.analysis_json,
    changeSet: row.change_set_json ?? null,
  };
}
