import { BadRequestException, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { canAccessAllProjects } from '@server/root/modules/auth/project-access.util';
import type { CaptureCorrectionExperienceDto } from '@server/root/modules/story-workflow/dto/capture-correction-experience.dto';
import { CorrectionExperiencesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/correction-experiences.data-access';
import { AiSupporterLearningDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/ai-supporter-learning.data-access';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';

@Injectable()
export class CorrectionExperiencesService {
  constructor(
    private readonly auth: AuthService,
    private readonly projects: StoryProjectDataAccess,
    private readonly experiences: CorrectionExperiencesDataAccess,
    private readonly learning: AiSupporterLearningDataAccess,
  ) {}

  async capture(
    request: Request,
    projectRef: string,
    dto: CaptureCorrectionExperienceDto,
  ) {
    const author = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveForUser(
      author.id,
      projectRef,
      canAccessAllProjects(),
    );
    if (!(await this.learning.isEnabled(project.id))) {
      return {
        id: null,
        requestId: dto.requestId,
        captureStatus: dto.captureStatus,
        updatedAt: new Date().toISOString(),
        skipped: true,
        reason: 'AUTHOR_OPTED_OUT',
      };
    }
    assertSerializedLimit(
      dto.analysis,
      64 * 1024,
      'CORRECTION_ANALYSIS_TOO_LARGE',
    );
    assertSerializedLimit(
      dto.changeSet,
      256 * 1024,
      'CORRECTION_CHANGE_SET_TOO_LARGE',
    );
    return this.experiences.upsert({
      projectId: project.id,
      authorUserId: author.id,
      requestId: dto.requestId,
      taskType: dto.taskType,
      documentKind: dto.documentKind,
      sourceRef: dto.sourceRef ?? null,
      provider: dto.provider ?? null,
      model: dto.model ?? null,
      authorPrompt: dto.authorPrompt,
      analysis: dto.analysis ? { ...dto.analysis } : null,
      changeSet: dto.changeSet?.map((change) => ({ ...change })) ?? null,
      captureStatus: dto.captureStatus,
      isTruncated: dto.isTruncated,
      failureCode: dto.failureCode ?? null,
    });
  }
}

function assertSerializedLimit(
  value: unknown,
  maximumBytes: number,
  code: string,
) {
  if (value == null) return;
  if (Buffer.byteLength(JSON.stringify(value), 'utf8') > maximumBytes) {
    throw new BadRequestException(code);
  }
}
