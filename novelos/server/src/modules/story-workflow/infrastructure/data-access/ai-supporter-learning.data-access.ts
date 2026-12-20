import { Injectable, NotFoundException } from '@nestjs/common';
import { AppConfigService } from '@server/root/common/config/app-config.service';
import { SupabaseService } from '@server/root/common/supabase/supabase.service';
import { mapStoryDatabaseError } from '@server/root/modules/story-workflow/story-error.util';
import { AuthRepository } from '@server/root/modules/auth/auth.repository';

export type ProjectLearningPreference = {
  enabled: boolean;
  updatedAt: string | null;
};

@Injectable()
export class AiSupporterLearningDataAccess {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly config: AppConfigService,
    private readonly authRepository: AuthRepository,
  ) {}

  async get(projectId: string): Promise<ProjectLearningPreference> {
    try {
      const data =
        await this.authRepository.getProjectLearningPreference(projectId);
      if (!data) throw new NotFoundException('Story project was not found');
      return {
        enabled: data.ai_supporter_learning_enabled,
        updatedAt: data.ai_supporter_learning_updated_at,
      };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw mapStoryDatabaseError(error as { message?: string; code?: string });
    }
  }

  async set(
    projectId: string,
    enabled: boolean,
  ): Promise<ProjectLearningPreference> {
    try {
      const data = await this.authRepository.setProjectLearningPreference(
        projectId,
        enabled,
        new Date().toISOString(),
      );
      if (!data) throw new NotFoundException('Story project was not found');
      return {
        enabled: data.ai_supporter_learning_enabled,
        updatedAt: data.ai_supporter_learning_updated_at,
      };
    } catch (error) {
      if (error instanceof NotFoundException) throw error;
      throw mapStoryDatabaseError(error as { message?: string; code?: string });
    }
  }

  async isEnabled(projectId: string): Promise<boolean> {
    return (await this.get(projectId)).enabled;
  }
}
