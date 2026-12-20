import type { Logger } from '@nestjs/common';
import type { StoryProjectDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-project.data-access';
import type { StoryRecordsDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-records.data-access';
import type { StoryGraphReadPlannerService } from '@server/root/modules/story-workflow/story-graph-read-planner.service';
import type { StoryResourcesService } from '@server/root/modules/story-workflow/story-resources.service';
import type { StoryWorldStateService } from '@server/root/modules/story-workflow/story-world-state.service';

/** Dependencies shared by every extracted story-proposal helper. */
export interface StoryProposalDeps {
  projects: StoryProjectDataAccess;
  records: StoryRecordsDataAccess;
  resources: StoryResourcesService;
  worldState: StoryWorldStateService;
  graphPlanner?: StoryGraphReadPlannerService;
  projectionLogger: Logger;
}
