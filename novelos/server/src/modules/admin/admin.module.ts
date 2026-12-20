import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { AiModule } from '@server/root/modules/ai/ai.module';
import { AdminChapterCopiesService } from '@server/root/modules/admin/admin-chapter-copies.service';
import { AdminChapterVersionsService } from '@server/root/modules/admin/admin-chapter-versions.service';
import { AdminCreativeResourcesController } from '@server/root/modules/admin/admin-creative-resources.controller';
import { AdminCreativeResourcesService } from '@server/root/modules/admin/admin-creative-resources.service';
import { AdminGptController } from '@server/root/modules/admin/admin-gpt.controller';
import { AdminPrivateArtifactsController } from '@server/root/modules/admin/admin-private-artifacts.controller';
import { AdminPrivateArtifactsService } from '@server/root/modules/admin/admin-private-artifacts.service';
import { AdminGptReadService } from '@server/root/modules/admin/admin-gpt-read.service';
import { AdminGptService } from '@server/root/modules/admin/admin-gpt.service';
import { AdminInternalDocsController } from '@server/root/modules/admin/admin-internal-docs.controller';
import { AdminInternalDocsService } from '@server/root/modules/admin/admin-internal-docs.service';
import { AdminOperationsService } from '@server/root/modules/admin/admin-operations.service';
import { AdminController } from '@server/root/modules/admin/admin.controller';
import { AdminSkillsController } from '@server/root/modules/admin/admin-skills.controller';
import { SkillLibraryController } from '@server/root/modules/admin/skill-library.controller';
import { AdminService } from '@server/root/modules/admin/admin.service';
import { AdminUserAccessService } from '@server/root/modules/admin/admin-user-access.service';
import { AdminSkillsService } from '@server/root/modules/admin/admin-skills.service';
import { SkillLibraryService } from '@server/root/modules/admin/skill-library.service';
import { AdminSkillsDataAccess } from '@server/root/modules/admin/infrastructure/data-access/admin-skills.data-access';
import { AdminLandingSettingsService } from '@server/root/modules/admin/admin-landing-settings.service';
import { SiteSettingsController } from '@server/root/modules/admin/site-settings.controller';
import { AdminWorkspaceIdeasController } from '@server/root/modules/admin/admin-workspace-ideas.controller';
import { AdminWorkspaceIdeasService } from '@server/root/modules/admin/admin-workspace-ideas.service';
import { AdminWorkspaceIdeasDataAccess } from '@server/root/modules/admin/infrastructure/data-access/admin-workspace-ideas.data-access';
import { AdminSyndicationService } from '@server/root/modules/admin/admin-syndication.service';
import { AdminCorrectionLearningController } from '@server/root/modules/admin/admin-correction-learning.controller';
import { AdminCorrectionSynthesisController } from '@server/root/modules/admin/admin-correction-synthesis.controller';
import { AdminCorrectionLearningService } from '@server/root/modules/admin/admin-correction-learning.service';
import { AdminCorrectionSynthesisService } from '@server/root/modules/admin/admin-correction-synthesis.service';
import { AdminCorrectionLearningDataAccess } from '@server/root/modules/admin/infrastructure/data-access/admin-correction-learning.data-access';

@Module({
  imports: [AuthModule, AiModule],
  controllers: [
    AdminCorrectionLearningController,
    AdminCorrectionSynthesisController,
    AdminController,
    AdminCreativeResourcesController,
    AdminGptController,
    AdminPrivateArtifactsController,
    AdminInternalDocsController,
    AdminSkillsController,
    SkillLibraryController,
    SiteSettingsController,
    AdminWorkspaceIdeasController,
  ],
  providers: [
    AdminCorrectionLearningDataAccess,
    AdminCorrectionLearningService,
    AdminCorrectionSynthesisService,
    AdminService,
    AdminCreativeResourcesService,
    AdminGptService,
    AdminGptReadService,
    AdminPrivateArtifactsService,
    AdminInternalDocsService,
    AdminOperationsService,
    AdminSyndicationService,
    AdminChapterCopiesService,
    AdminChapterVersionsService,
    AdminUserAccessService,
    AdminSkillsService,
    SkillLibraryService,
    AdminSkillsDataAccess,
    AdminLandingSettingsService,
    AdminWorkspaceIdeasService,
    AdminWorkspaceIdeasDataAccess,
  ],
})
export class AdminModule {}
