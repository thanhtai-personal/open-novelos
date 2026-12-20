import { ForbiddenException, Injectable } from '@nestjs/common';
import type { CreateProjectSkillDto } from '@server/root/modules/story-workflow/dto/create-project-skill.dto';
import type { CreateProjectSkillVersionDto } from '@server/root/modules/story-workflow/dto/create-project-skill-version.dto';
import type { AuthorAutomationPrincipal } from '@server/root/modules/story-workflow/author-automation-principal';
import {
  ProjectSkillsDataAccess,
  type ProjectSkillMutationRow,
} from '@server/root/modules/story-workflow/infrastructure/data-access/project-skills.data-access';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { validateProjectSkillBundle } from '@server/root/modules/story-workflow/project-skill-bundle';
import { storyError } from '@server/root/modules/story-workflow/story-error.util';

@Injectable()
export class ProjectSkillsService {
  constructor(
    private readonly skills: ProjectSkillsDataAccess,
    private readonly projects: StoryProjectDataAccess,
  ) {}

  async create(
    projectId: string,
    principal: AuthorAutomationPrincipal,
    dto: CreateProjectSkillDto,
    idempotencyKey: string,
  ) {
    this.assertWrite(projectId, principal);
    return this.runIdempotent(
      projectId,
      idempotencyKey,
      'createProjectSkill',
      async () => {
        const bundle = validateProjectSkillBundle(dto);
        const row = await this.skills.createVersion({
          ...bundle,
          projectId,
          expectedVersion: 0,
          userId: principal.userId,
          credentialId: principal.credentialId,
        });
        await this.skills.audit(
          principal.userId,
          'gpt_project_skill.create',
          row,
          principal.credentialId,
        );
        return this.toCatalogItem(row);
      },
    );
  }

  async version(
    projectId: string,
    skillId: string,
    principal: AuthorAutomationPrincipal,
    dto: CreateProjectSkillVersionDto,
    idempotencyKey: string,
  ) {
    this.assertWrite(projectId, principal);
    return this.runIdempotent(
      projectId,
      idempotencyKey,
      `versionProjectSkill:${skillId}`,
      async () => {
        const bundle = validateProjectSkillBundle(dto);
        const row = await this.skills.createVersion({
          ...bundle,
          projectId,
          skillId,
          expectedVersion: dto.expectedVersion,
          userId: principal.userId,
          credentialId: principal.credentialId,
        });
        await this.skills.audit(
          principal.userId,
          'gpt_project_skill.version',
          row,
          principal.credentialId,
          { fromVersion: dto.expectedVersion },
        );
        return this.toCatalogItem(row);
      },
    );
  }

  async archive(
    projectId: string,
    skillId: string,
    principal: AuthorAutomationPrincipal,
  ) {
    this.assertWrite(projectId, principal);
    const row = await this.skills.archive(projectId, skillId);
    if (!row) throw storyError('NOT_FOUND', 'Project skill was not found');
    await this.skills.audit(
      principal.userId,
      'gpt_project_skill.archive',
      row,
      principal.credentialId,
    );
    return this.toCatalogItem(row);
  }

  async requestPromotion(
    projectId: string,
    skillId: string,
    principal: AuthorAutomationPrincipal,
    note?: string,
  ) {
    this.assertWrite(projectId, principal);
    const row = await this.skills.requestPromotion(projectId, skillId);
    if (!row) throw storyError('NOT_FOUND', 'Project skill was not found');
    await this.skills.audit(
      principal.userId,
      'gpt_project_skill.request_promotion',
      row,
      principal.credentialId,
      { note: note ?? null },
    );
    return this.toCatalogItem(row);
  }

  private assertWrite(projectId: string, principal: AuthorAutomationPrincipal) {
    if (projectId !== principal.projectId)
      throw new ForbiddenException({
        code: 'PROJECT_SCOPE_DENIED',
        message: 'Author automation is not authorized for this project',
        details: {},
      });
    if (!principal.allowProjectSkillWrite)
      throw new ForbiddenException({
        code: 'PROJECT_SKILL_WRITE_DENIED',
        message: 'Author automation cannot mutate project skills',
        details: {},
      });
  }

  private async runIdempotent<T>(
    projectId: string,
    key: string,
    operation: string,
    action: () => Promise<T>,
  ): Promise<T> {
    if (!key.trim() || key.length > 200)
      throw storyError(
        'VALIDATION_ERROR',
        'Idempotency-Key header is required and must be <= 200 characters',
      );
    const claim = await this.projects.claimIdempotency(
      projectId,
      key,
      operation,
    );
    if (!claim.claimed) {
      if (claim.response !== null) return claim.response as T;
      throw storyError(
        'VERSION_CONFLICT',
        'A request with this Idempotency-Key is already in progress',
      );
    }
    try {
      const response = await action();
      await this.projects.completeIdempotency(projectId, key, response);
      return response;
    } catch (error) {
      await this.projects.releaseIdempotency(projectId, key);
      throw error;
    }
  }

  private toCatalogItem(row: ProjectSkillMutationRow) {
    return {
      id: row.id,
      projectId: row.project_id,
      scope: 'PROJECT',
      slug: row.slug,
      name: row.name,
      description: row.description,
      category: row.category,
      status: row.status,
      version: row.version,
      tags: row.tags,
      priority: row.priority,
      promotionStatus: row.promotion_status,
      sourceRef: row.source_ref,
      sourceHash: row.source_hash,
      updatedAt: row.updated_at,
    };
  }
}
