import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { GptTaskDispatcherService } from '@server/root/modules/story-workflow/gpt-task-dispatcher.service';
import { ChapterConceptBankService } from '@server/root/modules/story-workflow/chapter-concept-bank.service';
import { StoryHistoryController } from '@server/root/modules/story-workflow/story-history.controller';
import { PublisherBridgeController } from '@server/root/modules/story-workflow/publisher-bridge.controller';
import { PublisherBridgeService } from '@server/root/modules/story-workflow/publisher-bridge.service';
import { PublisherOpenIdService } from '@server/root/modules/story-workflow/publisher-open-id.service';
import { StoryChaptersReadService } from '@server/root/modules/story-workflow/story-chapters-read.service';
import { StoryChapterImportService } from '@server/root/modules/story-workflow/story-chapter-import.service';
import { StoryContextService } from '@server/root/modules/story-workflow/story-context.service';
import { StoryHomeProgressController } from '@server/root/modules/story-workflow/story-home-progress.controller';
import { StoryChapterIndexDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-chapter-index.data-access';
import { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import { StoryResourceCandidatesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resource-candidates.data-access';
import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import { StoryTrashDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-trash.data-access';
import { ProjectSkillsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/project-skills.data-access';
import { ProjectSkillsService } from '@server/root/modules/story-workflow/project-skills.service';
import { StoryReviewsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-reviews.data-access';
import { StoryWorldStateDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-world-state.data-access';
import { StoryProposalsService } from '@server/root/modules/story-workflow/story-proposals.service';
import { StoryIdeasService } from '@server/root/modules/story-workflow/story-ideas.service';
import { StoryMotifsService } from '@server/root/modules/story-workflow/story-motifs.service';
import { StoryReferenceRetrievalService } from '@server/root/modules/story-workflow/story-reference-retrieval.service';
import { StoryResourcesService } from '@server/root/modules/story-workflow/story-resources.service';
import { StorySkillsService } from '@server/root/modules/story-workflow/story-skills.service';
import { StoryStylesService } from '@server/root/modules/story-workflow/story-styles.service';
import { StoryReviewsController } from '@server/root/modules/story-workflow/story-reviews.controller';
import { StoryReviewsService } from '@server/root/modules/story-workflow/story-reviews.service';
import { StoryTrashController } from '@server/root/modules/story-workflow/story-trash.controller';
import { StoryTrashService } from '@server/root/modules/story-workflow/story-trash.service';
import { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';
import { CorrectionExperiencesController } from '@server/root/modules/story-workflow/correction-experiences.controller';
import { CorrectionExperiencesService } from '@server/root/modules/story-workflow/correction-experiences.service';
import { CorrectionExperiencesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/correction-experiences.data-access';
import { AiSupporterLearningController } from '@server/root/modules/story-workflow/ai-supporter-learning.controller';
import { AiSupporterLearningService } from '@server/root/modules/story-workflow/ai-supporter-learning.service';
import { AiSupporterLearningDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/ai-supporter-learning.data-access';
import { StorySkillRoutingService } from '@server/root/modules/story-workflow/story-skill-routing.service';
import { StoryGraphReadDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-graph-read.data-access';
import { StoryGraphReadPlannerService } from '@server/root/modules/story-workflow/story-graph-read-planner.service';

@Module({
  imports: [AuthModule],
  controllers: [
    CorrectionExperiencesController,
    AiSupporterLearningController,
    StoryReviewsController,
    StoryTrashController,
    StoryHistoryController,
    StoryHomeProgressController,
    PublisherBridgeController,
  ],
  providers: [
    CorrectionExperiencesDataAccess,
    AiSupporterLearningDataAccess,
    CorrectionExperiencesService,
    AiSupporterLearningService,
    GptTaskDispatcherService,
    ChapterConceptBankService,
    PublisherBridgeService,
    PublisherOpenIdService,
    StoryChapterIndexDataAccess,
    StoryProjectDataAccess,
    StoryRecordsDataAccess,
    StoryGraphReadDataAccess,
    StoryResourceCandidatesDataAccess,
    StoryResourcesDataAccess,
    StoryTrashDataAccess,
    ProjectSkillsDataAccess,
    ProjectSkillsService,
    StoryReviewsDataAccess,
    StoryWorldStateDataAccess,
    StoryChaptersReadService,
    StoryChapterImportService,
    StoryContextService,
    StoryWorldStateService,
    StoryProposalsService,
    StorySkillsService,
    StoryStylesService,
    StoryIdeasService,
    StoryMotifsService,
    StoryResourcesService,
    StorySkillRoutingService,
    StoryGraphReadPlannerService,
    StoryReferenceRetrievalService,
    StoryReviewsService,
    StoryTrashService,
  ],
  exports: [
    GptTaskDispatcherService,
    ChapterConceptBankService,
    ProjectSkillsService,
    StoryChaptersReadService,
    StoryChapterImportService,
    StoryContextService,
    StoryReviewsService,
    StoryTrashDataAccess,
    StoryProjectDataAccess,
    StoryGraphReadDataAccess,
    StoryRecordsDataAccess,
    StoryProposalsService,
    StoryResourcesService,
    StoryResourcesDataAccess,
    StorySkillRoutingService,
    StoryWorldStateService,
  ],
})
export class StoryWorkflowModule {}
