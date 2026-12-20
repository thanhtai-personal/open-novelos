import { Module } from '@nestjs/common';
import { AuthModule } from '@server/root/modules/auth/auth.module';
import { AdminWorkspaceIdeasDataAccess } from '@server/root/modules/admin/infrastructure/data-access/admin-workspace-ideas.data-access';
import { AuthorWorkspaceIdeasController } from '@server/root/modules/workspace-ideas/author-workspace-ideas.controller';
import { AuthorWorkspaceIdeasService } from '@server/root/modules/workspace-ideas/author-workspace-ideas.service';

@Module({
  imports: [AuthModule],
  controllers: [AuthorWorkspaceIdeasController],
  providers: [AuthorWorkspaceIdeasService, AdminWorkspaceIdeasDataAccess],
})
export class WorkspaceIdeasModule {}
