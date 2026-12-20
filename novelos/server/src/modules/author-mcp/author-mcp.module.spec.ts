import { MODULE_METADATA } from '@nestjs/common/constants';
import { AuthorMcpModule } from '@server/root/modules/author-mcp/author-mcp.module';
import { StoryResourcesDataAccess } from '@server/root/modules/story-workflow/infrastructure/data-access/story-resources.data-access';
import { StoryWorkflowModule } from '@server/root/modules/story-workflow/story-workflow.module';

describe('AuthorMcpModule dependency wiring', () => {
  it('exposes StoryResourcesDataAccess from the imported StoryWorkflowModule', () => {
    const imports = Reflect.getMetadata(
      MODULE_METADATA.IMPORTS,
      AuthorMcpModule,
    ) as unknown[] | undefined;
    const exports = Reflect.getMetadata(
      MODULE_METADATA.EXPORTS,
      StoryWorkflowModule,
    ) as unknown[] | undefined;

    expect(imports).toContain(StoryWorkflowModule);
    expect(exports).toContain(StoryResourcesDataAccess);
  });
});
