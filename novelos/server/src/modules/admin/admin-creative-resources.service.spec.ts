import { AdminCreativeResourcesController } from '@server/root/modules/admin/admin-creative-resources.controller';
import { AdminCreativeResourcesService } from '@server/root/modules/admin/admin-creative-resources.service';

describe('admin creative resources privacy boundary', () => {
  it('does not expose project ideas through admin resource APIs', () => {
    expect(AdminCreativeResourcesController.prototype).not.toHaveProperty(
      'ideas',
    );
    expect(AdminCreativeResourcesController.prototype).not.toHaveProperty(
      'archiveIdea',
    );
    expect(AdminCreativeResourcesController.prototype).not.toHaveProperty(
      'reassignIdeaProject',
    );
    expect(AdminCreativeResourcesService.prototype).not.toHaveProperty(
      'listIdeas',
    );
    expect(AdminCreativeResourcesService.prototype).not.toHaveProperty(
      'archiveIdea',
    );
    expect(AdminCreativeResourcesService.prototype).not.toHaveProperty(
      'reassignIdeaProject',
    );
  });
});
