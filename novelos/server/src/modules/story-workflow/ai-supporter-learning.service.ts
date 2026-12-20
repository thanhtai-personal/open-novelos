import { Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from '@server/root/modules/auth/auth.service';
import { AiSupporterLearningDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/ai-supporter-learning.data-access';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';

@Injectable()
export class AiSupporterLearningService {
  constructor(
    private readonly auth: AuthService,
    private readonly projects: StoryProjectDataAccess,
    private readonly preferences: AiSupporterLearningDataAccess,
  ) {}

  async get(request: Request, projectRef: string) {
    const author = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveForUser(
      author.id,
      projectRef,
      false,
    );
    return this.preferences.get(project.id);
  }

  async update(request: Request, projectRef: string, enabled: boolean) {
    const author = await this.auth.requireAuthor(request);
    const project = await this.projects.resolveForUser(
      author.id,
      projectRef,
      false,
    );
    return this.preferences.set(project.id, enabled);
  }
}
